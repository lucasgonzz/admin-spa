/**
 * Lógica pura del recorrido de cursos del centro de recursos (misión recursos-roadmap-cursos).
 *
 * Cada carpeta del catálogo es un "curso" y el recorrido es la pantalla de tarjetas que se ve a la derecha cuando
 * no hay ningún video abierto. Este módulo decide TODO lo que se puede decidir sin pantalla: cómo se agrupan los
 * videos de una carpeta en subsecciones, en qué orden se recorren, cuál es el curso en curso, a qué video lleva
 * "Continuar", dónde cae cada tarjeta de la serpentina, qué hace Escape.
 *
 * No importa Vue, ni `estado.js`, ni la API, ni usa `import.meta`: recibe los datos y las preguntas de avance
 * (`es_terminado`, `es_empezado`) como parámetros, así se prueba tal cual con `node --test`.
 *
 * Un "video" es el del catálogo (`{ codigo, titulo, carpeta, seccion, orden, duracion, ... }`) y una "carpeta" es
 * `{ nro, nombre }`.
 */

/** Separador entre la letra y el título de una sección: "B · Pedidos". */
const SEPARADOR_DE_SECCION = ' · '

/** Ancho mínimo de una tarjeta del recorrido, en píxeles. */
const ANCHO_MINIMO_DE_TARJETA = 200

/** Ancho de la calle entre tarjetas (donde viven las flechas), en píxeles. */
const ANCHO_DE_CALLE = 40

/** Máximo de tarjetas por fila de la serpentina. */
const COLUMNAS_MAXIMAS = 4

/** Salto de tono entre un curso y el siguiente en el gradiente de respaldo (grados de matiz). */
const SALTO_DE_TONO = 47

/**
 * Clave de una sección para usar como llave de un mapa: la sección tal cual, o '' si el video no tiene.
 *
 * @param {string|null|undefined} seccion
 * @returns {string}
 */
export function clave_de_seccion(seccion) {
  return seccion || ''
}

/**
 * Letra de una sección con el formato "B · Pedidos" (lo que va antes del separador).
 *
 * @param {string|null|undefined} seccion
 * @returns {string|null} La letra, o null si la sección no tiene ese formato.
 */
export function letra_de_seccion(seccion) {
  if (!seccion) {
    return null
  }
  /** Posición del separador. */
  const posicion = String(seccion).indexOf(SEPARADOR_DE_SECCION)
  if (posicion <= 0) {
    return null
  }
  return String(seccion).slice(0, posicion)
}

/**
 * Agrupa los videos de UNA carpeta por subsección.
 *
 * Un grupo por sección distinta: nunca hay dos grupos con la misma sección aunque en el catálogo vengan
 * intercaladas (el catálogo real las intercala en las carpetas 3, 9 y 11 por un `orden` duplicado). El orden de los
 * grupos es por letra cuando TODAS las secciones tienen letra ("A · …", "B · …"), que es la estructura que ve
 * quien armó el guion; si alguna no la tiene, por primera aparición. Dentro de cada grupo los videos quedan en el
 * orden en que vinieron. Los videos sin sección forman un grupo de clave '' y título null (la lista los dibuja
 * sin cabecera).
 *
 * @param {Array<Object>} videos_de_la_carpeta Videos de una carpeta, en el orden del catálogo.
 * @returns {Array<{ clave: string, titulo: (string|null), videos: Array<Object> }>}
 */
export function agrupar_por_seccion(videos_de_la_carpeta) {
  /** Grupos por clave de sección. */
  const por_clave = {}
  /** Grupos en el orden de primera aparición. */
  const grupos = []
  videos_de_la_carpeta.forEach(function (v) {
    /** Clave de la sección de este video. */
    const clave = clave_de_seccion(v.seccion)
    if (!por_clave[clave]) {
      por_clave[clave] = { clave: clave, titulo: clave === '' ? null : clave, videos: [] }
      grupos.push(por_clave[clave])
    }
    por_clave[clave].videos.push(v)
  })
  /** true si todos los grupos tienen sección y con letra: sólo entonces se ordena por letra. */
  const todos_con_letra = grupos.length > 0 && grupos.every(function (g) {
    return g.clave !== '' && letra_de_seccion(g.clave) !== null
  })
  if (!todos_con_letra) {
    return grupos
  }
  /* El `sort` es estable: dos secciones con la misma letra conservan su orden de aparición. */
  return grupos.slice().sort(function (a, b) {
    /** Letras a comparar. */
    const la = letra_de_seccion(a.clave)
    const lb = letra_de_seccion(b.clave)
    return la < lb ? -1 : la > lb ? 1 : 0
  })
}

/**
 * Arma los cursos del recorrido: uno por carpeta CON videos, en el orden de las carpetas. `videos` de cada curso
 * es la concatenación de sus grupos: el orden en que se recorre el curso (el mismo que muestra la lista).
 *
 * @param {Array<{ nro: number, nombre: string }>} carpetas
 * @param {Array<Object>} videos Todos los videos del catálogo, en su orden.
 * @returns {Array<{ nro: number, nombre: string, grupos: Array<Object>, videos: Array<Object> }>}
 */
