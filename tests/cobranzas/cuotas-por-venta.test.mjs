import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/**
 * Cobranzas › Ventas en la ficha del cliente, numeración de cuotas por venta (misión cuotas-por-venta).
 *
 * Se prueba el script REAL de `VentaCard.vue` (options API) cargado en Node: sólo se reemplazan los módulos de UI y
 * de red (axios, CuotasTabla, SenaForm) y las rutas `@/components/cobranzas/…`, que se conservan reales. Las cuotas
 * que se miran son las que la tarjeta le pasa a `<cuotas-tabla :cuotas="…">`: el nombre de esa propiedad se lee del
 * template, así el test no depende de cómo se llame la proyección por dentro.
 *
 * La descripción fiscal precargada se prueba con el script REAL de `FacturaCuotaForm.vue` (su `data()`), alimentado
 * con la cuota tal como la recibe la tabla: tiene que seguir diciendo el número histórico de la cuota.
 */

const RAIZ = new URL('../../src/', import.meta.url)

/** Módulo de reemplazo armado como data URL. */
const stub = (codigo) => 'data:text/javascript,' + encodeURIComponent(codigo)
const STUB_AXIOS = stub('export default { get() { return new Promise(() => {}) }, post() { return new Promise(() => {}) } }; export const resolve_error_message = (e) => String(e)')
const STUB_COMPONENTE = stub('export default {}')

/**
 * Lee un .vue, extrae su `<script>`, reemplaza los imports de UI/red y apunta los helpers de cobranzas a los reales.
 * @param {string} ruta ruta relativa a src/
 * @returns {Promise<{opciones: Object, fuente: string}>} objeto options API y fuente completa del componente
 */
async function cargar_componente(ruta) {
  const fuente = readFileSync(new URL(ruta, RAIZ), 'utf8')
  let script = fuente.slice(fuente.indexOf('<script>') + 8, fuente.lastIndexOf('</script>'))
  script = script
    .replace(/from '@\/utils\/axios'/, "from '" + STUB_AXIOS + "'")
    .replace(/from '[^']+\.vue'/g, "from '" + STUB_COMPONENTE + "'")
    .replace(/from '@\/components\/cobranzas\/([a-z_]+)'/g, (_, nombre) => "from '" + pathToFileURL(new URL('components/cobranzas/' + nombre + '.js', RAIZ).pathname).href + "'")
  const modulo = await import('data:text/javascript;base64,' + Buffer.from(script).toString('base64'))
  return { opciones: modulo.default, fuente: fuente }
}

const VENTA_CARD = await cargar_componente('components/client/ventas-tab/VentaCard.vue')
const FACTURA_FORM = await cargar_componente('components/client/ventas-tab/FacturaCuotaForm.vue')

/** Nombre de la propiedad de VentaCard que se pasa como `:cuotas` a `<cuotas-tabla>`. */
const PROPIEDAD_CUOTAS = (function () {
  const coincidencia = VENTA_CARD.fuente.match(/<cuotas-tabla[\s\S]*?:cuotas="([A-Za-z_$][\w$]*)"/)
  assert.ok(coincidencia, 'VentaCard tiene que pasarle las cuotas a <cuotas-tabla> con :cuotas="<propiedad>"')
  return coincidencia[1]
})()

/**
 * Instancia mínima de un componente options API: props, data, computed (getters sin caché) y methods enlazados.
 * @param {Object} opciones objeto options API
 * @param {Object} props valores de las props
 * @returns {Object} instancia
 */
function crear_instancia(opciones, props) {
  const vm = Object.assign({ $emit() {}, $store: { commit() {} } }, props)
  Object.keys(opciones.methods || {}).forEach((nombre) => { vm[nombre] = opciones.methods[nombre].bind(vm) })
  if (opciones.data) {
    Object.assign(vm, opciones.data.call(vm))
  }
  Object.keys(opciones.computed || {}).forEach((nombre) => {
    Object.defineProperty(vm, nombre, { get: () => opciones.computed[nombre].call(vm), enumerable: true, configurable: true })
  })
  return vm
}

