/*
 * Soporte técnico "Sin internet o internet lento" (mockup).
 *
 * Simula los sistemas que Fin necesita para resolver el caso:
 *   identificar   → valida RUT + número de la dirección y entrega los servicios y un token de sesión
 *   fallas        → fallas masivas activas por comuna o por servicio
 *   diagnosticar  → estado de la ONT, el router, el Wi-Fi y la velocidad medida en el puerto
 *   reiniciar     → reinicio remoto del router o la ONT
 *   optimizarWifi → cambia canales y activa band steering
 *   visitas       → bloques disponibles para visita técnica
 *   crearTicket   → reclamo técnico, con o sin visita
 *   avisoFalla    → avisa al cliente cuando se resuelva la falla masiva
 *
 * Los clientes y escenarios son ficticios. No guarda nada y no escribe datos personales en logs.
 * El token de sesión es un HMAC del RUT por ventana de una hora (vale entre 1 y 2 horas).
 */
'use strict';
const crypto = require('crypto');
const { validRut } = require('./feasibility');

const DEMO_SECRET = 'clave-de-demo-define-SOPORTE_SECRET';
const TZ = 'America/Santiago';
const PAGO_URL = 'https://pagos.gtd.cl';

/* ───────── Clientes ficticios de la demo (uno por escenario) ───────── */
const CLIENTES = {
  '123456785': { nombre: 'Ana', servicios: [
    { bpi: 'BPI-4021187', plan: 'Fibra 800', velocidad_mbps: 800, calle: 'Av. Providencia', numero: '1208', depto: '501', comuna: 'Providencia', escenario: 'reinicio' }
  ] },
  '156782343': { nombre: 'Carlos', servicios: [
    { bpi: 'BPI-4033502', plan: 'Fibra 600', velocidad_mbps: 600, calle: 'Av. Grecia', numero: '1850', depto: '', comuna: 'Ñuñoa', escenario: 'falla_masiva' }
  ] },
  '182345679': { nombre: 'Javiera', servicios: [
    { bpi: 'BPI-4047719', plan: 'Fibra Pro 2000', velocidad_mbps: 2000, calle: 'Av. Apoquindo', numero: '4500', depto: '802', comuna: 'Las Condes', escenario: 'visita' }
  ] },
  '16543210K': { nombre: 'Pedro', servicios: [
    { bpi: 'BPI-4052266', plan: 'Fibra 800', velocidad_mbps: 800, calle: 'Av. Vitacura', numero: '3520', depto: '61', comuna: 'Vitacura', escenario: 'wifi' },
    { bpi: 'BPI-4058840', plan: 'Fibra 600', velocidad_mbps: 600, calle: 'Av. Larraín', numero: '6200', depto: '', comuna: 'La Reina', escenario: 'lento_red' }
  ] },
  '135792462': { nombre: 'Sofía', servicios: [
    { bpi: 'BPI-4061395', plan: 'Fibra 600', velocidad_mbps: 600, calle: 'Los Leones', numero: '1300', depto: '34', comuna: 'Providencia', escenario: 'suspendido', deuda_clp: 31980, dias_mora: 38 }
  ] }
};
/* Cliente de presentación: un solo RUT con los 6 servicios de demo, para mostrar
   cualquier escenario. Fin pregunta cuál dirección tiene el problema. */
const ORDEN_DEMO = ['falla_masiva', 'reinicio', 'visita', 'wifi', 'lento_red', 'suspendido'];
CLIENTES['111111111'] = { nombre: 'Christopher', servicios: Object.values(CLIENTES).flatMap((c) => c.servicios)
  .sort((a, b) => ORDEN_DEMO.indexOf(a.escenario) - ORDEN_DEMO.indexOf(b.escenario)) };

/* Falla masiva activa en la demo: corte de fibra troncal en Ñuñoa */
const FALLAS = [
  { id: 'FM-25118', comuna: 'Ñuñoa', sector: 'Av. Grecia entre Av. Pedro de Valdivia y Av. Ramón Cruz', tipo: 'Corte de fibra troncal', servicios: ['internet', 'tv', 'telefonia'], inicio_min: -95, solucion_min: 140 }
];

