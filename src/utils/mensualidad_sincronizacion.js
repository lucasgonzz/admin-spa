/**
 * Sincronización de la mensualidad con el sistema del cliente (misión cobranza-sincronia-y-bloqueo, 30/11/2026).
 *
 * Principio: el admin DECIDE lo que se cobra (fecha, módulos, bloqueo) y lo ENVÍA; el sistema del cliente INFORMA
 * lo que es suyo (empleados, qué módulos tiene funcionando). «Traer» nunca pisa una decisión del admin.
 *
 * Contrato interno admin-api → admin-spa (§5.4 del plan):
 *   GET/PUT client/{id}/mensualidad            → estado: bloquear_sistema, cantidad_empleados_traida_at, ultimo_envio,
 *                                                 bloqueo_en_cliente, nunca_se_envio, cambios_sin_enviar
 *   POST .../mensualidad/sincronizar-empleados → soportado, cantidad_empleados, snapshot, estado, motivo, reintentable
 *   POST .../mensualidad/actualizar-en-cliente → soportado, motivo, reintentable, enviado_at, enviado, aplicado, avisos
 *
 * Funciones puras (sin Vue ni red) para probarlas con `node --test`; MensualidadTab.vue sólo las usa.
 */

/**
 * Campos que el admin manda al sistema del cliente en «Enviar al sistema del cliente». Es el mismo subconjunto que
 * devuelve el backend en `cambios_sin_enviar`. `cantidad_empleados` NO está: es un dato que viene del cliente.
 */
export const CAMPOS_ENVIADOS = [
	'payment_expired_at',
	'tiene_ecommerce',
	'tiene_mercado_libre',
	'tiene_tienda_nube',
	'bloquear_sistema',
	'precio_plan',
	'precio_por_cuenta',
	'precio_ecommerce',
	'precio_mercado_libre',
	'precio_tienda_nube',
]

/** Nombre legible de cada campo enviado (para los avisos «Cambios sin guardar: Fecha, …»). */
const ETIQUETAS_DE_CAMPOS = {
	payment_expired_at: 'Fecha de próximo pago',
	tiene_ecommerce: 'Ecommerce',
	tiene_mercado_libre: 'Mercado Libre',
	tiene_tienda_nube: 'Tienda Nube',
	bloquear_sistema: 'Bloqueo del sistema',
	precio_plan: 'Precio del plan',
	precio_por_cuenta: 'Precio por cuenta',
	precio_ecommerce: 'Precio de Ecommerce',
	precio_mercado_libre: 'Precio de Mercado Libre',
	precio_tienda_nube: 'Precio de Tienda Nube',
}

/** Campos booleanos: se comparan como true/false (ausente = false). */
const CAMPOS_BOOLEANOS = ['tiene_ecommerce', 'tiene_mercado_libre', 'tiene_tienda_nube', 'bloquear_sistema']

/** Módulos que informa el sistema del cliente: clave del snapshot → clave del formulario y nombre legible. */
const MODULOS = [
	{ modulo: 'ecommerce', clave: 'tiene_ecommerce', nombre: 'Ecommerce' },
	{ modulo: 'mercado_libre', clave: 'tiene_mercado_libre', nombre: 'Mercado Libre' },
	{ modulo: 'tienda_nube', clave: 'tiene_tienda_nube', nombre: 'Tienda Nube' },
]

/**
 * Texto legible de un campo enviado.
 * @param {string} clave Clave del campo (ver CAMPOS_ENVIADOS).
 * @returns {string} La etiqueta, o la misma clave si no se conoce.
 */
export function etiqueta_de_campo(clave) {
	return ETIQUETAS_DE_CAMPOS[clave] || clave
}

/**
 * Normaliza el valor de un campo para compararlo: booleanos a true/false, fecha a YYYY-MM-DD, precios a número
 * y vacío/null/undefined a null.
 * @param {string} clave Clave del campo.
 * @param {*} valor Valor tal cual está en el formulario o en lo guardado.
 * @returns {boolean|string|number|null}
 */
