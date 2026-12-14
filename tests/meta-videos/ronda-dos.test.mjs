import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

/**
 * Videos a editar › ronda 2 de la etapa E4 (misión meta-campanas-agente). Archivo nuevo: no toca
 * `subida-de-video-editado.test.mjs`.
 *
 *  - `utils/subida_de_video_editado.js` manda el `mime` del archivo elegido en «iniciar» (y, si el navegador no lo informa,
 *    lo deduce de la extensión).
 *  - `utils/lease_de_video.js` (nuevo): `renovar_lease` intenta renovar la reserva con el MISMO token y sólo borra el token de
 *    localStorage si la renovación falla porque otro lo tomó; `puede_subir_editado` muestra «Subir editado» sólo si esta
 *    pantalla tiene el token de ese video.
 */
const RAIZ = new URL('../../src/', import.meta.url)
const stub = (codigo) => 'data:text/javascript,' + encodeURIComponent(codigo)

/** Carga un módulo real de `src/utils` apuntando su axios al servidor simulado `globalThis.__api_ronda_dos`. */
async function cargar(ruta) {
  let fuente = readFileSync(new URL(ruta, RAIZ), 'utf8')
  fuente = fuente.replace(
    /from '@\/utils\/axios'/,
    "from '" + stub('export default { post(...a) { return globalThis.__api_ronda_dos.post(...a) } }') + "'"
  )
  return import('data:text/javascript;base64,' + Buffer.from(fuente + '\n// ' + Math.random()).toString('base64'))
}

/** Un localStorage mínimo en memoria. */
function almacen(inicial) {
  const datos = Object.assign({}, inicial || {})
  return {
    getItem: (clave) => (clave in datos ? datos[clave] : null),
    setItem: (clave, valor) => { datos[clave] = String(valor) },
    removeItem: (clave) => { delete datos[clave] },
    datos: datos,
  }
}

test('«iniciar» manda el mime del archivo elegido', async () => {
  const pedidos = []
  globalThis.__api_ronda_dos = {
    post(url, cuerpo) {
      pedidos.push({ url: url, cuerpo: cuerpo })
      if (/iniciar$/.test(url)) {
        return Promise.resolve({ data: { parte_bytes: 100, partes_totales: 1, partes_recibidas: [] } })
      }
      return Promise.resolve({ data: { estado: 'editado', sha256: 'f'.repeat(64) } })
    },
  }
  const modulo = await cargar('utils/subida_de_video_editado.js')
  const archivo = new File([new Uint8Array(50)], 'final.mov', { type: 'video/quicktime' })
  await modulo.subir_video_editado({ id: 7, lease_token: 'tok', archivo: archivo, al_avanzar: () => {}, espera_ms: 0 })
  const iniciar = pedidos.find((p) => /iniciar$/.test(p.url))
  assert.equal(iniciar.cuerpo.mime, 'video/quicktime')
})

test('si el navegador no informa el tipo, el mime sale de la extensión; uno desconocido no se manda', async () => {
  const modulo = await cargar('utils/subida_de_video_editado.js')
  assert.equal(modulo.mime_del_archivo(new File([''], 'a.MOV', { type: '' })), 'video/quicktime')
  assert.equal(modulo.mime_del_archivo(new File([''], 'a.webm', { type: '' })), 'video/webm')
  assert.equal(modulo.mime_del_archivo(new File([''], 'a.mp4', { type: 'video/mp4' })), 'video/mp4')
  assert.equal(modulo.mime_del_archivo(new File([''], 'a.avi', { type: 'video/x-msvideo' })), null)
})

test('renovar_lease reserva con el mismo token y lo conserva si el servidor lo renueva', async () => {
  const pedidos = []
  globalThis.__api_ronda_dos = {
    post(url, cuerpo) {
      pedidos.push({ url: url, cuerpo: cuerpo })
      return Promise.resolve({ data: { lease_token: 'tok-1', estado: 'editando' } })
    },
  }
  const modulo = await cargar('utils/lease_de_video.js')
  const guardado = almacen({ [modulo.CLAVE_LEASE + '5']: 'tok-1' })
  const resultado = await modulo.renovar_lease(5, { storage: guardado })
  assert.equal(resultado, 'renovada')
  assert.equal(pedidos[0].url, '/meta-videos/5/reservar')
  assert.deepEqual(pedidos[0].cuerpo, { worker_id: 'admin-spa', lease_token: 'tok-1' })
  assert.equal(guardado.getItem(modulo.CLAVE_LEASE + '5'), 'tok-1')
})

test('renovar_lease borra el token sólo si otro tomó el video', async () => {
  globalThis.__api_ronda_dos = {
    post() {
      return Promise.reject({ response: { status: 423, data: { code: 'reservado_por_otro' } } })
    },
  }
  const modulo = await cargar('utils/lease_de_video.js')
  const guardado = almacen({ [modulo.CLAVE_LEASE + '5']: 'tok-1' })
  assert.equal(await modulo.renovar_lease(5, { storage: guardado }), 'perdida')
  assert.equal(guardado.getItem(modulo.CLAVE_LEASE + '5'), null)
})

test('renovar_lease con un corte de red conserva el token', async () => {
  globalThis.__api_ronda_dos = {
    post() {
      return Promise.reject(new Error('Network Error'))
    },
  }
  const modulo = await cargar('utils/lease_de_video.js')
  const guardado = almacen({ [modulo.CLAVE_LEASE + '5']: 'tok-1' })
  assert.equal(await modulo.renovar_lease(5, { storage: guardado }), 'sin_conexion')
  assert.equal(guardado.getItem(modulo.CLAVE_LEASE + '5'), 'tok-1')
})

test('renovar_lease sin token guardado no llama al servidor', async () => {
  let llamadas = 0
  globalThis.__api_ronda_dos = { post() { llamadas += 1; return Promise.resolve({ data: {} }) } }
  const modulo = await cargar('utils/lease_de_video.js')
  assert.equal(await modulo.renovar_lease(9, { storage: almacen() }), 'perdida')
  assert.equal(llamadas, 0)
})

test('«Subir editado» sólo aparece con el token de ese video en esta pantalla', async () => {
  globalThis.__api_ronda_dos = { post() { return Promise.resolve({ data: {} }) } }
  const modulo = await cargar('utils/lease_de_video.js')
  const editando = { id: 3, estado: 'editando', worker_id: 'pc-lucas' }
  assert.equal(modulo.puede_subir_editado(editando, { 3: 'tok' }), true)
  assert.equal(modulo.puede_subir_editado(editando, {}), false)
  assert.equal(modulo.puede_subir_editado(editando, { 4: 'tok' }), false)
  assert.equal(modulo.puede_subir_editado({ id: 3, estado: 'en_cola' }, { 3: 'tok' }), false)
})

test('la lista muestra «Reservado por» sin botón cuando el video lo tiene otro', () => {
  const fuente = readFileSync(new URL('components/meta-videos/ListaDeVideos.vue', RAIZ), 'utf8')
  assert.match(fuente, /Reservado por/)
  assert.match(fuente, /puede_subir_editado/)
})
