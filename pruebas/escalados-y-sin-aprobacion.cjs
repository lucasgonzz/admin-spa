/*
  Prueba de aceptación CA19 de la misión simulacion-embudo-perfiles (unidades S1 y S2 de admin-spa).

  Se corre con `node pruebas/escalados-y-sin-aprobacion.cjs`. Sin dependencias (misma convención que
  pruebas/precios-vigentes.cjs): la lógica pura se extrae del ARCHIVO REAL, no de una copia.

  Qué fija:
    1. `ordenar_chats` (src/store/lead.js): el lead escalado va PRIMERO (incluso antes de los fijados);
       sin escalados, el orden de siempre (fijados, después último mensaje descendente); entre dos
       escalados manda el último mensaje; una fila sin la clave `escalado` (api vieja) cuenta como no escalada.
    2. `ChatRow.vue`: título «Escalado a Lucas: <motivo>» para `atencion_motivo === 'escalado'`.
    3. `TaskCard.vue`: badges para `created_via` `lead_alert` («Escalado») y `lead_excel` («Excel para importar»).
    4. `LeadWhatsappOnboardingSection.vue`: `form.mensajes_sin_aprobacion`, con default prendido si la api
       vieja no manda la clave, y enviada en el PUT.

  La verificación visual la hace el Coordinador (tres anchos): acá no se levanta nada.
*/
const fs = require('fs')
const path = require('path')

const RAIZ = path.join(__dirname, '..')
let fallos = 0

/** Compara con igualdad estricta y cuenta el resultado. */
function igual(descripcion, obtenido, esperado) {
  const a = JSON.stringify(obtenido)
  const b = JSON.stringify(esperado)
  if (a !== b) {
    fallos++
    console.log('FALLA  ' + descripcion + '\n         obtenido: ' + a + '\n         esperado: ' + b)
  } else {
    console.log('ok     ' + descripcion)
  }
}

/** Afirma que una condición sea verdadera. */
function cierto(descripcion, condicion) {
  igual(descripcion, !!condicion, true)
}

/** Lee un archivo del proyecto. */
function leer(ruta) {
  return fs.readFileSync(path.join(RAIZ, ruta), 'utf8')
}

/* ---- 1. ordenar_chats extraída del store real ---- */
const store = leer('src/store/lead.js')
const inicio = store.indexOf('function ordenar_chats(')
let ordenar = null
if (inicio === -1) {
  igual('existe ordenar_chats en src/store/lead.js', false, true)
} else {
  /* Recorta la función contando llaves. */
  let profundidad = 0
  let fin = -1
  for (let i = store.indexOf('{', inicio); i < store.length; i++) {
    if (store[i] === '{') profundidad++
    if (store[i] === '}') {
      profundidad--
      if (profundidad === 0) { fin = i + 1; break }
    }
  }
  ordenar = new Function(store.slice(inicio, fin) + '\nreturn ordenar_chats')()
}

if (ordenar) {
  const ids = function (rows) { return rows.map(function (r) { return r.id }) }
  const A = { id: 1, pinned_at: '2026-11-29 10:00:00', last_message_at: '2026-11-29 10:00:00' }
  const B = { id: 2, escalado: true, last_message_at: '2026-11-28 10:00:00' }
  const C = { id: 3, last_message_at: '2026-11-29 09:00:00' }

  igual('escalado primero, aunque haya un fijado más nuevo', ids(ordenar([A, C, B])), [2, 1, 3])
  igual('sin escalados: fijado y después por último mensaje', ids(ordenar([C, A])), [1, 3])
  igual('quitada la marca, el escalado vuelve a su lugar', ids(ordenar([A, C, { id: 2, escalado: false, last_message_at: B.last_message_at }])), [1, 3, 2])
  const E1 = { id: 4, escalado: true, last_message_at: '2026-11-27 10:00:00' }
  igual('entre dos escalados manda el último mensaje', ids(ordenar([E1, B, A])), [2, 4, 1])
  igual('fila sin la clave escalado (api vieja) no es escalada', ids(ordenar([C, A, { id: 9, last_message_at: '2026-11-20 00:00:00' }])), [1, 3, 9])
  const entrada = [A, C, B]
  ordenar(entrada)
  igual('no muta la lista de entrada', ids(entrada), [1, 3, 2])
}

/* ---- 2. ChatRow.vue ---- */
const fila = leer('src/components/lead/chats/ChatRow.vue')
cierto('ChatRow trata atencion_motivo === escalado', /motivo === 'escalado'/.test(fila))
cierto('ChatRow muestra «Escalado a Lucas: <motivo>»', /Escalado a Lucas: /.test(fila) && /intervencion_motivo/.test(fila))

/* ---- 3. TaskCard.vue ---- */
const tarjeta = leer('src/components/task/TaskCard.vue')
cierto('TaskCard conoce created_via lead_alert', /created_via === 'lead_alert'/.test(tarjeta))
cierto('TaskCard tiene el badge «Escalado»', />\s*Escalado\s*</.test(tarjeta) || /Escalado<\/span>/.test(tarjeta))
cierto('TaskCard conoce created_via lead_excel', /created_via === 'lead_excel'/.test(tarjeta))
cierto('TaskCard tiene el badge «Excel para importar»', /Excel para importar/.test(tarjeta))

/* ---- 4. LeadWhatsappOnboardingSection.vue ---- */
const seccion = leer('src/components/account/sections/LeadWhatsappOnboardingSection.vue')
cierto('la sección tiene form.mensajes_sin_aprobacion en el formulario', /v-model="form\.mensajes_sin_aprobacion"/.test(seccion))
cierto('el interruptor dice «Mensajes a leads sin aprobación»', /Mensajes a leads sin aprobación/.test(seccion))
cierto('si la api vieja no manda la clave, queda prendido (default true)',
  /typeof data\.mensajes_sin_aprobacion !== 'undefined'\s*\?\s*!!data\.mensajes_sin_aprobacion\s*:\s*true/.test(seccion))
cierto('el PUT envía mensajes_sin_aprobacion', /mensajes_sin_aprobacion: !!self\.form\.mensajes_sin_aprobacion/.test(seccion))

console.log(fallos === 0 ? '\nTODO OK' : '\n' + fallos + ' FALLA(S)')
process.exit(fallos === 0 ? 0 : 1)
