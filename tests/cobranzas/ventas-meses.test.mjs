import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/**
 * Cobranzas › Ventas, filtro por meses de cuota (misión cobranza-ventas-meses).
 *
 * Se prueba el script REAL de `Ventas.vue` (options API) cargado en Node: solo se reemplazan los módulos de UI y de
 * red (axios, BaseModal, ClienteModal) y las rutas `@/` de los helpers, que se conservan reales. Contrato de la vista
 * acordado: `meses_seleccionados` (array, vacío al inicio), `meses_del_rango` (computed), `alternar_mes(mes)` y
 * `limpiar_meses()`.
 *
 * Reloj fijo: hoy es 15/12/2026, así que el rango habitual va de 2025-12 a 2027-03.
 */

process.env.TZ = 'America/Argentina/Buenos_Aires'

const RAIZ = new URL('../../src/', import.meta.url)
const HOY = new Date('2026-12-15T15:00:00-03:00').getTime()

/** Módulo de reemplazo: `export default` y `resolve_error_message` de axios, y un componente vacío. */
const stub = (codigo) => 'data:text/javascript,' + encodeURIComponent(codigo)
const STUB_AXIOS = stub('export default { get() { return new Promise(() => {}) } }; export const resolve_error_message = (e) => String(e)')
const STUB_COMPONENTE = stub('export default {}')

/** Carga el objeto options API de la vista, con los imports de UI/red reemplazados y los helpers reales. */
async function cargar_vista() {
  const fuente = readFileSync(new URL('views/cobranzas/Ventas.vue', RAIZ), 'utf8')
  let script = fuente.slice(fuente.indexOf('<script>') + 8, fuente.lastIndexOf('</script>'))
  script = script
    .replace(/from '@\/utils\/axios'/, "from '" + STUB_AXIOS + "'")
    .replace(/from '@\/components\/ui\/BaseModal.vue'/, "from '" + STUB_COMPONENTE + "'")
    .replace(/from '@\/components\/cobranzas\/ClienteModal.vue'/, "from '" + STUB_COMPONENTE + "'")
    .replace(/from '@\/components\/cobranzas\/([a-z_]+)'/g, (_, nombre) => "from '" + pathToFileURL(new URL('components/cobranzas/' + nombre + '.js', RAIZ).pathname).href + "'")
  const modulo = await import('data:text/javascript;base64,' + Buffer.from(script).toString('base64'))
  return modulo.default
}

const VISTA = await cargar_vista()

/** Instancia mínima de la vista: data, computed (getters sin caché) y methods enlazados; no corre `mounted`. */
function crear_vista(clientes) {
  const vm = {}
  Object.assign(vm, VISTA.data.call(vm))
  Object.keys(VISTA.computed).forEach((nombre) => {
    Object.defineProperty(vm, nombre, { get: () => VISTA.computed[nombre].call(vm), enumerable: true })
  })
  Object.keys(VISTA.methods).forEach((nombre) => { vm[nombre] = VISTA.methods[nombre].bind(vm) })
  vm.clientes = clientes || []
  return vm
}

/** Los métodos del contrato fallan con un mensaje claro mientras no existan. */
function alternar(vm, mes) {
  assert.equal(typeof vm.alternar_mes, 'function', 'la vista tiene que exponer alternar_mes(mes)')
  vm.alternar_mes(mes)
}
function limpiar(vm) {
  assert.equal(typeof vm.limpiar_meses, 'function', 'la vista tiene que exponer limpiar_meses()')
  vm.limpiar_meses()
}

/** Cuota como la manda la API: monto, monto_pagado y monto_pendiente ya calculado. */
function cuota(vencimiento, monto, pagado, periodo) {
  const cobrado = pagado || 0
  return {
    vencimiento: vencimiento,
    periodo: periodo === undefined ? (vencimiento ? String(vencimiento).slice(0, 7) : null) : periodo,
    monto: monto,
    monto_pagado: cobrado,
    monto_pendiente: monto - cobrado,
    estado: cobrado >= monto ? 'pagada' : 'pendiente',
  }
}

let siguiente_id = 1
function venta(cuotas, extra) {
  return Object.assign({ id: siguiente_id++, productos: ['gestion'], moneda: 'USD', fecha: '2026-01-10', cuotas: cuotas }, extra || {})
}
function cliente(id, nombre, ventas) {
  return { client_id: id, nombre: nombre, ventas: ventas }
}
function ids(vm) {
  const lista = []
  vm.clientes_visibles.forEach((c) => c.ventas_visibles.forEach((v) => lista.push(v.id)))
  return lista.sort((a, b) => a - b)
}

