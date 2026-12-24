import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * Misión diagnostico-boton-reenviar: cuando el mensaje automático del diagnóstico no salió, la tarjeta del envío tiene que
 * ofrecer «Enviar estos mensajes». Este archivo fija los criterios del SPA de `.mision/PLAN.md`:
 *  - CA9 (parte del SPA): la marca «Programado» del listado cuando el envío se forzó aunque el lead ya haya respondido;
 *  - CA10: qué botones muestra la tarjeta según `reenviable` (y con la API vieja, que no lo manda);
 *  - CA11: los textos de confirmación por estado (`texto_de_confirmacion_de_reenvio`);
 *  - CA12: el panel confirma, hace UN solo POST con `{ forzar: true }` y no repite con el primero en vuelo.
 *
 * Contratos que fija este archivo:
 *  - `puede_reenviar(envio)`: true sólo si `envio.reenviable === true`.
 *  - `texto_de_confirmacion_de_reenvio(envio, hay_charla)`: texto a confirmar, o '' si no hace falta confirmar.
 *  - La tarjeta emite `reenviar` con el envío; el orquestador lo atiende en `methods.reenviar_envio(envio)`.
 *
 * Los componentes se prueban importando su `<script>` como módulo `data:` (la técnica de `conversacion.test.mjs`): no hay
 * navegador ni compilador de Vue, así que los `computed` y `methods` se ejecutan sobre un contexto armado acá.
 */

// Las horas se muestran en hora argentina (UTC-3) sin depender de la zona de la máquina.
process.env.TZ = 'UTC'

const aqui = dirname(fileURLToPath(import.meta.url))
const raiz = resolve(aqui, '../..')
const ruta_utils = new URL('../../src/utils/', import.meta.url).href

/** Lee un archivo del proyecto como texto. */
function leer(ruta_relativa) {
	return readFileSync(resolve(raiz, ruta_relativa), 'utf8')
}

/** Carga el util recién cuando el test lo necesita. */
async function cargar_util() {
	return await import('../../src/utils/conversacion_diagnostico.js')
}

/** Importa un texto de módulo ES como `data:` y devuelve su export por defecto. */
async function importar_script(modulo) {
	return (await import('data:text/javascript;base64,' + Buffer.from(modulo).toString('base64'))).default
}

/** El componente de la tarjeta, con sus `@/utils/...` apuntando a los archivos reales. */
async function cargar_tarjeta() {
	const script = leer('src/components/diagnosticos/conversacion/EnvioPorWhatsappWeb.vue').match(/<script>([\s\S]*?)<\/script>/)[1]
	return await importar_script(script.replace(/from '@\/utils\/([^']+)'/g, "from '" + ruta_utils + "$1.js'"))
}

/**
 * El orquestador de la conversación: se reemplazan el cliente HTTP (por el doble que el test deja en
 * `globalThis.__api_de_prueba`) y los componentes (por objetos vacíos); los demás utils son los reales.
 */
async function cargar_orquestador() {
	const script = leer('src/components/diagnosticos/conversacion/Index.vue').match(/<script>([\s\S]*?)<\/script>/)[1]
	const modulo = script
		.replace(/import api, \{ resolve_error_message \} from '@\/utils\/axios'/,
			"const api = { post: function () { return globalThis.__api_de_prueba.post.apply(null, arguments) } }\n" +
			"const resolve_error_message = function () { return 'Error de prueba' }")
		.replace(/import (\w+) from '(?:@\/components\/|\.\.?\/)[^']+\.vue'/g, 'const $1 = {}')
		.replace(/from '@\/utils\/([^']+)'/g, "from '" + ruta_utils + "$1.js'")
	return await importar_script(modulo)
}

/** Las cuatro burbujas del primer contacto, como las manda la API. */
const BURBUJAS = ['Buenas tardes', 'Soy Lucas', 'Vi tu diagnóstico', 'Te escribo por la reunión']

/** Arma un objeto `Envio` del contrato C1 con lo que cada caso quiera pisar. */
function envio_de_prueba(extra) {
	return Object.assign({
		id: 55,
		origen: 'primer_contacto',
		estado: 'no_tiene_whatsapp',
		burbujas: BURBUJAS,
		burbujas_enviadas: 0,
		programado_para: '2026-12-24T11:00:00-03:00',
		cancelable: false,
		reprogramable: false,
		reenviable: true,
	}, extra || {})
}

// ---------------------------------------------------------------------------------------------
// CA10 — qué botones muestra la tarjeta
// ---------------------------------------------------------------------------------------------

