/**
 * Mapa de las ilustraciones de los cursos del recorrido: número de carpeta → URL pública.
 *
 * Las imágenes viven en `src/recursos/cursos/<nro>.webp` y Vite las empaqueta en `assets/` con hash. Por qué no en
 * `public/`: el dominio recursos.comerciocity.com sólo sirve `index.html`, `assets/`, `favicon.svg` y
 * `recursos-estado.json` (el resto del `dist` del admin no está enlazado en su docroot), así que una ruta
 * `/recursos/cursos/N.webp` daba 404. Este módulo NO es puro (usa `import.meta.glob`): por eso está aparte de `recorrido.js`.
 */

/** Archivos importados por Vite: { './cursos/3.webp': '/assets/3-abc123.webp' }. */
const archivos = import.meta.glob('./cursos/*.webp', { eager: true, query: '?url', import: 'default' })

/** Mapa nro (como string) → URL. */
const por_nro = {}
Object.keys(archivos).forEach(function (ruta) {
  /** Número de carpeta sacado del nombre del archivo. */
  const m = /\/(\d+)\.webp$/.exec(ruta)
  if (m) {
    por_nro[m[1]] = archivos[ruta]
  }
})

/**
 * URL de la ilustración de un curso.
 *
 * @param {number} nro Número de la carpeta.
 * @returns {string|null} null si no hay imagen para ese número (la tarjeta usa su degradé de respaldo).
 */
export function imagen_del_curso(nro) {
  return por_nro[String(nro)] || null
}
