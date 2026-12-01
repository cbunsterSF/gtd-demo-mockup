/* GET /api/soporte/fallas?comuna=Ñuñoa  o  ?bpi=BPI-4033502 → falla masiva activa, si hay */
const S = require('../../../lib/soporte');
const { route } = require('../../../lib/http');
module.exports = route(['GET', 'POST'], (d) => S.fallas(d));