function normalizar_valor(clave, valor) {
	if (CAMPOS_BOOLEANOS.indexOf(clave) !== -1) {
		return !!valor
	}
	if (valor === null || valor === undefined || valor === '') {
		return null
	}
	if (clave === 'payment_expired_at') {
		// La fecha del backend puede venir con hora ISO; sólo importa el día.
		return String(valor).slice(0, 10)
	}
	return Number(valor)
}

/**
 * Campos enviables que el formulario cambió y todavía no se guardaron en el admin. Sirve para avisar antes de
 * enviar (el envío manda lo guardado, no lo que se ve) e ignora `cantidad_empleados`.
 * @param {Object} form Formulario actual de la pestaña.
 * @param {Object|null} guardado Estado guardado (último snapshot del backend).
 * @returns {string[]} Claves de CAMPOS_ENVIADOS que difieren; vacío si no hay con qué comparar.
 */
export function campos_sin_guardar(form, guardado) {
	if (!form || !guardado) {
		return []
	}
	return CAMPOS_ENVIADOS.filter(function (clave) {
		return normalizar_valor(clave, form[clave]) !== normalizar_valor(clave, guardado[clave])
	})
}

/**
 * ¿El motivo del fallo es permanente? Sólo la falta de configuración y una versión anterior del sistema del
 * cliente deshabilitan los botones; un error transitorio (conexión, 5xx, datos inválidos) deja reintentar.
 * @param {string|null|undefined} motivo Motivo devuelto por el backend.
 * @returns {boolean}
 */
export function deshabilita_sincronizacion(motivo) {
	return motivo === 'sin_configuracion' || motivo === 'version_anterior'
}

/**
 * Texto claro (sin jerga técnica) de un fallo de sincronización.
 * @param {string|null|undefined} motivo Motivo devuelto por el backend (sin_configuracion, version_anterior, …).
 * @param {string|null|undefined} error Mensaje del backend; se conserva el detalle en datos_invalidos y motivos desconocidos.
 * @returns {string}
 */
export function texto_del_motivo(motivo, error) {
	switch (motivo) {
		case 'sin_configuracion':
			return 'Este cliente no tiene cargada la dirección o la clave de su sistema, así que no se puede sincronizar. Cargalos en su ficha.'
		case 'version_anterior':
			return 'El sistema de este cliente tiene una versión anterior que todavía no incluye esta función. Se habilita cuando instale la versión nueva.'
		case 'clave_invalida':
			return 'El sistema del cliente rechazó la clave de acceso del admin. Revisá la clave cargada en su ficha.'
		case 'datos_invalidos':
			// El backend suele traer ya la frase completa («El sistema del cliente rechazó los datos: …»): no se repite el prefijo.
			if (error && /rechaz/i.test(error)) {
				return error
			}
			return 'El sistema del cliente rechazó los datos enviados' + (error ? ': ' + error : '.')
		case 'error_del_cliente':
			return 'El sistema del cliente tuvo un error al responder. Probá de nuevo en unos minutos.'
		case 'sin_conexion':
			return 'No se pudo conectar con el sistema del cliente. Revisá que esté en línea y probá de nuevo.'
		default:
			return error || 'No se pudo completar la sincronización con el sistema del cliente.'
	}
}

/**
 * Fecha YYYY-MM-DD (o ISO con hora) a dd/mm/aaaa sin pasar por Date (evita el corrimiento por zona horaria).
 * @param {string|null|undefined} valor
 * @returns {string} Cadena vacía si no hay fecha.
 */
function fecha_corta(valor) {
	if (!valor) {
		return ''
	}
	const partes = String(valor).slice(0, 10).split('-')
	if (partes.length !== 3) {
		return String(valor)
	}
	return partes[2] + '/' + partes[1] + '/' + partes[0]
}

/**
 * Monto con separador de miles argentino, sin depender del ICU de la plataforma.
 * @param {number|string} valor
 * @returns {string} Ej. "16.000".
 */
