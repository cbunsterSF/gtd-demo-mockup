/*
 * Genera la API de soporte en archivos JSON fijos (fin-api/soporte/...) para servirla
 * desde GitHub Pages, sin servidor. Fin la llama con GET y pone el bpi, el RUT o el
 * bloque de visita en la ruta.
 *
 *   node scripts/build-fin-api.js
 *
 * Usa la misma lógica de lib/soporte.js. Diferencias con la API con servidor:
 *   - No hay sesión: los datos son ficticios y las URLs son públicas.
 *   - Las acciones (reiniciar, optimizar, reclamo, aviso) devuelven siempre la misma respuesta.
 *   - La falla masiva se informa en horas relativas ("en unas 2 a 3 horas"), porque el
 *     archivo se genera una vez al día. Las visitas y los reclamos usan las fechas del día.
 * Una combinación que no existe (RUT con otro número, bpi desconocido) responde 404.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const S = require('../lib/soporte');

const OUT = path.join(__dirname, '..', 'fin-api', 'soporte');
const ahora = Date.now();

fs.rmSync(OUT, { recursive: true, force: true });
let archivos = 0;
function escribir(rel, data) {
  const f = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const d = JSON.parse(JSON.stringify(data));
  delete d._status; delete d.sesion; delete d.sesion_expira_en_minutos;
  fs.writeFileSync(f, JSON.stringify(relativo(d), null, 2) + '\n');
  archivos++;
}

/* Horas de la falla → texto relativo que vale todo el día */
function relativo(d) {
  if (d.falla) {
    for (const k of ['inicio', 'inicio_hora', 'solucion_estimada', 'solucion_estimada_hora']) delete d.falla[k];
    d.falla.solucion_estimada = 'en unas 2 a 3 horas';
  }
  if (d.solucion_estimada_hora) { delete d.solucion_estimada_hora; d.solucion_estimada = 'en unas 2 a 3 horas'; }
  if (typeof d.mensaje === 'string') {
    d.mensaje = d.mensaje
      .replace(/ desde las \d{2}:\d{2}/, '')
      .replace(/cerca de las \d{2}:\d{2}/g, 'en unas 2 a 3 horas')
      .replace(/Si a las \d{2}:\d{2} sigues/, 'Si en 3 horas sigues');
    if (/\b\d{2}:\d{2}\b/.test(d.mensaje) && !/visita|horarios/.test(d.mensaje)) throw new Error('Quedó una hora fija: ' + d.mensaje);
  }
  return d;
}

/* Variantes de RUT que Fin puede mandar: 12.345.678-5, 12345678-5, 123456785 (y k minúscula).
   En macOS el disco no distingue K de k, así que las variantes con k solo quedan bien
   al generar en Linux (la GitHub Action). */
function variantesRut(limpio) {
  const cuerpo = limpio.slice(0, -1), dv = limpio.slice(-1);
  const puntos = cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const v = [`${puntos}-${dv}`, `${cuerpo}-${dv}`, `${cuerpo}${dv}`];
  return [...new Set(dv === 'K' ? v.concat(v.map((x) => x.slice(0, -1) + 'k')) : v)];
}

for (const [rut, cliente] of Object.entries(S._CLIENTES)) {
  const sesion = S._sesionPara(rut, ahora);
  for (const numero of new Set(cliente.servicios.map((s) => s.numero))) {
    const r = S.identificar({ rut, numero_direccion: numero }, ahora);
    for (const v of variantesRut(rut)) escribir(`cliente/${v}/${numero}.json`, r);
  }
  for (const s of cliente.servicios) {
    const base = { bpi: s.bpi, sesion };
    escribir(`fallas/${s.bpi}.json`, S.fallas({ bpi: s.bpi }, ahora));
    escribir(`diagnostico/${s.bpi}.json`, S.diagnosticar(base, ahora));
    const rb = S.reiniciar({ ...base, equipo: 'router' }, ahora);
    escribir(`reiniciar/${s.bpi}.json`, rb);
    if (rb.ok) escribir(`diagnostico/${s.bpi}-tras-reinicio.json`, S.diagnosticar({ ...base, reinicio_id: rb.reinicio_id }, ahora));
    escribir(`wifi/optimizar/${s.bpi}.json`, S.optimizarWifi(base, ahora));
    const vis = S.visitas({ bpi: s.bpi }, ahora);
    escribir(`visitas/${s.bpi}.json`, vis);
    if (s.escenario === 'suspendido') continue; /* primero debe pagar: sin reclamos */
    if (s.escenario === 'falla_masiva') {
      for (const canal of ['whatsapp', 'sms', 'correo']) escribir(`fallas/aviso/${s.bpi}/${canal}.json`, S.avisoFalla({ ...base, canal }, ahora));
      escribir(`tickets/${s.bpi}/remoto.json`, S.crearTicket({ ...base, sintoma: 'sin_servicio' }, ahora));
      continue;
    }
    const hallazgo = S.diagnosticar(base, ahora).hallazgo;
    const sintoma = { VELOCIDAD_BAJA_RED: 'lento', WIFI_CONGESTIONADO: 'wifi_debil' }[hallazgo] || 'sin_servicio';
    if (hallazgo !== 'SIN_SENAL_OPTICA') escribir(`tickets/${s.bpi}/remoto.json`, S.crearTicket({ ...base, sintoma, hallazgo }, ahora));
    for (const b of vis.bloques) escribir(`tickets/${s.bpi}/${b.bloque_id}.json`, S.crearTicket({ ...base, sintoma, hallazgo, bloque_visita: b.bloque_id }, ahora));
  }
}

escribir('index.json', {
  ok: true,
  descripcion: 'API de soporte técnico Gtd (mockup) en archivos JSON. Datos ficticios. Ver fin/sin-internet.md.',
  generado: new Date(ahora).toISOString(),
  rutas: [
    'cliente/{rut}/{numero_direccion}.json',
    'fallas/{bpi}.json',
    'fallas/aviso/{bpi}/{canal}.json',
    'diagnostico/{bpi}.json',
    'reiniciar/{bpi}.json',
    'diagnostico/{bpi}-tras-reinicio.json',
    'wifi/optimizar/{bpi}.json',
    'visitas/{bpi}.json',
    'tickets/{bpi}/{remoto|bloque_id}.json'
  ]
});
console.log(`fin-api/soporte: ${archivos} archivos`);
