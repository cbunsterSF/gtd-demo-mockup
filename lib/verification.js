/*
 * Verificación de correo con un código de 6 dígitos.
 *
 * Sin base de datos: el código se deriva con HMAC del correo, el motivo y una
 * ventana de 5 minutos (como un TOTP). Para validar basta { email, codigo }.
 * El código vale para su ventana y la siguiente: entre 5 y 10 minutos.
 *
 * Variables de entorno:
 *   EMAIL_PROVIDER        simulado (por defecto) | resend | sendgrid
 *   RESEND_API_KEY        si usas Resend
 *   SENDGRID_API_KEY      si usas SendGrid
 *   EMAIL_FROM            remitente verificado en el proveedor, p. ej. "Demo Gtd <demo@tu-dominio.cl>"
 *   VERIFICACION_SECRET   clave para firmar los códigos (obligatoria con proveedor real)
 *   API_TOKEN             token Bearer de la API (obligatorio con proveedor real)
 *   CORREO_DOMINIOS_PERMITIDOS  opcional, lista separada por comas: "example.com,tu-dominio.cl"
 *
 * Los límites de envío e intentos viven en memoria: sirven para una demo o un
 * solo servidor. En producción, guárdalos en Redis o en una base de datos.
 */
'use strict';
const crypto = require('crypto');

const VENTANA = 300;            // segundos por ventana
const MAX_ENVIOS = 3;           // por correo cada 10 minutos
const MAX_ENVIOS_IP = 10;       // por IP cada 10 minutos
const MAX_FALLOS = 5;           // códigos incorrectos por correo cada 10 minutos
const PERIODO = 600 * 1000;
const DEMO_SECRET = 'clave-de-demo-define-VERIFICACION_SECRET';

const MOTIVOS = {
  verificar_correo: { asunto: 'Verifica tu correo', texto: 'para verificar tu correo' },
  recuperar_clave: { asunto: 'Recupera tu clave', texto: 'para recuperar tu clave de Sucursal Virtual' },
  contratacion: { asunto: 'Confirma tu solicitud', texto: 'para confirmar tu solicitud de contratación' }
};

/* ---------- utilidades ---------- */
const err = (codigo, mensaje, extra = {}) => ({ ok: false, error: { codigo, mensaje, ...extra.error }, ...(extra.status ? { _status: extra.status } : {}) });

function provider() { return (process.env.EMAIL_PROVIDER || 'simulado').trim().toLowerCase(); }

let avisado = false;
function secret() {
  if (process.env.VERIFICACION_SECRET) return process.env.VERIFICACION_SECRET;
  if (!avisado) { console.warn('[verificacion] VERIFICACION_SECRET no está definida: se usa una clave de demo.'); avisado = true; }
  return DEMO_SECRET;
}

