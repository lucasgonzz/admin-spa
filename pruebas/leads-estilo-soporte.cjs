/*
  Prueba de aceptación de la misión leads-estilo-soporte (admin-spa): el módulo de Leads con la
  misma dinámica que Soporte (lista a la izquierda, conversación abierta a la derecha, sin sidebar),
  sin el botón «Ofrecer/agendar demo» y con un botón para agregar o quitar el lead del tablero de
  Leads del pipeline.

  Se corre con `node pruebas/leads-estilo-soporte.cjs`. No necesita dependencias: `admin-spa` no
  tiene corredor de tests (misma convención que pruebas/solo-leads.cjs y pruebas/tablero-juan.cjs).

  Qué fija (un bloque por criterio de aceptación del PLAN, CA1 a CA10; el CA11 es «las demás
  pruebas siguen verdes + build»):
    CA1  Leads.vue tiene dos columnas y ya no monta el sidebar de conversación.
    CA2  La derecha muestra el resumen o la conversación según haya lead elegido.
    CA3  La lista (chats/Index.vue + ChatRow.vue) copia el diseño de la lista de Soporte.
    CA4  Selección en el lugar en escritorio; ruta de pantalla completa en teléfono.
    CA5  ✕ y Escape cierran la conversación; listeners con keep-alive.
    CA6  Deep links y recarga desde el menú intactos.
    CA7  Sin «Ofrecer/agendar demo» en el header ni en el store.
    CA8  Lógica pura de `src/utils/lead_tablero.js` (se carga el ARCHIVO REAL con `new Function`).
    CA9  Botón del tablero: endpoints, confirmación sólo al quitar, estados visuales, header.
    CA10 «Sólo Leads» y CloserPanel no se rompen.

  La verificación visual (tres anchos, Escape, agregar/quitar contra el tablero) la hace el
  Coordinador en el navegador: acá no se levanta nada.
*/
const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')

const RAIZ = path.join(__dirname, '..')

let fallos = 0
let corridas = 0

/** Compara con igualdad estricta (por JSON) y cuenta el resultado. */
function igual(descripcion, obtenido, esperado) {
  corridas++
  const a = JSON.stringify(obtenido)
  const b = JSON.stringify(esperado)
  if (a !== b) {
    fallos++
    console.log('FALLA  ' + descripcion + '\n         obtenido: ' + a + '\n         esperado: ' + b)
  } else {
    console.log('ok     ' + descripcion)
  }
}

/** Afirma que una condición sea verdadera y cuenta el resultado. */
function cierto(descripcion, condicion) {
  igual(descripcion, !!condicion, true)
}

/** Lee un archivo del proyecto; devuelve null si no existe. */
function leer(...partes) {
  try {
    return fs.readFileSync(path.join(RAIZ, ...partes), 'utf8')
  } catch (error) {
    return null
  }
}

/** Título de bloque en la salida. */
function bloque(titulo) {
  console.log('\n== ' + titulo + ' ==')
}

/** true si el texto (no nulo) contiene el fragmento. */
function tiene(texto, fragmento) {
  return texto !== null && texto.indexOf(fragmento) >= 0
}

/** true si el texto (no nulo) cumple la expresión regular. */
function coincide(texto, regex) {
  return texto !== null && regex.test(texto)
}

/**
 * Devuelve el cuerpo de un método de un componente (de su firma hasta el `},` de cierre a esa
 * indentación). Devuelve '' si no se encuentra: así los chequeos sobre él fallan con claridad.
 */
function cuerpo_de(texto, firma, indentacion) {
  if (texto === null) {
    return ''
  }
  const inicio = texto.indexOf(firma)
  if (inicio < 0) {
    return ''
  }
  const cierre = texto.indexOf('\n' + indentacion + '},', inicio)
  return cierre < 0 ? texto.substring(inicio) : texto.substring(inicio, cierre)
}

