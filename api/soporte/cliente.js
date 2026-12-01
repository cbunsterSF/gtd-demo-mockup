/* POST /api/soporte/cliente  { "rut": "12.345.678-5", "numero_direccion": "1208" } → servicios del cliente y token de sesión */
const S = require('../../lib/soporte');
const { route } = require('../../lib/http');
module.exports = route(['POST'], (d) => S.identificar(d));
