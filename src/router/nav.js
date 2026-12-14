import routes_def from './routes'
import { es_solo_leads, ruta_permitida, ruta_de_entrada_al_tablero } from '@/utils/solo_leads'

/**
 * Indica si el perfil admin autenticado es closer operativo.
 *
 * @param {Object|null|undefined} admin Perfil desde auth.admin.
 * @returns {boolean}
 */
function admin_is_closer(admin) {
  return !!(admin && admin.is_closer)
}

/**
 * Indica si el perfil admin autenticado es vendedor (misión ventas-y-comisiones, 28/10/2026): es
 * lo que muestra "Mis comisiones" en el menú.
 *
 * Lee `admin.es_vendedor`. Si el perfil no trae la clave (`undefined`: un perfil cacheado en
 * localStorage desde antes de esta misión, o un `/me` que todavía no la devuelve) se cae a
 * `is_closer`, porque el comando de migración `ventas:migrar-licencias` marca como vendedores
 * justamente a los closers (Tomás). Apenas la clave llega, manda ella: un `false` explícito
 * esconde el ítem aunque el admin sea closer.
 *
 * @param {Object|null|undefined} admin Perfil desde auth.admin.
 * @returns {boolean}
 */
function admin_es_vendedor(admin) {
  if (!admin) {
    return false
  }
  if (admin.es_vendedor === undefined || admin.es_vendedor === null) {
    return !!admin.is_closer
  }
  return !!admin.es_vendedor
}

/**
 * Rutas visibles en la barra de navegación lateral (meta.nav === true).
 *
 * Las que tienen `meta.solo_vendedor` (hoy, "Mis comisiones") se muestran solo si el admin es
 * vendedor (`admin_es_vendedor`).
 *
 * El perfil «Sólo Leads» (misión embudo-whatsapp-precios, E5) ve únicamente Leads y Cuenta, y desde la
 * misión embudo-juan-pipeline (E1) también Pipelines: la decisión de qué rutas le tocan vive en
 * `utils/solo_leads.js` (`ruta_permitida`), acá sólo se la consulta. Su ítem «Pipelines» no lleva
 * submenú (Agenda y Configuración le dan 403) y va directo al tablero del embudo de leads, ver
 * `item_de_pipelines_para_el_perfil`.
 *
 * @param {Object|null|undefined} admin Perfil admin autenticado.
 * @returns {Array<object>}
 */
export function get_nav_routes(admin) {
  const solo_leads = es_solo_leads(admin)
  const visibles = routes_def.filter(function (r) {
    if (!r.meta || !r.meta.nav) {
      return false
    }
    if (solo_leads && !ruta_permitida(r.name)) {
      return false
    }
    if (r.meta.solo_vendedor && !admin_es_vendedor(admin)) {
      return false
    }
    return true
  })
  const ordenadas = armar_menu(visibles, solo_leads)
  if (!solo_leads) {
    return ordenadas
  }
  return ordenadas.map(item_de_pipelines_para_el_perfil)
}

/**
 * Orden y agrupación del menú lateral (misión menu-admin-reorden, 30/11/2026).
 *
 * El menú ya no sigue el orden del array de `routes.js`: lo manda esta lista. Cada entrada es:
 *  - un string: el `name` de una ruta con `meta.nav` que va como ítem suelto (o como grupo, si la
 *    ruta ya trae `children`, como Pipelines o Cobranzas);
 *  - un objeto `{ name, text, icon, items }`: un grupo propio del menú (sin pantalla) cuyos hijos
 *    son rutas existentes. Un ítem de `items` puede ser `[name_de_ruta, 'Texto en el menú']` para
 *    mostrarse con otro nombre sin tocar la ruta, su URL ni el título de la pantalla.
 *
 * Las rutas no cambian de URL: sólo cambia dónde se las muestra. Una ruta con `meta.nav` que no
 * figure acá se agrega al final para que nunca desaparezca sin querer.
 *
 * @type {Array<string|object>}
 */
