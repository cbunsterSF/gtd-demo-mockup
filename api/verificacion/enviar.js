/*
 * POST /api/verificacion/enviar  { "email": "ana@example.com", "motivo": "recuperar_clave", "nombre": "Ana" }
 *
 * Envía un código de 6 dígitos al correo. motivo: verificar_correo (por defecto),
 * recuperar_clave o contratacion. Con EMAIL_PROVIDER=simulado (por defecto) no se
 * envía nada y la respuesta trae codigo_demo.
 */
const V = require('../../lib/verification');
const { route } = require('../../lib/http');

module.exports = route(['POST'], (d, req) => V.enviar(d, req));
