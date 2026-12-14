import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

/**
 * Videos a editar › subida del editado por partes (misión meta-campanas-agente, etapa E4, criterio E4-CA10).
 *
 * Se prueba el módulo REAL `src/utils/subida_de_video_editado.js` con `@/utils/axios` reemplazado por un servidor simulado
 * que habla como `admin/meta-videos/{id}/editado/*` de admin-api (iniciar, partes, completar). Mismo comportamiento que
 * `subida_por_partes.js` de empresa-spa (CA9): el archivo se parte con el tamaño de parte que dice el SERVIDOR, cada parte va
 * con su sha256, y ante un error se retoma subiendo sólo las partes que el servidor no tiene.
 */
const RAIZ = new URL('../../src/', import.meta.url)
const MEGA = 1048576
const PARTE_DEL_SERVIDOR = 5 * MEGA
const stub = (codigo) => 'data:text/javascript,' + encodeURIComponent(codigo)

/** sha256 hexadecimal de un Buffer. */
const sha_de = (buffer) => createHash('sha256').update(buffer).digest('hex')

/**
 * Servidor simulado de admin-api: guarda las partes recibidas por video y registra cada pedido.
 *
 * @param {Object} opciones `fallar_indice` (índice de parte que responde 500 mientras sea no-null) y `lease_token` válido.
 */
function crear_servidor(opciones) {
  const servidor = {
    pedidos: [],
    recibidas: [],
    fallar_indice: opciones && opciones.fallar_indice !== undefined ? opciones.fallar_indice : null,
    lease_token: 'lease-abc',
    total_partes: 0,
    sha_recibidos: {},
  }
  servidor.api = {
    post(url, cuerpo) {
      servidor.pedidos.push({ url: url, cuerpo: cuerpo })
      const error = (status, code) => Promise.reject({ response: { status: status, data: { code: code, error: code } } })
      if (cuerpo && !(cuerpo instanceof FormData) && cuerpo.lease_token !== servidor.lease_token) {
        return error(423, 'lease_invalido')
      }
      if (/\/editado\/iniciar$/.test(url)) {
        servidor.total_partes = Math.ceil(cuerpo.bytes / PARTE_DEL_SERVIDOR)
        return Promise.resolve({ data: { parte_bytes: PARTE_DEL_SERVIDOR, partes_totales: servidor.total_partes, partes_recibidas: servidor.recibidas.slice() } })
      }
      if (/\/editado\/partes$/.test(url)) {
        const indice = Number(cuerpo.get('indice'))
        if (servidor.fallar_indice === indice) {
          return error(500, 'error_del_servidor')
        }
        servidor.sha_recibidos[indice] = cuerpo.get('sha256')
        servidor.recibidas.push(indice)
        servidor.recibidas.sort()
        return cuerpo.get('parte').arrayBuffer().then(function (contenido) {
          servidor.sha_recibidos['calculado_' + indice] = sha_de(Buffer.from(contenido))
          return { data: { indice: indice, recibidas: servidor.recibidas.length } }
        })
      }
      if (/\/editado\/completar$/.test(url)) {
        return Promise.resolve({ data: { estado: 'editado', sha256: 'f'.repeat(64) } })
      }
      return error(404, 'no_existe')
    },
  }
  return servidor
}

/** Carga el módulo real apuntando su axios al servidor simulado. */
async function cargar_modulo(servidor) {
  globalThis.__servidor_video_editado = servidor
  let fuente = readFileSync(new URL('utils/subida_de_video_editado.js', RAIZ), 'utf8')
  fuente = fuente.replace(
    /from '@\/utils\/axios'/,
    "from '" + stub('export default { post(...a) { return globalThis.__servidor_video_editado.api.post(...a) } }') + "'"
  )
  return import('data:text/javascript;base64,' + Buffer.from(fuente).toString('base64'))
}

/** Un archivo de 12 MB con contenido distinto en cada parte (para que los sha no se confundan). */
function archivo_de_12_mb() {
  const contenido = Buffer.alloc(12 * MEGA)
  for (let posicion = 0; posicion < contenido.length; posicion += 1) {
    contenido[posicion] = Math.floor(posicion / MEGA) * 7 % 251
  }
  return { contenido: contenido, archivo: new File([contenido], 'editado.mp4', { type: 'video/mp4' }) }
}