/**
 * Cuota de venta como la manda la API (`cuota_para_json`), con número histórico del cliente.
 * @param {number} id
 * @param {number} numero número histórico de la cuota en el cliente
 * @param {number} venta_id
 * @param {Object} [extra]
 * @returns {Object}
 */
function cuota(id, numero, venta_id, extra) {
  return Object.assign({
    id: id,
    numero: numero,
    venta_id: venta_id,
    periodo: '2026-' + String(numero).padStart(2, '0') + '-01',
    vencimiento: '2026-' + String(numero).padStart(2, '0') + '-10',
    monto: 100 * numero,
    monto_pagado: 0,
    moneda: 'USD',
    estado: 'pendiente',
    observacion: 'obs ' + numero,
    facturable: true,
    factura: null,
  }, extra || {})
}

/** Datos de CA1: Sistema con cuotas históricas 1, 2 y Agentes con 3, 4, 5. */
function ventas_del_cliente() {
  return [
    { id: 10, productos: ['gestion'], moneda: 'USD', fecha: '2026-01-05', descripcion: 'Sistema', cuotas: [cuota(101, 1, 10), cuota(102, 2, 10)] },
    { id: 20, productos: ['agentes'], moneda: 'USD', fecha: '2026-03-05', descripcion: 'Agentes', cuotas: [cuota(201, 3, 20), cuota(202, 4, 20, { estado: 'pagada', monto_pagado: 400 }), cuota(203, 5, 20)] },
  ]
}

/**
 * Cuotas que la tarjeta le pasa a la tabla para una venta.
 * @param {Object} venta
 * @returns {Array<Object>}
 */
function cuotas_de_la_tarjeta(venta) {
  const vm = crear_instancia(VENTA_CARD.opciones, { client_id: 7, venta: venta, productos: {}, vendedores: [], es_suscripcion: false })
  return vm[PROPIEDAD_CUOTAS]
}

test('CA1: cada venta numera sus cuotas desde 1, en el orden recibido', () => {
  const [sistema, agentes] = ventas_del_cliente()
  assert.deepEqual(cuotas_de_la_tarjeta(sistema).map((c) => c.numero), [1, 2], 'Sistema: 1, 2')
  assert.deepEqual(cuotas_de_la_tarjeta(agentes).map((c) => c.numero), [1, 2, 3], 'Agentes: 1, 2, 3 (no 3, 4, 5)')
})

test('CA1/CA2: la cuota visible conserva id y datos de origen; la venta recibida no se modifica', () => {
  const ventas = ventas_del_cliente()
  const originales = JSON.parse(JSON.stringify(ventas))
  const agentes = ventas[1]
  const visibles = cuotas_de_la_tarjeta(agentes)

  assert.deepEqual(visibles.map((c) => c.id), [201, 202, 203], 'mismos ids y mismo orden: pagos, edición y factura van al mismo registro')
  visibles.forEach((visible, i) => {
    const origen = originales[1].cuotas[i]
    Object.keys(origen).filter((clave) => clave !== 'numero').forEach((clave) => {
      assert.deepEqual(visible[clave], origen[clave], 'la cuota ' + origen.id + ' conserva ' + clave)
    })
  })
  // El rótulo local no puede pisar los datos que llegaron de la API (ni de esta venta ni de la otra).
  assert.deepEqual(ventas, originales, 'las ventas y sus cuotas de origen quedan intactas (numero histórico incluido)')
})

test('CA2: la descripción fiscal precargada sigue usando el número histórico de la cuota', () => {
  const agentes = ventas_del_cliente()[1]
  const primera_visible = cuotas_de_la_tarjeta(agentes)[0]
  const formulario = crear_instancia(FACTURA_FORM.opciones, { cuota: primera_visible, venta: agentes, enviando: false, error: '' })
  assert.equal(formulario.form.descripcion, 'Cuota 3 - Agentes', 'el comprobante identifica la cuota 3 del cliente, como hasta ahora')
})