function normEmail(v) { return String(v || '').trim().toLowerCase(); }
function emailValido(e) { return e.length <= 254 && /^[^\s@"<>()[\],;:]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(e); }

function enmascarar(e) {
  const [u, d] = e.split('@');
  return `${u[0]}${'*'.repeat(Math.max(2, Math.min(u.length - 1, 5)))}@${d}`;
}

function dominioPermitido(e) {
  const lista = (process.env.CORREO_DOMINIOS_PERMITIDOS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!lista.length) return true;
  const d = e.split('@')[1];
  return lista.some((p) => d === p || d.endsWith('.' + p));
}

function motivoDe(v) { const m = String(v || 'verificar_correo').trim().toLowerCase(); return MOTIVOS[m] ? m : null; }

function codigoPara(email, motivo, ventana) {
  const h = crypto.createHmac('sha256', secret()).update(`v1|${email}|${motivo}|${ventana}`).digest();
  return String(h.readUInt32BE(0) % 1000000).padStart(6, '0');
}

function igual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/* Clave interna para los contadores: hash, nunca el correo en claro */
function clave(...partes) { return crypto.createHash('sha256').update(partes.join('|')).digest('base64url').slice(0, 22); }

/* ---------- contadores en memoria ---------- */
const contadores = new Map();   // clave -> [timestamps]
const usados = new Map();       // clave -> expira (ms)

function cuenta(k, ahora) {
  const lista = (contadores.get(k) || []).filter((t) => ahora - t < PERIODO);
  contadores.set(k, lista);
  return lista;
}
function limpiar(ahora) {
  if (contadores.size + usados.size < 5000) return;
  for (const [k, v] of contadores) if (!v.some((t) => ahora - t < PERIODO)) contadores.delete(k);
  for (const [k, exp] of usados) if (exp < ahora) usados.delete(k);
}

/* ---------- proveedores ---------- */
function configFaltante(p) {
  const falta = [];
  if (!process.env.API_TOKEN) falta.push('API_TOKEN');
  if (!process.env.VERIFICACION_SECRET) falta.push('VERIFICACION_SECRET');
  if (!process.env.EMAIL_FROM) falta.push('EMAIL_FROM');
  if (p === 'resend' && !process.env.RESEND_API_KEY) falta.push('RESEND_API_KEY');
  if (p === 'sendgrid' && !process.env.SENDGRID_API_KEY) falta.push('SENDGRID_API_KEY');
  return falta;
}

function escapar(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function correo({ codigo, motivo, nombre, minutos }) {
  const m = MOTIVOS[motivo];
  const saludo = nombre ? `Hola ${nombre},` : 'Hola,';
  const asunto = `${codigo} es tu código Gtd (demo)`;
  const texto = [
    saludo, '',
    `Usa este código ${m.texto}:`, '',
    `    ${codigo}`, '',
    `Vence en ${minutos} minutos. Si no lo pediste, ignora este correo.`, '',
    'Este correo viene de una demo. No es un mensaje oficial de Gtd.'
  ].join('\n');
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#f2f4f8;font-family:Arial,Helvetica,sans-serif;color:#1c2333">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f4f8;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="background:#0047bb;padding:20px 28px;color:#ffffff;font-size:22px;font-weight:bold;letter-spacing:.5px">gtd</td></tr>
<tr><td style="padding:28px">
<p style="margin:0 0 12px;font-size:16px">${escapar(saludo)}</p>
<p style="margin:0 0 20px;font-size:16px;line-height:1.5">Usa este código ${m.texto}:</p>
<p style="margin:0 0 20px;font-size:34px;font-weight:bold;letter-spacing:8px;color:#0047bb;text-align:center;background:#eef3fc;border-radius:8px;padding:16px 0">${codigo}</p>
<p style="margin:0 0 8px;font-size:14px;line-height:1.5;color:#4a5468">Vence en ${minutos} minutos. Si no lo pediste, ignora este correo: nadie puede usar tu cuenta sin este código.</p>
</td></tr>
<tr><td style="padding:16px 28px;background:#fff8d6;font-size:12px;color:#5c4b00">Este correo viene de una demo. No es un mensaje oficial de Gtd.</td></tr>
</table></td></tr></table></body></html>`;
  return { asunto, texto, html };
}

async function enviarResend(to, msg) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject: msg.asunto, html: msg.html, text: msg.texto }),
    signal: AbortSignal.timeout(8000)
  });
  if (!r.ok) throw new Error(`resend ${r.status}`);
}

async function enviarSendgrid(to, msg) {
  const from = process.env.EMAIL_FROM.match(/^(.*)<(.+)>$/);
  const r = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.SENDGRID_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: to }] }],
      from: from ? { email: from[2].trim(), name: from[1].trim().replace(/^"|"$/g, '') } : { email: process.env.EMAIL_FROM.trim() },
      subject: msg.asunto,
      content: [{ type: 'text/plain', value: msg.texto }, { type: 'text/html', value: msg.html }]
    }),
    signal: AbortSignal.timeout(8000)
  });
  if (!r.ok) throw new Error(`sendgrid ${r.status}`);
}

/* ---------- API pública ---------- */
async function enviar(d, req, ahoraMs = Date.now()) {
  const email = normEmail(d.email);
  if (!email) return err('DATOS_INCOMPLETOS', 'Indica el correo al que enviamos el código.', { error: { campos: ['email'] } });
  if (!emailValido(email)) return err('CORREO_INVALIDO', 'El correo no tiene un formato válido. Revisa que esté bien escrito.', { error: { campos: ['email'] } });
  const motivo = motivoDe(d.motivo);
  if (!motivo) return err('DATOS_INVALIDOS', `motivo debe ser uno de: ${Object.keys(MOTIVOS).join(', ')}.`, { error: { campos: ['motivo'] } });
  if (!dominioPermitido(email)) return err('DOMINIO_NO_PERMITIDO', 'Este entorno de demo solo envía códigos a dominios autorizados.', { error: { campos: ['email'] } });

  const p = provider();
  if (!['simulado', 'resend', 'sendgrid'].includes(p)) return err('CONFIGURACION_INCOMPLETA', 'EMAIL_PROVIDER debe ser simulado, resend o sendgrid.', { status: 503 });
  if (p !== 'simulado') {
    const falta = configFaltante(p);
    if (falta.length) return err('CONFIGURACION_INCOMPLETA', `Faltan variables de entorno para enviar correos: ${falta.join(', ')}.`, { status: 503 });
  }

  limpiar(ahoraMs);
  const ip = String((req && (req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || (req && req.socket && req.socket.remoteAddress) || 'local');
  const kMail = clave('envio', email), kIp = clave('ip', ip);
  const envios = cuenta(kMail, ahoraMs), enviosIp = cuenta(kIp, ahoraMs);
  if (envios.length >= MAX_ENVIOS || enviosIp.length >= MAX_ENVIOS_IP) {
    const espera = Math.ceil((PERIODO - (ahoraMs - Math.min(...(envios.length >= MAX_ENVIOS ? envios : enviosIp)))) / 1000);
    return err('DEMASIADOS_ENVIOS', `Ya enviamos varios códigos. Espera ${Math.ceil(espera / 60)} minutos antes de pedir otro.`, { status: 429, error: { reintentar_en_segundos: espera } });
  }

  const ahora = Math.floor(ahoraMs / 1000);
  const ventana = Math.floor(ahora / VENTANA);
  const codigo = codigoPara(email, motivo, ventana);
  const expira = (ventana + 2) * VENTANA - ahora;
  const nombre = String(d.nombre || '').replace(/[\r\n<>]/g, '').trim().slice(0, 60);
  const msg = correo({ codigo, motivo, nombre, minutos: Math.ceil(expira / 60) });

  if (p !== 'simulado') {
    try { await (p === 'resend' ? enviarResend : enviarSendgrid)(email, msg); }
    catch (e) {
      console.error(`[verificacion] el proveedor rechazó el envío (${e.message})`);
      return err('ENVIO_FALLIDO', 'No pudimos enviar el correo ahora. Intenta de nuevo en unos minutos.', { status: 502 });
    }
  }
  envios.push(ahoraMs); enviosIp.push(ahoraMs);

  const destino = enmascarar(email);
  const out = {
    ok: true,
    enviado: p !== 'simulado',
    modo: p,
    motivo,
    destino_enmascarado: destino,
    expira_en_segundos: expira,
    mensaje: `Te enviamos un código de 6 dígitos a ${destino}. Vence en ${Math.ceil(expira / 60)} minutos. ¿Me lo puedes escribir?`
  };
  if (p === 'simulado') {
    out.codigo_demo = codigo;
    out.asunto = msg.asunto;
    out.mensaje = `Modo simulado: no se envió ningún correo. El código para ${destino} es ${codigo}.`;
  }
  return out;
}

function validar(d, req, ahoraMs = Date.now()) {
  const email = normEmail(d.email);
  const codigo = String(d.codigo == null ? '' : d.codigo).replace(/\D/g, '');
  const faltan = [!email && 'email', !codigo && 'codigo'].filter(Boolean);
  if (faltan.length) return err('DATOS_INCOMPLETOS', 'Necesito el correo y el código de 6 dígitos.', { error: { campos: faltan } });
  if (!emailValido(email)) return err('CORREO_INVALIDO', 'El correo no tiene un formato válido.', { error: { campos: ['email'] } });
  if (codigo.length !== 6) return err('CODIGO_INCORRECTO', 'El código tiene 6 dígitos. Revisa el correo y escríbelo de nuevo.', { error: { campos: ['codigo'] } });
  const motivo = motivoDe(d.motivo);
  if (!motivo) return err('DATOS_INVALIDOS', `motivo debe ser uno de: ${Object.keys(MOTIVOS).join(', ')}.`, { error: { campos: ['motivo'] } });

  limpiar(ahoraMs);
  const kFallos = clave('fallo', email, motivo);
  const fallos = cuenta(kFallos, ahoraMs);
  if (fallos.length >= MAX_FALLOS) {
    return err('DEMASIADOS_INTENTOS', 'Hubo demasiados intentos con códigos incorrectos. Pide un código nuevo en 10 minutos.', { status: 429 });
  }

  const ventana = Math.floor(ahoraMs / 1000 / VENTANA);
  const vigente = [ventana, ventana - 1].find((w) => igual(codigoPara(email, motivo, w), codigo));
  if (vigente === undefined) {
    // ¿Es un código que ya venció? (ventanas anteriores, hasta 30 minutos)
    const vencido = [2, 3, 4, 5].some((n) => igual(codigoPara(email, motivo, ventana - n), codigo));
    fallos.push(ahoraMs);
    const quedan = MAX_FALLOS - fallos.length;
    if (vencido) return err('CODIGO_EXPIRADO', 'Ese código ya venció. Pide uno nuevo.', { error: { intentos_restantes: quedan } });
    return err('CODIGO_INCORRECTO', quedan > 0 ? `El código no coincide. Te ${quedan === 1 ? "queda 1 intento" : `quedan ${quedan} intentos`}.` : 'El código no coincide. Pide un código nuevo en 10 minutos.', { error: { intentos_restantes: quedan } });
  }

  const kUso = clave('uso', email, motivo, vigente);
  if (usados.has(kUso)) return err('CODIGO_YA_USADO', 'Ese código ya se usó. Si necesitas verificar de nuevo, pide otro.');
  usados.set(kUso, (vigente + 2) * VENTANA * 1000);
  contadores.delete(kFallos);

  return {
    ok: true,
    verificado: true,
    motivo,
    destino_enmascarado: enmascarar(email),
    verificado_en: new Date(ahoraMs).toISOString(),
    mensaje: 'Listo, verificamos tu correo.'
  };
}

module.exports = { enviar, validar, codigoPara, MOTIVOS, _reset: () => { contadores.clear(); usados.clear(); } };
