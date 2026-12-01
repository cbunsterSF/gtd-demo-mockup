/* POST /api/soporte/tickets  { "bpi", "sesion", "sintoma", "hallazgo", "bloque_visita"?, "descripcion"? } */
const S = require('../../lib/soporte');
const { route } = require('../../lib/http');
module.exports = route(['POST'], (d) => S.crearTicket(d));