const leads = leer('src', 'views', 'Leads.vue')
const overview = leer('src', 'components', 'lead', 'LeadsOverview.vue')
const demos_panel = leer('src', 'components', 'lead', 'DemosAgendadasPanel.vue')
const lista = leer('src', 'components', 'lead', 'chats', 'Index.vue')
const fila = leer('src', 'components', 'lead', 'chats', 'ChatRow.vue')
const conversacion = leer('src', 'views', 'LeadConversationView.vue')
const boton = leer('src', 'components', 'lead', 'conversation', 'TableroLeadsButton.vue')
const util_tablero = leer('src', 'utils', 'lead_tablero.js')
const store_lead = leer('src', 'store', 'lead.js')
const closer = leer('src', 'views', 'CloserPanel.vue')
const sidebar = leer('src', 'components', 'lead', 'LeadConversationSidebar.vue')

/* ------------------------------------------------------------------------------------------ */
bloque('CA1 dos columnas')
cierto('Leads.vue existe', leads !== null)
cierto('Leads.vue tiene la columna izquierda .leads-left', tiene(leads, 'leads-left'))
cierto('Leads.vue tiene la columna derecha .leads-right', tiene(leads, 'leads-right'))
cierto('la izquierda monta <lead-chats-list', tiene(leads, '<lead-chats-list'))
cierto('Leads.vue ya no importa LeadConversationSidebar', leads !== null && !tiene(leads, 'LeadConversationSidebar'))
cierto('Leads.vue ya no monta <lead-conversation-sidebar', leads !== null && !tiene(leads, '<lead-conversation-sidebar'))
cierto('Leads.vue ya no tiene sidebar_lead', leads !== null && !tiene(leads, 'sidebar_lead'))
cierto('LeadConversationSidebar.vue sigue existiendo (lo usa el closer)', sidebar !== null)
cierto('CloserPanel.vue sigue montando el sidebar', tiene(closer, 'lead-conversation-sidebar'))

/* ------------------------------------------------------------------------------------------ */
bloque('CA2 derecha según selección')
cierto('con lead elegido monta <compromiso-vigente', tiene(leads, '<compromiso-vigente'))
cierto('con lead elegido monta <lead-conversation-view', tiene(leads, '<lead-conversation-view'))
cierto('la conversación recibe :lead_record_prop', tiene(leads, ':lead_record_prop'))
cierto('la conversación recibe show_close', tiene(leads, 'show_close'))
cierto('sin lead elegido monta <leads-overview', tiene(leads, '<leads-overview'))
cierto('LeadsOverview.vue existe', overview !== null)
cierto('LeadsOverview monta <atribucion-metricas', tiene(overview, '<atribucion-metricas'))
cierto('LeadsOverview monta <lead-status-cards', tiene(overview, '<lead-status-cards'))
cierto('LeadsOverview monta <demos-agendadas-panel', tiene(overview, '<demos-agendadas-panel'))
cierto('LeadsOverview tiene el link /demos/catalogo', tiene(overview, '/demos/catalogo'))
cierto('DemosAgendadasPanel.vue existe', demos_panel !== null)
cierto('DEMO_LIFECYCLE_STATUSES vive en DemosAgendadasPanel', tiene(demos_panel, 'DEMO_LIFECYCLE_STATUSES'))
cierto('EN_CURSO_LIFECYCLE_STATUSES vive en DemosAgendadasPanel', tiene(demos_panel, 'EN_CURSO_LIFECYCLE_STATUSES'))
cierto('load_demos_agendadas vive en DemosAgendadasPanel', tiene(demos_panel, 'load_demos_agendadas'))
cierto('Leads.vue ya no tiene DEMO_LIFECYCLE_STATUSES', leads !== null && !tiene(leads, 'DEMO_LIFECYCLE_STATUSES'))
cierto('Leads.vue ya no tiene load_demos_agendadas', leads !== null && !tiene(leads, 'load_demos_agendadas'))

