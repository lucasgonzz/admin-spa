import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

/** MensualidadTab: etiqueta manual y pestaña de comprobante (misión pagos-mensualidades-martin). */
const RAIZ = new URL('../../src/', import.meta.url)
const fuente = readFileSync(new URL('components/client/MensualidadTab.vue', RAIZ), 'utf8')

test('un pago importado no muestra también «Registrado a mano»', () => {
  assert.match(fuente, /pago\.origen === 'admin' && !pago\.importado/)
  assert.match(fuente, /pago\.origen === 'agente'/)
})

test('si el GET falla se cierra la pestaña de ese intento', async () => {
  const metodos = fuente.slice(fuente.indexOf('con_comprobante(pago, usar, fallo)'))
  assert.match(metodos, /\.catch\(function \(\) \{[\s\S]*?fallo\(\)/)
  assert.match(fuente, /\}, function \(\) \{\s*\/\/ Sin comprobante[\s\S]*?ventana\.close\(\)/)
  const cuerpo = fuente.slice(fuente.indexOf('    con_comprobante(pago, usar, fallo) {'), fuente.indexOf('    crear_url_comprobante'))
  const con = new Function('pedir_comprobante', 'api', 'return {' + cuerpo + '}')
  let cerro = 0
  const vm = { record: { id: 1 }, comprobante_en_curso: null, avisar() {}, _desmontado: false }
  const m = con(() => Promise.reject(new Error('x')), {})
  m.con_comprobante.call(vm, { id: 5 }, () => assert.fail('no debe usarse'), () => { cerro++ })
  await new Promise((r) => setTimeout(r, 5))
  assert.equal(cerro, 1)
  assert.equal(vm.comprobante_en_curso, null)
})
