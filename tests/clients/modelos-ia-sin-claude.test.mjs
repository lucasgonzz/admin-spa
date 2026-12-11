import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as ia from '../../src/utils/ia.js'

/**
 * Misión producto-sin-anthropic, CA3 (f-admin) y CA3 (h, lado admin-spa).
 *
 * Contrato `admin-sync/modelos-ia` (§3 del plan): el admin-spa tiene que andar con el payload VIEJO
 * de empresa (el catálogo todavía trae opciones `claude_*`, proveedor 'anthropic') y con el NUEVO
 * (sólo opciones DeepSeek y el campo opcional `tareas.<tarea>.opcion_guardada` con el valor crudo
 * de la columna, p. ej. `claude_sonnet`).
 *
 * Sin node_modules ni navegador: se lee el `<script>` del .vue como texto, se le sacan los imports
 * (se reemplazan por dobles) y se evalúa, así se ejercitan los métodos REALES del componente.
 */

const RAIZ = new URL('../../', import.meta.url)

/**
 * Lee un .vue y devuelve su opción exportada (`export default {...}`) ya evaluada.
 *
 * @param {string} ruta - Ruta relativa a la raíz del repo.
 * @returns {Object} Definición del componente (data, computed, methods...).
 */
function cargar_componente(ruta) {
  const fuente = readFileSync(new URL(ruta, RAIZ), 'utf8')
  const bloque = fuente.match(/<script>([\s\S]*?)<\/script>/)
  assert.ok(bloque, 'el componente tiene <script>')
  // Los imports se reemplazan por constantes que salen del objeto `dobles`.
  const codigo = bloque[1]
    .replace(/^import\s+([\s\S]*?)\s+from\s+['"][^'"]+['"]\s*$/gm, function (_todo, nombres) {
      const lista = nombres.replace(/[{}]/g, ' ').split(',').map(function (n) {
        return n.trim()
      }).filter(Boolean)
      return lista.map(function (n) {
        const solo = n.replace(/^[^,]*\bas\b\s*/, '').trim()
        return 'const ' + solo + ' = dobles["' + solo + '"] || dobles.por_defecto;'
      }).join('\n')
    })
    .replace('export default', 'return')
  const dobles = {
    por_defecto: { get: () => Promise.resolve({ data: {} }), put: () => Promise.resolve({ data: {} }) },
    nombre_opcion: ia.nombre_opcion,
    nombre_proveedor: ia.nombre_proveedor,
    resolve_error_message: () => 'error',
  }
  return new Function('dobles', codigo)(dobles)
}

/**
 * Arma una instancia mínima: data + computed (como getters) + methods enlazados.
 *
 * @param {Object} componente - Definición evaluada.
 * @param {Object} props - Props / data a pisar.
 * @returns {Object} Instancia utilizable como `this`.
 */
function instanciar(componente, props) {
  const instancia = Object.assign({}, componente.data.call({}), props || {})
  Object.keys(componente.methods).forEach(function (nombre) {
    instancia[nombre] = componente.methods[nombre].bind(instancia)
  })
  Object.keys(componente.computed || {}).forEach(function (nombre) {
    Object.defineProperty(instancia, nombre, { get: componente.computed[nombre].bind(instancia) })
  })
  return instancia
}

/** Catálogo del payload VIEJO: todavía ofrece Claude. */
const CATALOGO_VIEJO = [
  { id: 'deepseek_flash', proveedor: 'deepseek', nombre: 'DeepSeek Flash', disponible: true },
  { id: 'deepseek_pro', proveedor: 'deepseek', nombre: 'DeepSeek Pro', disponible: true },
  { id: 'claude_haiku', proveedor: 'anthropic', nombre: 'Claude Haiku', disponible: true },
  { id: 'claude_sonnet', proveedor: 'anthropic', nombre: 'Claude Sonnet', disponible: true },
  { id: 'claude_opus', proveedor: 'anthropic', nombre: 'Claude Opus', disponible: false },
]

/** Catálogo del payload NUEVO: sólo DeepSeek. */
const CATALOGO_NUEVO = CATALOGO_VIEJO.slice(0, 2)

/**
 * Instancia de la pestaña ya cargada con un payload `datos`.
 *
 * @param {Object} datos - `{ opciones, tareas }` como lo devuelve el cliente.
 * @returns {Object} Instancia con `aplicar_resultado` ya corrido.
 */