test('un archivo de 12 MB se parte en 3 con el tamaño de parte del servidor (5 + 5 + 2)', async () => {
  const modulo = await cargar_modulo(crear_servidor())
  const partes = modulo.partir_en_partes(12 * MEGA, PARTE_DEL_SERVIDOR)
  assert.equal(partes.length, 3)
  assert.deepEqual(partes.map((p) => p.bytes), [5 * MEGA, 5 * MEGA, 2 * MEGA])
  assert.deepEqual(partes.map((p) => [p.indice, p.desde, p.hasta]), [[0, 0, 5 * MEGA], [1, 5 * MEGA, 10 * MEGA], [2, 10 * MEGA, 12 * MEGA]])
})

test('sube las 3 partes con su sha256 y completa con el lease_token', async () => {
  const servidor = crear_servidor()
  const modulo = await cargar_modulo(servidor)
  const { contenido, archivo } = archivo_de_12_mb()
  const avances = []
  const resultado = await modulo.subir_video_editado({
    id: 15, lease_token: 'lease-abc', archivo: archivo, espera_ms: 0,
    al_avanzar: (hechas, total) => avances.push([hechas, total]),
  })
  assert.equal(resultado.estado, 'editado')
  assert.deepEqual(servidor.pedidos.map((p) => p.url), [
    '/meta-videos/15/editado/iniciar',
    '/meta-videos/15/editado/partes', '/meta-videos/15/editado/partes', '/meta-videos/15/editado/partes',
    '/meta-videos/15/editado/completar',
  ])
  assert.deepEqual(servidor.pedidos[0].cuerpo, { lease_token: 'lease-abc', bytes: 12 * MEGA })
  assert.equal(servidor.pedidos[1].cuerpo.get('lease_token'), 'lease-abc')
  // Cada parte viaja con el sha256 de SU contenido (lo que el servidor vuelve a calcular y compara).
  const esperados = [contenido.subarray(0, 5 * MEGA), contenido.subarray(5 * MEGA, 10 * MEGA), contenido.subarray(10 * MEGA)].map(sha_de)
  assert.deepEqual([0, 1, 2].map((i) => servidor.sha_recibidos[i]), esperados)
  assert.deepEqual([0, 1, 2].map((i) => servidor.sha_recibidos['calculado_' + i]), esperados)
  assert.deepEqual(avances[0], [0, 3])
  assert.deepEqual(avances[avances.length - 1], [3, 3])
})

test('ante un error en la parte 2 retoma y sube sólo la 2 y la 3 a partir de partes_recibidas', async () => {
  const servidor = crear_servidor({ fallar_indice: 1 })
  const modulo = await cargar_modulo(servidor)
  const { archivo } = archivo_de_12_mb()
  const datos = { id: 15, lease_token: 'lease-abc', archivo: archivo, espera_ms: 0, al_avanzar: () => {} }

  // Primer intento: la parte 1 (la segunda) falla aun con los reintentos; la 0 ya quedó en el servidor.
  await assert.rejects(modulo.subir_video_editado(datos))
  assert.deepEqual(servidor.recibidas, [0])
  assert.ok(!servidor.pedidos.some((p) => /completar$/.test(p.url)), 'no se completa con una parte faltante')

  // Segundo intento (la red volvió): iniciar devuelve partes_recibidas [0] y sólo salen las partes 1 y 2.
  servidor.fallar_indice = null
  servidor.pedidos.length = 0
  const resultado = await modulo.subir_video_editado(datos)
  const indices_enviados = servidor.pedidos.filter((p) => /partes$/.test(p.url)).map((p) => Number(p.cuerpo.get('indice')))
  assert.deepEqual(indices_enviados, [1, 2])
  assert.equal(resultado.estado, 'editado')
  assert.deepEqual(servidor.recibidas, [0, 1, 2])
})

test('un lease inválido (423) corta la subida sin reintentar ni mandar partes', async () => {
  const servidor = crear_servidor()
  const modulo = await cargar_modulo(servidor)
  const { archivo } = archivo_de_12_mb()
  await assert.rejects(
    modulo.subir_video_editado({ id: 15, lease_token: 'otro-token', archivo: archivo, espera_ms: 0, al_avanzar: () => {} }),
    (error) => error.response.status === 423
  )
  assert.equal(servidor.pedidos.length, 1)
})

test('una parte con error de servidor se reintenta 3 veces antes de rendirse', async () => {
  const servidor = crear_servidor({ fallar_indice: 0 })
  const modulo = await cargar_modulo(servidor)
  const { archivo } = archivo_de_12_mb()
  await assert.rejects(modulo.subir_video_editado({ id: 15, lease_token: 'lease-abc', archivo: archivo, espera_ms: 0, al_avanzar: () => {} }))
  assert.equal(servidor.pedidos.filter((p) => /partes$/.test(p.url)).length, 3)
})
