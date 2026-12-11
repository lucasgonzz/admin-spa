/**
 * Etiqueta de rol de una fila de «Por persona» (pestaña Tokens del cliente).
 * Misión asistente-empleados, CA20. Función pura, sin dependencias de Vue.
 */

/**
 * Textos visibles por cada rol que informa empresa-api en `por_persona[].rol`.
 * Cualquier otro valor (null, ausente, desconocido) no muestra etiqueta.
 */
const ETIQUETAS_POR_ROL = {
	dueno: 'Dueño',
	empleado: 'Empleado',
}

/**
 * Devuelve la etiqueta a mostrar al lado del nombre de una persona.
 * Compatible hacia atrás: una fila sin `rol` (empresa viejo) o de procesos automáticos
 * (`rol` null) devuelve cadena vacía.
 *
 * @param {Object|null|undefined} fila Fila de `por_persona[]`.
 * @returns {string} 'Dueño', 'Empleado' o '' si no hay que mostrar nada.
 */
export function etiqueta_de_rol(fila) {
	// Sin fila no hay rol que mostrar.
	if (!fila || typeof fila.rol !== 'string') {
		return ''
	}
	// hasOwnProperty evita que un rol como 'constructor' herede del prototipo.
	return Object.prototype.hasOwnProperty.call(ETIQUETAS_POR_ROL, fila.rol) ? ETIQUETAS_POR_ROL[fila.rol] : ''
}
