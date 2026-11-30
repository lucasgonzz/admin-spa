/*
 * Lógica pura del botón «Agregar / quitar del tablero de Leads» del header de la conversación
 * (misión leads-estilo-soporte).
 *
 * ⚠️ Este archivo NO importa nada, a propósito: la prueba `pruebas/leads-estilo-soporte.cjs` lo
 * carga entero con `new Function` (misma convención que `solo_leads.js`) para verificar la
 * decisión sin levantar Vue. Si hace falta algo externo, se pasa por parámetro.
 *
 * Definición: un lead está «en el tablero» cuando tiene una tarjeta ABIERTA (etapa de tipo `open`
 * y sin `closed_at`) en el pipeline cuyo slug es `lead`. Una tarjeta cerrada (Cerrado = ganada,
 * No avanza = perdida) cuenta como «no está».
 */

/** Slug del pipeline del tablero de Leads (lo siembra `PipelineLeadSeeder` en admin-api). */
export const SLUG_PIPELINE_DE_LEADS = 'lead'

/**
 * Devuelve el pipeline del tablero de Leads: el de slug `lead` y que no esté archivado.
 * Con una API vieja (sin `slug` en GET pipelines), archivado o no sembrado devuelve null.
 *
 * @param {Array<Object>|null} pipelines Lista de GET /pipelines (store `pipeline.pipelines`).
 * @returns {Object|null}
 */
export function pipeline_de_leads(pipelines) {
  if (!Array.isArray(pipelines)) {
    return null
  }
  let encontrado = null
  pipelines.forEach(function (pipeline) {
    if (encontrado === null && pipeline && pipeline.slug === SLUG_PIPELINE_DE_LEADS && !pipeline.archived_at) {
      encontrado = pipeline
    }
  })
  return encontrado
}

/**
 * Devuelve la primera tarjeta abierta de un pipeline dentro de las oportunidades de un lead.
 * Compara el id del pipeline como texto (puede llegar número o string).
 *
 * @param {Array<Object>|null} oportunidades Lista de GET pipeline-opportunities?lead_id=.
 * @param {number|string} pipeline_id Id del pipeline del tablero de Leads.
 * @returns {Object|null} La tarjeta abierta o null si el lead no está en el tablero.
 */
export function tarjeta_abierta(oportunidades, pipeline_id) {
  if (!Array.isArray(oportunidades)) {
    return null
  }
  let encontrada = null
  oportunidades.forEach(function (oportunidad) {
    if (encontrada !== null || !oportunidad) {
      return
    }
    const es_del_pipeline = String(oportunidad.pipeline_id) === String(pipeline_id)
    const etapa_abierta = Boolean(oportunidad.stage) && oportunidad.stage.type === 'open'
    if (es_del_pipeline && etapa_abierta && !oportunidad.closed_at) {
      encontrada = oportunidad
    }
  })
  return encontrada
}

/**
 * Interpreta la respuesta de POST pipelines/{id}/opportunities (alta masiva con un solo lead).
 *
 * @param {Object|null} data Cuerpo de la respuesta: { created: [], skipped: [{ reason }] }.
 * @returns {{ estado: 'creada'|'ya_estaba'|'no_encontrado'|'desconocido', tarjeta: Object|null }}
 */
export function resultado_del_alta(data) {
  const creadas = data && Array.isArray(data.created) ? data.created : []
  const salteadas = data && Array.isArray(data.skipped) ? data.skipped : []
  if (creadas.length > 0) {
    return { estado: 'creada', tarjeta: creadas[0] }
  }
  let estado = 'desconocido'
  salteadas.forEach(function (item) {
    if (item && item.reason === 'already_open') {
      estado = 'ya_estaba'
    } else if (item && item.reason === 'not_found' && estado === 'desconocido') {
      estado = 'no_encontrado'
    }
  })
  return { estado: estado, tarjeta: null }
}

/**
 * Texto del `window.confirm` previo a quitar al lead del tablero. Dice qué se borra: la tarjeta
 * con todo su historial (el back lo borra de verdad, no se puede deshacer).
 *
 * @param {string} nombre_lead Nombre del lead.
 * @param {string} nombre_etapa Etapa actual de la tarjeta ('' si no se conoce).
 * @returns {string}
 */
export function texto_confirmar_quitar(nombre_lead, nombre_etapa) {
  const etapa = nombre_etapa ? ' (etapa «' + nombre_etapa + '»)' : ''
  return '¿Quitar a «' + nombre_lead + '» del tablero de Leads?\n\n'
    + 'Se borra su tarjeta' + etapa + ' con todo su historial de etapas y notas. '
    + 'El lead, su conversación y sus llamadas no se tocan, y no se le manda nada.'
}

/**
 * Tooltip del botón según esté o no en el tablero.
 *
 * @param {boolean} en_tablero true si el lead tiene tarjeta abierta.
 * @param {string} nombre_etapa Etapa de la tarjeta ('' si no está o no se conoce).
 * @returns {string}
 */
export function titulo_del_boton(en_tablero, nombre_etapa) {
  if (!en_tablero) {
    return 'Agregar al tablero de Leads'
  }
  const etapa = nombre_etapa ? ' (etapa «' + nombre_etapa + '»)' : ''
  return 'En el tablero de Leads' + etapa + '. Clic para quitarlo.'
}
