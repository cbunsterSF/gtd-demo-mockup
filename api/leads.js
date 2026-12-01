/*
 * POST /api/leads { rut, nombre, telefono, email, consulta_id, estado, plan }
 * Valida los datos y devuelve un número de solicitud. El mockup no guarda nada.
 */
const F = require('../lib/feasibility');
const { route } = require('../lib/http');

module.exports = route(['POST'], (d) => F.lead(d));
