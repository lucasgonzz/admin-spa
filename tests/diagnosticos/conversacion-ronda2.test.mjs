import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * Ronda 2 de la misión diagnostico-whatsapp-auto (13/12/2026), parte admin-spa. Tests NUEVOS (no tocan los de
 * `conversacion.test.mjs`); cubren los hallazgos del Revisor:
 *  - F5: el panel de conversación se remonta al cambiar de diagnóstico (`:key`), para no mezclar teléfonos ni borradores.
 *  - F6: `texto_de_encolado(envio, ahora)` avisa a qué hora sale un envío encolado fuera de la franja 08:30–21:30.
 *  - F7: `marcas_de_whatsapp` suma «Mandalo vos» (vencido / fallo / incierto) y «Programado» (programado).
 */

// Las horas se muestran en hora argentina (UTC-3) sin depender de la zona de la máquina: el test corre el proceso en UTC.
process.env.TZ = 'UTC'

const aqui = dirname(fileURLToPath(import.meta.url))
const raiz = resolve(aqui, '../..')

/** Lee un archivo del proyecto como texto (falla con un mensaje claro si no existe). */
function leer(ruta_relativa) {
	const ruta = resolve(raiz, ruta_relativa)
	assert.ok(existsSync(ruta), 'no existe ' + ruta_relativa)
	return readFileSync(ruta, 'utf8')
}

/** Carga el util recién cuando el test lo necesita. */
async function cargar_util() {
	return import('../../src/utils/conversacion_diagnostico.js')
}

// ---------------------------------------------------------------------------------------------
// F5 — el panel se remonta al cambiar de diagnóstico
// ---------------------------------------------------------------------------------------------

test('F5: el panel de conversación lleva :key con el id del diagnóstico elegido', function () {
	const orquestador = leer('src/components/diagnosticos/Index.vue')
	/** Etiqueta de apertura completa del panel. */
	const etiqueta = orquestador.match(/<conversacion-del-diagnostico[\s\S]*?>/)
	assert.ok(etiqueta, 'falta <conversacion-del-diagnostico>')
	assert.match(etiqueta[0], /:key="conversacion_elegida\.id"/)
})

// ---------------------------------------------------------------------------------------------
// F6 — texto del 202 de encolado
// ---------------------------------------------------------------------------------------------

test('F6: de noche el aviso dice a partir de qué hora sale, con «mañana» si es otro día', async function () {
	const { texto_de_encolado } = await cargar_util()
	/** 22:30 ART del sábado 12/12 (01:30 UTC del 13). */
	const ahora = new Date('2026-12-13T01:30:00Z')
	assert.equal(
		texto_de_encolado({ programado_para: '2026-12-13T08:30:00-03:00' }, ahora),
		'Quedó en la cola de WhatsApp Web: sale a partir de las 08:30 de mañana.'
	)
})

test('F6: de madrugada el aviso dice la hora sin «mañana» (es el mismo día)', async function () {
	const { texto_de_encolado } = await cargar_util()
	/** 03:00 ART del 13/12 (06:00 UTC). */
	const ahora = new Date('2026-12-13T06:00:00Z')
	assert.equal(
		texto_de_encolado({ programado_para: '2026-12-13T08:30:00-03:00' }, ahora),
		'Quedó en la cola de WhatsApp Web: sale a partir de las 08:30.'
	)
})

test('F6: el cambio de día se mide en hora argentina y no en UTC', async function () {
	const { texto_de_encolado } = await cargar_util()
	/** 22:30 ART del 12/12 = 01:30 UTC del 13/12; el envío es 08:30 ART del 13/12 = 11:30 UTC (mismo día UTC, otro día ART). */
	const ahora = new Date('2026-12-13T01:30:00Z')
	assert.match(texto_de_encolado({ programado_para: '2026-12-13T11:30:00Z' }, ahora), /08:30 de mañana/)
})

