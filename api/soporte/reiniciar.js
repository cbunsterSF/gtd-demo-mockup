/* POST /api/soporte/reiniciar  { "bpi", "sesion", "equipo": "router|ont|ambos" } */
const S = require('../../lib/soporte');
const { route } = require('../../lib/http');
module.exports = route(['POST'], (d) => S.reiniciar(d));
