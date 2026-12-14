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

// Actualizado por el pedido de cobranza-ventas-totales-cuotas (CA9): antes exigía la venta completa (300/100/200);
// ahora las tarjetas suman solo las cuotas de los meses elegidos, y la tabla sigue mostrando la venta completa.
test('CA3 una venta con dos cuotas en los meses elegidos se cuenta una vez y las tarjetas suman solo esas cuotas', () => {
  const a = venta([cuota('2026-10-10', 100, 100), cuota('2026-11-10', 100, 0), cuota('2027-02-10', 100, 0)])
  const vm = crear_vista([cliente(1, 'Uno', [a])])
  alternar(vm, '2026-10')
  alternar(vm, '2026-11')
  assert.equal(vm.cantidad_ventas_visibles, 1)
  assert.deepEqual(vm.totales.total, { USD: 200 })
  assert.deepEqual(vm.totales.cobrado, { USD: 100 })
  assert.deepEqual(vm.totales.pendiente, { USD: 100 })
  assert.equal(vm.resumen_de(vm.clientes_visibles[0].ventas_visibles[0]).total, 300)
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

// Actualizado por el pedido de cobranza-ventas-totales-cuotas (CA9): antes exigía la comisión de la venta completa
// (a_pagar USD 15 / por_liberar USD 15 y ARS 150); ahora se asigna por cuota: la cuota pagada de octubre lleva el
// a_pagar y la de noviembre (fuera del mes elegido) se lleva el por_liberar.
test('CA3 las comisiones se asignan por cuota: solo suma la parte de las cuotas de los meses elegidos', () => {
  const comision = (total, a_pagar, por_liberar, moneda) => ({ vendedor_admin_id: 7, vendedor_nombre: 'Vera', porcentaje: 15, total: total, a_pagar: a_pagar, por_liberar: por_liberar, moneda: moneda })
  const usd = venta([cuota('2026-10-10', 100, 100), cuota('2026-11-10', 100, 0)], { comision: comision(30, 15, 15, 'USD') })
  const ars = venta([cuota('2026-10-10', 1000, 0)], { moneda: 'ARS', comision: comision(150, 0, 150, 'ARS') })
  const fuera = venta([cuota('2026-03-10', 500, 0)], { comision: comision(75, 75, 0, 'USD') })
  const vm = crear_vista([cliente(1, 'Uno', [usd, ars, fuera])])
  alternar(vm, '2026-10')
  assert.deepEqual(vm.totales.a_pagar, { USD: 15, ARS: 0 })
  assert.deepEqual(vm.totales.por_liberar, { USD: 0, ARS: 150 })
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

// ───────────── Tarjetas por cuota con meses (misión cobranza-ventas-totales-cuotas) ─────────────
// Con meses, las 4 tarjetas suman solo las cuotas incluidas; la tabla sigue con ventas completas. Contadores globales
// (números): totales.cuotas, totales.cuotas_por_cobrar, totales.cuotas_en_espera. Importes por moneda.

/** Mapa por moneda sin las claves en cero: no ata los tests a si la clave existe con 0 o no. */
function sin_ceros(mapa) {
  const limpio = {}
  Object.keys(mapa || {}).forEach((moneda) => { if (mapa[moneda] !== 0) limpio[moneda] = mapa[moneda] })
  return limpio
}

/** Comisión como la manda la API (a_pagar ya neto de pagos y anticipos). */
function con_comision(total, a_pagar, por_liberar, moneda, extra) {
  return Object.assign({ vendedor_admin_id: 7, vendedor_nombre: 'Vera', porcentaje: 15, total: total, liberada: 0, pagada: 0, a_pagar: a_pagar, por_liberar: por_liberar, moneda: moneda }, extra || {})
}

/** Totales de la vista real con esos clientes, meses y check, en una instancia nueva. */
function totales_de(clientes, meses, solo_pendientes) {
  const vm = crear_vista(clientes)
  vm.solo_pendientes = !!solo_pendientes
  meses.forEach((mes) => alternar(vm, mes))
  return vm.totales
}

test('CA1 Todos conserva las cifras de venta completa con comisión y check, y volver a Todos las recupera', () => {
  const resumen = (total, cobrado, por_cobrar, en_espera) => ({ total: total, cobrado: cobrado, pendiente: total - cobrado, por_cobrar: por_cobrar, en_espera: en_espera })
  const a = venta([cuota('2026-12-10', 100, 100), cuota('2027-01-10', 100, 0)], { resumen: resumen(200, 100, 100, 0), comision: con_comision(30, 15, 15, 'USD') })
  const b = venta([cuota('2026-11-10', 300, 0)], { resumen: resumen(300, 0, 0, 300) })
  const c = venta([cuota('2026-12-10', 1000, 0)], { moneda: 'ARS', resumen: resumen(1000, 0, 1000, 0), comision: con_comision(150, 0, 150, 'ARS') })
  const pagada = venta([cuota('2026-10-10', 50, 50)], { resumen: resumen(50, 50, 0, 0) })
  const vm = crear_vista([cliente(1, 'Uno', [a, b, c, pagada])])
  const esperado = (sin_pagada) => ({
    total: { USD: sin_pagada ? 500 : 550, ARS: 1000 },
    cobrado: { USD: sin_pagada ? 100 : 150 },
    pendiente: { USD: 400, ARS: 1000 },
    por_cobrar: { USD: 100, ARS: 1000 },
    en_espera: { USD: 300 },
    a_pagar: { USD: 15 },
    por_liberar: { USD: 15, ARS: 150 },
  })
  const leer = () => {
    const leido = {}
    Object.keys(esperado(false)).forEach((clave) => { leido[clave] = sin_ceros(vm.totales[clave]) })
    return leido
  }
  assert.deepEqual(leer(), esperado(false))
  vm.solo_pendientes = true
  assert.deepEqual(leer(), esperado(true))
  vm.solo_pendientes = false
  alternar(vm, '2026-12')
  assert.notDeepEqual(leer(), esperado(false))
  limpiar(vm)
  assert.deepEqual(leer(), esperado(false))
})

test('CA2 con meses la tabla conserva las ventas completas aunque las tarjetas sumen solo cuotas', () => {
  const a = venta([cuota('2026-12-10', 100, 0), cuota('2026-12-20', 100, 40), cuota('2027-01-10', 100, 0)])
  const vm = crear_vista([cliente(1, 'Uno', [a])])
  const antes = vm.resumen_de(a)
  alternar(vm, '2026-12')
  const fila = vm.clientes_visibles[0].ventas_visibles[0]
  assert.equal(fila.id, a.id)
  assert.equal(fila.cuotas.length, 3)
  assert.deepEqual(vm.resumen_de(fila), antes)
  assert.equal(vm.resumen_de(fila).total, 300)
  assert.equal(vm.totales.cuotas, 2)
})

test('CA4 diciembre: varias cuotas de una misma venta, parcial, dudoso de cliente y de venta, y dos monedas', () => {
  // v1: dos cuotas de diciembre (una sin pago, una parcial) + enero fuera. v2: venta dudosa, una impaga y una pagada.
  // v3: cliente dudoso, parcial. v4: ARS, diciembre impaga + noviembre fuera.
  const v1 = venta([cuota('2026-12-05', 100, 0), cuota('2026-12-20', 100, 40), cuota('2027-01-05', 100, 0)])
  const v2 = venta([cuota('2026-12-05', 80, 0), cuota('2026-12-15', 20, 20)], { cobro_dudoso: true })
  const v3 = venta([cuota('2026-12-10', 60, 10)])
  const v4 = venta([cuota('2026-12-10', 1000, 0), cuota('2026-11-10', 500, 0)], { moneda: 'ARS' })
  const dudoso = Object.assign(cliente(2, 'Dudoso', [v3]), { cobro_dudoso: true })
  const t = totales_de([cliente(1, 'Normal', [v1, v2, v4]), dudoso], ['2026-12'], false)
  assert.deepEqual(sin_ceros(t.total), { USD: 360, ARS: 1000 })
  assert.deepEqual(sin_ceros(t.cobrado), { USD: 70 })
  assert.deepEqual(sin_ceros(t.pendiente), { USD: 290, ARS: 1000 })
  assert.deepEqual(sin_ceros(t.por_cobrar), { USD: 160, ARS: 1000 })
  assert.deepEqual(sin_ceros(t.en_espera), { USD: 130 })
  assert.equal(t.cuotas, 6)
  assert.equal(t.cuotas_por_cobrar, 3)
  assert.equal(t.cuotas_en_espera, 2)
})

test('CA5 el check excluye de las 4 tarjetas cada cuota sin saldo aunque la venta siga visible; sin el check cuentan, con su cobrado real', () => {
  const a = venta([cuota('2026-12-02', 100, 100), cuota('2026-12-10', 100, 0), cuota('2026-12-20', 100, 30), cuota('2027-01-10', 100, 0)])
  const b = venta([cuota('2026-12-10', 50, 50)])
  const c = venta([cuota('2026-12-01', 60, 60), cuota('2026-12-11', 40, 0), cuota('2026-11-11', 500, 0)])
  const descuento = Object.assign(cuota('2026-12-10', 100, 90), { estado: 'pagada', monto_pendiente: 0 })
  const d = venta([descuento])
  const clientes = () => [cliente(1, 'Uno', [a, b, d]), Object.assign(cliente(2, 'Dudoso', [c]), { cobro_dudoso: true })]
  const sin = totales_de(clientes(), ['2026-12'], false)
  assert.deepEqual(sin_ceros(sin.total), { USD: 550 })
  assert.deepEqual(sin_ceros(sin.cobrado), { USD: 330 })
  assert.deepEqual(sin_ceros(sin.por_cobrar), { USD: 170 })
  assert.deepEqual(sin_ceros(sin.en_espera), { USD: 40 })
  assert.equal(sin.cuotas, 7)
  assert.equal(sin.cuotas_por_cobrar, 2)
  assert.equal(sin.cuotas_en_espera, 1)
  const con = totales_de(clientes(), ['2026-12'], true)
  assert.deepEqual(sin_ceros(con.total), { USD: 240 })
  assert.deepEqual(sin_ceros(con.cobrado), { USD: 30 })
  assert.deepEqual(sin_ceros(con.pendiente), { USD: 210 })
  assert.deepEqual(sin_ceros(con.por_cobrar), { USD: 170 })
  assert.deepEqual(sin_ceros(con.en_espera), { USD: 40 })
  assert.equal(con.cuotas, 3)
  assert.equal(con.cuotas_por_cobrar, 2)
  assert.equal(con.cuotas_en_espera, 1)
})

test('CA6 una venta es visible si y solo si aporta al menos una cuota a las tarjetas', () => {
  const casos = [
    [cuota('2026-08-10', 100, 0, '2026-07')],
    [cuota(null, 100, 0, '2027-02')],
    [cuota('no-es-fecha', 100, 100, '2027-02')],
    [cuota('2026-12-31', 100, 0), cuota('2027-01-01T00:00:00Z', 100, 100)],
    [cuota('2026-12-10', 100, 100), cuota('2027-01-10', 100, 0)],
    [cuota('2026-12-10', 100, 40), cuota('2026-07-10', 100, 100)],
  ]
  const meses = ['2026-07', '2026-08', '2026-12', '2027-01', '2027-02']
  casos.forEach((cuotas, i) => {
    ;[false, true].forEach((check) => {
      meses.forEach((mes) => {
        const vm = crear_vista([cliente(1, 'Uno', [venta(cuotas)])])
        vm.solo_pendientes = check
        alternar(vm, mes)
        const motivo = 'caso ' + i + ' mes ' + mes + (check ? ' con check' : '')
        assert.equal(vm.cantidad_ventas_visibles === 1, vm.totales.cuotas >= 1, motivo)
        assert.equal(typeof vm.totales.cuotas, 'number', motivo)
      })
    })
  })
})

test('CA7 a_pagar se reparte según lo liberado por cuota, sin reaplicar pagos ni reordenar, y los meses disjuntos suman exacto', () => {
  // Anticipo ya descontado: liberada 30, pagada 20, a_pagar 10,00 sobre tres cuotas pagadas de 100 → 3,33 / 3,34 / 3,33.
  const tres = () => venta([cuota('2026-10-10', 100, 100), cuota('2026-11-10', 100, 100), cuota('2026-12-10', 100, 100)], { comision: con_comision(30, 10, 0, 'USD', { liberada: 30, pagada: 20 }) })
  const a_pagar = (meses, check) => totales_de([cliente(1, 'Uno', [tres()])], meses, check).a_pagar
  assert.deepEqual(sin_ceros(a_pagar(['2026-10'])), { USD: 3.33 })
  assert.deepEqual(sin_ceros(a_pagar(['2026-11'])), { USD: 3.34 })
  assert.deepEqual(sin_ceros(a_pagar(['2026-10', '2026-11'])), { USD: 6.67 })
  assert.deepEqual(sin_ceros(a_pagar(['2026-12'])), { USD: 3.33 })
  assert.deepEqual(sin_ceros(a_pagar(['2026-10', '2026-11', '2026-12'])), { USD: 10 })
  // Con el check las cuotas pagadas no suman su parte.
  assert.deepEqual(sin_ceros(a_pagar(['2026-10', '2026-11'], true)), {})
})

test('CA8 por_liberar se reparte según lo no liberado; parcial, ceros sin NaN, moneda de la comisión y sin vendedor', () => {
  // Oct pagada (w 100), nov sin pago (w 0), dic parcial 40 de 100 (w 40): a_pagar 14 → oct 10 / dic 4; por_liberar 16 → nov 10 / dic 6.
  const mixta = () => venta([cuota('2026-10-10', 100, 100), cuota('2026-11-10', 100, 0), cuota('2026-12-10', 100, 40)], { comision: con_comision(45, 14, 16, 'USD') })
  const cifras = (clientes, meses, check) => {
    const t = totales_de(clientes, meses, check)
    return { a_pagar: sin_ceros(t.a_pagar), por_liberar: sin_ceros(t.por_liberar) }
  }
  const una = () => [cliente(1, 'Uno', [mixta()])]
  assert.deepEqual(cifras(una(), ['2026-10']), { a_pagar: { USD: 10 }, por_liberar: {} })
  assert.deepEqual(cifras(una(), ['2026-11']), { a_pagar: {}, por_liberar: { USD: 10 } })
  assert.deepEqual(cifras(una(), ['2026-12']), { a_pagar: { USD: 4 }, por_liberar: { USD: 6 } })
  assert.deepEqual(cifras(una(), ['2026-10', '2026-11', '2026-12']), { a_pagar: { USD: 14 }, por_liberar: { USD: 16 } })
  assert.deepEqual(cifras(una(), ['2026-10'], true), { a_pagar: {}, por_liberar: {} })
  // Centavos en por_liberar: 10,00 sobre tres cuotas sin pago → 3,33 / 3,34 / 3,33; la suma de períodos disjuntos es exacta.
  const impagas = () => [cliente(1, 'Uno', [venta([cuota('2026-10-10', 100, 0), cuota('2026-11-10', 100, 0), cuota('2026-12-10', 100, 0)], { comision: con_comision(30, 0, 10, 'USD') })])]
  assert.deepEqual(cifras(impagas(), ['2026-10', '2026-11']).por_liberar, { USD: 6.67 })
  assert.deepEqual(cifras(impagas(), ['2026-12']).por_liberar, { USD: 3.33 })
  // Sin cuotas pagadas no hay peso para a_pagar: queda en cero, sin NaN; y todo pagado deja por_liberar en cero.
  const incoherente = venta([cuota('2026-10-10', 100, 0)], { comision: con_comision(15, 15, 0, 'USD') })
  const toda_pagada = venta([cuota('2026-10-10', 100, 100)], { comision: con_comision(15, 0, 15, 'USD') })
  const ceros = totales_de([cliente(1, 'Uno', [incoherente, toda_pagada])], ['2026-10'], false)
  ;['a_pagar', 'por_liberar'].forEach((clave) => {
    Object.keys(ceros[clave]).forEach((moneda) => assert.ok(Number.isFinite(ceros[clave][moneda]), clave + ' ' + moneda + ' no es finito'))
  })
  // Moneda: las cuotas usan la de la venta (ARS) y la comisión la suya (USD); una venta sin vendedor no suma comisión.
  const ars = venta([cuota('2026-12-10', 1000, 1000), cuota('2027-01-10', 1000, 0)], { moneda: 'ARS', comision: con_comision(20, 10, 10, 'USD') })
  const sin_vendedor = venta([cuota('2026-12-10', 100, 100)], { comision: con_comision(15, 99, 99, 'USD', { vendedor_admin_id: null }) })
  const t = totales_de([cliente(1, 'Uno', [ars, sin_vendedor])], ['2026-12'], false)
  assert.deepEqual(sin_ceros(t.total), { ARS: 1000, USD: 100 })
  assert.deepEqual(sin_ceros(t.a_pagar), { USD: 10 })
  assert.deepEqual(sin_ceros(t.por_liberar), {})
})

// ───────────── Filtros «Solo vencidas» y «Solo por cobrar» (misión cobranzas-ventas-filtros-cuotas) ─────────────
// «Solo por cobrar» es el estado preexistente `solo_pendientes` (filtro de saldo); «Solo vencidas» es el estado nuevo
// `solo_vencidas` (filtro de fecha: vencimiento calendario válido, de ayer o anterior y hasta hoy inclusive). Son independientes y
// acumulables sobre la misma cuota. Hoy es 15/12/2026 (reloj fijo de arriba).

/** Instancia con los clientes, los dos filtros pedidos y los meses elegidos. */
function vista_con_filtros(clientes, meses, filtros) {
  const vm = crear_vista(clientes)
  const f = filtros || {}
  vm.solo_pendientes = !!f.por_cobrar
  vm.solo_vencidas = !!f.vencidas
  meses.forEach((mes) => alternar(vm, mes))
  return vm
}

/** Una venta de una sola cuota con ese vencimiento, impaga, y su id: sirve para ver qué fechas pasan el filtro. */
function ids_por_vencimiento(vencimientos, meses, filtros) {
  const ventas = vencimientos.map((v) => venta([cuota(v, 100, 0)]))
  const vm = vista_con_filtros([cliente(1, 'Uno', ventas)], meses, filtros)
  const pasan = ids(vm)
  return vencimientos.filter((_, i) => pasan.indexOf(ventas[i].id) !== -1)
}

test('F1 frontera: con «Solo vencidas» entran ayer y hoy, no entran mañana ni una fecha futura', () => {
  const pasan = ids_por_vencimiento(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-20'], ['2026-12'], { vencidas: true })
  assert.deepEqual(pasan, ['2026-12-14', '2026-12-15'])
})

test('F1 frontera: con «Solo vencidas» apagada una cuota del 20/12 sigue apareciendo el 15/12', () => {
  const pasan = ids_por_vencimiento(['2026-12-14', '2026-12-15', '2026-12-20'], ['2026-12'], { vencidas: false })
  assert.deepEqual(pasan, ['2026-12-14', '2026-12-15', '2026-12-20'])
})

test('F1 frontera: el vencimiento ISO de la API se toma por día calendario, sin pasarlo a hora local', () => {
  // 2026-12-15T00:00:00Z es las 21:00 del 14/12 en Buenos Aires, pero el día calendario es el 15: hoy, que cuenta como vencida.
  const pasan = ids_por_vencimiento(['2026-12-14T00:00:00Z', '2026-12-15T00:00:00Z', '2026-12-16T00:00:00Z'], ['2026-12'], { vencidas: true })
  assert.deepEqual(pasan, ['2026-12-14T00:00:00Z', '2026-12-15T00:00:00Z'])
})

test('F2 varios meses: «Solo vencidas» recorta cada mes elegido por separado y no mira los meses no elegidos', () => {
  const pasan = ids_por_vencimiento(['2026-10-10', '2026-11-30', '2026-12-14', '2026-12-15', '2026-12-31', '2027-01-10', '2026-09-01'], ['2026-10', '2026-11', '2026-12'], { vencidas: true })
  assert.deepEqual(pasan, ['2026-10-10', '2026-11-30', '2026-12-14', '2026-12-15'])
})

test('F2 un mes futuro elegido con «Solo vencidas» queda sin ventas; al apagarla vuelven', () => {
  const a = venta([cuota('2027-01-10', 100, 0)])
  const vm = vista_con_filtros([cliente(1, 'Uno', [a])], ['2027-01'], { vencidas: true })
  assert.deepEqual(ids(vm), [])
  vm.solo_vencidas = false
  assert.deepEqual(ids(vm), [a.id])
})

test('F3 sin vencimiento válido: con «Solo vencidas» apagada alcanza el período; encendida no califica', () => {
  const sin_fecha = venta([cuota(null, 100, 0, '2026-11')])
  const fecha_rota = venta([cuota('no-es-fecha', 100, 0, '2026-11')])
  const vacia = venta([cuota('', 100, 0, '2026-11')])
  const clientes = () => [cliente(1, 'Uno', [sin_fecha, fecha_rota, vacia])]
  const esperadas = [sin_fecha.id, fecha_rota.id, vacia.id].sort((x, y) => x - y)
  assert.deepEqual(ids(vista_con_filtros(clientes(), ['2026-11'], { vencidas: false })), esperadas)
  assert.deepEqual(ids(vista_con_filtros(clientes(), ['2026-11'], { vencidas: true })), [])
})

test('F3 una venta con una cuota vencida y otra sin fecha en el mismo mes entra por la vencida y cuenta solo esa cuota', () => {
  const a = venta([cuota('2026-11-10', 100, 0), cuota(null, 50, 0, '2026-11')])
  const vm = vista_con_filtros([cliente(1, 'Uno', [a])], ['2026-11'], { vencidas: true })
  assert.deepEqual(ids(vm), [a.id])
  assert.equal(vm.totales.cuotas, 1)
  assert.deepEqual(sin_ceros(vm.totales.total), { USD: 100 })
})

test('F4 las dos casillas coinciden en la MISMA cuota: vencida pagada + futura impaga no califica', () => {
  // Una cuota vencida sin saldo y otra con saldo pero futura: cada casilla la cumple una cuota distinta, no la misma.
  const separadas = venta([cuota('2026-12-05', 100, 100), cuota('2026-12-28', 100, 0)])
  const misma = venta([cuota('2026-12-05', 100, 40), cuota('2026-12-28', 100, 0)])
  const vm = vista_con_filtros([cliente(1, 'Uno', [separadas, misma])], ['2026-12'], { vencidas: true, por_cobrar: true })
  assert.deepEqual(ids(vm), [misma.id])
})

test('F4 las casillas son independientes: cada una sola agrega solo su condición', () => {
  const pagada_vencida = venta([cuota('2026-12-05', 100, 100)])
  const impaga_futura = venta([cuota('2026-12-28', 100, 0)])
  const impaga_vencida = venta([cuota('2026-12-05', 100, 0)])
  const clientes = () => [cliente(1, 'Uno', [pagada_vencida, impaga_futura, impaga_vencida])]
  const ordenar = (lista) => lista.sort((x, y) => x - y)
  assert.deepEqual(ids(vista_con_filtros(clientes(), ['2026-12'], {})), ordenar([pagada_vencida.id, impaga_futura.id, impaga_vencida.id]))
  assert.deepEqual(ids(vista_con_filtros(clientes(), ['2026-12'], { vencidas: true })), ordenar([pagada_vencida.id, impaga_vencida.id]))
  assert.deepEqual(ids(vista_con_filtros(clientes(), ['2026-12'], { por_cobrar: true })), ordenar([impaga_futura.id, impaga_vencida.id]))
  assert.deepEqual(ids(vista_con_filtros(clientes(), ['2026-12'], { vencidas: true, por_cobrar: true })), [impaga_vencida.id])
})

test('F4 «Solo por cobrar» con «Solo vencidas» incluye pagos parciales vencidos', () => {
  const parcial = venta([cuota('2026-12-01', 100, 30)])
  const vm = vista_con_filtros([cliente(1, 'Uno', [parcial])], ['2026-12'], { vencidas: true, por_cobrar: true })
  assert.deepEqual(ids(vm), [parcial.id])
  assert.deepEqual(sin_ceros(vm.totales.pendiente), { USD: 70 })
})

test('F5 tarjetas: con las dos casillas suman exactamente las cuotas que habilitan la fila, y la tabla conserva la venta completa', () => {
  // Venta A: dic vencida con saldo (100, cobrado 40), dic vencida pagada (50), dic futura impaga (200), ene fuera.
  const a = venta([cuota('2026-12-02', 100, 40), cuota('2026-12-10', 50, 50), cuota('2026-12-28', 200, 0), cuota('2027-01-10', 300, 0)])
  // Venta B (ARS): dic vencida impaga (1000) y nov vencida impaga (500, otro mes, no elegido).
  const b = venta([cuota('2026-12-14', 1000, 0), cuota('2026-11-10', 500, 0)], { moneda: 'ARS' })
  // Venta C: solo futura, no entra con «Solo vencidas».
  const c = venta([cuota('2026-12-31', 80, 0)])
  const clientes = () => [cliente(1, 'Uno', [a, b, c])]

  const solo_vencidas = vista_con_filtros(clientes(), ['2026-12'], { vencidas: true })
  assert.deepEqual(ids(solo_vencidas), [a.id, b.id].sort((x, y) => x - y))
  assert.equal(solo_vencidas.totales.cuotas, 3)
  assert.deepEqual(sin_ceros(solo_vencidas.totales.total), { USD: 150, ARS: 1000 })
  assert.deepEqual(sin_ceros(solo_vencidas.totales.cobrado), { USD: 90 })
  assert.deepEqual(sin_ceros(solo_vencidas.totales.pendiente), { USD: 60, ARS: 1000 })
  assert.equal(solo_vencidas.resumen_de(solo_vencidas.clientes_visibles[0].ventas_visibles[0]).total, a.cuotas.reduce((s, q) => s + q.monto, 0))

  const ambas = vista_con_filtros(clientes(), ['2026-12'], { vencidas: true, por_cobrar: true })
  assert.deepEqual(ids(ambas), [a.id, b.id].sort((x, y) => x - y))
  assert.equal(ambas.totales.cuotas, 2)
  assert.deepEqual(sin_ceros(ambas.totales.total), { USD: 100, ARS: 1000 })
  assert.deepEqual(sin_ceros(ambas.totales.cobrado), { USD: 40 })
  assert.deepEqual(sin_ceros(ambas.totales.pendiente), { USD: 60, ARS: 1000 })
  assert.equal(ambas.cantidad_ventas_visibles, 2)
})

test('F4 la cuota de hoy con saldo cuenta en tabla y tarjetas con las dos casillas; la pagada de hoy y la futura con saldo no', () => {
  // Hoy 15/12: la venta A tiene la cuota de hoy con saldo (100, cobrado 30); B la tiene pagada completa; C solo una futura con saldo.
  const a = venta([cuota('2026-12-15', 100, 30)])
  const b = venta([cuota('2026-12-15', 100, 100)])
  const c = venta([cuota('2026-12-16', 100, 0)])
  const vm = vista_con_filtros([cliente(1, 'Uno', [a, b, c])], ['2026-12'], { vencidas: true, por_cobrar: true })
  assert.deepEqual(ids(vm), [a.id])
  assert.equal(vm.cantidad_ventas_visibles, 1)
  assert.equal(vm.totales.cuotas, 1)
  assert.deepEqual(sin_ceros(vm.totales.total), { USD: 100 })
  assert.deepEqual(sin_ceros(vm.totales.cobrado), { USD: 30 })
  assert.deepEqual(sin_ceros(vm.totales.pendiente), { USD: 70 })
})

test('F5 tarjetas: una venta es visible si y solo si aporta al menos una cuota, con cualquier combinación de casillas', () => {
  const casos = [
    [cuota('2026-12-14', 100, 0)],
    [cuota('2026-12-15', 100, 0)],
    [cuota('2026-12-14', 100, 100)],
    [cuota('2026-12-20', 100, 0), cuota('2026-12-01', 100, 100)],
    [cuota('2026-12-01', 100, 100), cuota('2026-12-03', 100, 60)],
    [cuota(null, 100, 0, '2026-12')],
    [cuota('no-es-fecha', 100, 100, '2026-12')],
  ]
  casos.forEach((cuotas, i) => {
    ;[false, true].forEach((vencidas) => {
      ;[false, true].forEach((por_cobrar) => {
        const vm = vista_con_filtros([cliente(1, 'Uno', [venta(cuotas)])], ['2026-12'], { vencidas: vencidas, por_cobrar: por_cobrar })
        const motivo = 'caso ' + i + (vencidas ? ' vencidas' : '') + (por_cobrar ? ' por_cobrar' : '')
        assert.equal(vm.cantidad_ventas_visibles === 1, vm.totales.cuotas >= 1, motivo)
      })
    })
  })
})

test('F5 las comisiones se reparten por cuota sin cambiar con «Solo vencidas»: solo suman las cuotas que pasan', () => {
  // Pagada vencida (oct) + impaga futura (dic): a_pagar 10 cae en la pagada, por_liberar 20 en la impaga.
  const v = venta([cuota('2026-10-10', 100, 100), cuota('2026-12-28', 100, 0)], { comision: con_comision(30, 10, 20, 'USD') })
  const vm = vista_con_filtros([cliente(1, 'Uno', [v])], ['2026-10', '2026-12'], { vencidas: true })
  assert.deepEqual(sin_ceros(vm.totales.a_pagar), { USD: 10 })
  assert.deepEqual(sin_ceros(vm.totales.por_liberar), {})
  vm.solo_vencidas = false
  assert.deepEqual(sin_ceros(vm.totales.por_liberar), { USD: 20 })
})

test('F6 apagar «Solo vencidas» restituye las ventas y las cifras', () => {
  const a = venta([cuota('2026-12-02', 100, 0), cuota('2026-12-28', 200, 0)])
  const vm = vista_con_filtros([cliente(1, 'Uno', [a])], ['2026-12'], {})
  const antes = { cuotas: vm.totales.cuotas, total: sin_ceros(vm.totales.total) }
  assert.equal(antes.cuotas, 2)
  vm.solo_vencidas = true
  assert.equal(vm.totales.cuotas, 1)
  assert.deepEqual(sin_ceros(vm.totales.total), { USD: 100 })
  vm.solo_vencidas = false
  assert.equal(vm.totales.cuotas, antes.cuotas)
  assert.deepEqual(sin_ceros(vm.totales.total), antes.total)
})

test('F7 «Solo vencidas» arranca apagada, también al elegir meses', () => {
  const vm = crear_vista([])
  assert.equal(vm.solo_vencidas, false)
  alternar(vm, '2026-12')
  assert.equal(vm.solo_vencidas, false)
})

test('F7 quitar el último mes elegido limpia «Solo vencidas» y no toca «Solo por cobrar»', () => {
  const vm = crear_vista([])
  alternar(vm, '2026-11')
  alternar(vm, '2026-12')
  vm.solo_vencidas = true
  vm.solo_pendientes = true
  alternar(vm, '2026-11')
  assert.equal(vm.solo_vencidas, true, 'con un mes todavía elegido se conserva')
  alternar(vm, '2026-12')
  assert.deepEqual(vm.meses_seleccionados, [])
  assert.equal(vm.solo_vencidas, false)
  assert.equal(vm.solo_pendientes, true)
})

test('F7 pulsar Todos (limpiar_meses) limpia «Solo vencidas» y no toca «Solo por cobrar»', () => {
  const vm = crear_vista([])
  alternar(vm, '2026-12')
  vm.solo_vencidas = true
  vm.solo_pendientes = true
  limpiar(vm)
  assert.equal(vm.solo_vencidas, false)
  assert.equal(vm.solo_pendientes, true)
})

test('F7 Todos conserva las ventas y cifras de siempre aunque se haya usado «Solo vencidas» antes', () => {
  const vencida = venta([cuota('2026-12-02', 100, 0)])
  const futura = venta([cuota('2026-12-28', 200, 0)])
  const sin_cuotas = venta([], { monto_total: 80 })
  const vm = crear_vista([cliente(1, 'Uno', [vencida, futura, sin_cuotas])])
  const antes = ids(vm)
  const total_antes = sin_ceros(vm.totales.total)
  alternar(vm, '2026-12')
  vm.solo_vencidas = true
  assert.deepEqual(ids(vm), [vencida.id])
  limpiar(vm)
  assert.deepEqual(ids(vm), antes)
  assert.deepEqual(sin_ceros(vm.totales.total), total_antes)
})

test('F7 en Todos «Solo por cobrar» sigue usando el saldo de la venta', () => {
  const debe = venta([cuota('2025-01-10', 100, 0)])
  const pagada = venta([cuota('2026-10-10', 100, 100)])
  const vm = crear_vista([cliente(1, 'Uno', [debe, pagada])])
  vm.solo_pendientes = true
  assert.deepEqual(ids(vm), [debe.id])
})

test('F8 la vista muestra los rótulos «Solo por cobrar» y «Solo vencidas», y ya no «Con saldo pendiente»', () => {
  const fuente = readFileSync(new URL('views/cobranzas/Ventas.vue', RAIZ), 'utf8')
  const plantilla = fuente.slice(0, fuente.indexOf('<script>'))
  assert.ok(plantilla.includes('Solo por cobrar'), 'falta el rótulo «Solo por cobrar»')
  assert.ok(plantilla.includes('Solo vencidas'), 'falta el rótulo «Solo vencidas»')
  assert.ok(!plantilla.includes('Con saldo pendiente'), 'no debería quedar «Con saldo pendiente»')
  assert.ok(/v-model="solo_vencidas"/.test(plantilla), 'la casilla «Solo vencidas» tiene que estar ligada a solo_vencidas')
})