test.beforeEach(() => { mock.timers.enable({ apis: ['Date'], now: HOY }) })
test.afterEach(() => { mock.timers.reset() })

// ───────────────────────── CA1: selector de meses ─────────────────────────

test('CA1 sin selección inicial: meses_seleccionados es un array vacío (Todos)', () => {
  const vm = crear_vista([])
  assert.deepEqual(vm.meses_seleccionados, [])
})

test('CA1 sin cuotas el rango habitual es 12 meses atrás y 3 adelante del mes actual, en orden', () => {
  const vm = crear_vista([])
  const rango = vm.meses_del_rango
  assert.ok(Array.isArray(rango), 'meses_del_rango tiene que ser un array')
  assert.equal(rango[0], '2025-12')
  assert.equal(rango[rango.length - 1], '2027-03')
  assert.equal(rango.length, 16)
  assert.ok(rango.includes('2026-12'), 'el mes corriente tiene que estar accesible')
  assert.deepEqual(rango, rango.slice().sort())
})

test('CA1 el rango se extiende a todos los períodos de cuotas (por vencimiento y por período sin fecha), sin repetir y en orden', () => {
  const vm = crear_vista([
    cliente(1, 'Uno', [
      venta([cuota('2024-09-30', 100, 0), cuota('2026-11-05', 100, 0)]),
      venta([cuota(null, 100, 0, '2027-08')]),
    ]),
  ])
  const rango = vm.meses_del_rango
  assert.ok(Array.isArray(rango), 'meses_del_rango tiene que ser un array')
  assert.equal(rango[0], '2024-09')
  assert.equal(rango[rango.length - 1], '2027-08')
  ;['2024-09', '2025-12', '2026-11', '2026-12', '2027-03', '2027-08'].forEach((mes) => assert.ok(rango.includes(mes), 'falta ' + mes))
  assert.equal(new Set(rango).size, rango.length)
  assert.deepEqual(rango, rango.slice().sort())
})

test('CA1 alternar_mes selecciona varios meses y deselecciona al repetir; limpiar_meses vuelve a Todos', () => {
  const vm = crear_vista([])
  alternar(vm, '2026-10')
  alternar(vm, '2026-11')
  assert.deepEqual(vm.meses_seleccionados.slice().sort(), ['2026-10', '2026-11'])
  alternar(vm, '2026-10')
  assert.deepEqual(vm.meses_seleccionados, ['2026-11'])
  limpiar(vm)
  assert.deepEqual(vm.meses_seleccionados, [])
})

test('CA1 se puede quitar el último mes elegido y queda Todos', () => {
  const vm = crear_vista([])
  alternar(vm, '2026-11')
  alternar(vm, '2026-11')
  assert.deepEqual(vm.meses_seleccionados, [])
})

// ───────────────────────── CA2: coincidencia y check de saldo ─────────────────────────

test('CA2 una venta pasa si tiene alguna cuota del mes elegido (sin el check de saldo)', () => {
  const a = venta([cuota('2026-10-10', 100, 100), cuota('2026-11-10', 100, 0)])
  const b = venta([cuota('2026-09-10', 100, 0)])
  const vm = crear_vista([cliente(1, 'Uno', [a, b])])
  alternar(vm, '2026-10')
  assert.deepEqual(ids(vm), [a.id])
})

test('CA2 con el check, una cuota pagada del mes y otra pendiente de otro mes NO califican', () => {
  const a = venta([cuota('2026-10-10', 100, 100), cuota('2026-11-10', 100, 0)])
  const vm = crear_vista([cliente(1, 'Uno', [a])])
  vm.solo_pendientes = true
  alternar(vm, '2026-10')
  assert.deepEqual(ids(vm), [])
})

test('CA2 con el check, una cuota parcial del mes sí califica', () => {
  const b = venta([cuota('2026-10-10', 100, 40), cuota('2026-12-10', 100, 100)])
  const vm = crear_vista([cliente(1, 'Uno', [b])])
  vm.solo_pendientes = true
  alternar(vm, '2026-10')
  assert.deepEqual(ids(vm), [b.id])
})