export function armar_cursos(carpetas, videos) {
  /** Videos por número de carpeta. */
  const por_carpeta = {}
  videos.forEach(function (v) {
    if (!por_carpeta[v.carpeta]) {
      por_carpeta[v.carpeta] = []
    }
    por_carpeta[v.carpeta].push(v)
  })
  /** Cursos armados. */
  const cursos = []
  carpetas.forEach(function (c) {
    /** Videos de esta carpeta. */
    const de_la_carpeta = por_carpeta[c.nro] || []
    if (!de_la_carpeta.length) {
      return
    }
    /** Grupos del curso. */
    const grupos = agrupar_por_seccion(de_la_carpeta)
    /** Videos del curso en el orden del recorrido. */
    const en_orden = []
    grupos.forEach(function (g) {
      g.videos.forEach(function (v) {
        en_orden.push(v)
      })
    })
    cursos.push({ nro: c.nro, nombre: c.nombre, grupos: grupos, videos: en_orden })
  })
  return cursos
}

/**
 * Códigos de todos los videos en el orden del recorrido: los cursos en orden y, en cada uno, sus grupos en orden.
 * Es el mismo orden en que se ve la lista de la izquierda.
 *
 * @param {Array<{ nro: number, nombre: string }>} carpetas
 * @param {Array<Object>} videos
 * @returns {Array<string>}
 */
export function orden_del_recorrido(carpetas, videos) {
  /** Códigos acumulados. */
  const codigos = []
  armar_cursos(carpetas, videos).forEach(function (curso) {
    curso.videos.forEach(function (v) {
      codigos.push(v.codigo)
    })
  })
  return codigos
}

/**
 * Código del video que sigue a otro en el recorrido.
 *
 * @param {Array<{ nro: number, nombre: string }>} carpetas
 * @param {Array<Object>} videos
 * @param {string} codigo
 * @returns {string|null} null si es el último o si el código no existe.
 */
export function siguiente_en_recorrido(carpetas, videos, codigo) {
  /** Orden completo. */
  const orden = orden_del_recorrido(carpetas, videos)
  /** Posición del código pedido. */
  const i = orden.indexOf(codigo)
  if (i === -1 || i === orden.length - 1) {
    return null
  }
  return orden[i + 1]
}

/**
 * Cuenta los videos terminados de una lista.
 *
 * @param {Array<Object>} videos
 * @param {function(Object): boolean} es_terminado
 * @returns {{ vistos: number, total: number }}
 */
export function contar_vistos(videos, es_terminado) {
  /** Terminados hasta ahora. */
  let vistos = 0
  videos.forEach(function (v) {
    if (es_terminado(v)) {
      vistos++
    }
  })
  return { vistos: vistos, total: videos.length }
}

/**
 * Video donde seguir un curso: el primero EMPEZADO y no terminado; si no hay, el primero no terminado. Es la regla
 * del "continuar viendo", ahora por curso.
 *
 * @param {Array<Object>} videos_del_curso En el orden del recorrido.
 * @param {function(Object): boolean} es_terminado
 * @param {function(Object): boolean} es_empezado
 * @returns {Object|null} null si todos están terminados (o no hay videos).
 */
export function video_para_continuar(videos_del_curso, es_terminado, es_empezado) {
  /** Primero a medias. */
  const a_medias = videos_del_curso.find(function (v) {
    return !es_terminado(v) && es_empezado(v)
  })
  if (a_medias) {
    return a_medias
  }
  return (
    videos_del_curso.find(function (v) {
      return !es_terminado(v)
    }) || null
  )
}

/**
 * Video que se abre al tocar un curso: el de `video_para_continuar` o, si el curso ya está completo (o no hay
 * avance que mirar), el primero.
 *
 * @param {Array<Object>} videos_del_curso En el orden del recorrido.
 * @param {function(Object): boolean} es_terminado
 * @param {function(Object): boolean} es_empezado
 * @returns {Object|null} null sólo con una lista vacía.
 */
export function video_al_abrir_curso(videos_del_curso, es_terminado, es_empezado) {
  return video_para_continuar(videos_del_curso, es_terminado, es_empezado) || videos_del_curso[0] || null
}

/**
 * Número del curso en curso: el primero que no está completo.
 *
 * @param {Array<{ nro: number, videos: Array<Object> }>} cursos En el orden del recorrido.
 * @param {function(Object): boolean} es_terminado
 * @returns {number|null} null si todos están completos (o no hay cursos).
 */
export function curso_en_curso(cursos, es_terminado) {
  /** Primer curso con algún video sin terminar. */
  const pendiente = cursos.find(function (c) {
    return c.videos.some(function (v) {
      return !es_terminado(v)
    })
  })
  return pendiente ? pendiente.nro : null
}

