/*
  Prueba de la ronda 5 de la misión simulacion-embudo-perfiles: los textos y controles de Cuenta →
  «Mensajes automáticos de leads (WhatsApp)» no pueden contradecir el interruptor «Mensajes a leads sin
  aprobación». Con el interruptor prendido todo mensaje a un lead sale solo; la demora de auto-envío, la
  verificación automática y «Enviar solos los mensajes del motor» sólo rigen con el interruptor apagado.

  Se corre con `node pruebas/textos-mensajes-sin-aprobacion.cjs` (sin dependencias, lee el archivo real).
*/
const fs = require('fs')
const path = require('path')

const ruta = path.join(__dirname, '..', 'src', 'components', 'account', 'sections', 'LeadWhatsappOnboardingSection.vue')
const fuente = fs.readFileSync(ruta, 'utf8')
let fallos = 0

/** Afirma una condición y cuenta el resultado. */
function cierto(descripcion, condicion) {
  if (condicion) {
    console.log('ok     ' + descripcion)
  } else {
    fallos++
    console.log('FALLA  ' + descripcion)
  }
}

/** Devuelve el tag <input ...> con ese id. */
function input_con_id(id) {
  const m = fuente.match(new RegExp('<input[^>]*id="' + id + '"[^>]*>'))
  return m ? m[0] : ''
}

cierto('el párrafo de arriba dice que, con el interruptor prendido, todo mensaje a un lead sale solo',
  /Con «Mensajes a leads sin aprobación» prendido, todo mensaje a un lead sale solo/.test(fuente))
cierto('el párrafo de arriba aclara que la verificación sólo rige con el interruptor apagado',
  /sólo rigen con el interruptor apagado/i.test(fuente))
cierto('«Enviar solos los mensajes del motor» se deshabilita con el interruptor prendido',
  /form\.mensajes_sin_aprobacion/.test(input_con_id('lead_compromisos_envio_automatico')))
cierto('la ayuda del motor ya no afirma sin condición que «quedan como sugerencia»',
  !/>\s*Apagado, los mensajes de Martín quedan como sugerencia/.test(fuente))
cierto('la ayuda del motor explica que con el interruptor prendido salen solos',
  /Con el interruptor «Mensajes a leads sin aprobación» prendido, los mensajes del motor salen solos/.test(fuente))
cierto('la demora de auto-envío se deshabilita con el interruptor prendido',
  /form\.mensajes_sin_aprobacion/.test(input_con_id('lead_verificacion_agendamiento_auto_send_delay')))
cierto('«Activar sola la verificación» se deshabilita con el interruptor prendido',
  /form\.mensajes_sin_aprobacion/.test(input_con_id('lead_auto_activar_verificacion_al_solicitar_disponibilidad')))
cierto('hay un aviso visible cuando el interruptor está prendido (v-if sobre el interruptor)',
  /v-if="form\.mensajes_sin_aprobacion"/.test(fuente))

console.log(fallos === 0 ? '\nTODO OK' : '\n' + fallos + ' FALLA(S)')
process.exit(fallos === 0 ? 0 : 1)