test('CA2 con el check y la cuota pendiente en el mes elegido califica; la misma venta no califica en el mes pagado', () => {
  const a = venta([cuota('2026-10-10', 100, 100), cuota('2026-11-10', 100, 0)])
  const vm = crear_vista([cliente(1, 'Uno', [a])])
  vm.solo_pendientes = true
  alternar(vm, '2026-11')
  assert.deepEqual(ids(vm), [a.id])
  alternar(vm, '2026-11')
  alternar(vm, '2026-10')
  assert.deepEqual(ids(vm), [])
})

test('CA2 venta con fechas mixtas: con dos meses elegidos basta una cuota con saldo en cualquiera de ellos', () => {
  const a = venta([cuota('2026-09-10', 100, 100), cuota('2026-11-10', 100, 0), cuota('2027-01-10', 100, 0)])
  const vm = crear_vista([cliente(1, 'Uno', [a])])
  vm.solo_pendientes = true
  alternar(vm, '2026-09')
  assert.deepEqual(ids(vm), [])
  alternar(vm, '2026-11')
  assert.deepEqual(ids(vm), [a.id])
})

test('CA2 cambio de año: el vencimiento se toma por mes calendario, sin convertirlo a hora local', () => {
  const dic = venta([cuota('2026-12-31', 100, 0)])
  const utc = venta([cuota('2027-01-01T00:00:00Z', 100, 0)])
  const ene = venta([cuota('2027-01-01', 100, 0)])
  const vm = crear_vista([cliente(1, 'Uno', [dic, utc, ene])])
  alternar(vm, '2027-01')
  assert.deepEqual(ids(vm), [utc.id, ene.id].sort((x, y) => x - y))
  limpiar(vm)
  alternar(vm, '2026-12')
  assert.deepEqual(ids(vm), [dic.id])
})

test('CA2 cuota con período pero sin fecha de vencimiento válida: coincide por período', () => {
  const sin_fecha = venta([cuota(null, 100, 0, '2027-02')])
  const fecha_rota = venta([cuota('no-es-fecha', 100, 0, '2027-02')])
  const otra = venta([cuota(null, 100, 0, '2027-03')])
  const vm = crear_vista([cliente(1, 'Uno', [sin_fecha, fecha_rota, otra])])
  alternar(vm, '2027-02')
  assert.deepEqual(ids(vm), [sin_fecha.id, fecha_rota.id].sort((x, y) => x - y))
})

test('CA2 si hay vencimiento válido manda sobre el período', () => {
  const a = venta([cuota('2026-08-10', 100, 0, '2026-07')])
  const vm = crear_vista([cliente(1, 'Uno', [a])])
  alternar(vm, '2026-07')
  assert.deepEqual(ids(vm), [])
  alternar(vm, '2026-07')
  alternar(vm, '2026-08')
  assert.deepEqual(ids(vm), [a.id])
})

// ───────────────────────── CA3: tabla, tarjetas, filtros, monedas, comisiones ─────────────────────────

test('CA3 una venta con dos cuotas en los meses elegidos se cuenta y se suma una sola vez, por su importe completo', () => {
  const a = venta([cuota('2026-10-10', 100, 100), cuota('2026-11-10', 100, 0), cuota('2027-02-10', 100, 0)])
  const vm = crear_vista([cliente(1, 'Uno', [a])])
  alternar(vm, '2026-10')
  alternar(vm, '2026-11')
  assert.equal(vm.cantidad_ventas_visibles, 1)
  assert.deepEqual(vm.totales.total, { USD: 300 })
  assert.deepEqual(vm.totales.cobrado, { USD: 100 })
  assert.deepEqual(vm.totales.pendiente, { USD: 200 })
})

test('CA3 tabla y tarjetas comparten las ventas visibles', () => {
  const a = venta([cuota('2026-10-10', 100, 0)])
  const b = venta([cuota('2026-10-20', 50, 50)], { moneda: 'ARS' })
  const c = venta([cuota('2026-05-20', 70, 0)])
  const vm = crear_vista([cliente(1, 'Uno', [a, b]), cliente(2, 'Dos', [c])])
  alternar(vm, '2026-10')
  assert.deepEqual(ids(vm), [a.id, b.id])
  assert.equal(vm.cantidad_ventas_visibles, 2)
  assert.deepEqual(vm.totales.total, { USD: 100, ARS: 50 })
  assert.deepEqual(vm.totales.por_cobrar, { USD: 100, ARS: 0 })
})

