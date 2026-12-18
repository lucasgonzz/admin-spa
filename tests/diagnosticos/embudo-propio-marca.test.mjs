import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * CA8 de la misión diagnostico-embudo-propio (U1, 18/12/2026): pestañas Nuevos · Buenos · No sirven, marca manual
 * «Bueno» / «No sirve» (que le avisa a Meta) y toggle «Tuvo reunión» en el módulo Diagnósticos.
 *
 * Fija las funciones puras nuevas de `src/utils/diagnosticos.js` (parámetro `pestana`, contadores, marca, textos de Meta,
 * días que quedan de la ventana) y que los componentes están cableados (pestañas arriba del resumen, marca en la fila, el
 * detalle y el encabezado de la conversación, toggle de reunión).
 */

const aqui = dirname(fileURLToPath(import.meta.url))
const raiz = resolve(aqui, '../..')

/** Lee un archivo del proyecto como texto (falla con un mensaje claro si no existe). */
function leer(ruta_relativa) {
	const ruta = resolve(raiz, ruta_relativa)
	assert.ok(existsSync(ruta), 'no existe ' + ruta_relativa)
	return readFileSync(ruta, 'utf8')
}

/** Carga el módulo de utilidades recién cuando el test lo necesita. */
async function cargar_util() {
	return import('../../src/utils/diagnosticos.js')
}

test('armar_parametros manda la pestaña pedida y no inventa una si no se pide (compatibilidad)', async () => {
	const util = await cargar_util()
	assert.equal(util.armar_parametros({ pestana: 'buenos' }, 1).pestana, 'buenos')
	assert.equal(util.armar_parametros({ pestana: 'no_sirven' }, 1).pestana, 'no_sirven')
	assert.equal(util.armar_parametros({ pestana: 'nuevos', q: 'ana' }, 3).pestana, 'nuevos')
	assert.equal('pestana' in util.armar_parametros({}, 1), false)
	assert.equal('pestana' in util.armar_parametros({ pestana: 'cualquiera' }, 1), false)
})

test('normalizar_pestana cae en «nuevos» con un valor que no existe', async () => {
	const util = await cargar_util()
	assert.equal(util.normalizar_pestana('buenos'), 'buenos')
	assert.equal(util.normalizar_pestana('no_sirven'), 'no_sirven')
	assert.equal(util.normalizar_pestana('nuevos'), 'nuevos')
	assert.equal(util.normalizar_pestana('x'), 'nuevos')
	assert.equal(util.normalizar_pestana(undefined), 'nuevos')
	assert.equal(util.normalizar_pestana(['buenos']), 'nuevos')
})

test('pestanas_con_cantidad devuelve las tres pestañas en orden con su contador (0 si falta)', async () => {
	const util = await cargar_util()
	assert.deepEqual(util.pestanas_con_cantidad({ nuevos: 4, buenos: 2, no_sirven: 7 }), [
		{ clave: 'nuevos', texto: 'Nuevos', cantidad: 4 },
		{ clave: 'buenos', texto: 'Buenos', cantidad: 2 },
		{ clave: 'no_sirven', texto: 'No sirven', cantidad: 7 },
	])
	assert.deepEqual(util.pestanas_con_cantidad(null).map(function (p) { return p.cantidad }), [0, 0, 0])
	assert.equal(util.pestanas_con_cantidad({ nuevos: 'x' })[0].cantidad, 0)
})

test('valor_de_la_marca y marca_al_tocar: apretar la marca activa la quita, otra la cambia', async () => {
	const util = await cargar_util()
	assert.equal(util.valor_de_la_marca({ marca: { valor: 'bueno', label: 'Bueno' } }), 'bueno')
	assert.equal(util.valor_de_la_marca({ marca: { valor: 'no_sirve' } }), 'no_sirve')
	assert.equal(util.valor_de_la_marca({ marca: null }), null)
	assert.equal(util.valor_de_la_marca({}), null)
	assert.equal(util.valor_de_la_marca(null), null)
	assert.equal(util.marca_al_tocar(null, 'bueno'), 'bueno')
	assert.equal(util.marca_al_tocar('bueno', 'bueno'), null)
	assert.equal(util.marca_al_tocar('bueno', 'no_sirve'), 'no_sirve')
	assert.equal(util.marca_al_tocar('no_sirve', 'no_sirve'), null)
	assert.equal(util.texto_de_la_marca('bueno'), 'Bueno')
	assert.equal(util.texto_de_la_marca('no_sirve'), 'No sirve')
	assert.equal(util.texto_de_la_marca(null), '')
})

test('aviso_de_meta_al_cambiar_marca avisa sólo si se quita o cambia un Bueno que Meta ya recibió', async () => {
	const util = await cargar_util()
	const aviso = 'Meta ya recibió la señal: quitar la marca no la retira.'
	const enviada = { marca: { valor: 'bueno' }, meta_lead_bueno: { estado: 'enviado', motivo: null } }
	assert.equal(util.aviso_de_meta_al_cambiar_marca(enviada, null), aviso)
	assert.equal(util.aviso_de_meta_al_cambiar_marca(enviada, 'no_sirve'), aviso)
	assert.equal(util.aviso_de_meta_al_cambiar_marca(enviada, 'bueno'), '')
	assert.equal(util.aviso_de_meta_al_cambiar_marca({ marca: { valor: 'bueno' }, meta_lead_bueno: { estado: 'pendiente' } }, null), '')
	assert.equal(util.aviso_de_meta_al_cambiar_marca({ marca: { valor: 'no_sirve' }, meta_lead_bueno: { estado: 'enviado' } }, null), '')
	assert.equal(util.aviso_de_meta_al_cambiar_marca({ marca: null, meta_lead_bueno: null }, 'bueno'), '')
})