/**
 * Acomoda las tarjetas en serpentina: la fila 1 va de izquierda a derecha, la 2 de derecha a izquierda, y así.
 * Como la bajada entre filas cae siempre en la misma columna, todo conector es un adorno de la tarjeta de origen
 * (a su derecha, a su izquierda o debajo): no hace falta medir el DOM ni dibujar con coordenadas.
 *
 * @param {number} cantidad Cuántas tarjetas.
 * @param {number} columnas Cuántas columnas tiene la grilla (mínimo 1).
 * @returns {Array<{ indice: number, fila: number, columna: number, conector: ('derecha'|'izquierda'|'abajo'|null) }>}
 *   Fila y columna empiezan en 1 (para `grid-row` y `grid-column`); `conector` es null en la última tarjeta.
 */
export function serpentina(cantidad, columnas) {
  /** Columnas usables (entero ≥ 1). */
  const n_columnas = Math.max(1, Math.floor(Number(columnas)) || 1)
  /** Casilleros armados. */
  const casilleros = []
  for (let i = 0; i < cantidad; i++) {
    /** Fila (desde 1) y posición dentro de la fila (desde 0, en el orden en que se recorre). */
    const fila = Math.floor(i / n_columnas) + 1
    const posicion = i % n_columnas
    /** Las filas impares van hacia la derecha, las pares hacia la izquierda. */
    const hacia_la_derecha = fila % 2 === 1
    /** Hacia dónde sale la flecha de esta tarjeta. */
    let conector = null
    if (i < cantidad - 1) {
      conector = posicion === n_columnas - 1 ? 'abajo' : hacia_la_derecha ? 'derecha' : 'izquierda'
    }
    casilleros.push({
      indice: i,
      fila: fila,
      columna: hacia_la_derecha ? posicion + 1 : n_columnas - posicion,
      conector: conector,
    })
  }
  return casilleros
}

/**
 * Cuántas tarjetas por fila entran en un ancho: tarjeta mínima de 200 px más 40 px de calle para la flecha,
 * entre 1 y 4.
 *
 * @param {number} ancho_px Ancho del contenedor de la grilla.
 * @returns {number} Un entero entre 1 y 4 (1 con un ancho inválido).
 */
export function columnas_para_ancho(ancho_px) {
  /** Ancho numérico (un valor inválido cae en 0, o sea una columna). */
  const ancho = Number(ancho_px)
  if (!(ancho > 0)) {
    return 1
  }
  return Math.max(1, Math.min(COLUMNAS_MAXIMAS, Math.floor((ancho + ANCHO_DE_CALLE) / (ANCHO_MINIMO_DE_TARJETA + ANCHO_DE_CALLE))))
}

/**
 * Ruta pública de la ilustración de un curso: `<base>recursos/cursos/<nro>.webp`. Los archivos los agrega el
 * despliegue; si falta uno, la tarjeta cae en su gradiente de respaldo (`@error` del `<img>`).
 *
 * @param {string} base Base de la app (`import.meta.env.BASE_URL`, que termina en '/').
 * @param {number} nro Número de la carpeta.
 * @returns {string|null} null si el número no es un entero ≥ 0.
 */
export function ruta_imagen_curso(base, nro) {
  if (!Number.isInteger(nro) || nro < 0) {
    return null
  }
  return base + 'recursos/cursos/' + nro + '.webp'
}

/**
 * Matiz (0–359) del gradiente de respaldo de un curso sin imagen: determinístico, así cada curso conserva su
 * color y dos cursos seguidos se distinguen.
 *
 * @param {number} nro Número de la carpeta.
 * @returns {number} Un entero entre 0 y 359.
 */
export function tono_de_respaldo(nro) {
  if (!Number.isInteger(nro)) {
    return 0
  }
  return (((nro * SALTO_DE_TONO) % 360) + 360) % 360
}

/**
 * Qué hace la tecla Escape en la página, con esta prioridad:
 * 1. el evento ya fue atendido por otro (buscador que limpia, menú de la cabecera que se cierra): nada;
 * 2. pantalla completa: Escape es del navegador, que sale de pantalla completa: nada;
 * 3. cajón de carpetas abierto: lo cierra (aunque el foco esté en el buscador vacío);
 * 4. foco en un campo de texto (por ejemplo las preguntas): nada, para no tirar lo que se está escribiendo;
 * 5. video abierto: vuelve al recorrido.
 *
 * @param {{ ya_atendido?: boolean, pantalla_completa?: boolean, cajon_abierto?: boolean, foco_en_campo?: boolean, hay_video?: boolean }} situacion
 * @returns {('cerrar_cajon'|'volver_al_recorrido'|null)}
 */
export function accion_de_escape(situacion) {
  /** Situación con los campos que falten en falso. */
  const s = situacion || {}
  if (s.ya_atendido) {
    return null
  }
  if (s.pantalla_completa) {
    return null
  }
  if (s.cajon_abierto) {
    return 'cerrar_cajon'
  }
  if (s.foco_en_campo) {
    return null
  }
  return s.hay_video ? 'volver_al_recorrido' : null
}
