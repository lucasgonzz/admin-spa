/**
 * Nombres legibles de los procesos de IA y resumen del gasto en embeddings de OpenAI
 * (pantallas de Tokens del admin: solapa del cliente y vista global).
 * Misión costo-embeddings-cobro. Funciones puras, sin dependencias de Vue.
 */

/**
 * Nombre en español de cada proceso (slug) que empresa-api graba en el consumo de IA.
 * Un slug que no esté acá se muestra tal cual (ver `nombre_de_proceso`).
 */
export const NOMBRES_DE_PROCESO = {
	chat_mensaje: 'Chat con el asistente',
	chat_titulo: 'Título de conversación del chat',
	chat_hilo: 'Agrupar chat por tema',
	chat_transcripcion_foto: 'Leer fotos en el chat',
	transcripcion_audio: 'Transcribir audios',
	agente_sueno: 'Memoria del asistente (consolidación)',
	whatsapp_respuesta: 'Respuestas del agente de WhatsApp',
	whatsapp_sugerencia: 'Sugerencias de respuesta de WhatsApp',
	whatsapp_simulacion_prueba: 'Simulación de WhatsApp (prueba)',
	whatsapp_resumen: 'Resumen de chat de WhatsApp',
	embeddings_articulos: 'Embeddings: indexar catálogo',
	embeddings_busqueda: 'Embeddings: búsqueda',
	import_excel_articulos: 'Importar artículos desde Excel',
	import_excel_clientes: 'Importar clientes desde Excel',
	import_excel_proveedores: 'Importar proveedores desde Excel',
	import_excel_relaciones: 'Importar Excel: relaciones parecidas',
	import_pdf_articulos: 'Importar artículos desde PDF',
	escaneo_factura_compra: 'Escanear factura de compra',
	validacion_imagen_articulo: 'Validar imagen de artículo',
	validacion_imagen_categoria: 'Validar imagen de categoría',
	descripcion_articulo: 'Descripción de artículo',
	ficha_articulo_extraccion: 'Ficha de artículo: extracción web',
	maridaje_extraccion: 'Maridaje: extracción web',
	ficha_producto_extraccion: 'Ficha de producto: extracción',
	ficha_producto_categoria: 'Ficha de producto: categoría',
	paleta_logo: 'Paleta de colores del logo',
	busqueda_medidas: 'Búsqueda de medidas',
	busqueda_codigo_barras: 'Búsqueda por código de barras',
	busqueda_codigo_barras_off: 'Búsqueda por código de barras (Open Food Facts)',
	actividad_cliente: 'Resumen de actividad de clientes',
	sugerencia_oferta: 'Sugerencia de ofertas a clientes',
	resumen_sugerencia_compra: 'Resumen de sugerencia de compra',
	resumen_sugerencia_stock: 'Resumen de sugerencia de stock',
}

/** Prefijo que identifica a los procesos de embeddings. */
const PREFIJO_EMBEDDINGS = 'embeddings_'

/**
 * Nombre a mostrar de un proceso de IA.
 *
 * @param {string|null|undefined} proceso Slug del proceso (`por_proceso[].proceso`).
 * @returns {string} '(sin acción)' si viene vacío, el nombre legible si se conoce,
 *   o el slug tal cual si es nuevo (nunca se esconde ni se inventa).
 */
export function nombre_de_proceso(proceso) {
	// Sin slug (o sólo espacios) no hay acción que nombrar.
	if (typeof proceso !== 'string' || proceso.trim() === '') {
		return '(sin acción)'
	}
	// hasOwnProperty evita que 'constructor' o 'toString' se tomen como slugs conocidos.
	return Object.prototype.hasOwnProperty.call(NOMBRES_DE_PROCESO, proceso) ? NOMBRES_DE_PROCESO[proceso] : proceso
}

/**
 * Indica si un proceso es de embeddings (empieza con 'embeddings_', en minúscula).
 *
 * @param {*} proceso Slug del proceso.
 * @returns {boolean}
 */
export function es_proceso_de_embeddings(proceso) {
	return typeof proceso === 'string' && proceso.indexOf(PREFIJO_EMBEDDINGS) === 0
}

/**
 * Redondea a 6 decimales para que las sumas de costos en dólares no arrastren ruido de coma
 * flotante (0.0714 + 0.0004 daría 0.07180000000000001).
 *
 * @param {number} valor
 * @returns {number}
 */
