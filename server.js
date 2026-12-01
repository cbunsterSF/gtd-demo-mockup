/*
 * Servidor local (o para Render / Railway): sirve las páginas y la API.
 *   node server.js            → http://localhost:3000
 *   PORT=8080 node server.js
 * Sin dependencias: solo Node 18 o superior.
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { send } = require('./lib/http');

const ROOT = __dirname;
const API = {
  '/api/comunas': require('./api/comunas'),
  '/api/calles': require('./api/calles'),
  '/api/factibilidad': require('./api/factibilidad'),
  '/api/leads': require('./api/leads'),
  '/api/verificacion/enviar': require('./api/verificacion/enviar'),
  '/api/verificacion/validar': require('./api/verificacion/validar'),
  '/api/soporte/cliente': require('./api/soporte/cliente'),
  '/api/soporte/fallas': require('./api/soporte/fallas/index'),
  '/api/soporte/fallas/aviso': require('./api/soporte/fallas/aviso'),
  '/api/soporte/diagnostico': require('./api/soporte/diagnostico'),
  '/api/soporte/reiniciar': require('./api/soporte/reiniciar'),
  '/api/soporte/wifi/optimizar': require('./api/soporte/wifi/optimizar'),
  '/api/soporte/visitas': require('./api/soporte/visitas'),
  '/api/soporte/tickets': require('./api/soporte/tickets')
};
const TYPES = { '.html': 'text/html; charset=utf-8', '.yaml': 'text/yaml; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.md': 'text/markdown; charset=utf-8' };
const PUBLIC = new Set(['/index.html', '/factibilidad.html', '/openapi.yaml', '/README.md']);

http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (API[pathname]) return API[pathname](req, res);
  if (pathname.startsWith('/api/')) return send(res, 404, { ok: false, error: { codigo: 'NO_ENCONTRADO', mensaje: 'Ruta de API desconocida.' } });
  const file = pathname === '/' ? '/index.html' : pathname;
  if (!PUBLIC.has(file)) { res.statusCode = 404; return res.end('No encontrado'); }
  fs.readFile(path.join(ROOT, file), (err, buf) => {
    if (err) { res.statusCode = 404; return res.end('No encontrado'); }
    res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
    res.end(buf);
  });
}).listen(process.env.PORT || 3000, () => console.log(`Gtd factibilidad (mockup) en http://localhost:${process.env.PORT || 3000}`));