/* ───────── Utilidades ───────── */
const cleanRut = (r) => String(r || '').replace(/[^0-9kK]/g, '').toUpperCase();
const fmtRut = (r) => { const b = r.slice(0, -1); return b.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '-' + r.slice(-1); };
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const clp = (n) => '$' + Math.round(n).toLocaleString('es-CL');
const err = (codigo, mensaje, extra = {}, status) => ({ ok: false, error: { codigo, mensaje, ...extra }, ...(status ? { _status: status } : {}) });
const secret = () => process.env.SOPORTE_SECRET || process.env.VERIFICACION_SECRET || DEMO_SECRET;
const hora = (ms) => new Intl.DateTimeFormat('es-CL', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ms));
const redondear5 = (ms) => Math.round(ms / 300000) * 300000;
function idPara(prefijo, ...partes) {
  const n = parseInt(crypto.createHash('sha256').update(partes.join('|')).digest('hex').slice(0, 8), 16) % 9000000 + 1000000;
  return `${prefijo}-${n}`;
}

function firmar(rut, ventana) { return crypto.createHmac('sha256', secret()).update(`s1|${rut}|${ventana}`).digest('base64url').slice(0, 24); }
function sesionPara(rut, ahoraMs) { return firmar(rut, Math.floor(ahoraMs / 3600000)); }
function sesionValida(rut, sesion, ahoraMs) {
  const s = String(sesion || ''); const v = Math.floor(ahoraMs / 3600000);
  const a = Buffer.from(s);
  return [v, v - 1].some((w) => { const b = Buffer.from(firmar(rut, w)); return a.length === b.length && crypto.timingSafeEqual(a, b); });
}

/* Un bpi puede tener más de un titular en la demo (el cliente de presentación los comparte) */
function titulares(bpi) {
  const b = String(bpi || '').trim().toUpperCase();
  return Object.entries(CLIENTES).flatMap(([rut, c]) => c.servicios.filter((x) => x.bpi === b).map((s) => ({ rut, cliente: c, servicio: s })));
}
function buscarServicio(bpi) { return titulares(bpi)[0] || null; }

/* Exige bpi + sesion válidos. Devuelve { rut, cliente, servicio } o un error */
function autorizar(d, ahoraMs) {
  if (!d.bpi || !d.sesion) return err('DATOS_INCOMPLETOS', 'Faltan el bpi del servicio o la sesión. Primero identifica al cliente.', { campos: ['bpi', 'sesion'].filter((k) => !d[k]) });
  const h = titulares(d.bpi).find((t) => sesionValida(t.rut, d.sesion, ahoraMs));
  if (!h) return err('SESION_INVALIDA', 'La sesión venció o no corresponde a ese servicio. Vuelve a identificar al cliente.', {}, 401);
  return h;
}