function redondear_costo(valor) {
	return Math.round(valor * 1e6) / 1e6
}

/**
 * Arma una "parte" del resumen (una fila de embeddings) con su nombre legible.
 *
 * @param {string} proceso Slug del proceso.
 * @returns {{proceso: string, nombre: string, llamadas: number, tokens: number, costo_usd: (number|null)}}
 */
function parte_vacia(proceso) {
	return { proceso: proceso, nombre: nombre_de_proceso(proceso), llamadas: 0, tokens: 0, costo_usd: null }
}

/**
 * Resume el gasto en embeddings a partir de `por_proceso[]` (misma forma en la solapa del
 * cliente y en la vista global).
 *
 * Regla del costo (igual que admin-api): `null` significa "no sé cuánto costó" y 0 significa
 * "no costó nada". El total es null si no hay filas o si TODAS tienen costo null; si algunas
 * tienen precio y otras no, es la suma parcial y `costo_parcial` queda en true.
 *
 * @param {Array|*} por_proceso Filas de consumo por proceso; cualquier otra cosa da un resumen vacío.
 * @returns {{
 *   hay_consumo: boolean, llamadas: number, tokens: number, costo_usd: (number|null),
 *   costo_parcial: boolean, modelos_sin_precio: string[],
 *   indexar: (Object|null), busqueda: (Object|null), otros: Object[]
 * }}
 */
export function resumen_de_embeddings(por_proceso) {
	// Resumen que se va completando; con entrada inválida se devuelve así, vacío.
	const resumen = {
		hay_consumo: false,
		llamadas: 0,
		tokens: 0,
		costo_usd: null,
		costo_parcial: false,
		modelos_sin_precio: [],
		indexar: null,
		busqueda: null,
		otros: [],
	}
	if (!Array.isArray(por_proceso)) {
		return resumen
	}

	// Suma de los costos que sí tienen precio, y contadores de filas con y sin costo.
	let suma_costo = 0
	let filas_con_costo = 0
	let filas_sin_costo = 0

	por_proceso.forEach(function (fila) {
		// Se ignoran filas nulas, sin slug de texto o que no son de embeddings.
		if (!fila || !es_proceso_de_embeddings(fila.proceso)) {
			return
		}
		resumen.hay_consumo = true

		// Parte donde se acumula esta fila: indexar, búsqueda u otro embeddings_*.
		let parte = null
		if (fila.proceso === 'embeddings_articulos') {
			resumen.indexar = resumen.indexar || parte_vacia(fila.proceso)
			parte = resumen.indexar
		} else if (fila.proceso === 'embeddings_busqueda') {
			resumen.busqueda = resumen.busqueda || parte_vacia(fila.proceso)
			parte = resumen.busqueda
		} else {
			// Si el mismo slug vino dos veces se suma en la misma parte.
			parte = resumen.otros.find(function (otra) {
				return otra.proceso === fila.proceso
			})
			if (!parte) {
				parte = parte_vacia(fila.proceso)
				resumen.otros.push(parte)
			}
		}

		const llamadas = Number(fila.llamadas) || 0
		const tokens = Number(fila.tokens) || 0
		parte.llamadas += llamadas
		parte.tokens += tokens
		resumen.llamadas += llamadas
		resumen.tokens += tokens

		// Costo: null (o ausente) = desconocido; un número (incluido 0) = conocido.
		if (fila.costo_usd === null || fila.costo_usd === undefined) {
			filas_sin_costo++
		} else {
			const costo = Number(fila.costo_usd) || 0
			filas_con_costo++
			suma_costo += costo
			parte.costo_usd = redondear_costo((parte.costo_usd || 0) + costo)
		}

		// Unión sin repetidos de los modelos que no tienen precio cargado.
		if (Array.isArray(fila.modelos_sin_precio)) {
			fila.modelos_sin_precio.forEach(function (modelo) {
				if (resumen.modelos_sin_precio.indexOf(modelo) === -1) {
					resumen.modelos_sin_precio.push(modelo)
				}
			})
		}
	})

	// Total: null si ninguna fila tenía costo; parcial si faltaba el costo de alguna.
	resumen.costo_usd = filas_con_costo > 0 ? redondear_costo(suma_costo) : null
	resumen.costo_parcial = filas_con_costo > 0 && filas_sin_costo > 0
	return resumen
}
