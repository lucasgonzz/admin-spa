import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  format_mission_date, missions_of_type, mission_tab_counts, runner_label, mission_stages,
  delivery_summary, notice_summary, done_summary, runner_line,
} from '../../src/utils/support_mission_history.js'

const leer = (ruta) => readFileSync(new URL('../../src/' + ruta, import.meta.url), 'utf8')

// ---------- CA12: fechas ----------
test('CA12: la fecha se muestra en hora argentina dd/mm/aaaa HH:mm', () => {
  assert.equal(format_mission_date('2026-12-21T04:27:00Z'), '21/12/2026 01:27')
  assert.equal(format_mission_date('2026-12-21T03:00:00Z'), '21/12/2026 00:00')
  assert.equal(format_mission_date('2026-12-21T01:20:00+00:00'), '20/12/2026 22:20')
})

test('CA12: una fecha vacía o inválida se muestra como raya', () => {
  assert.equal(format_mission_date(null), '—')
  assert.equal(format_mission_date(undefined), '—')
  assert.equal(format_mission_date(''), '—')
  assert.equal(format_mission_date('no es una fecha'), '—')
})

// ---------- CA11: pestañas, contadores y rótulos ----------
const misiones = [
  { id: 81, mission_type: 'bug', status: 'completed' },
  { id: 80, mission_type: 'funcionalidad', status: 'started' },
  { id: 79, mission_type: 'funcionalidad', status: 'pending' },
]

test('CA11: filtra por tipo sin perder el orden y tolera datos inválidos', () => {
  assert.deepEqual(missions_of_type(misiones, 'funcionalidad').map((m) => m.id), [80, 79])
  assert.deepEqual(missions_of_type(misiones, 'bug').map((m) => m.id), [81])
  assert.deepEqual(missions_of_type(null, 'bug'), [])
})

test('CA11: las dos pestañas llevan contador, también en cero', () => {
  assert.deepEqual(mission_tab_counts(misiones).map(({ type, label, total }) => ({ type, label, total })), [
    { type: 'bug', label: 'Correctivas', total: 1 },
    { type: 'funcionalidad', label: 'Funcionalidades', total: 2 },
  ])
  assert.deepEqual(mission_tab_counts([]).map((tab) => tab.total), [0, 0])
})

test('CA11: quién la desarrolló, con rótulo claro y sin inventar', () => {
  assert.equal(runner_label('claude_code'), 'Claude Code')
  assert.equal(runner_label('codex'), 'Codex')
  assert.equal(runner_label(null), 'Sin registrar')
  assert.equal(runner_label('otro'), 'Sin registrar')
})

test('CA11: las tres etapas salen en orden con su fecha', () => {
  const stages = mission_stages({
    created_at: '2026-12-21T01:00:00Z', started_at: '2026-12-21T02:00:00Z', finished_at: null,
  })
  assert.deepEqual(stages.map((s) => s.label), ['Creada (pendiente)', 'Comenzó el desarrollo', 'Terminó'])
  assert.deepEqual(stages.map((s) => s.text), ['20/12/2026 22:00', '20/12/2026 23:00', '—'])
})

test('CA11: qué se hizo; sin texto, lo dice y abre el pedido original', () => {
  assert.deepEqual(done_summary({ done: { text: 'Arreglamos el total', source: 'mission_report' } }),
    { text: 'Arreglamos el total', label: 'Qué se hizo', empty: false })
  assert.equal(done_summary({ done: { text: 'Se corrigió', source: 'client_notice' } }).label, 'Según el texto para el cliente')
  const vacio = done_summary({ done: { text: null, source: null } })
  assert.equal(vacio.empty, true)
  assert.equal(vacio.text, 'No quedó registrado qué se hizo')
  assert.equal(done_summary({}).empty, true)
})

