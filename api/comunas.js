/* GET /api/comunas → comunas de la Región Metropolitana y su nivel de cobertura */
const F = require('../lib/feasibility');
const { route } = require('../lib/http');

module.exports = route(['GET'], () => ({ ok: true, ...F.comunas() }));