function formato_monto(valor) {
	const entero = Math.round(Number(valor || 0))
	return String(entero).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/**
 * Línea de resultado de «Enviar al sistema del cliente», para dejarla visible después de cerrar el toast.
 * Dice «BLOQUEADO» sólo si el cliente lo confirmó (`aplicado.bloqueo === true`); si se pidió bloquear y el cliente
 * no lo confirmó (`aplicado.bloqueo === null`) avisa que su versión es anterior.
 * @param {Object} respuesta Respuesta de POST .../actualizar-en-cliente.
 * @returns {string}
 */
export function texto_resultado_envio(respuesta) {
	const res = respuesta || {}
	if (!res.soportado) {
		return texto_del_motivo(res.motivo, res.error)
	}
	const aplicado = res.aplicado || {}
	const enviado = res.enviado || {}
	const partes = []
	// La fecha sólo se menciona si el cliente la aplicó (o no hay detalle y viene la del admin).
	if (res.payment_expired_at && aplicado.fecha !== false) {
		partes.push('próximo pago ' + fecha_corta(res.payment_expired_at))
	}
	const total = aplicado.total_mensualidad !== null && aplicado.total_mensualidad !== undefined
		? aplicado.total_mensualidad
		: res.total_mensualidad
	if (total !== null && total !== undefined) {
		partes.push('total $' + formato_monto(total))
	}
	if (aplicado.bloqueo === true) {
		partes.push('sistema BLOQUEADO')
	} else if (aplicado.bloqueo === false) {
		partes.push('sistema habilitado')
	}
	let texto = 'Aplicado en el sistema del cliente' + (partes.length ? ': ' + partes.join(', ') : '') + '.'
	// Se pidió bloquear y el cliente no lo confirmó: tiene una versión anterior que ignora el bloqueo.
	if (enviado.bloquear_sistema === true && aplicado.bloqueo === null) {
		texto += ' El sistema del cliente tiene una versión anterior: no aplicó el bloqueo.'
	}
	// Avisos adicionales del backend (por ejemplo, módulos que la versión anterior no registró).
	if (Array.isArray(res.avisos)) {
		res.avisos.forEach(function (aviso) {
			if (aviso && texto.indexOf(aviso) === -1) {
				texto += ' ' + aviso
			}
		})
	}
	return texto
}

/**
 * Por cada módulo (ecommerce, Mercado Libre, Tienda Nube): qué tiene activo el sistema del cliente (lo que trajo
 * «Traer datos del cliente») y si difiere de lo que el admin cobra. Sólo informa: nunca toca el formulario. La
 * comparación se hace contra el formulario actual para que el aviso siga la edición del interruptor.
 * @param {Object|null} traido Snapshot de «Traer»: `{en_el_sistema_del_cliente: {ecommerce, mercado_libre, tienda_nube}}`.
 * @param {Object} form Formulario con `tiene_ecommerce`, `tiene_mercado_libre` y `tiene_tienda_nube`.
 * @returns {Array<{clave: string, nombre: string, en_el_sistema: boolean, cobrado: boolean, difiere: boolean, texto: string}>}
 *   Vacío si todavía no se trajeron datos.
 */
export function diferencias_con_el_sistema(traido, form) {
	const en_sistema = traido && traido.en_el_sistema_del_cliente
	if (!en_sistema || typeof en_sistema !== 'object') {
		return []
	}
	return MODULOS.map(function (item) {
		const activo = !!en_sistema[item.modulo]
		const cobrado = !!(form && form[item.clave])
		const difiere = activo !== cobrado
		let texto = ''
		if (difiere && cobrado) {
			texto = 'Lo cobrás pero el sistema no lo tiene activo.'
		} else if (difiere) {
			texto = 'El sistema lo tiene activo y no lo cobrás.'
		}
		return { clave: item.clave, nombre: item.nombre, en_el_sistema: activo, cobrado: cobrado, difiere: difiere, texto: texto }
	})
}

/**
 * Fecha y hora ISO a «dd/mm hh:mm» (hora local del navegador), para la línea de último envío / último traído.
 * @param {string|null|undefined} iso Fecha ISO 8601 que manda el backend.
 * @returns {string} Cadena vacía si no hay fecha o no se puede interpretar.
 */
export function fecha_hora_corta(iso) {
	if (!iso) {
		return ''
	}
	const fecha = new Date(iso)
	if (isNaN(fecha.getTime())) {
		return ''
	}
	const dos = function (n) { return String(n).padStart(2, '0') }
	return dos(fecha.getDate()) + '/' + dos(fecha.getMonth() + 1) + '/' + fecha.getFullYear() + ' ' + dos(fecha.getHours()) + ':' + dos(fecha.getMinutes())
}

/**
 * Línea «Último envío: …» a partir de `ultimo_envio` del estado de la mensualidad. Tolera claves ausentes
 * (un backend que todavía no guarda el intento devuelve null).
 * @param {Object|null} ultimo_envio Último intento de envío guardado por el backend.
 * @returns {string} «Nunca se envió desde el admin.» si no hay intento.
 */
export function texto_ultimo_envio(ultimo_envio) {
	if (!ultimo_envio || typeof ultimo_envio !== 'object') {
		return 'Nunca se envió desde el admin.'
	}
	const cuando = fecha_hora_corta(ultimo_envio.enviado_at)
	const prefijo = 'Último envío' + (cuando ? ': ' + cuando : '') + ' — '
	if (ultimo_envio.soportado === false) {
		return prefijo + 'falló. ' + texto_del_motivo(ultimo_envio.motivo, ultimo_envio.error)
	}
	return prefijo + 'aplicado.'
}

/** Campos del formulario que NO viajan en el PUT de guardar: precios (cambian por «actualización de precios») y empleados (dato del cliente). */
const CAMPOS_QUE_NO_SE_GUARDAN = ['precio_plan', 'precio_por_cuenta', 'precio_ecommerce', 'precio_mercado_libre', 'precio_tienda_nube', 'cantidad_empleados']

/**
 * Cuerpo del PUT de guardar la mensualidad: el formulario sin precios ni cantidad de empleados. Así guardar nunca
 * convierte un precio vacío del admin en 0 ni escribe un dato que pertenece al sistema del cliente.
 * @param {Object} form Formulario de la pestaña.
 * @returns {Object} Copia superficial sin los campos de CAMPOS_QUE_NO_SE_GUARDAN (no modifica `form`).
 */
export function armar_payload_de_guardado(form) {
	const payload = Object.assign({}, form)
	CAMPOS_QUE_NO_SE_GUARDAN.forEach(function (clave) {
		delete payload[clave]
	})
	return payload
}

/**
 * En qué situación está el bloqueo respecto del sistema del cliente, para elegir el aviso correcto.
 *  - 'ninguno': no se pidió bloquear (o no hay nada que decir).
 *  - 'confirmado': el cliente confirmó que está bloqueado.
 *  - 'falta_enviar': se pidió bloquear y todavía no se envió (nunca, o el bloqueo figura entre los cambios sin enviar).
 *  - 'version_anterior': ya se envió, nada pendiente y el cliente no confirma nada (null): su versión no conoce el bloqueo.
 *  - 'no_aplicado': ya se envió, nada pendiente y el cliente respondió que NO lo aplicó (false): actualizar no lo arregla.
 * @param {boolean} bloquear Valor del check «Bloquear sistema» guardado.
 * @param {boolean|null} bloqueo_en_cliente Lo que confirmó el último envío aplicado (null = no confirmó).
 * @param {string[]} cambios_sin_enviar Claves guardadas que difieren de lo enviado.
 * @param {Object|null} ultimo_envio Último intento de envío (null = nunca se envió).
 * @returns {string}
 */
export function estado_del_bloqueo(bloquear, bloqueo_en_cliente, cambios_sin_enviar, ultimo_envio) {
	if (!bloquear) {
		return 'ninguno'
	}
	if (bloqueo_en_cliente === true) {
		return 'confirmado'
	}
	const pendientes = Array.isArray(cambios_sin_enviar) ? cambios_sin_enviar : []
	if (!ultimo_envio || pendientes.indexOf('bloquear_sistema') !== -1) {
		return 'falta_enviar'
	}
	if (pendientes.length !== 0) {
		return 'falta_enviar'
	}
	// false = el sistema del cliente (versión nueva) respondió y no aplicó el bloqueo; null = no confirma nada (versión anterior).
	return bloqueo_en_cliente === false ? 'no_aplicado' : 'version_anterior'
}