/* ------------------------------------------------------------------------------------------ */
bloque('CA3 lista estilo soporte')
cierto('chats/Index.vue: contenedor con overflow-y: auto', coincide(lista, /overflow-y:\s*auto/))
cierto('chats/Index.vue: toolbar con position: sticky', coincide(lista, /position:\s*sticky/))
cierto('chats/Index.vue: slot "acciones"', tiene(lista, '<slot name="acciones"'))
cierto('chats/Index.vue: prop fill_height', tiene(lista, 'fill_height'))
cierto('chats/Index.vue conserva <chat-search', tiene(lista, '<chat-search'))
cierto('chats/Index.vue conserva <chat-row', tiene(lista, '<chat-row'))
cierto('chats/Index.vue conserva <chat-context-menu', tiene(lista, '<chat-context-menu'))
cierto('chats/Index.vue conserva «Cargar más»', tiene(lista, 'Cargar más'))
cierto('chats/Index.vue conserva el estado api_vieja', tiene(lista, 'api_vieja'))
cierto('chats/Index.vue conserva el estado error', tiene(lista, "chats_error === 'error'"))
cierto('chats/Index.vue sin border-radius: 0.75rem en la lista', lista !== null && !/\.lead-chats__list\s*\{[^}]*border-radius:\s*0\.75rem/.test(lista))
cierto('ChatRow: activa con inset 3px 0 0 #0d6efd', coincide(fila, /lead-chat-row--active[^}]*inset 3px 0 0 #0d6efd/))
cierto('ChatRow: clase lead-chat-row--pinned', tiene(fila, 'lead-chat-row--pinned'))
cierto('ChatRow: fijada con fondo #e7f1ff', tiene(fila, '#e7f1ff'))
cierto('ChatRow: marcada no leída con fondo #fff3bf', tiene(fila, '#fff3bf'))
cierto('ChatRow: badge con el texto «No leído»', tiene(fila, 'No leído'))
cierto('ChatRow sigue emitiendo open', tiene(fila, "'open'"))
cierto('ChatRow sigue emitiendo open-modal', tiene(fila, "'open-modal'"))
cierto('ChatRow sigue emitiendo context', tiene(fila, "'context'"))
cierto('ChatRow conserva el título «Escalado a Lucas»', tiene(fila, 'Escalado a Lucas'))

/* ------------------------------------------------------------------------------------------ */
bloque('CA4 selección y teléfono')
const abrir = cuerpo_de(leads, 'on_open_conversation(lead) {', '    ')
cierto('Leads.vue tiene on_open_conversation', abrir !== '')
cierto('on_open_conversation setea selected_lead', tiene(abrir, 'selected_lead = '))
cierto('on_open_conversation decide con is_mobile', tiene(abrir, 'is_mobile'))
cierto('en teléfono guarda el scroll (save_scroll_position)', tiene(abrir, 'save_scroll_position'))
cierto("en teléfono navega a la ruta { name: 'lead_conversation' }", coincide(abrir, /\$router\.push\(\s*\{\s*name:\s*'lead_conversation'/))
cierto('el push es SÓLO de la rama de teléfono (aparece después de is_mobile)', abrir.indexOf('is_mobile') >= 0 && abrir.indexOf('is_mobile') < abrir.indexOf('$router.push'))
cierto('en escritorio no hay más de un $router.push', (abrir.match(/\$router\.push/g) || []).length === 1)
cierto('is_mobile se define con innerWidth < 768', coincide(leads, /innerWidth\s*<\s*768/))
cierto('la columna derecha lleva v-if con !is_mobile', coincide(leads, /leads-right[^>]*v-if="!is_mobile"|v-if="!is_mobile"[^>]*leads-right/))
cierto('hay listener de resize', coincide(leads, /addEventListener\(\s*'resize'/))
cierto('el listener de resize recalcula is_mobile', coincide(leads, /is_mobile\s*=\s*window\.innerWidth\s*<\s*768/))
cierto('clase de modo teléfono .leads-view--mobile', tiene(leads, 'leads-view--mobile'))

/* ------------------------------------------------------------------------------------------ */
bloque('CA5 cerrar y Escape')
cierto('LeadConversationView declara la prop show_close', coincide(conversacion, /show_close:\s*\{/))
cierto("LeadConversationView declara 'close' en emits", coincide(conversacion, /emits:\s*\[[^\]]*'close'[^\]]*\]/))
cierto('LeadConversationView tiene el botón aria-label="Cerrar conversación"', tiene(conversacion, 'aria-label="Cerrar conversación"'))
cierto('el botón ✕ está condicionado a show_close', coincide(conversacion, /v-if="show_close"[\s\S]{0,400}aria-label="Cerrar conversación"/))
cierto('Leads.vue escucha @close de la conversación', tiene(leads, '@close='))
cierto('Escape mira defaultPrevented', tiene(leads, 'defaultPrevented'))
cierto('Escape mira modal abierto (aria-modal)', tiene(leads, 'aria-modal'))
cierto('Escape mira campo editable (contenteditable)', tiene(leads, 'contenteditable'))
cierto("listener keydown agregado", coincide(leads, /addEventListener\(\s*'keydown'/))
const desactivada = cuerpo_de(leads, 'deactivated() {', '  ')
cierto('Leads.vue tiene deactivated()', desactivada !== '')
cierto('deactivated() quita el listener de keydown', tiene(desactivada, "removeEventListener('keydown'"))
cierto('deactivated() commitea lead/set_lead_conversation_visible_id con null', coincide(desactivada, /set_lead_conversation_visible_id',\s*null/))
const antes_de_desmontar = cuerpo_de(leads, 'beforeUnmount() {', '  ')
cierto('beforeUnmount() quita el listener de keydown', tiene(antes_de_desmontar, "removeEventListener('keydown'"))
cierto('beforeUnmount() quita el listener de resize', tiene(antes_de_desmontar, "removeEventListener('resize'"))
const activada = cuerpo_de(leads, 'activated() {', '  ')
cierto('activated() vuelve a poner el lead mirado (set_lead_conversation_visible_id)', tiene(activada, 'set_lead_conversation_visible_id'))

/* ------------------------------------------------------------------------------------------ */
bloque('CA6 deep links')
const montada = cuerpo_de(leads, 'mounted() {', '  ')
cierto('mounted() llama open_lead_from_query_param', tiene(montada, 'open_lead_from_query_param()'))
cierto('activated() llama open_lead_from_query_param', tiene(activada, 'open_lead_from_query_param()'))
cierto("created() conserva ?filtro=sin-responder", coincide(leads, /filtro\s*===\s*'sin-responder'/))
cierto('conserva el watcher de leads_reload_version', tiene(leads, "'$store.state.lead.leads_reload_version'"))
const recarga = cuerpo_de(leads, 'reload_module_from_nav() {', '    ')
cierto('reload_module_from_nav existe', recarga !== '')
cierto('reload_module_from_nav pone selected_lead = null', tiene(recarga, 'selected_lead = null'))

/* ------------------------------------------------------------------------------------------ */
bloque('CA7 sin ofrecer demo')
;['on_offer_demo', 'can_offer_demo', 'offer_demo_button_title', 'offer_demo_notice', 'bi-calendar-heart', 'lead/offer_demo'].forEach(function (rastro) {
  cierto('LeadConversationView ya no contiene «' + rastro + '»', conversacion !== null && !tiene(conversacion, rastro))
})
cierto('store/lead.js ya no contiene offer_demo(', store_lead !== null && !tiene(store_lead, 'offer_demo('))
cierto('store/lead.js ya no contiene /offer-demo', store_lead !== null && !tiene(store_lead, '/offer-demo'))
cierto('LeadConversationView conserva ai_suggestion_request_loading', tiene(conversacion, 'ai_suggestion_request_loading'))
cierto('LeadConversationView conserva on_request_ai_suggestion', tiene(conversacion, 'on_request_ai_suggestion'))

/* ------------------------------------------------------------------------------------------ */
bloque('CA8 lógica del tablero')
cierto('existe src/utils/lead_tablero.js', util_tablero !== null)
if (util_tablero !== null) {
  cierto('lead_tablero.js no tiene import', !/^\s*import\s/m.test(util_tablero))
  /* Sacar el `export` de cada declaración: Node no los entiende dentro de un `new Function`. */
  const texto = util_tablero.replace(/^export /gm, '')
  const nombres = ['SLUG_PIPELINE_DE_LEADS', 'pipeline_de_leads', 'tarjeta_abierta', 'resultado_del_alta', 'texto_confirmar_quitar', 'titulo_del_boton']
  const m = new Function(texto + '\nreturn { ' + nombres.join(', ') + ' }')()

  igual("SLUG_PIPELINE_DE_LEADS === 'lead'", m.SLUG_PIPELINE_DE_LEADS, 'lead')

  const pipelines = [{ id: 3, slug: 'agentes', archived_at: null }, { id: 7, slug: 'lead', archived_at: null }]
  igual('pipeline_de_leads: elige el de slug lead', m.pipeline_de_leads(pipelines), { id: 7, slug: 'lead', archived_at: null })
  igual('pipeline_de_leads: archivado -> null', m.pipeline_de_leads([{ id: 7, slug: 'lead', archived_at: '2026-11-01 10:00:00' }]), null)
  igual('pipeline_de_leads: sin slug (API vieja) -> null', m.pipeline_de_leads([{ id: 7 }, { id: 3 }]), null)
  igual('pipeline_de_leads: [] -> null', m.pipeline_de_leads([]), null)
  igual('pipeline_de_leads: null -> null', m.pipeline_de_leads(null), null)

  const op10 = { id: 10, pipeline_id: 3, stage: { type: 'open' }, closed_at: null }
  const op11 = { id: 11, pipeline_id: 7, stage: { type: 'won', name: 'Cerrado' }, closed_at: '2026-11-01 10:00:00' }
  const op12 = { id: 12, pipeline_id: 7, stage: { type: 'open', name: 'Interesados' }, closed_at: null }
  const op13 = { id: 13, pipeline_id: 7, stage: { type: 'lost' }, closed_at: '2026-11-02 10:00:00' }
  igual('tarjeta_abierta: la abierta del pipeline 7 es la 12', m.tarjeta_abierta([op10, op11, op12], 7), op12)
  igual('tarjeta_abierta: sin la 12 -> null', m.tarjeta_abierta([op10, op11], 7), null)
  igual("tarjeta_abierta: pipeline_id '7' (texto) -> la 12", m.tarjeta_abierta([op10, op11, op12], '7'), op12)
  igual('tarjeta_abierta: sólo una perdida -> null', m.tarjeta_abierta([op13], 7), null)
  igual('tarjeta_abierta: lista vacía o null -> null', [m.tarjeta_abierta([], 7), m.tarjeta_abierta(null, 7)], [null, null])

  igual('resultado_del_alta: creada', m.resultado_del_alta({ created: [{ id: 20 }], skipped: [] }), { estado: 'creada', tarjeta: { id: 20 } })
  igual('resultado_del_alta: already_open -> ya_estaba', m.resultado_del_alta({ created: [], skipped: [{ type: 'lead', id: 5, reason: 'already_open' }] }), { estado: 'ya_estaba', tarjeta: null })
  igual('resultado_del_alta: not_found -> no_encontrado', m.resultado_del_alta({ created: [], skipped: [{ type: 'lead', id: 5, reason: 'not_found' }] }).estado, 'no_encontrado')
  igual('resultado_del_alta: {} -> desconocido', m.resultado_del_alta({}).estado, 'desconocido')

  igual(
    'texto_confirmar_quitar con etapa',
    m.texto_confirmar_quitar('Ana', 'Interesados'),
    '¿Quitar a «Ana» del tablero de Leads?\n\nSe borra su tarjeta (etapa «Interesados») con todo su historial de etapas y notas. El lead, su conversación y sus llamadas no se tocan, y no se le manda nada.'
  )
  igual(
    'texto_confirmar_quitar sin etapa: no aparece el paréntesis',
    m.texto_confirmar_quitar('Ana', ''),
    '¿Quitar a «Ana» del tablero de Leads?\n\nSe borra su tarjeta con todo su historial de etapas y notas. El lead, su conversación y sus llamadas no se tocan, y no se le manda nada.'
  )
  igual('titulo_del_boton: en el tablero', m.titulo_del_boton(true, 'Interesados'), 'En el tablero de Leads (etapa «Interesados»). Clic para quitarlo.')
  igual('titulo_del_boton: fuera del tablero', m.titulo_del_boton(false, ''), 'Agregar al tablero de Leads')
}

/* ------------------------------------------------------------------------------------------ */
bloque('CA9 botón del tablero')
cierto('existe TableroLeadsButton.vue', boton !== null)
cierto("importa de '@/utils/lead_tablero'", tiene(boton, "@/utils/lead_tablero"))
cierto("lee '/pipeline-opportunities' con lead_id", tiene(boton, "'/pipeline-opportunities'") && tiene(boton, 'lead_id'))
cierto("alta: '/pipelines/' + … + '/opportunities' con subjects", coincide(boton, /'\/pipelines\/'\s*\+[^\n]*'\/opportunities'/) && tiene(boton, 'subjects'))
cierto("alta: type: 'lead'", coincide(boton, /type:\s*'lead'/))
cierto("baja: '/pipeline-opportunities/' + … con .delete(", tiene(boton, "'/pipeline-opportunities/'") && tiene(boton, '.delete('))
cierto('window.confirm( aparece UNA sola vez', boton !== null && (boton.match(/window\.confirm\(/g) || []).length === 1)
const pos_confirm = boton === null ? -1 : boton.indexOf('window.confirm(')
const pos_post = boton === null ? -1 : boton.indexOf('.post(')
const pos_delete = boton === null ? -1 : boton.indexOf('.delete(')
cierto('el confirm va ANTES del DELETE', pos_confirm >= 0 && pos_delete > pos_confirm)
cierto('el confirm NO va antes del POST (agregar no pide confirmación)', pos_post >= 0 && pos_confirm > pos_post)
cierto('ícono relleno bi-kanban-fill', tiene(boton, 'bi-kanban-fill'))
cierto('ícono contorno bi-kanban', coincide(boton, /bi-kanban(?!-)/))
cierto('en el tablero se pinta con text-primary', tiene(boton, 'text-primary'))
cierto('spinner-border mientras trabaja', tiene(boton, 'spinner-border'))
cierto('botón :disabled', tiene(boton, ':disabled'))
cierto('aria-pressed', tiene(boton, 'aria-pressed'))
cierto('método reload', coincide(boton, /\breload\(\)\s*\{/))
cierto('watch sobre lead_id', coincide(boton, /watch:\s*\{[\s\S]*lead_id\s*\(/))
cierto('watch sobre refresh_key', coincide(boton, /watch:\s*\{[\s\S]*refresh_key\s*\(/))
cierto('sin async/await', boton !== null && !/\basync\b|\bawait\b/.test(boton))
cierto('LeadConversationView monta <tablero-leads-button', tiene(conversacion, '<tablero-leads-button'))
cierto('el botón del tablero va con v-if="!solo_lectura"', coincide(conversacion, /<tablero-leads-button[^>]*v-if="!solo_lectura"|v-if="!solo_lectura"[^>]*\n?[^>]*<tablero-leads-button|<tablero-leads-button[\s\S]{0,200}v-if="!solo_lectura"/))
cierto('el botón del tablero tiene ref="tablero_leads_button"', tiene(conversacion, 'ref="tablero_leads_button"'))
cierto('el botón del tablero recibe refresh_key', coincide(conversacion, /<tablero-leads-button[\s\S]{0,300}:refresh_key=/))
cierto('@registrada de la llamada recarga el botón del tablero', coincide(conversacion, /@registrada="[^"]*tablero_leads_button[^"]*reload\(\)/))

/* ------------------------------------------------------------------------------------------ */
bloque('CA9b agregar/quitar descartan la respuesta de un lead anterior')
/** Devuelve el cuerpo del método `nombre() {` del botón (hasta el siguiente método de 4 espacios). */
function cuerpo_de_metodo(texto, nombre) {
  if (texto === null) return ''
  const inicio = texto.search(new RegExp('\\n    ' + nombre + '\\(\\)\\s*\\{'))
  if (inicio < 0) return ''
  const resto = texto.slice(inicio + 1)
  const fin = resto.search(/\n    \/\*\*|\n  \},?\n/)
  return fin < 0 ? resto : resto.slice(0, fin)
}
for (const metodo of ['agregar', 'quitar']) {
  const c = cuerpo_de_metodo(boton, metodo)
  cierto(metodo + '(): se encontró el método', c.length > 0)
  cierto(metodo + '(): captura el lead_id al iniciar', coincide(c, /const\s+(\w+)\s*=\s*this\.lead_id/))
  const m = c.match(/const\s+(\w+)\s*=\s*this\.lead_id/)
  const nombre_cap = m ? m[1] : '__sin_captura__'
  /* El lead actual (self.lead_id) se compara con el capturado ANTES de escribir la tarjeta. */
  const pos_cmp = c.search(new RegExp('self\\.lead_id[^\\n]*' + nombre_cap + '|' + nombre_cap + '[^\\n]*self\\.lead_id'))
  const pos_escritura = c.search(/self\.tarjeta\s*=/)
  cierto(metodo + '(): compara self.lead_id con el capturado antes de escribir self.tarjeta', pos_cmp >= 0 && pos_escritura >= 0 && pos_cmp < pos_escritura)
  /* Lo que cierra la operación (ocupado = false) también se condiciona al lead vigente. */
  const pos_fin = c.lastIndexOf('self.ocupado = false')
  const pos_cmp_fin = c.search(new RegExp('self\\.lead_id[^\\n]*' + nombre_cap + '[\\s\\S]{0,120}self\\.ocupado = false|' + nombre_cap + '[^\\n]*self\\.lead_id[\\s\\S]{0,120}self\\.ocupado = false'))
  cierto(metodo + '(): el cierre (ocupado = false) también compara el lead capturado', pos_fin >= 0 && pos_cmp_fin >= 0)
}
cierto('el watch de lead_id suelta el estado ocupado del lead anterior', coincide(boton, /lead_id\(\)\s*\{[\s\S]{0,200}this\.ocupado\s*=\s*false/))
cierto('quitar(): usa la tarjeta capturada del lead mostrado en el DELETE', coincide(cuerpo_de_metodo(boton, 'quitar'), /const\s+tarjeta\s*=\s*this\.tarjeta[\s\S]*'\/pipeline-opportunities\/'\s*\+\s*tarjeta\.id/))

/* ------------------------------------------------------------------------------------------ */
bloque('CA10 sólo leads y closer')
cierto('Leads.vue sigue usando es_solo_leads', tiene(leads, 'es_solo_leads'))
cierto('LeadConversationView sigue con solo_lectura', tiene(conversacion, 'solo_lectura'))
let closer_sin_cambios = false
try {
  execSync('git diff --quiet master -- src/views/CloserPanel.vue', { cwd: RAIZ, stdio: 'ignore' })
  closer_sin_cambios = true
} catch (error) {
  closer_sin_cambios = false
}
cierto('CloserPanel.vue sin cambios respecto de master', closer_sin_cambios)

/* ------------------------------------------------------------------------------------------ */
console.log('\n' + (corridas - fallos) + '/' + corridas + ' chequeos ok' + (fallos ? ' · ' + fallos + ' FALLA' : ''))
process.exit(fallos ? 1 : 0)
