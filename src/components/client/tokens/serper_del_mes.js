/**
 * Lógica pura de lo que cuestan las búsquedas en internet (Serper) en el admin.
 * Misión serper-cobro-por-negocio, CA15. Sin dependencias de Vue: la usan TokensTab.vue,
 * Tokens.vue, ConsumoSerper.vue y AiPlansConfig.vue.
 */

/** Tope máximo aceptado para el costo por consulta, en dólares (la misma regla que aplica admin-api). */
const COSTO_POR_CONSULTA_MAXIMO = 1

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
 * Renglón «Búsquedas en internet este mes» de la pestaña Tokens del cliente.
 * Compatible hacia atrás: un admin-api viejo no manda `gasto_del_mes.serper` y entonces no se muestra nada.
 *
 * @param {Object|null|undefined} gasto_del_mes Bloque `gasto_del_mes` de GET client/{id}/tokens.
 * @returns {{consultas: number, costo_usd: number}|null} null si no vino el bloque.
 */
export function renglon_serper(gasto_del_mes) {
	// Sin gasto del mes, o sin el bloque serper, no hay renglón que mostrar.
	if (!gasto_del_mes || typeof gasto_del_mes !== 'object') {
		return null
	}
	const bloque = gasto_del_mes.serper
	if (!bloque || typeof bloque !== 'object') {
		return null
	}
	return {
		consultas: numero_o_cero(bloque.consultas),
		costo_usd: numero_o_cero(bloque.costo_usd),
	}
}

/**
 * Valida el costo por consulta que escribe Lucas en Paquetes de IA: número entre 0 y 1 inclusive.
 * Un campo vacío, un texto o null NO son válidos (para volver al valor por defecto hay un botón aparte).
 *
 * @param {*} valor Lo que hay en el input (número o texto).
 * @returns {boolean}
 */
export function costo_por_consulta_valido(valor) {
	// Vacío o nulo: Number('') da 0 y engañaría, así que se descarta antes.
	if (valor === null || valor === undefined || (typeof valor === 'string' && valor.trim() === '')) {
		return false
	}
	const numero = Number(valor)
	return Number.isFinite(numero) && numero >= 0 && numero <= COSTO_POR_CONSULTA_MAXIMO
}

/**
 * Dólares de Serper listos para mostrar: entre 2 y 4 decimales, para que US$ 0,011 no se vea como US$ 0,01.
 * null o ausente se muestra como guion (no se sabe), nunca como cero.
 *
 * @param {number|string|null|undefined} valor
 * @returns {string}
 */
export function usd_serper_visible(valor) {
	if (valor === null || valor === undefined || valor === '') {
		return '—'
	}
	const numero = Number(valor)
	if (!Number.isFinite(numero)) {
		return '—'
	}
	return 'US$ ' + numero.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
}