function pestana_con(datos) {
  const instancia = instanciar(cargar_componente('src/components/client/ModelosIaTab.vue'), { record: { id: 7 } })
  instancia.aplicar_resultado({ estado: 'success', datos: datos }, true)
  return instancia
}

/** Etiquetas de todas las opciones que el selector de una tarea ofrece. */
function etiquetas_de(instancia, clave) {
  const tarea = instancia.tareas_ordenadas.filter(function (t) {
    return t.key === clave
  })[0]
  return instancia.opciones_de(tarea).map(function (o) {
    return o.id + '|' + o.etiqueta
  })
}

test('CA3f: con payload VIEJO el selector no ofrece ninguna opción de Claude', () => {
  const instancia = pestana_con({
    opciones: CATALOGO_VIEJO,
    tareas: {
      whatsapp: {
        opcion: 'deepseek_flash',
        opciones_validas: ['deepseek_flash', 'deepseek_pro', 'claude_haiku', 'claude_sonnet', 'claude_opus'],
        efectiva: { opcion: 'deepseek_flash', proveedor: 'deepseek', modelo: 'deepseek-flash' },
      },
    },
  })
  const ofrecidas = etiquetas_de(instancia, 'whatsapp')
  assert.deepEqual(ofrecidas.map((e) => e.split('|')[0]), ['deepseek_flash', 'deepseek_pro'])
  ofrecidas.forEach(function (e) {
    assert.doesNotMatch(e, /claude/i)
  })
})

/** Payload de una empresa VIEJA con Claude guardado en la tarea de WhatsApp. */
function payload_empresa_vieja() {
  return {
    opciones: CATALOGO_VIEJO,
    tareas: {
      whatsapp: {
        opcion: 'claude_sonnet',
        opciones_validas: ['deepseek_flash', 'deepseek_pro', 'claude_haiku', 'claude_sonnet'],
        efectiva: { opcion: 'claude_sonnet', proveedor: 'anthropic', modelo: 'claude-sonnet-4-5' },
      },
    },
  }
}

test('CA3f: con payload VIEJO y Claude elegido no se re-ofrece, el selector queda en el equivalente DeepSeek', () => {
  const instancia = pestana_con(payload_empresa_vieja())
  const ids = etiquetas_de(instancia, 'whatsapp').map((e) => e.split('|')[0])
  assert.equal(ids.indexOf('claude_sonnet'), -1)
  assert.equal(instancia.seleccion.whatsapp, 'deepseek_flash')
})

test('CA3f: empresa VIEJA (corre Claude de verdad): aviso verdadero, sin «desde esta versión corre»', () => {
  const instancia = pestana_con(payload_empresa_vieja())
  const nota = instancia.nota_de_modelo_anterior(instancia.tareas_ordenadas[1])
  assert.match(nota, /todavía corre Claude/)
  assert.match(nota, /DeepSeek/)
  assert.doesNotMatch(nota, /desde esta versión/)
})

test('CA3f: empresa VIEJA: elegir el equivalente DeepSeek cuenta como cambio y se guarda (el PUT manda deepseek_*)', () => {
  const instancia = pestana_con(payload_empresa_vieja())
  assert.deepEqual(instancia.cambios_pendientes, ['whatsapp'])
  assert.equal(instancia.cambio_pendiente('whatsapp'), true)
  // Elegir otro DeepSeek también es un cambio.
  instancia.seleccion.whatsapp = 'deepseek_pro'
  assert.equal(instancia.cambio_pendiente('whatsapp'), true)
  assert.equal(instancia.seleccion.whatsapp.indexOf('claude'), -1)
})

test('CA3f: empresa NUEVA (opcion_guardada claude_*, efectiva DeepSeek): nota «Se usaba… ahora corre…» y sin cambio pendiente', () => {
  const instancia = pestana_con({
    opciones: CATALOGO_NUEVO,
    tareas: {
      whatsapp: {
        opcion: 'deepseek_flash',
        opcion_guardada: 'claude_sonnet',
        opciones_validas: ['deepseek_flash', 'deepseek_pro'],
        efectiva: { opcion: 'deepseek_flash', proveedor: 'deepseek', modelo: 'deepseek-flash' },
      },
    },
  })
  const nota = instancia.nota_de_modelo_anterior(instancia.tareas_ordenadas[1])
  assert.equal(nota, 'Se usaba Claude Sonnet; desde esta versión corre DeepSeek Flash')
  assert.equal(instancia.cambios_pendientes.length, 0)
})

