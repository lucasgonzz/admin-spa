import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * U1 del embudo propio, ajustes del contrato real de la API: un diagnóstico con «Tuvo reunión» pero sin reserva trae el bloque
 * `reunion` con `estado: null`, `texto: ''` e `inicio: null` (no tiene que mostrarse «Reunión a coordinar:» vacío ni romper), y los
 * mensajes de Meta de la reunión realizada se muestran cuando vienen y no cuando son null.
 */

const aqui = dirname(fileURLToPath(import.meta.url))
const raiz = resolve(aqui, '../..')

test('texto_de_la_reunion no muestra nada si el bloque no tiene reserva (estado null y texto vacío)', async () => {
	const util = await import('../../src/utils/cuestionario_lead.js')
	assert.equal(util.texto_de_la_reunion({ estado: null, texto: '', inicio: null, meet_url: null, realizada_at: '2026-12-18T10:00:00Z' }), '')
	assert.equal(util.texto_de_la_reunion({ estado: 'agendada', texto: 'jueves 10/12 a las 10:00' }), 'Reunión agendada: jueves 10/12 a las 10:00')
})

test('texto_de_meta tolera sin_aviso con mensaje null y muestra el mensaje del error y de sin_cambios', async () => {
	const util = await import('../../src/utils/diagnosticos.js')
	assert.equal(util.texto_de_meta({ estado: 'sin_aviso', mensaje: null }), '')
	assert.equal(util.texto_de_meta({ estado: 'error', mensaje: 'Quedó marcado como Bueno, pero no se pudo registrar el aviso a Meta. Probá de nuevo.' }), 'Quedó marcado como Bueno, pero no se pudo registrar el aviso a Meta. Probá de nuevo.')
	assert.equal(util.texto_de_meta({ estado: 'sin_cambios', mensaje: 'Meta ya tenía esta etapa del lead: no se manda nada nuevo.' }), 'Meta ya tenía esta etapa del lead: no se manda nada nuevo.')
})

test('los campos nuevos toleran ausencia (ficha del lead con meta_lead_bueno null, ítem sin marca ni reunion)', async () => {
	const util = await import('../../src/utils/diagnosticos.js')
	assert.equal(util.aviso_de_meta_al_cambiar_marca({ marca: { valor: 'bueno' }, meta_lead_bueno: null }, null), '')
	assert.equal(util.texto_de_la_ventana_de_meta({}, new Date()), '')
	assert.equal(util.reunion_realizada({ reunion: { estado: null, texto: '', inicio: null, realizada_at: '2026-12-18T10:00:00Z' } }), true)
})

test('el componente de marca muestra el mensaje de Meta de la reunión realizada', () => {
	const fuente = readFileSync(resolve(raiz, 'src/components/diagnosticos/MarcaDelDiagnostico.vue'), 'utf8')
	assert.match(fuente, /emit\('reunion', \{[^}]*mensaje/)
})
