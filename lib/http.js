/* Utilidades HTTP compartidas por las funciones de /api y por server.js */
'use strict';

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function send(res, status, body) {
  cors(res);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function query(req) {
  return Object.fromEntries(new URL(req.url, 'http://localhost').searchParams);
}

async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (e) { return {}; } }
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > 32768) break; chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch (e) { return {}; }
}

/* Si defines API_TOKEN en el entorno, se exige "Authorization: Bearer <token>" */
function authorized(req) {
  const token = process.env.API_TOKEN;
  return !token || req.headers.authorization === `Bearer ${token}`;
}

/* Envuelve un handler: CORS, OPTIONS, métodos permitidos, token y errores */
function route(methods, fn) {
  return async (req, res) => {
    if (req.method === 'OPTIONS') { cors(res); res.statusCode = 204; return res.end(); }
    if (!methods.includes(req.method)) return send(res, 405, { ok: false, error: { codigo: 'METODO_NO_PERMITIDO', mensaje: `Usa ${methods.join(' o ')}.` } });
    if (!authorized(req)) return send(res, 401, { ok: false, error: { codigo: 'NO_AUTORIZADO', mensaje: 'Falta el token de acceso o no es válido.' } });
    try {
      const input = req.method === 'GET' ? query(req) : { ...query(req), ...(await body(req)) };
      const out = await fn(input, req);
      /* Un handler puede fijar el código HTTP con _status (p. ej. 429 o 503) */
      let status = out && out.ok === false ? 422 : 200;
      if (out && out._status) { status = out._status; delete out._status; }
      send(res, status, out);
    } catch (e) {
      send(res, 500, { ok: false, error: { codigo: 'ERROR_INTERNO', mensaje: 'No pudimos procesar la consulta. Intenta nuevamente.' } });
    }
  };
}

module.exports = { route, send };