test('CA3f: con payload NUEVO y opcion_guardada legada muestra «Se usaba Claude X; desde esta versión corre DeepSeek Y»', () => {
  const instancia = pestana_con({
    opciones: CATALOGO_NUEVO,
    tareas: {
      excel: {
        opcion: 'deepseek_pro',
        opcion_guardada: 'claude_opus',
        opciones_validas: ['deepseek_flash', 'deepseek_pro'],
        efectiva: { opcion: 'deepseek_pro', proveedor: 'deepseek', modelo: 'deepseek-v4-pro' },
      },
      whatsapp: {
        opcion: 'deepseek_flash',
        opcion_guardada: 'claude_haiku',
        opciones_validas: ['deepseek_flash', 'deepseek_pro'],
        efectiva: { opcion: 'deepseek_flash', proveedor: 'deepseek', modelo: 'deepseek-flash' },
      },
    },
  })
  const por_clave = {}
  instancia.tareas_ordenadas.forEach(function (t) {
    por_clave[t.key] = instancia.nota_de_modelo_anterior(t)
  })
  assert.equal(por_clave.excel, 'Se usaba Claude Opus; desde esta versión corre DeepSeek Pro')
  assert.equal(por_clave.whatsapp, 'Se usaba Claude Haiku; desde esta versión corre DeepSeek Flash')
  assert.equal(instancia.cambios_pendientes.length, 0)
})

test('CA3f: sin opcion_guardada legada (o ya DeepSeek) no hay nota', () => {
  const instancia = pestana_con({
    opciones: CATALOGO_NUEVO,
    tareas: {
      asistente: { opcion: 'deepseek_flash', opcion_guardada: 'deepseek_flash', opciones_validas: ['deepseek_flash'], efectiva: { opcion: 'deepseek_flash', proveedor: 'deepseek', modelo: 'deepseek-flash' } },
      imagenes: { opcion: 'deepseek_flash', opciones_validas: ['deepseek_flash'], efectiva: { opcion: 'deepseek_flash', proveedor: 'deepseek', modelo: 'deepseek-flash' } },
    },
  })
  instancia.tareas_ordenadas.forEach(function (t) {
    assert.equal(instancia.nota_de_modelo_anterior(t), null)
  })
})

test('CA3f: una opción sin clave de DeepSeek nombra DEEPSEEK_API_KEY y nunca la de Anthropic', () => {
  const catalogo = [{ id: 'deepseek_pro', proveedor: 'deepseek', nombre: 'DeepSeek Pro', disponible: false }].concat(CATALOGO_VIEJO.slice(2))
  const instancia = pestana_con({ opciones: catalogo, tareas: {} })
  assert.equal(instancia.falta_clave_de('deepseek_pro'), 'DEEPSEEK_API_KEY')
  assert.equal(instancia.falta_clave_de('claude_opus'), null)
})

test('CA3f (fuente): ModelosIaTab ya no nombra ANTHROPIC_API_KEY ni en la plantilla ni en el script', () => {
  const fuente = readFileSync(new URL('src/components/client/ModelosIaTab.vue', RAIZ), 'utf8')
  assert.equal(/ANTHROPIC_API_KEY/.test(fuente), false, 'ModelosIaTab.vue todavía nombra ANTHROPIC_API_KEY')
})

test('CA3h (admin-spa): el botón «Probar» de EnvTemplateManager es para DEEPSEEK_API_KEY de empresa y no para ANTHROPIC', () => {
  const gestor = instanciar(cargar_componente('src/components/env-template/EnvTemplateManager.vue'), { scope: 'empresa' })
  assert.equal(gestor.can_probe({ key: 'DEEPSEEK_API_KEY' }), true)
  assert.equal(gestor.can_probe({ key: 'ANTHROPIC_API_KEY' }), false)
  gestor.scope = 'tienda'
  assert.equal(gestor.can_probe({ key: 'DEEPSEEK_API_KEY' }), false)
})
