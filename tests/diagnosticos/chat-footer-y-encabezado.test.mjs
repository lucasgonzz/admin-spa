import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * Misión chat-diagnostico-footer (22/12/2026): footer de la conversación del diagnóstico como el de los tickets de soporte
 * (CA1–CA3), padding inferior del header sin pestañas (CA4) y sin «Bueno» / «No sirve» en la conversación (CA5).
 */

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const leer = (ruta) => readFileSync(resolve(raiz, ruta), 'utf8')

const COMPOSITOR = 'src/components/diagnosticos/conversacion/ComposerDeWhatsapp.vue'
const RECURSOS = 'src/components/diagnosticos/conversacion/RecursosDelCompositor.vue'
const CONVERSACION = 'src/components/diagnosticos/conversacion/Index.vue'
const MARCA = 'src/components/diagnosticos/MarcaDelDiagnostico.vue'
const PANEL = 'src/components/pipeline/conversation-sidebar/Index.vue'

const plantilla = (fuente) => fuente.slice(0, fuente.indexOf('<script>'))
const estilos = (fuente) => fuente.slice(fuente.indexOf('<style'))

/** Declaraciones de la primera regla cuyo selector es exactamente `selector` ('' si no existe). */
function regla(fuente, selector) {
	const escapado = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
	const hallado = estilos(fuente).match(new RegExp('(?:^|\\n|\\})\\s*' + escapado + '\\s*\\{([^}]*)\\}'))
	return hallado ? hallado[1] : ''
}

/**
 * Carga el `export default` del compositor sin montar Vue: los utils son los reales y el mixin y el componente hijo se reemplazan
 * por objetos vacíos (no intervienen en lo que se prueba).
 */
async function cargar_compositor() {
	const script = leer(COMPOSITOR).match(/<script>([\s\S]*?)<\/script>/)[1]
	const utils = new URL('../../src/utils/', import.meta.url).href
	const modulo = script
		.replace(/import (\w+) from '(?:@\/mixins\/|\.\/)[^']+'/g, 'const $1 = {}')
		.replace(/from '@\/utils\/([^']+)'/g, "from '" + utils + "$1.js'")
	return (await import('data:text/javascript;base64,' + Buffer.from(modulo).toString('base64'))).default
}

test('CA1: una píldora con textarea de 1 renglón, micrófono, Recursos y Enviar redondo, en ese orden', () => {
	const fuente = leer(COMPOSITOR)
	const html = plantilla(fuente)
	const desde = html.indexOf('class="conv-composer__pildora"')
	assert.notEqual(desde, -1, 'no existe la píldora')
	const orden = ['<textarea', 'conv-composer__mic', '<recursos-del-compositor', 'conv-composer__enviar']
		.map((marca) => html.indexOf(marca, desde))
	assert.ok(orden.every((posicion) => posicion !== -1), 'falta un elemento dentro de la píldora: ' + orden)
	assert.deepEqual(orden, orden.slice().sort((a, b) => a - b))
	assert.match(html, /<textarea[\s\S]*?rows="1"/)
	assert.match(html, /placeholder="Escribir mensaje\.\.\."/)
	assert.match(html, /bi-arrow-up/)
	assert.match(html, /aria-label="Enviar mensaje"/)
})

