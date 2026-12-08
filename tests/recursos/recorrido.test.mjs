/**
 * Pruebas de la lógica pura del recorrido de cursos (misión recursos-roadmap-cursos): `src/recursos/recorrido.js`.
 *
 * El módulo no importa Vue, ni `estado.js`, ni la API: se carga tal cual desde node. Los datos reales salen del
 * fixture `catalogo-recorrido.json` (el catálogo de producción del 08/12/2026: 13 carpetas, 379 videos, con las
 * secciones intercaladas por `orden` duplicado de las carpetas 3, 9 y 11).
 *
 * Se corren con `node --test tests/recursos` junto con las demás.
 */
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  clave_de_seccion,
  letra_de_seccion,
  agrupar_por_seccion,
  armar_cursos,
  orden_del_recorrido,
  siguiente_en_recorrido,
  contar_vistos,
  video_para_continuar,
  video_al_abrir_curso,
  curso_en_curso,
  serpentina,
  columnas_para_ancho,
  ruta_imagen_curso,
  tono_de_respaldo,
  accion_de_escape,
} from '../../src/recursos/recorrido.js'

/** Catálogo real reducido: `{ carpetas, videos }`, con los videos ya en el orden del catálogo (por `orden`). */
const CATALOGO = JSON.parse(readFileSync(new URL('./catalogo-recorrido.json', import.meta.url), 'utf8'))

/** Los videos del catálogo ordenados por `orden`, igual que los deja `cargar_catalogo` (el sort es estable). */
const VIDEOS = CATALOGO.videos.slice().sort(function (a, b) {
  return a.orden - b.orden
})

/** Videos de una carpeta, en el orden del catálogo. */
function de_la_carpeta(nro) {
  return VIDEOS.filter(function (v) {
    return v.carpeta === nro
  })
}

/** Video sintético con lo mínimo que mira el módulo. */
function video(codigo, seccion) {
  return { codigo: codigo, titulo: codigo, seccion: seccion === undefined ? null : seccion, carpeta: 0, orden: 0, duracion: 60 }
}

/** Letras de los grupos de una carpeta ("A · Algo" → "A"). */
function letras(grupos) {
  return grupos.map(function (g) {
    return letra_de_seccion(g.titulo)
  })
}

/** Cantidad de videos de cada grupo. */
function tamanos(grupos) {
  return grupos.map(function (g) {
    return g.videos.length
  })
}

describe('clave_de_seccion y letra_de_seccion', function () {
  test('la clave es la sección tal cual, y vacía si no hay', function () {
    assert.equal(clave_de_seccion('B · Pedidos'), 'B · Pedidos')
    assert.equal(clave_de_seccion(null), '')
    assert.equal(clave_de_seccion(undefined), '')
    assert.equal(clave_de_seccion(''), '')
  })

  test('la letra es lo que va antes de " · " y null si la sección no tiene ese formato', function () {
    assert.equal(letra_de_seccion('B · Pedidos'), 'B')
    assert.equal(letra_de_seccion('H · Cierre del día'), 'H')
    assert.equal(letra_de_seccion('Pedidos'), null)
    assert.equal(letra_de_seccion(''), null)
    assert.equal(letra_de_seccion(null), null)
  })
})