/** Contexto de la tarjeta: la prop `envio` y cada `computed` resuelto sobre ese mismo contexto. */
function contexto_de_la_tarjeta(tarjeta, envio) {
	const contexto = { envio: envio }
	Object.keys(tarjeta.computed).forEach(function (nombre) {
		Object.defineProperty(contexto, nombre, {
			get: function () {
				return tarjeta.computed[nombre].call(contexto)
			},
		})
	})
	return contexto
}

/** Qué botones de envío ofrece la tarjeta para un envío dado. */
async function botones_de(envio) {
	const contexto = contexto_de_la_tarjeta(await cargar_tarjeta(), envio)
	return { reenviar: contexto.puede_reenviar === true, reprogramar: contexto.puede_reprogramar === true }
}

test('CA10: puede_reenviar es true sólo con reenviable === true', async () => {
	const { puede_reenviar } = await cargar_util()
	assert.equal(puede_reenviar({ reenviable: true }), true)
	assert.equal(puede_reenviar({ reenviable: false }), false)
	assert.equal(puede_reenviar({ reenviable: 1 }), false)
	assert.equal(puede_reenviar({ estado: 'vencido' }), false)
	assert.equal(puede_reenviar(null), false)
})

test('CA10: con reenviable true se ofrece «Enviar estos mensajes» y no «Volver a programar»', async () => {
	assert.deepEqual(await botones_de(envio_de_prueba()), { reenviar: true, reprogramar: false })
	// Aunque la API mande las dos (vencido y fallo), nunca se muestran los dos botones a la vez.
	assert.deepEqual(await botones_de(envio_de_prueba({ estado: 'vencido', reprogramable: true })), { reenviar: true, reprogramar: false })
	assert.deepEqual(await botones_de(envio_de_prueba({ estado: 'fallo', reprogramable: true })), { reenviar: true, reprogramar: false })
})

test('CA10: sin el campo reenviable (API vieja) un vencido ofrece sólo «Volver a programar»', async () => {
	const vencido = envio_de_prueba({ estado: 'vencido', reprogramable: true })
	delete vencido.reenviable
	assert.deepEqual(await botones_de(vencido), { reenviar: false, reprogramar: true })
	const sin_ninguno = envio_de_prueba({ estado: 'fallo' })
	delete sin_ninguno.reenviable
	delete sin_ninguno.reprogramable
	assert.deepEqual(await botones_de(sin_ninguno), { reenviar: false, reprogramar: true })
})

test('CA10: con reenviable false no se ofrece ninguno de los dos', async () => {
	assert.deepEqual(await botones_de(envio_de_prueba({ estado: 'enviado', reenviable: false })), { reenviar: false, reprogramar: false })
	assert.deepEqual(
		await botones_de(envio_de_prueba({ origen: 'confirmacion_reunion', estado: 'vencido', reenviable: false, reprogramable: false })),
		{ reenviar: false, reprogramar: false }
	)
})

test('CA10: el template tiene el botón «Enviar estos mensajes», lo deshabilita mientras está ocupado y emite reenviar', async () => {
	const fuente = leer('src/components/diagnosticos/conversacion/EnvioPorWhatsappWeb.vue')
	const template = fuente.match(/<template>([\s\S]*)<\/template>/)[1]
	const boton = (template.match(/<button\b[\s\S]*?<\/button>/g) || []).filter(function (etiqueta) {
		return etiqueta.indexOf('Enviar estos mensajes') !== -1
	})
	assert.equal(boton.length, 1, 'falta el botón «Enviar estos mensajes»')
	assert.match(boton[0], /v-if="puede_reenviar"/)
	assert.match(boton[0], /:disabled="ocupado"/)
	assert.match(boton[0], /@click="\$emit\('reenviar', envio\)"/)
	assert.match(boton[0], /class="btn btn-primary btn-sm conv-envio__accion"/)
	// La barra de botones tiene que aparecer aunque el de reenviar sea el único.
	assert.match(template, /<div v-if="[^"]*puede_reenviar[^"]*" class="conv-envio__acciones">/)
	const tarjeta = await cargar_tarjeta()
	assert.ok(tarjeta.emits.indexOf('reenviar') !== -1, 'la tarjeta no declara el evento reenviar')
})

// ---------------------------------------------------------------------------------------------
// CA11 — textos de confirmación
// ---------------------------------------------------------------------------------------------

test('CA11: un incierto a medias avisa cuántos salieron y que se mandan todos de nuevo', async () => {
	const { texto_de_confirmacion_de_reenvio } = await cargar_util()
	assert.equal(
		texto_de_confirmacion_de_reenvio(envio_de_prueba({ estado: 'incierto', burbujas_enviadas: 2 }), false),
		'Ya salieron 2 de 4 mensajes. Si seguís, se mandan los 4 de nuevo. ¿Enviarlos igual?'
	)
})