const MENU_LAYOUT = [
  'inicio',
  'local',
  'leads',
  'diagnosticos',
  'pipelines',
  'support',
  'videos_a_editar',
  {
    name: 'nav_versiones',
    text: 'Versiones',
    icon: 'box-seam',
    items: [['versions', 'Sistemas'], ['ecommerce_versions', 'E-commerce']],
  },
  'clients',
  {
    // Lo que los clientes pagan todos los meses además del sistema: IA, búsquedas y paquetes.
    name: 'nav_servicios',
    text: 'Servicios',
    icon: 'cpu',
    items: [['tokens', 'Tokens'], ['serper', 'Serper'], ['ai_plans_config', 'Paquetes de IA']],
  },
  'cobranzas',
  'mis_comisiones',
  'installations',
  'updates',
  'demos',
  'implementations',
  'env_template',
  'admin_users',
  {
    // Ex «Cuenta»: la pantalla de la cuenta más la configuración y los módulos que salieron del menú.
    name: 'nav_configuracion',
    text: 'Configuración',
    icon: 'gear-wide-connected',
    items: [
      ['account', 'Cuenta'],
      'comerciocity_afip_config',
      'demo_media_config',
      'closer-panel',
      'agente',
      'centro_recursos',
      'tasks',
      'pruebas',
    ],
  },
  'agenda',
]

/**
 * Busca, entre las rutas visibles, la definición con ese `name`.
 *
 * @param {Array<object>} visibles Rutas ya filtradas por perfil.
 * @param {string} name Nombre de la ruta.
 * @returns {object|null}
 */
function buscar_visible(visibles, name) {
  const encontradas = visibles.filter(function (r) {
    return r.name === name
  })
  return encontradas.length ? encontradas[0] : null
}

/**
 * Arma el menú final según `MENU_LAYOUT`, sólo con lo que el perfil puede ver.
 *
 * Un grupo propio se queda sin hijos si el perfil no ve ninguno (no se muestra) y, si le queda
 * uno solo (el perfil «Sólo Leads» sólo ve Cuenta), se aplana a un ítem con el nombre del grupo
 * para no mostrar un desplegable de una sola fila.
 *
 * @param {Array<object>} visibles Rutas con `meta.nav` ya filtradas por perfil.
 * @param {boolean} solo_leads true si el perfil es «Sólo Leads».
 * @returns {Array<object>}
 */
function armar_menu(visibles, solo_leads) {
  const usadas = {}
  const menu = []

  MENU_LAYOUT.forEach(function (entrada) {
    if (typeof entrada === 'string') {
      const ruta = buscar_visible(visibles, entrada)
      if (ruta) {
        usadas[ruta.name] = true
        menu.push(ruta)
      }
      return
    }

    const hijos = []
    entrada.items.forEach(function (item) {
      const name = Array.isArray(item) ? item[0] : item
      const texto = Array.isArray(item) ? item[1] : null
      const ruta = buscar_visible(visibles, name)
      if (!ruta) {
        return
      }
      usadas[name] = true
      hijos.push(texto ? Object.assign({}, ruta, { text: texto }) : ruta)
    })
    if (!hijos.length) {
      return
    }
    if (hijos.length === 1 && solo_leads) {
      menu.push(Object.assign({}, hijos[0], { text: entrada.text }))
      return
    }
    /* `path` propia del grupo (no es una ruta): sólo sirve de clave y nunca se navega. */
    menu.push({
      path: '/menu/' + entrada.name,
      name: entrada.name,
      text: entrada.text,
      meta: { icon: entrada.icon },
      children: hijos,
    })
  })

  /* Red de seguridad: una ruta con meta.nav que nadie ubicó queda al final, no desaparece. */
  visibles.forEach(function (r) {
    if (!usadas[r.name] && menu.indexOf(r) === -1) {
      menu.push(r)
    }
  })
  return menu
}

/**
 * Ítem del menú «Pipelines» como lo ve el perfil «Sólo Leads»: sin `children` (el menú lo dibujaría como
 * un grupo con Agenda y Configuración, que el backend le niega) y con la `path` del tablero, que es la
 * ruta que sale de `ruta_de_entrada_al_tablero()`.
 *
 * La `path` va SIN la query `?pipeline=lead` a propósito: el menú resalta el ítem activo comparando
 * `$route.path` con `path`, y con la query nunca coincidiría. No hace falta: el perfil sólo recibe el
 * pipeline de leads (`GET pipelines` se lo filtra), así que `Tablero.vue` entra a ese solo. El resto de
 * los ítems pasa tal cual.
 *
 * @param {object} item Definición de ruta del menú (routes.js).
 * @returns {object} El mismo ítem, o una copia sin hijos y con la path del tablero si es «Pipelines».
 */
