/*
 * GET  /api/factibilidad?comuna=Providencia&calle=Av.%20Providencia&numero=1208&depto=
 * POST /api/factibilidad  { "comuna": "...", "calle": "...", "numero": 1208, "depto": "" }
 *
 * También acepta "direccion" en texto libre ("Av. Providencia 1208 depto 45")
 * cuando el agente no separa calle y número.
 */
const F = require('../lib/feasibility');
const { route } = require('../lib/http');

module.exports = route(['GET', 'POST'], (d) => {
  if (d.direccion && (!d.calle || !d.numero)) {
    const p = F.parseDireccion(d.direccion);
    d = { ...d, calle: d.calle || p.calle, numero: d.numero || p.numero, depto: d.depto || p.depto };
  }
  return F.check(d);
});