const lista = (xs) => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join('; ')} y ${xs[xs.length - 1]}`;
function direccion(s) { return `${s.calle} ${s.numero}${s.depto ? `, depto ${s.depto}` : ''}, ${s.comuna}`; }

function fallaPara(comuna, ahoraMs) {
  const f = FALLAS.find((x) => norm(x.comuna) === norm(comuna));
  if (!f) return null;
  const inicio = redondear5(ahoraMs + f.inicio_min * 60000), fin = redondear5(ahoraMs + f.solucion_min * 60000);
  return {
    id: f.id, comuna: f.comuna, sector: f.sector, tipo: f.tipo, servicios_afectados: f.servicios,
    inicio: new Date(inicio).toISOString(), inicio_hora: hora(inicio),
    solucion_estimada: new Date(fin).toISOString(), solucion_estimada_hora: hora(fin)
  };
}

/* ───────── 1. Identificar cliente ───────── */
function identificar(d, ahoraMs = Date.now()) {
  d = d || {};
  const rut = cleanRut(d.rut), numero = String(d.numero_direccion || '').replace(/\D/g, '');
  const campos = []; if (!rut) campos.push('rut'); if (!numero) campos.push('numero_direccion');
  if (campos.length) return err('DATOS_INCOMPLETOS', 'Necesito el RUT del titular y el número de la dirección donde está el servicio.', { campos });
  if (!validRut(rut)) return err('RUT_INVALIDO', 'Ese RUT no es válido. Revisa el dígito verificador.');
  const c = CLIENTES[rut];
  /* Mismo mensaje si el RUT no existe o la dirección no coincide: no revela si alguien es cliente */
  if (!c || !c.servicios.some((s) => s.numero === numero)) return err('DATOS_NO_COINCIDEN', 'No encontré un servicio con ese RUT y ese número de dirección. Revisa los datos o pide hablar con un ejecutivo.');
  const servicios = c.servicios.map((s) => ({
    bpi: s.bpi, tipo: 'Internet Fibra', plan: s.plan, velocidad_contratada_mbps: s.velocidad_mbps,
    direccion: direccion(s), comuna: s.comuna,
    estado_servicio: s.escenario === 'suspendido' ? 'suspendido_por_deuda' : 'activo',
    ...(s.escenario === 'suspendido' ? { deuda_clp: s.deuda_clp } : {})
  }));
  const varios = servicios.length > 1;
  return {
    ok: true, cliente_verificado: true, rut: fmtRut(rut), nombre: c.nombre,
    sesion: sesionPara(rut, ahoraMs), sesion_expira_en_minutos: 60,
    cantidad_servicios: servicios.length, servicios,
    mensaje: varios
      ? `Gracias, ${c.nombre}. Veo ${servicios.length} servicios a tu nombre: ${lista(servicios.map((s) => s.direccion))}. ¿Cuál tiene el problema?`
      : `Gracias, ${c.nombre}. Encontré tu servicio ${servicios[0].plan} en ${servicios[0].direccion}.`
  };
}

/* ───────── 2. Fallas masivas ───────── */
function fallas(d, ahoraMs = Date.now()) {
  d = d || {};
  let comuna = d.comuna;
  if (d.bpi) { const h = buscarServicio(d.bpi); if (!h) return err('SERVICIO_NO_ENCONTRADO', 'No encontré ese servicio.'); comuna = h.servicio.comuna; }
  if (!comuna) return err('DATOS_INCOMPLETOS', 'Indica la comuna o el bpi del servicio.', { campos: ['comuna'] });
  const f = fallaPara(comuna, ahoraMs);
  if (!f) return { ok: true, falla_masiva: false, comuna, mensaje: `No hay fallas masivas reportadas en ${comuna}. Revisemos tu servicio en particular.` };
  return {
    ok: true, falla_masiva: true, comuna: f.comuna, falla: f,
    mensaje: `Hay una falla masiva en ${f.comuna} (${f.sector}): ${f.tipo.toLowerCase()} desde las ${f.inicio_hora}. Nuestro equipo ya está trabajando y estimamos que el servicio vuelva cerca de las ${f.solucion_estimada_hora}. No necesitas reiniciar tus equipos ni pedir una visita.`
  };
}

/* ───────── 3. Diagnóstico ───────── */
function diagnosticar(d, ahoraMs = Date.now()) {
  d = d || {};
  const h = autorizar(d, ahoraMs); if (h.ok === false) return h;
  const s = h.servicio, v = s.velocidad_mbps;
  const reiniciado = /^RB-/.test(String(d.reinicio_id || '')) && String(d.reinicio_id).includes(s.bpi.slice(-4));
  const ok = (extra) => ({ ok: true, bpi: s.bpi, plan: s.plan, velocidad_contratada_mbps: v, diagnosticado_en: new Date(ahoraMs).toISOString(), ...extra });
  const wifiNormal = { banda_2_4ghz: { dispositivos: 4, canal: 6, ocupacion_canal_pct: 35 }, banda_5ghz: { dispositivos: 6, canal: 149, ocupacion_canal_pct: 15 }, band_steering: true };

  switch (s.escenario) {
    case 'suspendido':
      return ok({ hallazgo: 'SERVICIO_SUSPENDIDO', accion_sugerida: 'regularizar_pago', ont: { estado: 'en_linea', potencia_dbm: -19.4 }, router: { estado: 'en_linea', internet: 'bloqueado_por_deuda' },
        deuda_clp: s.deuda_clp, dias_mora: s.dias_mora, link_pago: PAGO_URL,
        mensaje: `Tus equipos funcionan bien, pero el servicio está suspendido por una deuda de ${clp(s.deuda_clp)}. Puedes pagar en ${PAGO_URL}. Cuando el pago se registre, el servicio vuelve solo en unos minutos.` });
    case 'falla_masiva': {
      const f = fallaPara(s.comuna, ahoraMs);
      return ok({ hallazgo: 'FALLA_MASIVA', accion_sugerida: 'informar_falla_masiva', falla_id: f.id, solucion_estimada_hora: f.solucion_estimada_hora,
        ont: { estado: 'sin_senal', luz_los: 'roja', potencia_dbm: null }, router: { estado: 'en_linea', internet: 'sin_conexion' },
        mensaje: `Tu equipo no recibe señal porque hay una falla masiva en tu sector. Estimamos que se resuelva cerca de las ${f.solucion_estimada_hora}.` });
    }
    case 'visita':
      return ok({ hallazgo: 'SIN_SENAL_OPTICA', accion_sugerida: 'visita_tecnica', reinicio_resuelve: false,
        ont: { estado: 'sin_senal', luz_los: 'roja', potencia_dbm: null, ultima_senal: new Date(ahoraMs - 5.5 * 3600000).toISOString() }, router: { estado: 'en_linea', internet: 'sin_conexion' },
        mensaje: reiniciado
          ? 'Reinicié el equipo, pero sigue sin recibir señal de fibra. Es un problema físico en la fibra o la roseta, así que necesitamos una visita técnica.'
          : 'Tu equipo no está recibiendo señal de fibra (luz LOS roja) y en tu sector no hay fallas. Suele ser un problema físico en el cable de fibra o la roseta. Reiniciar no lo resuelve: necesitamos una visita técnica.' });
    case 'reinicio':
      if (reiniciado) return ok({ hallazgo: 'SIN_PROBLEMAS', accion_sugerida: 'confirmar_con_cliente', ont: { estado: 'en_linea', potencia_dbm: -19.8 }, router: { estado: 'en_linea', internet: 'conectado', uptime_minutos: 3 }, wifi: wifiNormal,
        velocidad: { medida_en_puerto_mbps: Math.round(v * 0.97), porcentaje_del_plan: 97 },
        mensaje: `Tu router volvió a conectarse. Mido ${Math.round(v * 0.97)} Mbps en el equipo, el 97% de tu plan. ¿Puedes revisar si ya navegas bien?` });
      return ok({ hallazgo: 'ROUTER_SIN_RESPUESTA', accion_sugerida: 'reinicio_remoto', reinicio_resuelve: true,
        ont: { estado: 'en_linea', potencia_dbm: -19.8 }, router: { estado: 'sin_respuesta', internet: 'sin_conexion', uptime_dias: 47 },
        mensaje: 'La señal de fibra llega bien, pero tu router dejó de responder (lleva 47 días sin reiniciarse). Lo puedo reiniciar a distancia ahora; tarda unos 2 minutos.' });
    case 'wifi':
      return ok({ hallazgo: 'WIFI_CONGESTIONADO', accion_sugerida: 'optimizar_wifi',
        ont: { estado: 'en_linea', potencia_dbm: -18.9 }, router: { estado: 'en_linea', internet: 'conectado', modelo: 'Router Wi-Fi 6', uptime_dias: 12 },
        velocidad: { medida_en_puerto_mbps: Math.round(v * 0.98), porcentaje_del_plan: 98 },
        wifi: { banda_2_4ghz: { dispositivos: 17, canal: 6, ocupacion_canal_pct: 91, senal_mas_debil_dbm: -79 }, banda_5ghz: { dispositivos: 2, canal: 36, ocupacion_canal_pct: 22 }, band_steering: false, redes_vecinas_mismo_canal: 14 },
        mensaje: `La velocidad llega completa a tu router (${Math.round(v * 0.98)} Mbps), así que el problema está en el Wi-Fi: 17 dispositivos usan la banda de 2,4 GHz y ese canal está saturado por 14 redes vecinas. Puedo optimizar tu Wi-Fi a distancia ahora.` });
    case 'lento_red':
      return ok({ hallazgo: 'VELOCIDAD_BAJA_RED', accion_sugerida: 'ticket_remoto',
        ont: { estado: 'en_linea', potencia_dbm: -21.2 }, router: { estado: 'en_linea', internet: 'conectado', uptime_dias: 3 }, wifi: wifiNormal,
        velocidad: { medida_en_puerto_mbps: 190, porcentaje_del_plan: 32, perfil_aprovisionado_mbps: 200 },
        mensaje: `En el router mido 190 Mbps de los ${v} de tu plan. El Wi-Fi está bien: el problema es que tu servicio quedó configurado con un perfil de 200 Mbps. Lo puede corregir nuestro equipo de red a distancia, sin visita.` });
    default:
      return ok({ hallazgo: 'SIN_PROBLEMAS', accion_sugerida: 'confirmar_con_cliente', mensaje: 'No veo problemas en tu servicio.' });
  }
}

/* ───────── 4. Reinicio remoto ───────── */
function reiniciar(d, ahoraMs = Date.now()) {
  d = d || {};
  const h = autorizar(d, ahoraMs); if (h.ok === false) return h;
  const s = h.servicio, equipo = String(d.equipo || 'router').toLowerCase();
  if (!['router', 'ont', 'ambos'].includes(equipo)) return err('DATOS_INVALIDOS', 'equipo debe ser router, ont o ambos.', { campos: ['equipo'] });
  if (s.escenario === 'suspendido') return err('SERVICIO_SUSPENDIDO', 'El servicio está suspendido por deuda; reiniciar no lo resuelve. Primero hay que regularizar el pago.');
  if (s.escenario === 'falla_masiva') return err('FALLA_MASIVA_ACTIVA', 'Hay una falla masiva en el sector; reiniciar no ayuda. Informa la falla y el horario estimado.');
  const reinicio_id = `RB-${s.bpi.slice(-4)}-${Math.floor(ahoraMs / 1000).toString(36).toUpperCase()}`;
  return { ok: true, bpi: s.bpi, equipo, reinicio_id, tiempo_estimado_segundos: 120,
    mensaje: `Listo, envié el reinicio a tu ${equipo === 'ambos' ? 'router y a la ONT' : equipo === 'ont' ? 'ONT' : 'router'}. Las luces se apagan y vuelven en unos 2 minutos. Avísame cuando la luz de internet esté encendida y lo reviso.` };
}

/* ───────── 5. Optimizar Wi-Fi ───────── */
function optimizarWifi(d, ahoraMs = Date.now()) {
  d = d || {};
  const h = autorizar(d, ahoraMs); if (h.ok === false) return h;
  const s = h.servicio;
  if (s.escenario !== 'wifi') return { ok: true, bpi: s.bpi, cambios: [], mensaje: 'Tu Wi-Fi ya tiene la mejor configuración; no hice cambios.' };
  return { ok: true, bpi: s.bpi, reinicio_wifi_segundos: 30,
    cambios: [
      { ajuste: 'canal_2_4ghz', antes: 6, despues: 1 },
      { ajuste: 'canal_5ghz', antes: 36, despues: 149 },
      { ajuste: 'band_steering', antes: false, despues: true }
    ],
    recomendaciones: [
      'Conecta el televisor y el computador a la red de 5 GHz o por cable.',
      'Deja el router en un lugar alto y despejado, lejos de microondas y muebles metálicos.',
      'Si en algunas piezas la señal sigue débil, un sistema mesh (por ejemplo, router eero Wi-Fi 7) extiende la cobertura.'
    ],
    mensaje: 'Optimicé tu Wi-Fi: cambié a canales menos usados y activé la banda inteligente, que mueve los dispositivos compatibles a 5 GHz. La red se corta unos 30 segundos. Prueba de nuevo y cuéntame cómo va.' };
}

/* ───────── 6. Disponibilidad de visitas ───────── */
function partesFecha(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { iso: `${p.year}-${p.month}-${p.day}`, dow: p.weekday };
}
function bloques(comuna, ahoraMs) {
  const out = [];
  for (let i = 1; out.length < 6 && i < 10; i++) {
    const ms = ahoraMs + i * 86400000, { iso, dow } = partesFecha(ms);
    if (dow === 'Sun') continue;
    const texto = new Intl.DateTimeFormat('es-CL', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(ms));
    out.push({ bloque_id: `${iso}-AM`, fecha: iso, dia: texto, horario: '09:00 a 13:00' });
    if (dow !== 'Sat') out.push({ bloque_id: `${iso}-PM`, fecha: iso, dia: texto, horario: '14:00 a 18:00' });
  }
  return out.slice(0, 6);
}
function visitas(d, ahoraMs = Date.now()) {
  d = d || {};
  let comuna = d.comuna;
  if (d.bpi) { const h = buscarServicio(d.bpi); if (h) comuna = h.servicio.comuna; }
  if (!comuna) return err('DATOS_INCOMPLETOS', 'Indica la comuna o el bpi del servicio.', { campos: ['comuna'] });
  const b = bloques(comuna, ahoraMs);
  return { ok: true, comuna, bloques: b,
    mensaje: `Tengo estos horarios para la visita técnica: ${b.slice(0, 3).map((x) => `${x.dia} de ${x.horario}`).join('; ')}. ¿Cuál te acomoda?` };
}

/* ───────── 7. Ticket de reclamo técnico ───────── */
const SINTOMAS = ['sin_servicio', 'lento', 'intermitente', 'wifi_debil'];
function crearTicket(d, ahoraMs = Date.now()) {
  d = d || {};
  const h = autorizar(d, ahoraMs); if (h.ok === false) return h;
  const s = h.servicio, sintoma = String(d.sintoma || '').toLowerCase();
  if (!SINTOMAS.includes(sintoma)) return err('DATOS_INVALIDOS', `sintoma debe ser ${SINTOMAS.join(', ')}.`, { campos: ['sintoma'] });
  if (s.escenario === 'falla_masiva') return err('FALLA_MASIVA_ACTIVA', 'Este servicio está dentro de una falla masiva: no se abre un reclamo individual. Ofrece avisar cuando se resuelva.');
  const hallazgo = String(d.hallazgo || '').toUpperCase();
  const requiereVisita = hallazgo === 'SIN_SENAL_OPTICA' || !!d.bloque_visita;
  const ticket = idPara('TK', s.bpi, hallazgo, Math.floor(ahoraMs / 60000));
  if (requiereVisita) {
    if (!d.bloque_visita) return err('FALTA_BLOQUE_VISITA', 'Este caso necesita visita técnica. Consulta la disponibilidad y pide al cliente que elija un bloque.', { campos: ['bloque_visita'] });
    const b = bloques(s.comuna, ahoraMs).find((x) => x.bloque_id === String(d.bloque_visita).trim().toUpperCase());
    if (!b) return err('BLOQUE_NO_DISPONIBLE', 'Ese horario ya no está disponible. Consulta de nuevo la disponibilidad.', { campos: ['bloque_visita'] });
    return { ok: true, ticket, tipo: 'reclamo_tecnico', atencion: 'visita_tecnica', bpi: s.bpi, sintoma, hallazgo: hallazgo || null,
      visita: { visita_id: idPara('VT', ticket), fecha: b.fecha, dia: b.dia, horario: b.horario, direccion: direccion(s) },
      guardado: false,
      mensaje: `Listo. Abrí el reclamo técnico ${ticket} y agendé la visita para el ${b.dia} entre ${b.horario.replace(' a ', ' y ')} en ${direccion(s)}. El técnico llega identificado con credencial Gtd y te avisaremos por SMS cuando vaya en camino. Debe haber un adulto en el domicilio.` };
  }
  return { ok: true, ticket, tipo: 'reclamo_tecnico', atencion: 'remota', bpi: s.bpi, sintoma, hallazgo: hallazgo || null, sla_horas: 4, guardado: false,
    mensaje: `Listo. Abrí el reclamo técnico ${ticket}. Nuestro equipo de red lo corrige a distancia en un plazo de hasta 4 horas, sin visita. Te avisaremos cuando esté resuelto; si no mejora, te ofrecemos una visita.` };
}

/* ───────── 8. Aviso al resolverse la falla masiva ───────── */
const CANALES = ['whatsapp', 'sms', 'correo'];
function avisoFalla(d, ahoraMs = Date.now()) {
  d = d || {};
  const h = autorizar(d, ahoraMs); if (h.ok === false) return h;
  const canal = String(d.canal || 'whatsapp').toLowerCase();
  if (!CANALES.includes(canal)) return err('DATOS_INVALIDOS', `canal debe ser ${CANALES.join(', ')}.`, { campos: ['canal'] });
  const f = fallaPara(h.servicio.comuna, ahoraMs);
  if (!f || (d.falla_id && d.falla_id !== f.id)) return err('FALLA_NO_ENCONTRADA', 'No hay una falla masiva activa para ese servicio.');
  const nombre = { whatsapp: 'WhatsApp', sms: 'SMS', correo: 'correo' }[canal];
  return { ok: true, falla_id: f.id, bpi: h.servicio.bpi, canal, guardado: false,
    mensaje: `Listo, te aviso por ${nombre} apenas se resuelva la falla. Si a las ${f.solucion_estimada_hora} sigues sin servicio, escríbeme y lo reviso.` };
}

module.exports = { identificar, fallas, diagnosticar, reiniciar, optimizarWifi, visitas, crearTicket, avisoFalla, _CLIENTES: CLIENTES, _sesionPara: sesionPara };