describe('agrupar_por_seccion (CA3)', function () {
  test('carpeta 11 del catálogo real: 7 grupos A,B,C,D,E,F,H aunque la B venga intercalada antes de la A', function () {
    const grupos = agrupar_por_seccion(de_la_carpeta(11))
    assert.deepEqual(letras(grupos), ['A', 'B', 'C', 'D', 'E', 'F', 'H'])
    assert.deepEqual(tamanos(grupos), [2, 15, 7, 3, 6, 5, 2])
    assert.equal(grupos[1].videos[0].codigo, 'T11.12', 'el grupo B empieza en T11.12')
  })

  test('carpeta 9 del catálogo real: A,B,C,E,F,G,H con G = T9.39 y T9.40', function () {
    const grupos = agrupar_por_seccion(de_la_carpeta(9))
    assert.deepEqual(letras(grupos), ['A', 'B', 'C', 'E', 'F', 'G', 'H'])
    assert.deepEqual(tamanos(grupos), [6, 5, 2, 10, 7, 2, 8])
    const g = grupos.filter(function (x) {
      return letra_de_seccion(x.titulo) === 'G'
    })[0]
    assert.deepEqual(
      g.videos.map(function (v) {
        return v.codigo
      }),
      ['T9.39', 'T9.40']
    )
  })

  test('carpeta 3 del catálogo real: A..H, con la G antes de la F en el catálogo y después en el recorrido', function () {
    const grupos = agrupar_por_seccion(de_la_carpeta(3))
    assert.deepEqual(letras(grupos), ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'])
    assert.deepEqual(tamanos(grupos), [6, 9, 4, 1, 1, 2, 1, 2])
  })

  test('ninguna carpeta del catálogo real tiene dos grupos con la misma sección, y no se pierde ni se repite un video', function () {
    CATALOGO.carpetas.forEach(function (c) {
      const videos = de_la_carpeta(c.nro)
      const grupos = agrupar_por_seccion(videos)
      const claves = grupos.map(function (g) {
        return g.clave
      })
      assert.equal(new Set(claves).size, claves.length, 'carpeta ' + c.nro + ' repite una sección')
      assert.equal(
        grupos.reduce(function (s, g) {
          return s + g.videos.length
        }, 0),
        videos.length,
        'carpeta ' + c.nro + ' pierde videos'
      )
    })
  })

  test('cada grupo trae clave, título y videos; dentro del grupo se respeta el orden del catálogo', function () {
    const grupos = agrupar_por_seccion([video('a', 'A · Uno'), video('b', 'B · Dos'), video('c', 'A · Uno')])
    assert.equal(grupos.length, 2)
    assert.equal(grupos[0].clave, 'A · Uno')
    assert.equal(grupos[0].titulo, 'A · Uno')
    assert.deepEqual(
      grupos[0].videos.map(function (v) {
        return v.codigo
      }),
      ['a', 'c']
    )
    assert.equal(grupos[1].clave, 'B · Dos')
  })

  test('los videos sin sección forman un grupo con clave vacía y título null', function () {
    const grupos = agrupar_por_seccion([video('a'), video('b')])
    assert.equal(grupos.length, 1)
    assert.equal(grupos[0].clave, '')
    assert.equal(grupos[0].titulo, null)
    assert.equal(grupos[0].videos.length, 2)
  })

  test('si alguna sección no tiene letra, el orden es el de primera aparición (no el alfabético)', function () {
    const grupos = agrupar_por_seccion([video('a', 'Zeta'), video('b', 'A · Uno'), video('c', 'Zeta')])
    assert.deepEqual(
      grupos.map(function (g) {
        return g.clave
      }),
      ['Zeta', 'A · Uno']
    )
  })

  test('una lista vacía no da grupos', function () {
    assert.deepEqual(agrupar_por_seccion([]), [])
  })
})

describe('armar_cursos', function () {
  test('un curso por carpeta con videos, en el orden de las carpetas, y `videos` es la concatenación de los grupos', function () {
    const cursos = armar_cursos(CATALOGO.carpetas, VIDEOS)
    assert.equal(cursos.length, 13)
    assert.deepEqual(
      cursos.map(function (c) {
        return c.nro
      }),
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    )
    assert.equal(cursos[0].nombre, 'Empezá por acá')
    assert.deepEqual(
      cursos.map(function (c) {
        return c.videos.length
      }),
      [21, 57, 49, 26, 23, 27, 29, 14, 19, 40, 15, 40, 19]
    )
    // El recorrido de la carpeta 11 sigue las letras: el primer video es el de la A, no el de la B intercalada.
    const c11 = cursos[11]
    assert.notEqual(c11.videos[0].codigo, 'T11.12')
    assert.equal(
      c11.videos.length,
      c11.grupos.reduce(function (s, g) {
        return s + g.videos.length
      }, 0)
    )
  })

  test('una carpeta sin videos no genera curso', function () {
    const cursos = armar_cursos([{ nro: 0, nombre: 'Uno' }, { nro: 1, nombre: 'Vacía' }], [video('a')])
    assert.equal(cursos.length, 1)
    assert.equal(cursos[0].nro, 0)
  })
})

describe('orden_del_recorrido y siguiente_en_recorrido (CA4)', function () {
  const orden = orden_del_recorrido(CATALOGO.carpetas, VIDEOS)

  test('tiene los 379 códigos sin repetir, empieza en T0.1,T0.2,T0.4 y termina en T12.31', function () {
    assert.equal(orden.length, 379)
    assert.equal(new Set(orden).size, 379)
    assert.deepEqual(orden.slice(0, 3), ['T0.1', 'T0.2', 'T0.4'])
    assert.equal(orden[orden.length - 1], 'T12.31')
  })

  test('T10.15 va entre T10.14 y T11.1, y T11.12 queda en la posición 322 precedido por T11.2', function () {
    const i = orden.indexOf('T10.15')
    assert.equal(orden[i - 1], 'T10.14')
    assert.equal(orden[i + 1], 'T11.1')
    assert.equal(orden.indexOf('T11.12'), 322)
    assert.equal(orden[321], 'T11.2')
  })

  test('siguiente_en_recorrido: el último y un código desconocido dan null; los demás, el que sigue', function () {
    assert.equal(siguiente_en_recorrido(CATALOGO.carpetas, VIDEOS, 'T12.31'), null)
    assert.equal(siguiente_en_recorrido(CATALOGO.carpetas, VIDEOS, 'T10.14'), 'T10.15')
    assert.equal(siguiente_en_recorrido(CATALOGO.carpetas, VIDEOS, 'T0.1'), 'T0.2')
    assert.equal(siguiente_en_recorrido(CATALOGO.carpetas, VIDEOS, 'NOEXISTE'), null)
  })
})

describe('contar_vistos (CA7)', function () {
  test('cuenta los terminados y el total', function () {
    const lista = [video('a'), video('b'), video('c'), video('d')]
    const hechos = { a: true, b: true }
    const r = contar_vistos(lista, function (v) {
      return !!hechos[v.codigo]
    })
    assert.deepEqual(r, { vistos: 2, total: 4 })
  })

  test('con una lista vacía da 0 de 0', function () {
    assert.deepEqual(
      contar_vistos([], function () {
        return true
      }),
      { vistos: 0, total: 0 }
    )
  })
})

describe('video_para_continuar, video_al_abrir_curso y curso_en_curso (CA7)', function () {
  const curso = [video('a'), video('b'), video('c'), video('d')]

  /** Arma las dos preguntas de avance a partir de listas de códigos. */
  function preguntas(terminados, empezados) {
    return {
      es_terminado: function (v) {
        return terminados.indexOf(v.codigo) !== -1
      },
      es_empezado: function (v) {
        return empezados.indexOf(v.codigo) !== -1
      },
    }
  }

  test('con nada visto continúa en el primero', function () {
    const p = preguntas([], [])
    assert.equal(video_para_continuar(curso, p.es_terminado, p.es_empezado).codigo, 'a')
  })

  test('con a y b terminados continúa en c', function () {
    const p = preguntas(['a', 'b'], [])
    assert.equal(video_para_continuar(curso, p.es_terminado, p.es_empezado).codigo, 'c')
  })

  test('el que está a medias gana sobre el primero sin ver: a terminado y c empezado → c', function () {
    const p = preguntas(['a'], ['c'])
    assert.equal(video_para_continuar(curso, p.es_terminado, p.es_empezado).codigo, 'c')
  })

  test('un empezado que ya está terminado no cuenta como "a medias"', function () {
    const p = preguntas(['a', 'c'], ['c'])
    assert.equal(video_para_continuar(curso, p.es_terminado, p.es_empezado).codigo, 'b')
  })

  test('con todo terminado no hay nada para continuar (null) y al abrir el curso se abre el primero', function () {
    const p = preguntas(['a', 'b', 'c', 'd'], [])
    assert.equal(video_para_continuar(curso, p.es_terminado, p.es_empezado), null)
    assert.equal(video_al_abrir_curso(curso, p.es_terminado, p.es_empezado).codigo, 'a')
  })

  test('video_al_abrir_curso: sin avance abre el primero; con avance, el que corresponde; lista vacía → null', function () {
    const sin = preguntas([], [])
    assert.equal(video_al_abrir_curso(curso, sin.es_terminado, sin.es_empezado).codigo, 'a')
    const con = preguntas(['a', 'b'], [])
    assert.equal(video_al_abrir_curso(curso, con.es_terminado, con.es_empezado).codigo, 'c')
    assert.equal(video_al_abrir_curso([], sin.es_terminado, sin.es_empezado), null)
  })

  test('curso_en_curso: el primer curso no completo; null si todos están completos', function () {
    const cursos = [
      { nro: 0, videos: [video('a'), video('b')] },
      { nro: 1, videos: [video('c'), video('d')] },
      { nro: 2, videos: [video('e')] },
    ]
    const hechos = { a: true, b: true, c: true }
    const es_terminado = function (v) {
      return !!hechos[v.codigo]
    }
    assert.equal(curso_en_curso(cursos, es_terminado), 1)
    hechos.d = true
    hechos.e = true
    assert.equal(curso_en_curso(cursos, es_terminado), null)
  })

  test('curso_en_curso: sin ningún avance es el primero', function () {
    const cursos = [{ nro: 4, videos: [video('a')] }, { nro: 5, videos: [video('b')] }]
    assert.equal(
      curso_en_curso(cursos, function () {
        return false
      }),
      4
    )
  })
})

describe('serpentina (CA6)', function () {
  /** Un casillero de la serpentina: [fila, columna, conector]. */
  function casillero(lista, i) {
    return [lista[i].fila, lista[i].columna, lista[i].conector]
  }

  test('13 tarjetas en 4 columnas: filas impares a la derecha, pares a la izquierda, y la bajada en la misma columna', function () {
    const s = serpentina(13, 4)
    assert.equal(s.length, 13)
    assert.deepEqual(casillero(s, 0), [1, 1, 'derecha'])
    assert.deepEqual(casillero(s, 3), [1, 4, 'abajo'])
    assert.deepEqual(casillero(s, 4), [2, 4, 'izquierda'])
    assert.deepEqual(casillero(s, 7), [2, 1, 'abajo'])
    assert.deepEqual(casillero(s, 8), [3, 1, 'derecha'])
    assert.deepEqual(casillero(s, 11), [3, 4, 'abajo'])
    assert.deepEqual(casillero(s, 12), [4, 4, null])
    assert.equal(s[5].indice, 5)
  })

  test('13 tarjetas en 3 columnas', function () {
    const s = serpentina(13, 3)
    assert.deepEqual(casillero(s, 2), [1, 3, 'abajo'])
    assert.deepEqual(casillero(s, 3), [2, 3, 'izquierda'])
    assert.deepEqual(casillero(s, 5), [2, 1, 'abajo'])
    assert.deepEqual(casillero(s, 9), [4, 3, 'izquierda'])
    assert.deepEqual(casillero(s, 11), [4, 1, 'abajo'])
    assert.deepEqual(casillero(s, 12), [5, 1, null])
  })

  test('en una columna todas bajan, menos la última', function () {
    const s = serpentina(13, 1)
    s.forEach(function (c, i) {
      assert.equal(c.columna, 1)
      assert.equal(c.fila, i + 1)
      assert.equal(c.conector, i === 12 ? null : 'abajo')
    })
  })

  test('dos tarjetas en cuatro columnas, y cero tarjetas', function () {
    const s = serpentina(2, 4)
    assert.deepEqual(casillero(s, 0), [1, 1, 'derecha'])
    assert.deepEqual(casillero(s, 1), [1, 2, null])
    assert.deepEqual(serpentina(0, 4), [])
  })
})

describe('columnas_para_ancho (CA6)', function () {
  test('cuántas tarjetas entran según el ancho del contenedor', function () {
    assert.equal(columnas_para_ancho(958), 4)
    assert.equal(columnas_para_ancho(1512), 4)
    assert.equal(columnas_para_ancho(744), 3)
    assert.equal(columnas_para_ancho(678), 2)
    assert.equal(columnas_para_ancho(554), 2)
    assert.equal(columnas_para_ancho(366), 1)
  })

  test('un ancho inválido da una columna', function () {
    assert.equal(columnas_para_ancho(0), 1)
    assert.equal(columnas_para_ancho(-50), 1)
    assert.equal(columnas_para_ancho(NaN), 1)
  })
})

describe('accion_de_escape (CA8)', function () {
  test('si el evento ya fue atendido (buscador, menú de la cabecera) no se hace nada', function () {
    assert.equal(accion_de_escape({ ya_atendido: true, cajon_abierto: true, hay_video: true }), null)
  })

  test('en pantalla completa Escape es del navegador', function () {
    assert.equal(accion_de_escape({ pantalla_completa: true, hay_video: true }), null)
  })

  test('con el cajón abierto lo cierra, aunque el foco esté en un campo', function () {
    assert.equal(accion_de_escape({ cajon_abierto: true, foco_en_campo: true, hay_video: true }), 'cerrar_cajon')
    assert.equal(accion_de_escape({ cajon_abierto: true }), 'cerrar_cajon')
  })

  test('con el foco en un campo (preguntas) y sin cajón no se vuelve al recorrido', function () {
    assert.equal(accion_de_escape({ foco_en_campo: true, hay_video: true }), null)
  })

  test('con un video abierto vuelve al recorrido', function () {
    assert.equal(accion_de_escape({ hay_video: true }), 'volver_al_recorrido')
  })

  test('sin nada que hacer devuelve null', function () {
    assert.equal(accion_de_escape({}), null)
    assert.equal(accion_de_escape({ hay_video: false }), null)
  })
})

describe('ruta_imagen_curso y tono_de_respaldo (CA9)', function () {
  test('la imagen de un curso cuelga de la base: recursos/cursos/<nro>.webp', function () {
    assert.equal(ruta_imagen_curso('/', 3), '/recursos/cursos/3.webp')
    assert.equal(ruta_imagen_curso('/', 0), '/recursos/cursos/0.webp')
    assert.equal(ruta_imagen_curso('/admin/', 12), '/admin/recursos/cursos/12.webp')
  })

  test('un número que no es entero ≥ 0 no tiene imagen', function () {
    assert.equal(ruta_imagen_curso('/', -1), null)
    assert.equal(ruta_imagen_curso('/', 1.5), null)
    assert.equal(ruta_imagen_curso('/', 'x'), null)
    assert.equal(ruta_imagen_curso('/', null), null)
  })

  test('el tono del gradiente de respaldo es determinístico: (nro * 47) % 360', function () {
    assert.equal(tono_de_respaldo(0), 0)
    assert.equal(tono_de_respaldo(1), 47)
    assert.equal(tono_de_respaldo(8), 16)
    for (let n = 0; n < 40; n++) {
      const t = tono_de_respaldo(n)
      assert.ok(Number.isInteger(t) && t >= 0 && t <= 359, 'tono fuera de rango para ' + n)
    }
  })
})
