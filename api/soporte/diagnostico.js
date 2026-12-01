/* POST /api/soporte/diagnostico  { "bpi", "sesion", "reinicio_id"? } → estado de ONT, router, Wi-Fi y velocidad */
const S = require('../../lib/soporte');
const { route } = require('../../lib/http');
module.exports = route(['POST'], (d) => S.diagnosticar(d));
