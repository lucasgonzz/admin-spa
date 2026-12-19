import test from 'node:test'
import assert from 'node:assert/strict'
import { mission_groups, mission_count_title, mission_status_label, mission_done_detail, mission_delivery_label } from '../../src/utils/support_missions.js'

test('el contador conserva ambos tipos y no depende de que el ticket siga abierto', () => {
  const ticket = { status: 'closed', support_attention: {
    mission_counts: { bug: { total: 3, completed: 2 }, funcionalidad: { total: 2, completed: 1 } },
  } }
  assert.deepEqual(mission_groups(ticket).map(({ label, total, completed }) => ({ label, total, completed })), [
    { label: 'Correctivas', total: 3, completed: 2 }, { label: 'Funcionalidades', total: 2, completed: 1 },
  ])
})

test('un chat iniciado o finalizado sin integración acreditada no cuenta como misión terminada', () => {
  const groups = mission_groups({ support_attention: { missions: [
    { mission_type: 'bug', status: 'started' }, { mission_type: 'bug', status: 'completed' },
    { mission_type: 'funcionalidad', status: 'pending' },
  ] } })
  assert.equal(groups[0].total, 2)
  assert.equal(groups[0].completed, 1)
  assert.equal(groups[1].completed, 0)
})

test('API anterior conserva el aviso legado y colección vacía nueva lo limpia', () => {
  assert.equal(mission_groups({ support_attention: { mission: { status: 'started' } } }), null)
  assert.deepEqual(mission_groups({ support_attention: { mission: { status: 'started' }, missions: [] } }), [])
})

test('el resumen agregado prevalece sobre la colección parcial y descarta conteos inválidos', () => {
  const groups = mission_groups({ support_attention: {
    missions: [{ mission_type: 'bug', status: 'started' }],
    mission_counts: { bug: { total: 3, completed: 2 }, funcionalidad: { total: -1, completed: 5 } },
  } })
  assert.equal(groups.length, 1)
  assert.equal(groups[0].total, 3)
  assert.equal(groups[0].completed, 2)
})

test('una misión completada se rotula «Hecha» y el contador explica qué cuenta', () => {
  assert.equal(mission_status_label({ status: 'completed' }), 'Hecha')
  assert.equal(mission_status_label({ status: 'started' }), 'En curso')
  assert.equal(mission_count_title({ total: 2, completed: 1 }), '2 creadas; 1 hechas (mergeadas o con integración verificada).')
})

test('el detalle de «hecha» muestra la fecha del merge, o la integración verificada si no hay merge', () => {
  assert.equal(mission_done_detail({ status: 'completed', merged_at: '2026-12-18T15:11:01+00:00' }), 'mergeada el 18/12/2026')
  // Cerca de la medianoche UTC la fecha se calcula en hora argentina (UTC-3).
  assert.equal(mission_done_detail({ status: 'completed', merged_at: '2026-12-19T01:30:00+00:00' }), 'mergeada el 18/12/2026')
  assert.equal(mission_done_detail({ status: 'completed', merged_at: null }), 'integración verificada')
  assert.equal(mission_done_detail({ status: 'started' }), null)
  assert.equal(mission_done_detail({ status: 'pending', merged_at: null }), null)
})

test('«Entregada al cliente» depende sólo del estado de entrega, no del merge', () => {
  assert.equal(mission_delivery_label({ delivery_status: 'verified' }), 'Entregada al cliente')
  assert.equal(mission_delivery_label({ delivery_status: 'installed_pending_verification' }), 'Instalada, falta verificar')
  assert.equal(mission_delivery_label({ delivery_status: 'pending' }), null)
  assert.equal(mission_delivery_label({ status: 'completed', merged_at: '2026-12-18T15:11:01+00:00' }), null)
})