test('CA11: la entrega informa fecha y versión, o el motivo si no llegó', () => {
  const instalada = delivery_summary({ target: 'sistema', status: 'installed', installed_at: '2026-12-21T04:20:00Z', installed_at_exact: true, version: '4.4.9' })
  assert.equal(instalada.target_label, 'Sistema')
  assert.equal(instalada.text, '21/12/2026 01:20 · versión 4.4.9')
  const aprox = delivery_summary({ target: 'tienda', status: 'installed', installed_at: '2026-12-21T04:20:00Z', installed_at_exact: false, version: null })
  assert.equal(aprox.target_label, 'Tienda')
  assert.equal(aprox.text, 'registrada el 21/12/2026 01:20')
  assert.equal(delivery_summary({ status: 'waiting_release' }).text, 'Esperando que se publique una versión')
  assert.equal(delivery_summary({ status: 'pending_install', available_version: '4.5.0' }).text, 'Pendiente de instalar (versión 4.5.0)')
  assert.equal(delivery_summary({ status: 'closed_manually', note: 'lo vio el cliente' }).text, 'Cerrada a mano: lo vio el cliente')
  assert.equal(delivery_summary({ status: 'discarded' }).text, 'Descartada')
  assert.equal(delivery_summary({ status: 'not_applicable' }).text, 'No va al sistema del cliente')
  assert.equal(delivery_summary({ status: 'not_finished' }).text, 'Todavía no terminó')
  assert.equal(delivery_summary({ status: 'unknown' }).text, 'Sin datos de producción')
})

test('CA11: el aviso por mail dice sí o no, con fecha, casilla o motivo', () => {
  const enviado = notice_summary({ status: 'sent', sent_at: '2026-12-21T04:30:00Z', email: 'dueno@ejemplo.com', title: 'Novedad', body: 'Texto' })
  assert.equal(enviado.sent, true)
  assert.equal(enviado.text, 'Enviado a dueno@ejemplo.com el 21/12/2026 01:30')
  assert.equal(notice_summary({ status: 'not_included' }).sent, false)
  assert.equal(notice_summary({ status: 'not_included' }).text, 'Ningún mail de actualización incluyó esta mejora')
  assert.equal(notice_summary({ status: 'not_installed' }).text, 'Todavía no se le avisó: aún no está instalada')
  assert.equal(notice_summary({ status: 'no_email' }).text, 'No se envió: el cliente no tiene casilla de mail')
  assert.equal(notice_summary({ status: 'error', detail: 'SMTP caído' }).text, 'No se pudo enviar: SMTP caído')
  assert.equal(notice_summary({ status: 'pending' }).text, 'Pendiente de enviar')
  assert.equal(notice_summary({ status: 'not_applicable' }).text, 'No corresponde avisar')
  assert.equal(notice_summary(null).sent, false)
})

// ---------- CA10: badge sin seleccionar el ticket ----------
test('CA10: el badge de grupo es un botón que no selecciona el ticket', () => {
  const lista = leer('components/support/TicketList.vue')
  const bloque = lista.slice(lista.indexOf('v-for="group in mission_groups(ticket)'))
  const boton = bloque.slice(bloque.lastIndexOf('<button', bloque.indexOf('support-mission-badge')), bloque.indexOf('</button>'))
  assert.match(boton, /type="button"/)
  assert.match(boton, /@click\.stop/)
  assert.match(boton, /@keydown\.enter\.stop/)
  assert.match(boton, /@keydown\.space\.stop/)
  assert.match(boton, /aria-haspopup="dialog"/)
  assert.match(boton, /aria-label=/)
})

