/** Los contadores vienen del servidor: terminar un chat no acredita un merge. */
export function mission_groups(ticket) {
  const attention = ticket && ticket.support_attention
  const counts = (attention && attention.mission_counts) || (ticket && ticket.mission_counts)
  const missions = attention && attention.missions
  if (!counts && !Array.isArray(missions)) return null
  return [
    { type: 'bug', label: 'Correctivas' },
    { type: 'funcionalidad', label: 'Funcionalidades' },
  ].map((group) => {
    const rows = Array.isArray(missions) ? missions.filter((mission) => mission.mission_type === group.type) : []
    const count = counts && counts[group.type]
    const total = count ? valid_count(count.total) : rows.length
    const completed = count ? valid_count(count.completed) : rows.filter((mission) => mission.status === 'completed').length
    return { ...group, total, completed: Math.min(total, completed) }
  }).filter((group) => group.total > 0)
}

function valid_count(value) {
  const number = Number(value)
  return Number.isSafeInteger(number) && number >= 0 ? number : 0
}

/** Explica qué cuenta el número del paréntesis: misiones mergeadas o con integración verificada. */
export function mission_count_title(group) {
  return group.total + ' creadas; ' + group.completed + ' hechas (mergeadas o con integración verificada).'
}

/** Rótulo del estado del desarrollo de la misión (no de la entrega al cliente). */
export function mission_status_label(mission) {
  return { pending: 'Por iniciar', started: 'En curso', completed: 'Hecha' }[mission.status] || 'Pendiente'
}

/**
 * Detalle de una misión hecha: fecha del merge (hora argentina) o, si no hay merge registrado, la
 * integración verificada. Devuelve null si la misión todavía no está hecha.
 */
export function mission_done_detail(mission) {
  if (!mission || mission.status !== 'completed') return null
  const merged = mission.merged_at ? new Date(mission.merged_at) : null
  if (!merged || Number.isNaN(merged.getTime())) return 'integración verificada'
  const date = new Intl.DateTimeFormat('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires', day: '2-digit', month: '2-digit', year: 'numeric',
  }).format(merged)
  return 'mergeada el ' + date
}

/** Rótulo de la entrega al cliente (se llena recién al actualizarlo); null si todavía no se instaló. */
export function mission_delivery_label(mission) {
  return {
    verified: 'Entregada al cliente',
    installed_pending_verification: 'Instalada, falta verificar',
  }[mission && mission.delivery_status] || null
}