test('CA1: la píldora, el textarea y el fondo copian el diseño del footer de soporte', () => {
	const fuente = leer(COMPOSITOR)
	const pildora = regla(fuente, '.conv-composer__pildora')
	assert.match(pildora, /align-items:\s*flex-end/)
	assert.match(pildora, /border-radius:\s*28px/)
	assert.match(pildora, /border:\s*1px solid/)
	const caja = regla(fuente, '.conv-composer__textarea')
	assert.match(caja, /border:\s*none/)
	assert.match(caja, /resize:\s*none/)
	assert.match(regla(fuente, '.conv-composer'), /background:\s*var\(--bs-tertiary-bg, #f6f7f9\)/)
	assert.match(regla(fuente, '.conv-composer__pildora :deep(.conv-composer__icono)'), /border-radius:\s*50%/)
})

test('CA1: Recursos es sólo ícono y redondo como los otros dos botones', () => {
	const html = plantilla(leer(RECURSOS))
	assert.match(html, /conv-composer__icono/)
	assert.doesNotMatch(html, />Recursos</)
	assert.match(html, /aria-label="Recursos"/)
})

test('CA2: el textarea crece con el texto hasta 8 renglones y después desplaza', async () => {
	const compositor = await cargar_compositor()
	const caja = { style: {}, scrollHeight: 0 }
	const contexto = { $refs: { caja_de_texto: caja }, max_renglones: compositor.data().max_renglones }
	globalThis.window = { getComputedStyle: () => ({ lineHeight: '26px', paddingTop: '3px', paddingBottom: '3px', borderTopWidth: '0px', borderBottomWidth: '0px' }) }
	try {
		caja.scrollHeight = 58
		compositor.methods.ajustar_alto.call(contexto)
		assert.equal(caja.style.height, '58px')
		assert.equal(caja.style.overflowY, 'hidden')
		caja.scrollHeight = 500
		compositor.methods.ajustar_alto.call(contexto)
		assert.equal(caja.style.height, 8 * 26 + 6 + 'px')
		assert.equal(caja.style.overflowY, 'auto')
	} finally {
		delete globalThis.window
	}
})

test('CA2: cualquier cambio del texto (escribir, insertar, limpiar) reajusta el alto; Enter solo no envía', async () => {
	const compositor = await cargar_compositor()
	let ajustes = 0
	compositor.watch.texto.call({ $nextTick: (hacer) => hacer(), ajustar_alto: () => { ajustes++ } })
	assert.equal(ajustes, 1)
	const html = plantilla(leer(COMPOSITOR))
	assert.match(html, /@keydown\.ctrl\.enter\.prevent="enviar"/)
	assert.match(html, /@keydown\.meta\.enter\.prevent="enviar"/)
	assert.doesNotMatch(html, /@keydown(\.enter)?(\.prevent)?="/)
})

test('CA3: el panel y el editor de Recursos salen de la píldora hacia una zona de ancho completo arriba de la fila', () => {
	const compositor = plantilla(leer(COMPOSITOR))
	const zona = compositor.indexOf('ref="zona_de_recursos"')
	assert.notEqual(zona, -1, 'no existe la zona de recursos')
	assert.ok(zona < compositor.indexOf('class="conv-composer__pildora"'))
	assert.match(compositor, /:destino="zona_de_recursos"/)
	const recursos = plantilla(leer(RECURSOS))
	const teleport = recursos.match(/<teleport[^>]*:disabled="!destino"[^>]*>([\s\S]*)<\/teleport>/)
	assert.ok(teleport, 'el panel no se teletransporta')
	assert.match(teleport[1], /conv-recursos__panel/)
	assert.match(teleport[1], /<editor-de-recursos/)
})

test('CA4: sólo el header sin pestañas tiene padding inferior, igual al superior', () => {
	const fuente = leer(PANEL)
	assert.match(fuente, /<header[^>]*:class="\{ 'pl-conv-panel__header--sin-pestanas': con_fuente_propia \}"/)
	assert.match(regla(fuente, '.pl-conv-panel__header'), /padding:\s*0\.6rem 0\.75rem 0;/)
	assert.match(regla(fuente, '.pl-conv-panel__header--sin-pestanas'), /padding-bottom:\s*0\.6rem/)
})

test('CA5: la conversación pide la marca sin pulgares y conserva «Tuvo reunión»; la tabla y el detalle no cambian', () => {
	const uso = (ruta) => leer(ruta).match(/<marca-del-diagnostico[\s\S]*?\/>/g) || []
	const [conversacion] = uso(CONVERSACION)
	assert.match(conversacion, /\ssin_marca\b/)
	assert.match(conversacion, /\scon_reunion\b/)
	assert.match(plantilla(leer(MARCA)), /<div v-if="!sin_marca" class="btn-group"/)
	const otros = uso('src/components/diagnosticos/ListaDeDiagnosticos.vue').concat(uso('src/components/diagnosticos/DetalleDelDiagnostico.vue'))
	assert.equal(otros.length, 3)
	otros.forEach((marca) => assert.doesNotMatch(marca, /sin_marca/))
})
