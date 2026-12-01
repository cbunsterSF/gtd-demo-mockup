/*
 * Gtd · Núcleo de factibilidad de fibra (mockup para demo)
 * ---------------------------------------------------------
 * Datos y reglas simuladas. No consulta sistemas reales de Gtd.
 * Lo usan las funciones de /api (Node) y la página factibilidad.html (navegador),
 * así la web y el agente de Fin reciben exactamente la misma respuesta.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GtdFeasibility = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const REGION = 'Metropolitana de Santiago';

  const PLANS = {
    f600: { id: 'fibra-600', nombre: 'Fibra 600', velocidad_mbps: 600, precio_mensual_clp: 15990, detalle: 'Primera boleta gratis' },
    f800: { id: 'fibra-800', nombre: 'Fibra 800', velocidad_mbps: 800, precio_mensual_clp: 19990, detalle: 'Router Wi-Fi 6 incluido' },
    f2000: { id: 'fibra-pro-2000', nombre: 'Fibra Pro 2000', velocidad_mbps: 2000, precio_mensual_clp: 29990, detalle: 'Router Wi-Fi 7 incluido' }
  };

  /* cobertura: total = toda la comuna · parcial = depende de la cuadra · sin = sin red de fibra */
  const COMUNAS = [
    { nombre: 'Santiago', cobertura: 'total', max: 2000, calles: ['Moneda', 'Agustinas', 'Huérfanos', "Av. Libertador Bernardo O'Higgins", 'San Antonio', 'Bandera', 'Santa Rosa'] },
    { nombre: 'Providencia', cobertura: 'total', max: 2000, calles: ['Av. Providencia', 'Av. Nueva Providencia', 'Los Leones', 'Pedro de Valdivia', 'Manuel Montt', 'Av. Italia'] },
    { nombre: 'Las Condes', cobertura: 'total', max: 2000, calles: ['Av. Apoquindo', 'Av. Presidente Kennedy', 'Los Militares', 'Av. Las Condes', 'Isidora Goyenechea', 'El Bosque Norte'] },
    { nombre: 'Ñuñoa', cobertura: 'total', max: 2000, calles: ['Av. Irarrázaval', 'Av. Grecia', 'José Pedro Alessandri', 'Simón Bolívar', 'Dublé Almeyda'] },
    { nombre: 'Vitacura', cobertura: 'total', max: 2000, calles: ['Av. Vitacura', 'Alonso de Córdova', 'Nueva Costanera', 'Av. Bicentenario'] },
    { nombre: 'La Reina', cobertura: 'total', max: 800, calles: ['Av. Larraín', 'Av. Ossa', 'Príncipe de Gales', 'Av. Echeñique'] },
    { nombre: 'Macul', cobertura: 'total', max: 800, calles: ['Av. Macul', 'Av. Quilín', 'Av. Departamental'] },
    { nombre: 'San Miguel', cobertura: 'total', max: 800, calles: ['Gran Avenida José Miguel Carrera', 'Av. Departamental', 'Llano Subercaseaux'] },
    { nombre: 'Estación Central', cobertura: 'total', max: 800, calles: ["Av. Libertador Bernardo O'Higgins", 'Av. Ecuador', 'Av. Las Rejas'] },
    { nombre: 'Independencia', cobertura: 'total', max: 800, calles: ['Av. Independencia', 'Av. Fermín Vivaceta'] },
    { nombre: 'Recoleta', cobertura: 'total', max: 800, calles: ['Av. Recoleta', 'Av. Perú', 'Av. El Salto'] },
    { nombre: 'San Joaquín', cobertura: 'total', max: 800, calles: ['Av. Vicuña Mackenna', 'Av. Carlos Valdovinos'] },
    { nombre: 'La Florida', cobertura: 'parcial', max: 800, calles: ['Av. Vicuña Mackenna', 'Av. La Florida', 'Walker Martínez', 'Av. Américo Vespucio'] },
    { nombre: 'Maipú', cobertura: 'parcial', max: 800, calles: ['Av. Pajaritos', 'Av. 5 de Abril', 'Av. Primera Transversal'] },
    { nombre: 'Peñalolén', cobertura: 'parcial', max: 800, calles: ['Av. Grecia', 'Av. José Arrieta', 'Av. Tobalaba'] },
    { nombre: 'Lo Barnechea', cobertura: 'parcial', max: 2000, calles: ['Av. La Dehesa', 'Av. Raúl Labbé', 'Av. Lo Barnechea'] },
    { nombre: 'Huechuraba', cobertura: 'parcial', max: 800, calles: ['Av. Recoleta', 'Av. Pedro Fontova', 'Av. El Salto'] },
    { nombre: 'Quilicura', cobertura: 'parcial', max: 800, calles: ['Av. Manuel Antonio Matta', 'Av. Lo Marcoleta'] },
    { nombre: 'Pudahuel', cobertura: 'parcial', max: 600, calles: ['Av. San Pablo', 'Av. Teniente Cruz'] },
    { nombre: 'Cerrillos', cobertura: 'parcial', max: 600, calles: ['Av. Pedro Aguirre Cerda', 'Av. Lo Errázuriz'] },
    { nombre: 'Puente Alto', cobertura: 'sin', max: 0, calles: ['Av. Concha y Toro', 'Av. Gabriela', 'Av. Eyzaguirre'] },
    { nombre: 'San Bernardo', cobertura: 'sin', max: 0, calles: ['Av. Eyzaguirre', 'Av. Portales'] },
    { nombre: 'La Pintana', cobertura: 'sin', max: 0, calles: ['Av. Santa Rosa', 'Av. Observatorio'] },
    { nombre: 'Colina', cobertura: 'sin', max: 0, calles: ['Av. General San Martín', 'Av. Chicureo'] }
  ];

  /* Direcciones fijas para el guion de la demo */
  const DEMO = [
    { comuna: 'Providencia', calle: 'Av. Providencia', numero: 1208, estado: 'con_cobertura', max: 2000, nota: 'Casa o edificio con red Gtd' },
    { comuna: 'Las Condes', calle: 'Av. Apoquindo', numero: 4500, depto: '802', estado: 'con_cobertura', max: 2000, nota: 'Edificio con red Gtd' },
    { comuna: 'Ñuñoa', calle: 'Av. Irarrázaval', numero: 3400, depto: '1204', estado: 'en_evaluacion', max: 2000, nota: 'Edificio sin red interior de fibra' },
    { comuna: 'Maipú', calle: 'Av. Pajaritos', numero: 2300, estado: 'sin_cobertura', motivo: 'sector', nota: 'Comuna con cobertura parcial' },
    { comuna: 'Puente Alto', calle: 'Av. Concha y Toro', numero: 2500, estado: 'sin_cobertura', motivo: 'comuna', nota: 'Comuna sin red de fibra' }
  ];

  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/\b(avenida|av|avda|pasaje|psje|calle)\b\.?/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

  const findComuna = c => COMUNAS.find(x => norm(x.nombre) === norm(c));
  const hash = s => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const plansUpTo = max => Object.values(PLANS).filter(p => p.velocidad_mbps <= max);
  const clp = n => '$' + n.toLocaleString('es-CL').replace(/,/g, '.');
  const pad = n => String(n).padStart(2, '0');

  function addBusinessDays(from, days) {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    while (days > 0) { d.setDate(d.getDate() + 1); const w = d.getDay(); if (w !== 0 && w !== 6) days--; }
    return d;
  }
  function fecha(d) {
    const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    let texto = iso;
    try { texto = d.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', ''); } catch (e) { /* sin ICU */ }
    return { iso, texto };
  }
  function id(prefix) { return prefix + '-' + Math.random().toString(36).slice(2, 8).toUpperCase(); }

  function comunas() {
    return { region: REGION, comunas: COMUNAS.map(c => ({ nombre: c.nombre, cobertura: c.cobertura })) };
  }

  function calles(comuna, q) {
    const c = findComuna(comuna);
    if (!c) return { comuna: comuna || null, calles: [] };
    const nq = norm(q);
    return { comuna: c.nombre, calles: c.calles.filter(x => !nq || norm(x).includes(nq)) };
  }

  /* Separa "Av. Providencia 1208 depto 45" en calle, número y depto */
  function parseDireccion(texto) {
    let t = String(texto || '').replace(/[¿?¡!]/g, ' ')
      .replace(/^\s*(?:hola[\s,.]*)?(?:(?:tienen|hay|tengo|existe)\s+(?:fibra|cobertura|factibilidad)(?:\s+[oó]ptica)?\s+(?:en|para)\s+)?(?:la\s+direcci[oó]n\s+)?/i, '').trim(), depto = '';
    const dm = t.match(/[\s,]+(?:depto|dpto|departamento|dep|oficina|of|block|torre)\.?\s*([\w-]+)/i);
    if (dm) { depto = dm[1]; t = (t.slice(0, dm.index) + ' ' + t.slice(dm.index + dm[0].length)).trim(); }
    const m = t.match(/^(.*?\D)[\s,#]*(?:n[°º.]?\s*)?(\d{1,6})(?:[\s,]+([a-z]{1,2}|casa))?[\s,.]*$/i);
    if (!m) return { calle: t, numero: null, depto };
    return { calle: m[1].replace(/[\s,#]+$/, '').replace(/\s+n[°º.]?$/i, ''), numero: +m[2], depto };
  }

  function validar(d) {
    const faltan = [];
    const c = findComuna(d.comuna);
    if (!d.comuna) faltan.push('comuna');
    if (!String(d.calle || '').trim()) faltan.push('calle');
    const numero = parseInt(String(d.numero || '').replace(/\D/g, ''), 10);
    if (!numero || numero <= 0) faltan.push('numero');
    if (faltan.length) return { error: { codigo: 'DATOS_INCOMPLETOS', campos: faltan, mensaje: 'Para revisar la factibilidad necesito la comuna, la calle y el número de la dirección.' } };
    if (!c) return { error: { codigo: 'COMUNA_NO_RECONOCIDA', campos: ['comuna'], mensaje: `No reconozco la comuna "${d.comuna}". Por ahora esta consulta cubre comunas de la Región Metropolitana.` } };
    return { c, numero };
  }

  /*
   * check({ comuna, calle, numero, depto }) → resultado de factibilidad
   * estado: con_cobertura | en_evaluacion | sin_cobertura
   */
  function check(d, now) {
    d = d || {};
    const v = validar(d);
    if (v.error) return { ok: false, error: v.error };
    const { c, numero } = v;
    const calle = c.calles.find(x => norm(x) === norm(d.calle)) || String(d.calle).trim();
    const depto = String(d.depto || '').trim();
    const demo = DEMO.find(x => norm(x.comuna) === norm(c.nombre) && norm(x.calle) === norm(calle) && x.numero === numero);

    let estado, max = c.max, motivo = null;
    if (demo) { estado = demo.estado; max = demo.max || 0; motivo = demo.motivo || null; }
    else if (c.cobertura === 'total') estado = 'con_cobertura';
    else if (c.cobertura === 'sin') { estado = 'sin_cobertura'; motivo = 'comuna'; }
    else { const ok = hash(norm(calle) + '|' + Math.floor(numero / 100)) % 10 < 6; estado = ok ? 'con_cobertura' : 'sin_cobertura'; if (!ok) motivo = 'sector'; }

    const texto = `${calle} ${numero}${depto ? ', depto ' + depto : ''}, ${c.nombre}`;
    const base = new Date(now || Date.now());
    const res = {
      ok: true,
      consulta_id: id('FAC'),
      estado,
      factible: estado === 'con_cobertura' ? true : estado === 'sin_cobertura' ? false : null,
      direccion: { region: REGION, comuna: c.nombre, calle, numero, depto: depto || null, texto },
      tecnologia: null,
      velocidad_maxima_mbps: 0,
      planes: [],
      instalacion: null,
      siguiente_paso: null,
      mensaje: ''
    };

    if (estado === 'con_cobertura') {
      const planes = plansUpTo(max);
      const inst = fecha(addBusinessDays(base, 3));
      Object.assign(res, {
        tecnologia: 'Fibra óptica FTTH',
        velocidad_maxima_mbps: max,
        planes,
        instalacion: { costo_clp: 0, primera_fecha: inst.iso, primera_fecha_texto: inst.texto },
        siguiente_paso: 'contratar',
        mensaje: `¡Buenas noticias! ${texto} tiene factibilidad de fibra óptica Gtd, hasta ${max} Mbps. Puedes contratar ${planes.map(p => `${p.nombre} (${clp(p.precio_mensual_clp)}/mes)`).join(', ')}. La instalación no tiene costo y la primera fecha disponible es el ${inst.texto}.`
      });
    } else if (estado === 'en_evaluacion') {
      const vis = fecha(addBusinessDays(base, 2));
      Object.assign(res, {
        tecnologia: 'Fibra óptica FTTH',
        velocidad_maxima_mbps: max,
        planes: plansUpTo(max),
        instalacion: { costo_clp: 0, visita_tecnica: true, primera_fecha: vis.iso, primera_fecha_texto: vis.texto },
        siguiente_paso: 'visita_tecnica',
        mensaje: `Hay fibra Gtd en la calle de ${texto}, pero tu edificio todavía no tiene red interior de fibra. Necesitamos una visita técnica sin costo para confirmar la instalación. La primera fecha disponible es el ${vis.texto}.`
      });
    } else {
      Object.assign(res, {
        siguiente_paso: 'aviso_cobertura',
        motivo,
        mensaje: motivo === 'comuna'
          ? `Por ahora no tenemos fibra óptica Gtd en ${c.nombre}, así que ${texto} no tiene factibilidad. Puedo dejar tus datos para avisarte cuando lleguemos.`
          : `${c.nombre} tiene fibra Gtd en algunos sectores, pero ${texto} todavía no tiene factibilidad. Puedo dejar tus datos para avisarte cuando llegue la red a tu cuadra.`
      });
    }
    return res;
  }

  /* RUT chileno (módulo 11) */
  const cleanRut = r => String(r || '').replace(/[^0-9kK]/g, '').toUpperCase();
  function validRut(r) {
    r = cleanRut(r); if (r.length < 8) return false;
    const b = r.slice(0, -1), dv = r.slice(-1); let s = 0, m = 2;
    for (let i = b.length - 1; i >= 0; i--) { s += +b[i] * m; m = m === 7 ? 2 : m + 1; }
    const res = 11 - (s % 11); return dv === (res === 11 ? '0' : res === 10 ? 'K' : String(res));
  }

  /*
   * lead({ rut, nombre, telefono, email, consulta_id, estado, plan }) → número de solicitud
   * El mockup NO guarda los datos: solo valida y devuelve un número.
   */
  function lead(d) {
    d = d || {};
    const campos = [];
    if (!validRut(d.rut)) campos.push('rut');
    if (!String(d.nombre || '').trim()) campos.push('nombre');
    if (String(d.telefono || '').replace(/\D/g, '').length < 9) campos.push('telefono');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(d.email || '').trim())) campos.push('email');
    if (campos.length) return { ok: false, error: { codigo: 'DATOS_INVALIDOS', campos, mensaje: 'Revisa los datos marcados antes de enviar la solicitud.' } };
    const tipo = d.estado === 'con_cobertura' ? 'contratacion' : d.estado === 'en_evaluacion' ? 'visita_tecnica' : 'aviso_cobertura';
    const nombre = String(d.nombre).trim().split(/\s+/)[0];
    const mensajes = {
      contratacion: `Listo, ${nombre}. Recibimos tu solicitud de ${d.plan || 'Internet Fibra'}. Un ejecutivo te contactará en menos de 24 horas para confirmar la instalación.`,
      visita_tecnica: `Listo, ${nombre}. Agendamos la solicitud de visita técnica. Te contactaremos para confirmar el día y la hora.`,
      aviso_cobertura: `Listo, ${nombre}. Te avisaremos apenas tengamos fibra Gtd en tu dirección.`
    };
    return { ok: true, solicitud_id: id('GTD'), tipo, consulta_id: d.consulta_id || null, guardado: false, mensaje: mensajes[tipo] };
  }

  return { REGION, PLANS, DEMO, comunas, calles, check, lead, parseDireccion, validRut, findComuna, norm, clp };
});