test('CA11: un incierto sin avance conocido (o completo) pide revisar el chat', async () => {
	const { texto_de_confirmacion_de_reenvio } = await cargar_util()
	const texto = 'No sabemos si estos mensajes ya le llegaron: revisá el chat antes. Si seguís, se mandan de nuevo. ¿Enviarlos igual?'
	assert.equal(texto_de_confirmacion_de_reenvio(envio_de_prueba({ estado: 'incierto', burbujas_enviadas: 0 }), false), texto)
	assert.equal(texto_de_confirmacion_de_reenvio(envio_de_prueba({ estado: 'incierto', burbujas_enviadas: 4 }), true), texto)
})

test('CA11: cada omitido y el cancelado tienen su texto, con o sin charla', async () => {
	const { texto_de_confirmacion_de_reenvio } = await cargar_util()
	const esperados = {
		omitido_ya_contactado: 'Ya le habías escrito a este lead. ¿Enviarle igual estos mensajes?',
		omitido_ya_escribio: 'El lead ya te escribió. ¿Enviarle igual estos mensajes?',
		omitido_duplicado: 'Ya había un envío igual para este teléfono. ¿Enviar igual estos mensajes?',
		cancelado: 'Este envío se canceló. ¿Enviar igual estos mensajes?',
	}
	Object.keys(esperados).forEach(function (estado) {
		assert.equal(texto_de_confirmacion_de_reenvio(envio_de_prueba({ estado: estado }), false), esperados[estado], estado)
		assert.equal(texto_de_confirmacion_de_reenvio(envio_de_prueba({ estado: estado }), true), esperados[estado], estado)
	})
})

test('CA11: no_tiene_whatsapp, fallo y vencido no confirman sin charla y avisan si ya hay mensajes en el chat', async () => {
	const { texto_de_confirmacion_de_reenvio } = await cargar_util()
	;['no_tiene_whatsapp', 'fallo', 'vencido'].forEach(function (estado) {
		assert.equal(texto_de_confirmacion_de_reenvio(envio_de_prueba({ estado: estado }), false), '', estado)
		assert.equal(
			texto_de_confirmacion_de_reenvio(envio_de_prueba({ estado: estado }), true),
			'Ya hay mensajes en este chat. ¿Enviarle igual estos mensajes?',
			estado
		)
	})
})

// ---------------------------------------------------------------------------------------------
// CA12 — el panel confirma y hace un solo pedido
// ---------------------------------------------------------------------------------------------

/**
 * Contexto del orquestador para ejecutar sus métodos sin montar Vue: su `data()`, sus métodos ligados al contexto y
 * dobles para el cliente HTTP, `window.confirm` y la recarga del panel.
 *
 * @param {{confirmar: (boolean|undefined)}} opciones Qué contesta `window.confirm`.
 */
async function montar_orquestador(opciones) {
	const orquestador = await cargar_orquestador()
	const registro = { pedidos: [], confirmaciones: [], recargas: 0 }
	const contexto = Object.assign({}, orquestador.data.call({}), { cuestionario: { id: 7 }, $refs: {}, $emit: function () {} })
	Object.keys(orquestador.methods).forEach(function (nombre) {
		contexto[nombre] = orquestador.methods[nombre].bind(contexto)
	})
	contexto.recargar_panel = function () {
		registro.recargas += 1
	}
	globalThis.window = {
		confirm: function (texto) {
			registro.confirmaciones.push(texto)
			return !opciones || opciones.confirmar !== false
		},
	}
	// Cada POST queda pendiente hasta que el test lo resuelve o lo rechaza: así se puede probar el segundo click.
	globalThis.__api_de_prueba = {
		post: function (url, cuerpo, config) {
			return new Promise(function (resolver, rechazar) {
				registro.pedidos.push({ url: url, cuerpo: cuerpo, config: config, resolver: resolver, rechazar: rechazar })
			})
		},
	}
	return { contexto: contexto, registro: registro }
}

/** Deja correr los `.then`/`.catch` pendientes. */
function esperar_respuestas() {
	return new Promise(function (resolver) {
		setTimeout(resolver, 0)
	})
}

test('CA12: cancelar la confirmación no hace ningún pedido', async () => {
	const { contexto, registro } = await montar_orquestador({ confirmar: false })
	contexto.reenviar_envio(envio_de_prueba({ estado: 'omitido_ya_escribio' }))
	assert.deepEqual(registro.confirmaciones, ['El lead ya te escribió. ¿Enviarle igual estos mensajes?'])
	assert.equal(registro.pedidos.length, 0)
	assert.equal(contexto.envio_ocupado, null)
})

