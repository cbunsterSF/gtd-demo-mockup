/* GET /api/calles?comuna=Providencia&q=prov → sugerencias de calles para autocompletar */
const F = require('../lib/feasibility');
const { route } = require('../lib/http');

module.exports = route(['GET'], ({ comuna, q }) => ({ ok: true, ...F.calles(comuna, q) }));
