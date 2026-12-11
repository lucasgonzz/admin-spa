/*
  Prueba de la misión nombres-agente-personal-whatsapp (11/12/2026): lo que se ve en el seguimiento de la prueba
  gratuita nombra «agente personal» y no «asistente personal». Los identificadores (por ejemplo la plantilla
  `cc_prueba_primer_recorrido_asistente`) NO cambian: son claves que vienen de la API.

  Se corre con `node pruebas/nombres-agente-personal.cjs` (sin dependencias, lee el archivo real).
*/
const fs = require('fs')
const path = require('path')

const ruta = path.join(__dirname, '..', 'src', 'components', 'prueba', 'PruebaSeguimiento.vue')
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

cierto('la bienvenida del agente personal tiene su etiqueta nueva', fuente.indexOf("'Bienvenida del agente personal'") !== -1)
cierto('ya no queda «asistente personal» visible en el seguimiento', !/asistente personal/i.test(fuente))
cierto('la clave de la plantilla no se renombró', fuente.indexOf('cc_prueba_primer_recorrido_asistente') !== -1)

if (fallos > 0) {
  console.log('\n' + fallos + ' falla(s)')
  process.exit(1)
}
console.log('\ntodo ok')
