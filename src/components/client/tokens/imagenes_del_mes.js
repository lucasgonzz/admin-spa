/**
 * Lógica pura de lo que consumen las imágenes de OpenAI dentro del saldo mensual de IA, y del precio de un
 * paquete (en pesos o en dólares) tal como se muestra en el admin. Misión saldo-mensual-agentes, CA16.
 * Sin dependencias de Vue: la usan TokensTab.vue y Tokens.vue.
 *
 * Contrato aditivo (§12.3): un admin-api viejo no manda `gasto_del_mes.imagenes` ni `tokens/resumen.imagenes`
 * ni `ai_plans[].precio_ars`, y entonces no se muestra nada nuevo.
 */

/**
 * Convierte un valor del contrato en número finito; si no lo es, devuelve 0.
 *
 * @param {*} valor Número, texto numérico, null o cualquier otra cosa.
 * @returns {number}
 */
function numero_o_cero(valor) {
	const numero = Number(valor)
	return Number.isFinite(numero) ? numero : 0
}

/**
 * Tokens reales de entrada y salida de las imágenes, tal como los manda admin-api en `gasto_del_mes.imagenes`
 * o en `tokens/resumen.imagenes`. Aparte de `renglon_imagenes` e `imagenes_del_resumen` para no cambiar su forma.
 * Sin valor informado (API anterior o imagen sin uso) no se agrega la clave: no se inventan ceros.
 *
 * @param {Object|null|undefined} origen `gasto_del_mes` o cuerpo de `tokens/resumen`.
 * @returns {{tokens_entrada?: number, tokens_salida?: number}}
 */
export function tokens_reales_imagenes(origen) {
	const extra = {}
	const bloque = origen && typeof origen === 'object' ? origen.imagenes : null
	if (!bloque || typeof bloque !== 'object') {
		return extra
	}
	for (const clave of ['tokens_entrada', 'tokens_salida']) {
		const crudo = bloque[clave]
		if (crudo !== null && crudo !== undefined && crudo !== '' && Number.isFinite(Number(crudo))) {
			extra[clave] = Number(crudo)
		}
	}
	return extra
}

/**
 * Texto de los tokens reales de las imágenes: «1.200 tokens de entrada · 4.000 de salida».
 *
 * @param {{tokens_entrada?: number, tokens_salida?: number}|null|undefined} bloque Salida de `tokens_reales_imagenes`.
 * @returns {string} Vacío si no vino ninguno de los dos.
 */
export function texto_tokens_imagenes(bloque) {
	if (!bloque || typeof bloque !== 'object') {
		return ''
	}
	const entrada = Number.isFinite(bloque.tokens_entrada)
	const salida = Number.isFinite(bloque.tokens_salida)
	if (entrada && salida) {
		return bloque.tokens_entrada.toLocaleString('es-AR') + ' tokens de entrada · ' + bloque.tokens_salida.toLocaleString('es-AR') + ' de salida'
	}
	if (entrada) {
		return bloque.tokens_entrada.toLocaleString('es-AR') + ' tokens de entrada'
	}
	if (salida) {
		return bloque.tokens_salida.toLocaleString('es-AR') + ' tokens de salida'
	}
	return ''
}

/**
 * Dólares para mostrar: entre 2 y 4 decimales, para que un costo chico no se vea como cero.
 *
 * @param {number} valor
 * @returns {string} Por ejemplo «US$ 0,10».
 */
function usd_visible(valor) {
	return 'US$ ' + Number(valor).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
}

/**
 * Renglón «Imágenes generadas este mes» de la pestaña Tokens del cliente.
 *
 * @param {Object|null|undefined} gasto_del_mes Bloque `gasto_del_mes` de GET client/{id}/tokens.
 * @returns {{cantidad: number, costo_usd: number, sin_uso_informado: number}|null} null si no vino el bloque.
 */
export function renglon_imagenes(gasto_del_mes) {
	if (!gasto_del_mes || typeof gasto_del_mes !== 'object') {
		return null
	}
	const bloque = gasto_del_mes.imagenes
	if (!bloque || typeof bloque !== 'object') {
		return null
	}
	return {
		cantidad: numero_o_cero(bloque.cantidad),
		costo_usd: numero_o_cero(bloque.costo_usd),
		sin_uso_informado: numero_o_cero(bloque.sin_uso_informado),
	}
}

/**
 * Texto del renglón de imágenes: «Imágenes generadas este mes: N · US$ X».
 *
 * @param {{cantidad: number, costo_usd: number}} renglon Salida de `renglon_imagenes`.
 * @returns {string}
 */
export function texto_renglon_imagenes(renglon) {
	return 'Imágenes generadas este mes: ' + renglon.cantidad.toLocaleString('es-AR') + ' · ' + usd_visible(renglon.costo_usd)
}

/**
 * Cifra y tabla por negocio de imágenes de la vista /tokens.
 *
 * @param {Object|null|undefined} resumen Cuerpo de `tokens/resumen`.
 * @returns {{cantidad: number, costo_usd: number, por_cliente: Array<Object>}|null} null si no vino `imagenes`.
 */
export function imagenes_del_resumen(resumen) {
	if (!resumen || typeof resumen !== 'object') {
		return null
	}
	const bloque = resumen.imagenes
	if (!bloque || typeof bloque !== 'object') {
		return null
	}
	return {
		cantidad: numero_o_cero(bloque.cantidad),
		costo_usd: numero_o_cero(bloque.costo_usd),
		por_cliente: Array.isArray(bloque.por_cliente) ? bloque.por_cliente : [],
	}
}

/**
 * Precio de un paquete para el selector de la pestaña Tokens: pesos si tiene mensualidad fija (`precio_ars` > 0),
 * dólares si no (paquetes viejos o API que no manda `precio_ars`).
 *
 * @param {{precio_ars: (number|string|null|undefined), precio_usd: (number|string|null|undefined)}} paquete
 * @returns {string} «$ 25.000» o «US$ 100,00».
 */
export function precio_del_paquete_visible(paquete) {
	const pesos = Number(paquete && paquete.precio_ars)
	if (Number.isFinite(pesos) && pesos > 0) {
		return '$ ' + pesos.toLocaleString('es-AR', { maximumFractionDigits: 2 })
	}
	// Dólares con dos decimales, igual que el selector de siempre.
	return 'US$ ' + numero_o_cero(paquete && paquete.precio_usd).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
