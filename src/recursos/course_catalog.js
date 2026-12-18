import { armar_cursos } from './recorrido.js'

/**
 * Los códigos son los mismos que usa la Bitácora para el avance. Una lección puede estar
 * publicada en otra carpeta, por ejemplo el diseño de PDF forma parte del curso de Ventas.
 * El número identifica al curso y su ilustración, no a la carpeta de cada video.
 */
const courses = [
  {
    nro: 0,
    nombre: 'Empezá por acá',
    goal: 'Ubicate en el menú y buscá un artículo de ejemplo. Después probá el mismo buscador en Clientes.',
    lessons: ['T0.1', 'T0.2', 'T0.7'],
  },
  {
    nro: 1,
    nombre: 'Prepará tu Listado',
    goal: 'Acomodá la tabla, cargá un artículo y revisá el precio y el stock de cada depósito.',
    lessons: ['T1.1', 'T0.14', 'T11.19', 'T1.2', 'T1.3', 'T1.29', 'T1.5', 'T1.12', 'T4.2', 'T1.17', 'T1.19', 'T1.45'],
    tips: {
      'T1.1': 'Ajustá el tamaño de la tabla cambiando el ancho de las columnas. Dejá a la vista el nombre, el precio y el stock para probar con un artículo.',
      'T0.14': 'En el modo de edición, arrastrá el borde derecho del título de una columna o indicá el ancho en píxeles en Propiedades para mostrar. Tocá Listo para guardar.',
      'T11.19': 'En General → Interfaz → Tamaño de los componentes, compará Normal y Pequeño. Con Pequeño entran más campos en los formularios.',
      'T1.5': '¿Tenés precios distintos para mayoristas y minoristas? En ABM → Precios → Listas de precios podés crear una lista para cada grupo y elegir su margen.',
      'T4.2': 'En ABM → Precios → Listas de precios definís los precios para cada grupo. Asigná la lista en la ficha del cliente y fijate qué precio trae Vender al elegirlo.',
    },
  },
  {
    nro: 2,
    nombre: 'Hacé tu primera venta',
    goal: 'En la demo, buscá el artículo, elegí la cantidad y el medio de pago y guardá la venta. En ABM podés cambiar el diseño de Vender.',
    lessons: ['T2.2', 'T2.1', 'T2.3', 'T2.13', 'T2.17', 'T2.25', 'T2.30', 'T2.31', 'T2.33', 'T2.49', 'T11.28'],
    tips: {
      'T2.49': 'En ABM → Ventas → Diseños de Vender, compará las opciones. El diseño que elijas se aplica a todo el negocio.',
      'T11.28': 'Para facturar con tu propio punto de venta, contactá a Soporte. El equipo te guía en la delegación ante ARCA, instala los certificados y verifica la conexión antes de que emitas facturas reales.',
    },
  },
  {
    nro: 3,
    nombre: 'Encontrá e imprimí tus ventas',
    goal: 'Buscá la venta de hoy y elegí qué comprobante imprimir. En Diseño de PDF podés personalizar las columnas, el encabezado y el pie.',
    lessons: ['T3.1', 'T3.7', 'T3.20', 'T11.39', 'T11.40'],
  },
  {
    nro: 4,
    nombre: 'Seguí el saldo de un cliente',
    goal: 'Abrí la ficha de un cliente y revisá cómo cambia el saldo de su cuenta corriente cuando paga.',
    lessons: ['T4.1', 'T4.9', 'T4.8', 'T4.10'],
  },
  {
    nro: 5,
    nombre: 'Registrá una compra',
    goal: 'Elegí un proveedor y revisá qué pasa con el stock y los precios cuando recibís mercadería.',
    lessons: ['T5.1', 'T5.8', 'T5.9', 'T5.10', 'T5.11'],
  },
  {
    nro: 6,
    nombre: 'Controlá las cajas del día',
    goal: 'Identificá a qué caja llegó el cobro de tu venta y de dónde sale el dinero de un gasto.',
    lessons: ['T6.1', 'T6.3', 'T6.6', 'T6.16', 'T6.20'],
  },
  {
    nro: 7,
    nombre: 'Leé tus reportes',
    goal: 'Elegí un período con ventas y compará el resultado del negocio con el dinero que entró y salió.',
    lessons: ['T7.1', 'T7.3', 'T7.4', 'T7.6'],
  },
  {
    nro: 8,
    nombre: 'Probá los agentes',
    goal: 'Abrí una conversación, preguntá por las ventas del día y revisá cómo confirmar o cancelar una acción.',
    lessons: ['T8.1', 'T8.9', 'T8.10', 'T8.12', 'T8.22'],
  },
  {
    nro: 9,
    nombre: 'Prepará tu tienda online',
    goal: 'Mirá qué artículos de tu catálogo puede ver un comprador y cómo se muestra cada producto.',
    lessons: ['T9.1', 'T9.2', 'T9.3', 'T9.4', 'T9.19'],
  },
  {
    nro: 10,
    nombre: 'Organizá los accesos de tus empleados',
    goal: 'Pensá qué necesita ver quien atiende el mostrador y compará esos permisos con los de administración.',
    lessons: ['T10.1', 'T10.2', 'T10.3'],
  },
  {
    nro: 11,
    nombre: 'Configurá tu negocio',
    goal: 'Ubicá las opciones de configuración y revisá cómo mostrar el logo y los datos de tu negocio.',
    lessons: ['T11.1', 'T11.2', 'T11.3'],
  },
  {
    nro: 12,
    nombre: 'Explorá los módulos opcionales',
    goal: 'Probá una tarea en la Agenda y conocé las opciones de producción y reparto según tu actividad.',
    lessons: ['T12.1', 'T12.3', 'T12.6', 'T12.10'],
  },
]

/**
 * Resuelve contra el catálogo actual las lecciones disponibles, sin mutar videos ni inventar enlaces.
 * Un catálogo alternativo sin ningún código conocido conserva su recorrido por carpetas.
 * @param {Array<Object>} folders Carpetas de la Bitácora.
 * @param {Array<Object>} videos Videos activos.
 * @returns {Array<Object>} Cursos con al menos un video publicado.
 */
export function build_courses(folders, videos) {
  /** Referencias a los originales para compartir progreso y metadatos con la Bitácora. */
  const by_code = new Map(videos.map(video => [video.codigo, video]))
  /** Se respeta el orden didáctico incluso cuando los videos vienen de módulos diferentes. */
  const available = courses.map(({ lessons, ...course }) => ({
    ...course,
    videos: lessons.map(code => by_code.get(code)).filter(Boolean),
  })).filter(course => course.videos.length)
  return available.length ? available : armar_cursos(folders, videos)
}