test('CA12: al aceptar hace un POST con forzar y un segundo click en vuelo no hace otro', async () => {
	const { contexto, registro } = await montar_orquestador()
	const envio = envio_de_prueba({ estado: 'omitido_ya_contactado' })
	contexto.aviso = 'Mensaje enviado.'
	contexto.error_de_envio_de_tarjeta = 'error viejo'

	contexto.reenviar_envio(envio)
	contexto.reenviar_envio(envio)

	assert.equal(registro.pedidos.length, 1)
	assert.equal(registro.confirmaciones.length, 1, 'el segundo click volvió a preguntar')
	assert.equal(registro.pedidos[0].url, '/cuestionarios/7/envios-web/55/reprogramar')
	assert.deepEqual(registro.pedidos[0].cuerpo, { forzar: true })
	assert.deepEqual(registro.pedidos[0].config, { silent_error: true })
	assert.equal(contexto.envio_ocupado, 55)
	assert.equal(contexto.aviso, '')
	assert.equal(contexto.error_de_envio_de_tarjeta, '')

	// La respuesta trae el envío programado para ya: se avisa que quedó en la cola y se relee la conversación.
	registro.pedidos[0].resolver({ status: 200, data: { envio: envio_de_prueba({ estado: 'programado', programado_para: new Date().toISOString() }) } })
	await esperar_respuestas()
	assert.equal(contexto.envio_ocupado, null)
	assert.equal(contexto.aviso, 'Quedó en la cola de WhatsApp Web: sale en unos minutos.')
	assert.equal(registro.recargas, 1)
})

test('CA12: sin nada que confirmar manda directo, y si la API rechaza muestra el error y relee', async () => {
	const { contexto, registro } = await montar_orquestador()
	contexto.reenviar_envio(envio_de_prueba({ estado: 'no_tiene_whatsapp' }))
	assert.equal(registro.confirmaciones.length, 0)
	assert.equal(registro.pedidos.length, 1)

	registro.pedidos[0].rechazar({ response: { status: 409, data: { message: 'Este envío ya salió o está en camino.', code: 'no_reprogramable' } } })
	await esperar_respuestas()
	assert.equal(contexto.envio_ocupado, null)
	assert.notEqual(contexto.error_de_envio_de_tarjeta, '')
	assert.equal(contexto.aviso, '')
	assert.equal(registro.recargas, 1)
})

test('CA12: el panel sabe si hay charla por los mensajes de la conversación y lo avisa antes de mandar', async () => {
	const { contexto, registro } = await montar_orquestador({ confirmar: false })
	contexto.al_cargar({ mensajes: [{ id: 1 }] })
	assert.equal(contexto.hay_charla, true)
	contexto.reenviar_envio(envio_de_prueba({ estado: 'vencido' }))
	assert.deepEqual(registro.confirmaciones, ['Ya hay mensajes en este chat. ¿Enviarle igual estos mensajes?'])
	assert.equal(registro.pedidos.length, 0)

	contexto.al_cargar({ mensajes: [] })
	assert.equal(contexto.hay_charla, false)
})

test('CA12: las dos apariciones de la tarjeta (inicio y final del hilo) escuchan @reenviar', function () {
	const fuente = leer('src/components/diagnosticos/conversacion/Index.vue')
	const tarjetas = fuente.match(/<envio-por-whatsapp-web[\s\S]*?\/>/g) || []
	assert.equal(tarjetas.length, 2)
	tarjetas.forEach(function (tarjeta) {
		assert.match(tarjeta, /@reenviar="reenviar_envio"/)
	})
})

// ---------------------------------------------------------------------------------------------
// CA9 — marca «Programado» del listado
// ---------------------------------------------------------------------------------------------

test('CA9: un primer contacto forzado y programado se marca «Programado» aunque el lead haya respondido', async () => {
	const { marcas_de_whatsapp } = await cargar_util()
	assert.deepEqual(
		marcas_de_whatsapp({ whatsapp: { respondio: true, sugerencia_lista: false, primer_contacto: 'programado', primer_contacto_forzado: true } }),
		['Respondió', 'Programado']
	)
	assert.deepEqual(
		marcas_de_whatsapp({ whatsapp: { respondio: true, sugerencia_lista: false, primer_contacto: 'programado', primer_contacto_forzado: false } }),
		['Respondió']
	)
	assert.deepEqual(
		marcas_de_whatsapp({ whatsapp: { respondio: true, sugerencia_lista: false, primer_contacto: 'programado' } }),
		['Respondió']
	)
})
