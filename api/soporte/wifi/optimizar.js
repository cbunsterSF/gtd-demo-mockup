/* POST /api/soporte/wifi/optimizar  { "bpi", "sesion" } → cambia canales y activa band steering */
const S = require('../../../lib/soporte');
const { route } = require('../../../lib/http');
module.exports = route(['POST'], (d) => S.optimizarWifi(d));
