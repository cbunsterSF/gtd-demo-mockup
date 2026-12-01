/* POST /api/soporte/fallas/aviso  { "bpi", "sesion", "falla_id", "canal": "whatsapp|sms|correo" } */
const S = require('../../../lib/soporte');
const { route } = require('../../../lib/http');
module.exports = route(['POST'], (d) => S.avisoFalla(d));