test('texto_de_meta usa el mensaje del servidor y, si falta, uno por estado (textos de CA5)', async () => {
	const util = await cargar_util()
	assert.equal(util.texto_de_meta({ estado: 'pendiente', mensaje: 'Le avisamos a Meta que este lead fue bueno.' }), 'Le avisamos a Meta que este lead fue bueno.')
	assert.equal(util.texto_de_meta({ estado: 'pendiente' }), 'Le avisamos a Meta que este lead fue bueno.')
	assert.equal(util.texto_de_meta({ estado: 'sin_configurar' }), 'Falta configurar el píxel: se manda cuando esté.')
	assert.equal(util.texto_de_meta({ estado: 'ensayo' }), 'Es un ensayo: no se le avisa a Meta.')
	assert.equal(util.texto_de_meta({ estado: 'sin_lead' }), 'Este diagnóstico no tiene lead: no hay a quién informar a Meta.')
	assert.equal(
		util.texto_de_meta({ estado: 'omitido' }),
		'Meta ya no lo puede atribuir al anuncio: el diagnóstico tiene más de 7 días. Quedó marcado como Bueno, pero no se le avisó a Meta.'
	)
	assert.equal(util.texto_de_meta(null), '')
	assert.equal(util.texto_de_meta({}), '')
})

test('texto_de_la_ventana_de_meta cuenta los días que quedan sólo en Nuevos y avisa cuando ya pasó', async () => {
	const util = await cargar_util()
	const ahora = new Date('2026-12-18T12:00:00Z')
	assert.equal(util.texto_de_la_ventana_de_meta({ marca: null, meta_lead_bueno_vence_at: '2026-12-21T12:00:00Z' }, ahora), 'Quedan 3 días para avisarle a Meta')
	assert.equal(util.texto_de_la_ventana_de_meta({ marca: null, meta_lead_bueno_vence_at: '2026-12-19T00:00:00Z' }, ahora), 'Queda 1 día para avisarle a Meta')
	assert.equal(util.texto_de_la_ventana_de_meta({ marca: null, meta_lead_bueno_vence_at: '2026-12-17T12:00:00Z' }, ahora), 'Fuera de la ventana de Meta')
	assert.equal(util.texto_de_la_ventana_de_meta({ marca: null, meta_lead_bueno_vence_at: null }, ahora), '')
	assert.equal(util.texto_de_la_ventana_de_meta({ marca: { valor: 'bueno' }, meta_lead_bueno_vence_at: '2026-12-21T12:00:00Z' }, ahora), '')
	assert.equal(util.texto_de_la_ventana_de_meta({ marca: { valor: 'no_sirve' }, meta_lead_bueno_vence_at: '2026-12-21T12:00:00Z' }, ahora), '')
	assert.equal(util.texto_de_la_ventana_de_meta({ marca: null, meta_lead_bueno_vence_at: 'no es fecha' }, ahora), '')
})

test('reunion_realizada lee reunion.realizada_at', async () => {
	const util = await cargar_util()
	assert.equal(util.reunion_realizada({ reunion: { realizada_at: '2026-12-18T10:00:00Z' } }), true)
	assert.equal(util.reunion_realizada({ reunion: { realizada_at: null } }), false)
	assert.equal(util.reunion_realizada({ reunion: null }), false)
	assert.equal(util.reunion_realizada(null), false)
})

test('los componentes están cableados: pestañas, marca en fila / detalle / conversación y toggle de reunión', () => {
	const pestanas = leer('src/components/diagnosticos/PestanasDeDiagnosticos.vue')
	assert.match(pestanas, /pestanas_con_cantidad/)
	assert.match(pestanas, /update:pestana|update:modelValue/)

	const marca = leer('src/components/diagnosticos/MarcaDelDiagnostico.vue')
	assert.match(marca, /\/marca/)
	assert.match(marca, /reunion-realizada/)
	assert.match(marca, /marca_al_tocar/)
	assert.match(marca, /aviso_de_meta_al_cambiar_marca/)
	assert.match(marca, /Tuvo reunión/)
	assert.match(marca, /No sirve/)

	const indice = leer('src/components/diagnosticos/Index.vue')
	assert.match(indice, /pestanas-de-diagnosticos/)
	assert.match(indice, /\$route\.query\.pestana|query\.pestana|pestana:/)
	assert.match(indice, /pestana: 'nuevos'|normalizar_pestana/)

	const lista = leer('src/components/diagnosticos/ListaDeDiagnosticos.vue')
	assert.match(lista, /marca-del-diagnostico/)
	assert.match(lista, /texto_de_la_ventana_de_meta/)

	const detalle = leer('src/components/diagnosticos/DetalleDelDiagnostico.vue')
	assert.match(detalle, /marca-del-diagnostico/)

	const conversacion = leer('src/components/diagnosticos/conversacion/Index.vue')
	assert.match(conversacion, /marca-del-diagnostico/)
	assert.match(conversacion, /acciones_del_encabezado/)

	const resumen = leer('src/components/diagnosticos/ResumenDeDiagnosticos.vue')
	assert.match(resumen, /tarjetas_del_resumen/)
})
