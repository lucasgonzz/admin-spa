import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import * as conv from '../../src/utils/opportunity_conversations.js'

/**
 * CA33 de la misión diagnostico-whatsapp-auto (13/12/2026), SPA-1: el panel lateral `conversation-sidebar` se vuelve reutilizable
 * para el módulo Diagnósticos sin romper al panel del lead de la ficha de oportunidad (compatible hacia atrás):
 *  - `url_del_panel({opportunity_id, canal, fuente_url})` (función pura en `src/utils/opportunity_conversations.js`) decide la URL;
 *    con `fuente_url` usa esa y sin ella arma la de siempre `/pipeline-opportunities/<id>/conversaciones/<canal>`;
 *  - el componente declara `fuente_url` y `titulo` (default null), los slots `final_del_hilo` y `pie`, el evento `cargado`, el método
 *    público `recargar({silencioso})`, y `opportunity_id` deja de ser `required` (verificado por regex sobre la fuente).
 * Los tests existentes de `opportunity-conversations.test.mjs` (18) y `diagnosticos.test.mjs` (13) no se tocan.
 *
 * Va en rojo hasta que se implemente: `url_del_panel` y las props nuevas todavía no existen.
 */

const aqui = dirname(fileURLToPath(import.meta.url))
const raiz = resolve(aqui, '../..')

/** Lee un archivo del proyecto como texto (falla con un mensaje claro si no existe). */
function leer(ruta_relativa) {
	const ruta = resolve(raiz, ruta_relativa)
	assert.ok(existsSync(ruta), 'no existe ' + ruta_relativa)
	return readFileSync(ruta, 'utf8')
}

/** Fuente del panel lateral reutilizable. */
const RUTA_DEL_PANEL = 'src/components/pipeline/conversation-sidebar/Index.vue'

// ---------------------------------------------------------------------------------------------
// CA33 — url_del_panel (función pura)
// ---------------------------------------------------------------------------------------------

test('CA33: url_del_panel sin fuente_url arma la URL del panel del lead, igual que hoy', function () {
	assert.equal(typeof conv.url_del_panel, 'function', 'opportunity_conversations.js no exporta url_del_panel')
	assert.equal(conv.url_del_panel({ opportunity_id: 7, canal: 'lead' }), '/pipeline-opportunities/7/conversaciones/lead')
	assert.equal(conv.url_del_panel({ opportunity_id: '12', canal: 'todo' }), '/pipeline-opportunities/12/conversaciones/todo')
	assert.equal(conv.url_del_panel({ opportunity_id: 7, canal: 'personal', fuente_url: null }), '/pipeline-opportunities/7/conversaciones/personal')
	assert.equal(conv.url_del_panel({ opportunity_id: 7, canal: 'soporte', fuente_url: '' }), '/pipeline-opportunities/7/conversaciones/soporte')
})

test('CA33: url_del_panel con fuente_url usa esa URL sin importar el canal ni el id', function () {
	assert.equal(typeof conv.url_del_panel, 'function', 'opportunity_conversations.js no exporta url_del_panel')
	assert.equal(
		conv.url_del_panel({ opportunity_id: 7, canal: 'lead', fuente_url: '/cuestionarios/3/conversacion' }),
		'/cuestionarios/3/conversacion'
	)
	assert.equal(
		conv.url_del_panel({ opportunity_id: null, canal: 'todo', fuente_url: '/cuestionarios/3/conversacion' }),
		'/cuestionarios/3/conversacion'
	)
})

// ---------------------------------------------------------------------------------------------
// CA33 — el panel declara lo nuevo y sigue siendo compatible (regex sobre la fuente)
// ---------------------------------------------------------------------------------------------

test('CA33: el panel usa url_del_panel para armar la URL en vez de armarla a mano', function () {
	const panel = leer(RUTA_DEL_PANEL)
	assert.match(panel, /url_del_panel/)
	assert.match(panel, /import\s*\{[^}]*url_del_panel[^}]*\}\s*from\s*'@\/utils\/opportunity_conversations'/)
	// La cadena armada a mano ya no debe estar en el componente: vive sólo en el util.
	assert.ok(!/'\/pipeline-opportunities\/'\s*\+/.test(panel), 'el panel sigue armando la URL a mano')
})

test('CA33: opportunity_id deja de ser required y las props nuevas fuente_url y titulo tienen default null', function () {
	const panel = leer(RUTA_DEL_PANEL)
	const linea_del_id = (panel.match(/opportunity_id:\s*\{[^}]*\}/) || [''])[0]
	assert.ok(linea_del_id !== '', 'no se encontró la prop opportunity_id')
	assert.ok(!/required:\s*true/.test(linea_del_id), 'opportunity_id sigue siendo required: ' + linea_del_id)
	assert.match(linea_del_id, /default:\s*null/)
	assert.match(panel, /fuente_url:\s*\{\s*type:\s*String,\s*default:\s*null\s*\}/)
	assert.match(panel, /titulo:\s*\{\s*type:\s*String,\s*default:\s*null\s*\}/)
})

test('CA33: el panel declara los slots final_del_hilo y pie', function () {
	const panel = leer(RUTA_DEL_PANEL)
	assert.match(panel, /<slot\s+name="final_del_hilo"/)
	assert.match(panel, /<slot\s+name="pie"/)
})

test('CA33: el panel emite cargado con la respuesta completa y expone recargar({silencioso})', function () {
	const panel = leer(RUTA_DEL_PANEL)
	assert.match(panel, /emits:\s*\[[^\]]*'cargado'/)
	assert.match(panel, /\$emit\(\s*'cargado'/)
	assert.match(panel, /recargar\s*\(\s*\{?\s*silencioso/)
	// Sigue emitiendo close como antes.
	assert.match(panel, /emits:\s*\[[^\]]*'close'/)
})

test('CA33: con fuente_url el panel oculta pestañas y enlace y el título sale de titulo', function () {
	const panel = leer(RUTA_DEL_PANEL)
	// El componente decide según fuente_url (en el template o en un computed) y usa titulo para el encabezado.
	assert.match(panel, /this\.fuente_url|v-if="[^"]*fuente_url[^"]*"/)
	assert.match(panel, /this\.titulo/)
	// Las pestañas y el enlace del encabezado dependen de que NO haya fuente propia.
	const encabezado = panel.slice(panel.indexOf('<header'), panel.indexOf('</header>'))
	assert.match(encabezado, /fuente_url|fuente_propia|con_fuente|mostrar_pestanas|mostrar_tabs/)
})

test('CA33: el consumidor existente (OpportunityModal) sigue pasando opportunity_id y no necesita props nuevas', function () {
	const modal = leer('src/components/pipeline/OpportunityModal.vue')
	assert.match(modal, /conversation-sidebar|ConversationSidebar/)
	assert.match(modal, /:opportunity_id=/)
	assert.ok(!/fuente_url/.test(modal), 'OpportunityModal no se toca en esta misión')
})
