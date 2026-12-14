import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

/**
 * Cobranzas › comprobante adjunto al registrar un pago (misión pagos-mensualidades-martin, CA10/CA15).
 * Se prueba el script REAL de `RegistrarPagoModal.vue` con axios reemplazado por un espía.
 */
const RAIZ = new URL('../../src/', import.meta.url)
const stub = (codigo) => 'data:text/javascript,' + encodeURIComponent(codigo)

async function cargar_modal(llamadas) {
  globalThis.__llamadas = llamadas
  const fuente = readFileSync(new URL('components/cobranzas/RegistrarPagoModal.vue', RAIZ), 'utf8')
  let script = fuente.slice(fuente.indexOf('<script>') + 8, fuente.lastIndexOf('</script>'))
  script = script
    .replace(/from '@\/utils\/axios'/, "from '" + stub("export default { post(...a) { globalThis.__llamadas.push(a); return Promise.resolve({ data: { periodo: null } }) } }; export const resolve_error_message = (e) => String(e)") + "'")
    .replace(/import (\w+) from '@\/components\/[^']+\.vue'/g, "const $1 = {}")
    .replace(/from '@\/components\/cobranzas\/([a-z_]+)'/g, (_, n) => "from '" + new URL('components/cobranzas/' + n + '.js', RAIZ).href + "'")
  const modulo = await import('data:text/javascript;base64,' + Buffer.from(script).toString('base64'))
  return modulo.default
}

function crear(modal, props) {
  const vm = { ...props, $emit() {} }
  Object.assign(vm, modal.data.call(vm))
  Object.keys(modal.computed || {}).forEach((n) => Object.defineProperty(vm, n, { get: () => modal.computed[n].call(vm), enumerable: true }))
  Object.keys(modal.methods).forEach((n) => { vm[n] = modal.methods[n].bind(vm) })
  return vm
}

test('sin comprobante el POST sigue siendo JSON, igual que hoy', async () => {
  const llamadas = []
  const vm = crear(await cargar_modal(llamadas), { cliente: { id: 7 }, periodo: '2026-12', monto_esperado: 150000 })
  vm.form.periodo = '2026-12'
  vm.guardar()
  assert.equal(llamadas.length, 1)
  assert.equal(llamadas[0][0], '/client/7/mensualidad/pagos')
  assert.ok(!(llamadas[0][1] instanceof FormData), 'sin archivo no debe ser multipart')
  assert.equal(llamadas[0][1].periodo, '2026-12')
})

test('con comprobante el POST es multipart con el campo `comprobante`', async () => {
  const llamadas = []
  const vm = crear(await cargar_modal(llamadas), { cliente: { id: 7 }, periodo: '2026-12', monto_esperado: 150000 })
  vm.form.periodo = '2026-12'
  const archivo = new Blob(['x'], { type: 'image/png' })
  assert.equal(typeof vm.elegir_comprobante, 'function', 'falta elegir_comprobante(evento)')
  vm.elegir_comprobante({ target: { files: [archivo], value: '' } })
  vm.guardar()
  const cuerpo = llamadas[0][1]
  assert.ok(cuerpo instanceof FormData)
  assert.ok(cuerpo.get('comprobante'))
  assert.equal(cuerpo.get('periodo'), '2026-12')
})