test('CA10: el modal vive fuera del v-for de filas y el foco vuelve al badge', () => {
  const lista = leer('components/support/TicketList.vue')
  assert.match(lista, /<mission-history/)
  assert.ok(lista.indexOf('<mission-history') > lista.lastIndexOf('v-for="ticket in display_tickets'), 'el modal debe ir después del v-for de tickets')
  assert.match(lista, /\.focus\(/)
})

test('CA11: el modal no usa v-html y descarta respuestas viejas', () => {
  const archivos = ['Index.vue', 'MissionHistoryTabs.vue', 'MissionHistoryCard.vue']
  archivos.forEach((nombre) => {
    assert.doesNotMatch(leer('components/support/mission-history/' + nombre), /v-html/, nombre)
  })
  const modal = leer('components/support/mission-history/Index.vue')
  assert.match(modal, /consulta/)
  assert.match(modal, /Reintentar/)
  assert.match(modal, /role="tablist"|mission-history-tabs/)
})

// ---------- Ronda 2 ----------
test('R2-1: la insignia del aviso sólo dice Sí o No cuando se sabe', () => {
  const insignia = (status) => notice_summary({ status }).badge
  assert.deepEqual(insignia('sent'), { label: 'Sí', tone: 'success' })
  ;['not_included', 'no_email', 'error', 'no_news', 'skipped'].forEach((status) => {
    assert.deepEqual(insignia(status), { label: 'No', tone: 'warning' }, status)
  })
  assert.deepEqual(insignia('pending'), { label: 'Pendiente', tone: 'neutral' })
  assert.deepEqual(insignia('sending'), { label: 'Pendiente', tone: 'neutral' })
  assert.deepEqual(insignia('not_installed'), { label: 'Todavía no', tone: 'neutral' })
  ;['unknown', 'not_applicable', 'algo_nuevo'].forEach((status) => {
    assert.equal(insignia(status), null, status)
  })
  assert.equal(notice_summary(null).badge, null)
  assert.equal(notice_summary({ status: 'unknown' }).text, 'Sin datos del aviso')
  assert.equal(notice_summary({ status: 'unknown' }).sent, false)
})

test('R2-2: una misión sin terminar no dice que no quedó registrado qué se hizo', () => {
  const sin_texto = { done: { text: null, source: null } }
  const pendiente = done_summary({ ...sin_texto, status: 'pending' })
  assert.equal(pendiente.text, 'Todavía no empezó a desarrollarse')
  assert.equal(pendiente.empty, true)
  assert.equal(done_summary({ ...sin_texto, status: 'started' }).text, 'Está en desarrollo')
  assert.equal(done_summary({ ...sin_texto, status: 'completed' }).text, 'No quedó registrado qué se hizo')
  assert.equal(done_summary({ done: { text: 'Se corrigió', source: 'mission_report' }, status: 'started' }).text, 'Se corrigió')
})

test('R2-3: la línea de quién la desarrolla depende del estado', () => {
  assert.equal(runner_line({ status: 'pending', runner: null }), null)
  assert.equal(runner_line({ status: 'started', runner: null }), null)
  assert.equal(runner_line({ status: 'started', runner: 'claude_code' }), 'A cargo de Claude Code')
  assert.equal(runner_line({ status: 'completed', runner: 'codex' }), 'Desarrollada por Codex')
  assert.equal(runner_line({ status: 'completed', runner: null }), 'Desarrollada por Sin registrar')
})

test('R2-4: not_included dice exactamente qué pasó', () => {
  assert.equal(notice_summary({ status: 'not_included' }).text, 'Ningún mail de actualización incluyó esta mejora')
})

test('R2-5: a 360 px las pestañas bajan el padding para entrar sin barra', () => {
  const tabs = leer('components/support/mission-history/MissionHistoryTabs.vue')
  assert.match(tabs, /@media \(max-width: 400px\)[\s\S]*\.nav-link[\s\S]*padding/)
})

test('R2-6: abrir desde otro ticket pide una sola vez', () => {
  const modal = leer('components/support/mission-history/Index.vue')
  assert.doesNotMatch(modal, /\n    ticket_id\(\)/, 'no debe haber un watcher aparte de ticket_id')
  assert.match(modal, /request_key/)
})