function item_de_pipelines_para_el_perfil(item) {
  if (item.name !== 'pipelines') {
    return item
  }
  const entrada = find_route_def_by_name(ruta_de_entrada_al_tablero().name)
  if (!entrada) {
    return item
  }
  return Object.assign({}, item, { children: undefined, path: entrada.path })
}

/**
 * Nombre de la ruta de entrada del closer: el Tablero de pipelines.
 *
 * ⚠️ `pipelines_tablero` tiene `meta.nav: false` y es HIJO de `/pipelines`, así que NO aparece en
 * lo que devuelve `get_nav_routes()` (que filtra por `meta.nav` sobre el nivel de arriba de
 * `routes_def`). Por eso se busca recorriendo también los `children`, con
 * `find_route_def_by_name()`, y no sobre la lista del menú.
 */
const CLOSER_ENTRY_ROUTE_NAME = 'pipelines_tablero'

/**
 * Slug del pipeline al que entra el closer, como query `?pipeline=`.
 *
 * El slug `lead` lo construye la misión M3 (`pipelines-para-el-closer`), que corre en paralelo:
 * hasta que exista, `Tablero.vue` resuelve con `pipeline_by_id`, que hace `Number('lead')` → `NaN`,
 * no matchea ningún pipeline y cae solo al último usado y después al primer pipeline activo. Esa
 * caída ya está escrita y M2 no la toca.
 */
const CLOSER_ENTRY_PIPELINE_SLUG = 'lead'

/**
 * Busca una definición de ruta por nombre en `routes_def`, incluidos los hijos.
 *
 * @param {string} name Nombre de la ruta buscada.
 * @returns {object|null} Definición de ruta, o null si no existe.
 */
function find_route_def_by_name(name) {
  let encontrada = null
  routes_def.forEach(function (r) {
    if (encontrada) {
      return
    }
    if (r.name === name) {
      encontrada = r
      return
    }
    if (!Array.isArray(r.children)) {
      return
    }
    r.children.forEach(function (child) {
      if (!encontrada && child.name === name) {
        encontrada = child
      }
    })
  })
  return encontrada
}

/**
 * Ruta de entrada según el perfil: destino por defecto tras login o bootstrap autenticado.
 * Los closers aterrizan en el Tablero de pipelines; el resto en el primer ítem del menú lateral,
 * que desde la misión inicio-y-entrada-por-rol (13/10/2026) es el panel de inicio (`/inicio`).
 *
 * Acá vive la decisión por rol. Para empujar al router usá `get_first_nav_location()`, que es la
 * que además arma la query que el closer necesita.
 *
 * @param {Object|null|undefined} admin Perfil admin autenticado.
 * @returns {object|null} Definición de ruta con name y path, o null si no hay ítems de nav.
 */
export function get_first_nav_route(admin) {
  const nav_routes = get_nav_routes(admin)
  if (!nav_routes.length) {
    return null
  }

  /* Perfil «Sólo Leads»: entra directo a Leads (el primer ítem de su menú). */
  if (es_solo_leads(admin)) {
    const leads_route = nav_routes.filter(function (r) {
      return r.name === 'leads'
    })[0]
    return leads_route || nav_routes[0]
  }

  /* Closers: el Tablero de pipelines, que es donde trabajan el embudo comercial. */
  if (admin_is_closer(admin)) {
    const closer_entry_route = find_route_def_by_name(CLOSER_ENTRY_ROUTE_NAME)
    if (closer_entry_route) {
      return closer_entry_route
    }
  }

  /* Resto de admins: el primer ítem del menú lateral (hoy, el panel de inicio). */
  return nav_routes[0]
}

/**
 * Destino de entrada listo para `$router.push` / `next()`: incluye la query cuando el rol la
 * necesita.
 *
 * Existe aparte de `get_first_nav_route()` porque los dos llamadores (el guard y el post-login)
 * armaban `{ name }` a mano y el `?pipeline=lead` del closer se habría perdido en el camino.
 *
 * @param {Object|null|undefined} admin Perfil admin autenticado.
 * @returns {{ name: string, query?: Object }|null} Ubicación para el router, o null si no hay ítems de nav.
 */
export function get_first_nav_location(admin) {
  const route_def = get_first_nav_route(admin)
  if (!route_def || !route_def.name) {
    return null
  }
  if (route_def.name === CLOSER_ENTRY_ROUTE_NAME) {
    return { name: route_def.name, query: { pipeline: CLOSER_ENTRY_PIPELINE_SLUG } }
  }
  return { name: route_def.name }
}