test('F6: si sale ya (o en menos de 2 minutos) queda el texto de siempre', async function () {
	const { texto_de_encolado } = await cargar_util()
	/** 15:00 ART. */
	const ahora = new Date('2026-12-13T18:00:00Z')
	const texto_normal = 'Quedó en la cola de WhatsApp Web: sale en unos minutos.'
	assert.equal(texto_de_encolado({ programado_para: '2026-12-13T15:00:00-03:00' }, ahora), texto_normal)
	assert.equal(texto_de_encolado({ programado_para: '2026-12-13T15:01:30-03:00' }, ahora), texto_normal)
})

test('F6: con la API vieja (sin programado_para o sin envío) queda el texto de siempre', async function () {
	const { texto_de_encolado } = await cargar_util()
	const ahora = new Date('2026-12-13T18:00:00Z')
	const texto_normal = 'Quedó en la cola de WhatsApp Web: sale en unos minutos.'
	assert.equal(texto_de_encolado({}, ahora), texto_normal)
	assert.equal(texto_de_encolado(null, ahora), texto_normal)
	assert.equal(texto_de_encolado({ programado_para: 'basura' }, ahora), texto_normal)
})

test('F6: el orquestador del panel usa texto_de_encolado con el envío del 202', function () {
	const panel = leer('src/components/diagnosticos/conversacion/Index.vue')
	assert.match(panel, /texto_de_encolado\(\s*respuesta\.data\s*&&\s*respuesta\.data\.envio/)
})

test('F6: la tarjeta de un envío programado de origen admin muestra la hora programada', async function () {
	const { etiqueta_del_envio } = await cargar_util()
	assert.equal(
		etiqueta_del_envio({ estado: 'programado', origen: 'admin', programado_para: '2026-12-13T08:30:00-03:00' }),
		'Programado para las 08:30'
	)
})

// ---------------------------------------------------------------------------------------------
// F7 — marcas de la lista para el primer contacto automático
// ---------------------------------------------------------------------------------------------

test('F7: «Mandalo vos» cuando el primer contacto venció, falló o es incierto', async function () {
	const { marcas_de_whatsapp } = await cargar_util()
	;['vencido', 'fallo', 'incierto'].forEach(function (estado) {
		assert.deepEqual(
			marcas_de_whatsapp({ whatsapp: { respondio: false, sugerencia_lista: false, primer_contacto: estado } }),
			['Mandalo vos'],
			estado
		)
	})
})

test('F7: «Programado» cuando el primer contacto está programado', async function () {
	const { marcas_de_whatsapp } = await cargar_util()
	assert.deepEqual(
		marcas_de_whatsapp({ whatsapp: { respondio: false, sugerencia_lista: false, primer_contacto: 'programado' } }),
		['Programado']
	)
})

test('F7: con el lead ya respondido, un primer contacto programado no marca «Programado» (se va a omitir)', async function () {
	const { marcas_de_whatsapp } = await cargar_util()
	assert.deepEqual(
		marcas_de_whatsapp({ whatsapp: { respondio: true, sugerencia_lista: false, primer_contacto: 'programado' } }),
		['Respondió']
	)
})

test('F7: las marcas nuevas se suman a las de siempre y los demás estados no marcan nada', async function () {
	const { marcas_de_whatsapp } = await cargar_util()
	assert.deepEqual(
		marcas_de_whatsapp({ whatsapp: { respondio: true, sugerencia_lista: true, primer_contacto: 'fallo' } }),
		['Respondió', 'Sugerencia lista', 'Mandalo vos']
	)
	;['enviado', 'cancelado', 'omitido_ya_contactado', null, undefined].forEach(function (estado) {
		assert.deepEqual(
			marcas_de_whatsapp({ whatsapp: { respondio: false, sugerencia_lista: false, primer_contacto: estado } }),
			[],
			String(estado)
		)
	})
})

test('F7: la lista pinta «Mandalo vos» como alerta y «Programado» en gris', function () {
	const lista = leer('src/components/diagnosticos/ListaDeDiagnosticos.vue')
	assert.match(lista, /Mandalo vos[\s\S]{0,80}text-bg-danger/)
	assert.match(lista, /Programado[\s\S]{0,80}text-bg-secondary/)
})