test('CA3 respeta los filtros de producto y de cliente combinados con los meses', () => {
  const a = venta([cuota('2026-10-10', 100, 0)], { productos: ['gestion'] })
  const b = venta([cuota('2026-10-10', 200, 0)], { productos: ['ecommerce'] })
  const c = venta([cuota('2026-10-10', 400, 0)], { productos: ['ecommerce'] })
  const d = venta([cuota('2026-11-10', 800, 0)], { productos: ['ecommerce'] })
  const vm = crear_vista([cliente(1, 'Alfa', [a, b, d]), cliente(2, 'Beta', [c])])
  alternar(vm, '2026-10')
  vm.filtro_producto = 'ecommerce'
  assert.deepEqual(ids(vm), [b.id, c.id])
  vm.busqueda = 'alf'
  assert.deepEqual(ids(vm), [b.id])
  assert.deepEqual(vm.totales.total, { USD: 200 })
})

test('CA3 las comisiones conservan sus cifras y su moneda de la venta completa', () => {
  const comision = (total, a_pagar, por_liberar, moneda) => ({ vendedor_admin_id: 7, vendedor_nombre: 'Vera', porcentaje: 15, total: total, a_pagar: a_pagar, por_liberar: por_liberar, moneda: moneda })
  const usd = venta([cuota('2026-10-10', 100, 100), cuota('2026-11-10', 100, 0)], { comision: comision(30, 15, 15, 'USD') })
  const ars = venta([cuota('2026-10-10', 1000, 0)], { moneda: 'ARS', comision: comision(150, 0, 150, 'ARS') })
  const fuera = venta([cuota('2026-03-10', 500, 0)], { comision: comision(75, 75, 0, 'USD') })
  const vm = crear_vista([cliente(1, 'Uno', [usd, ars, fuera])])
  alternar(vm, '2026-10')
  assert.deepEqual(vm.totales.a_pagar, { USD: 15, ARS: 0 })
  assert.deepEqual(vm.totales.por_liberar, { USD: 15, ARS: 150 })
})

// ───────────────────────── CA4: sin selección y mes vacío ─────────────────────────

test('CA4 sin selección se conserva el listado previo, incluidas las ventas sin cuotas', () => {
  const con = venta([cuota('2026-10-10', 100, 0)])
  const sin = venta([], { monto_total: 80 })
  const vm = crear_vista([cliente(1, 'Uno', [con, sin])])
  assert.deepEqual(vm.meses_seleccionados, [])
  assert.deepEqual(ids(vm), [con.id, sin.id])
  assert.deepEqual(vm.totales.total, { USD: 180 })
})

test('CA4 sin selección el check usa el saldo de la venta, como antes', () => {
  const debe = venta([cuota('2025-01-10', 100, 0)])
  const pagada = venta([cuota('2026-10-10', 100, 100)])
  const sin_cuotas = venta([], { monto_total: 80 })
  const vm = crear_vista([cliente(1, 'Uno', [debe, pagada, sin_cuotas])])
  assert.deepEqual(vm.meses_seleccionados, [])
  vm.solo_pendientes = true
  assert.deepEqual(ids(vm), [debe.id, sin_cuotas.id])
})

test('CA4 con meses elegidos una venta sin cuotas no entra; al volver a Todos vuelve', () => {
  const con = venta([cuota('2026-10-10', 100, 0)])
  const sin = venta([], { monto_total: 80 })
  const vm = crear_vista([cliente(1, 'Uno', [con, sin])])
  alternar(vm, '2026-10')
  assert.deepEqual(ids(vm), [con.id])
  limpiar(vm)
  assert.deepEqual(ids(vm), [con.id, sin.id])
})

test('CA4 un mes sin ventas da estado vacío (hay filtros, ningún cliente) y cifras sin saldo', () => {
  const a = venta([cuota('2026-10-10', 100, 0)], { comision: { vendedor_admin_id: 7, total: 15, a_pagar: 15, por_liberar: 0, moneda: 'USD' } })
  const vm = crear_vista([cliente(1, 'Uno', [a])])
  alternar(vm, '2026-06')
  assert.equal(vm.hay_filtros, true)
  assert.equal(vm.clientes_visibles.length, 0)
  assert.equal(vm.cantidad_ventas_visibles, 0)
  ;['total', 'cobrado', 'pendiente', 'por_cobrar', 'en_espera', 'a_pagar', 'por_liberar'].forEach((clave) => {
    assert.equal(vm.hay_valor(vm.totales[clave]), false, clave + ' no debería tener saldo')
  })
})
