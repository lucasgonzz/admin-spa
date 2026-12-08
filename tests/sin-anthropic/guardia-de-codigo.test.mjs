import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Misión producto-sin-anthropic, CA4 (a): guardia de regresión del admin-spa.
 *
 * Ninguna ruta ejecutable de `src/` (el código que viaja al navegador) puede llamar a la API de
 * Anthropic ni ofrecer a Claude como opción elegible. Se escanea el código SIN comentarios (los
 * comentarios y la documentación pueden contar la historia) y se falla si aparece alguno de los
 * patrones prohibidos fuera de la lista blanca, que es explícita y mínima: ruta + patrón + motivo.
 */

const RAIZ = fileURLToPath(new URL('../../', import.meta.url))
const SRC = join(RAIZ, 'src')

/** Patrones prohibidos en código ejecutable (nombre legible -> expresión). */
const PATRONES_PROHIBIDOS = {
  'api.anthropic.com': /api\.anthropic\.com/,
  'anthropic-version': /anthropic-version/,
  'anthropic-beta': /anthropic-beta/,
  "'x-api-key' (header)": /['"]x-api-key['"]/,
  'services.anthropic': /services\.anthropic/,
  'ANTHROPIC_(API_KEY|MODEL|BASE_URL)': /ANTHROPIC_(API_KEY|MODEL|BASE_URL)/,
  'id claude-* (haiku|sonnet|opus|instant|N)': /claude-(haiku|sonnet|opus|instant|\d)/,
  'opción elegible claude_(haiku|sonnet|opus)': /claude_(haiku|sonnet|opus)/,
  "proveedor === 'anthropic' como elegible": /proveedor\s*===?\s*['"]anthropic['"]/,
  '@anthropic-ai': /@anthropic-ai/,
  'web_search_20250305': /web_search_20250305/,
}

/**
 * LISTA BLANCA explícita y mínima. Cada entrada se prueba abajo: si deja de coincidir con algo
 * hay que borrarla (no se acumulan excepciones muertas).
 */
const LISTA_BLANCA = [
  {
    ruta: 'src/utils/ia.js',
    patron: 'opción elegible claude_(haiku|sonnet|opus)',
    motivo: 'Etiquetas de LECTURA del consumo histórico y de la opción que se usaba (nombre_opcion); no se ofrecen como opción.',
  },
  {
    ruta: 'src/components/client/ModelosIaTab.vue',
    patron: 'opción elegible claude_(haiku|sonnet|opus)',
    motivo: 'Tabla de equivalencia legada claude_* -> deepseek_* para explicar «Se usaba Claude X; ahora corre DeepSeek Y» con un payload viejo; nunca se ofrece.',
  },
]

/**
 * Saca los comentarios de un fuente JS/Vue respetando los strings (para no confundir `https://`
 * con un comentario de línea).
 *
 * @param {string} fuente - Contenido del archivo.
 * @returns {string} Código sin comentarios de bloque, de línea ni de HTML.
 */
function sin_comentarios(fuente) {
  const re = /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?<![:\w])\/\/[^\n]*/g
  return fuente.replace(re, function (_todo, cadena) {
    return cadena || ''
  })
}

/**
 * Lista recursivamente los archivos ejecutables (.vue, .js, .mjs, .ts) de una carpeta.
 *
 * @param {string} carpeta - Carpeta absoluta.
 * @returns {string[]} Rutas absolutas.
 */
function archivos_de(carpeta) {
  let encontrados = []
  readdirSync(carpeta).forEach(function (nombre) {
    const ruta = join(carpeta, nombre)
    if (statSync(ruta).isDirectory()) {
      encontrados = encontrados.concat(archivos_de(ruta))
    } else if (/\.(vue|js|mjs|ts)$/.test(nombre)) {
      encontrados.push(ruta)
    }
  })
  return encontrados
}

/**
 * Escanea `src/` y devuelve las coincidencias prohibidas (ruta + patrón) sin pasar por la lista blanca.
 *
 * @returns {Array<{ruta: string, patron: string}>}
 */
function coincidencias() {
  const halladas = []
  archivos_de(SRC).forEach(function (archivo) {
    const codigo = sin_comentarios(readFileSync(archivo, 'utf8'))
    const ruta = relative(RAIZ, archivo)
    Object.keys(PATRONES_PROHIBIDOS).forEach(function (nombre) {
      if (PATRONES_PROHIBIDOS[nombre].test(codigo)) {
        halladas.push({ ruta: ruta, patron: nombre })
      }
    })
  })
  return halladas
}

/** ¿La coincidencia está en la lista blanca? */
function permitida(hallazgo) {
  return LISTA_BLANCA.some(function (entrada) {
    return entrada.ruta === hallazgo.ruta && entrada.patron === hallazgo.patron
  })
}

test('CA4a: el admin-spa no llama ni ofrece Anthropic en código ejecutable (fuera de la lista blanca)', () => {
  const prohibidas = coincidencias().filter(function (h) {
    return !permitida(h)
  })
  assert.deepEqual(prohibidas, [], 'Anthropic en código ejecutable: ' + JSON.stringify(prohibidas))
})

test('CA4a: la lista blanca es mínima: cada entrada sigue coincidiendo y tiene motivo', () => {
  const halladas = coincidencias()
  LISTA_BLANCA.forEach(function (entrada) {
    assert.ok(entrada.motivo.length > 20, 'motivo escrito para ' + entrada.ruta)
    const sigue = halladas.some(function (h) {
      return h.ruta === entrada.ruta && h.patron === entrada.patron
    })
    assert.ok(sigue, 'entrada muerta en la lista blanca: ' + entrada.ruta + ' / ' + entrada.patron)
  })
  assert.ok(LISTA_BLANCA.length <= 2, 'la lista blanca no crece sin discusión')
})

test('CA4a (autoprueba): el escáner ve el código y no los comentarios, y respeta URLs con //', () => {
  assert.equal(PATRONES_PROHIBIDOS['api.anthropic.com'].test(sin_comentarios("fetch('https://api.anthropic.com/v1')")), true)
  assert.equal(PATRONES_PROHIBIDOS['api.anthropic.com'].test(sin_comentarios('// api.anthropic.com\nconst a = 1')), false)
  assert.equal(PATRONES_PROHIBIDOS['ANTHROPIC_(API_KEY|MODEL|BASE_URL)'].test(sin_comentarios('<!-- ANTHROPIC_API_KEY -->')), false)
  assert.equal(PATRONES_PROHIBIDOS['ANTHROPIC_(API_KEY|MODEL|BASE_URL)'].test(sin_comentarios("k = 'ANTHROPIC_API_KEY' // x")), true)
  assert.equal(PATRONES_PROHIBIDOS["proveedor === 'anthropic' como elegible"].test("if (o.proveedor === 'anthropic') ok()"), true)
})

test('CA4a: el escáner efectivamente recorre los componentes que importan (no pasa en vacío)', () => {
  const rutas = archivos_de(SRC).map(function (a) {
    return relative(RAIZ, a)
  })
  assert.ok(rutas.indexOf('src/components/client/ModelosIaTab.vue') !== -1)
  assert.ok(rutas.indexOf('src/components/env-template/EnvTemplateManager.vue') !== -1)
  assert.ok(rutas.length > 100)
})
