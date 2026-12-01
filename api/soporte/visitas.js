/* GET /api/soporte/visitas?comuna=Las%20Condes  o  ?bpi=BPI-4047719 → bloques para visita técnica */
const S = require('../../lib/soporte');
const { route } = require('../../lib/http');
module.exports = route(['GET', 'POST'], (d) => S.visitas(d));
