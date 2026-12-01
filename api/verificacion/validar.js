/*
 * POST /api/verificacion/validar  { "email": "ana@example.com", "codigo": "123456", "motivo": "recuperar_clave" }
 *
 * Responde verificado: true si el código coincide y sigue vigente.
 * Usa el mismo motivo con que se pidió el código.
 */
const V = require('../../lib/verification');
const { route } = require('../../lib/http');

module.exports = route(['POST'], (d, req) => V.validar(d, req));
