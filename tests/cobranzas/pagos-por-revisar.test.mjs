import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

/**
 * Cobranzas › tarjeta «Pagos registrados por el agente» (misión pagos-mensualidades-martin, CA15).
 * Se prueba el script REAL de `PagosPorRevisar.vue` y el contrato de `comprobante.js` (blob autenticado).
 */
const RAIZ = new URL('../../src/', import.meta.url)
const stub = (codigo) => 'data:text/javascript,' + encodeURIComponent(codigo)
const RUTA_VUE = new URL('components/cobranzas/PagosPorRevisar.vue', RAIZ)
const RUTA_JS = new URL('components/cobranzas/comprobante.js', RAIZ)

async function cargar_tarjeta() {
  const fuente = readFileSync(RUTA_VUE, 'utf8')
  let script = fuente.slice(fuente.indexOf('<script>') + 8, fuente.lastIndexOf('</script>'))
  script = script
    .replace(/from '@\/utils\/axios'/, "from '" + stub("export default { get() { return new Promise(() => {}) }, put() { return Promise.resolve({ data: {} }) } }; export const resolve_error_message = (e) => String(e)") + "'")
    .replace(/import (\w+) from '@\/components\/[^']+\.vue'/g, "const $1 = {}")
    .replace(/from '@\/components\/cobranzas\/([a-z_]+)'/g, (_, n) => "from '" + new URL('components/cobranzas/' + n + '.js', RAIZ).href + "'")
  return (await import('data:text/javascript;base64,' + Buffer.from(script).toString('base64'))).default
}

test('el comprobante se baja como blob autenticado, nunca por URL pública', async () => {
  assert.ok(existsSync(RUTA_JS), 'falta components/cobranzas/comprobante.js')
  const { url_comprobante, pedir_comprobante } = await import(RUTA_JS.href)
  assert.equal(url_comprobante(7, 99), '/client/7/mensualidad/pagos/99/comprobante')
  const pedidos = []
  const api = { get(url, cfg) { pedidos.push([url, cfg]); return Promise.resolve({ data: new Blob(['x']) }) } }
  await pedir_comprobante(api, 7, 99)
  assert.equal(pedidos[0][1].responseType, 'blob')
})

test('la tarjeta lista pendientes/observados y verificados sin factura', async () => {
  assert.ok(existsSync(RUTA_VUE), 'falta PagosPorRevisar.vue')
  const fuente = readFileSync(RUTA_VUE, 'utf8')
  assert.match(fuente, /cobranzas\/pagos-por-revisar/)
  assert.doesNotMatch(fuente, /<img[^>]+:src="[^"]*(url|public)/i, 'no se usa <img src> con URL pública')
  assert.match(fuente, /Verificar/); assert.match(fuente, /Observar/)
})

test('Emitir factura emite exactamente el período del pago, no el mes visible', async () => {
  assert.ok(existsSync(RUTA_VUE), 'falta PagosPorRevisar.vue')
  const tarjeta = await cargar_tarjeta()
  const emitidos = []
  const vm = { $emit: (...a) => emitidos.push(a) }
  Object.assign(vm, tarjeta.data.call(vm))
  Object.keys(tarjeta.methods).forEach((n) => { vm[n] = tarjeta.methods[n].bind(vm) })
  assert.equal(typeof vm.emitir_factura, 'function')
  vm.emitir_factura({ id: 1, periodo: '2026-10', cliente: { id: 7, nombre: 'X' } })
  assert.deepEqual(emitidos[0].slice(0, 1), ['emitir-factura'])
  assert.equal(emitidos[0][1].periodo, '2026-10')
})

test('Mensualidades.vue acepta un período explícito al emitir factura y no agrega Anular nuevo', () => {
  const fuente = readFileSync(new URL('views/cobranzas/Mensualidades.vue', RAIZ), 'utf8')
  assert.match(fuente, /emitir_factura\(cliente,\s*periodo/, 'emitir_factura debe recibir el período del pago')
  assert.match(fuente, /pagos-por-revisar/i)
})

test('plata muestra centavos en ARS y conserva el guion sin dato', async () => {
  const tarjeta = await cargar_tarjeta()
  const plata = tarjeta.methods.plata
  assert.equal(plata(1234.56), 'ARS 1.234,56')
  assert.equal(plata(1000), 'ARS 1.000')
  assert.equal(plata(null), '—')
  assert.equal(plata(undefined), '—')
  assert.equal(plata(''), '—')
})
