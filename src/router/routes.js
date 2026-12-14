/**
 * Rutas y metadatos del menú lateral.
 */
const routes_def = [
  {
    /**
     * Panel de inicio del administrador (misión inicio-y-entrada-por-rol, 13/10/2026): las tres
     * cosas que esperan respuesta hoy (tickets sin responder, tickets abiertos hoy, leads sin
     * responder), cada una con su deep link a la bandeja ya filtrada.
     *
     * Va PRIMERA del array a propósito: `get_nav_routes()` respeta este orden, así que ser la
     * primera es lo que la vuelve el ítem de arriba del menú y el destino de entrada por defecto
     * de cualquier admin que no sea closer (ver `get_first_nav_location` en router/nav.js).
     */
    path: '/inicio',
    name: 'inicio',
    text: 'Inicio',
    component: () => import('@/views/Inicio.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'house' },
  },
  {
    /**
     * El local (misión el-local, 3/11/2026): la vista animada del negocio como videojuego. Un
     * mostrador con un robot por cada agente de IA, los negocios clientes que entran por la puerta
     * y van a la estación del agente con el que hablan, la bandeja «Para Lucas» y, atrás, las
     * oficinas con el planificador y una mesa por slot con misión. Se mueve por el estado real que
     * devuelve GET /local/escena (cada 60 s) y por la diferencia con el estado anterior.
     * Va pegada a Inicio porque es la otra pantalla que se deja abierta para mirar el día.
     */
    path: '/local',
    name: 'local',
    text: 'El local',
    component: () => import('@/views/ElLocal.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'shop', title: 'El local' },
  },
  {
    /**
     * Agenda (misión agenda-admin, 31/10/2026): copia de la interfaz de Structured con las tareas
     * personales del admin logueado (descripción, subpasos, fecha y hora, repetir, bandeja sin
     * fecha, marcar hechas, mover arrastrando). Claude crea y mueve tareas por `claude/agenda`.
     * Va pegada a Inicio porque es lo segundo que se mira al arrancar el día; el Inicio también
     * la muestra embebida debajo de sus tres tarjetas.
     */
    path: '/agenda',
    name: 'agenda',
    text: 'Agenda',
    component: () => import('@/views/Agenda.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'calendar-week' },
  },
  {
    /** Panel operativo del closer: visible para cualquier admin autenticado. */
    path: '/closer',
    name: 'closer-panel',
    text: 'Closer',
    component: () => import('@/views/CloserPanel.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'speedometer2' },
  },
  {
    path: '/leads',
    name: 'leads',
    text: 'Leads',
    model_name: 'lead',
    component: () => import('@/views/Leads.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'person-lines-fill' },
  },
  {
    /**
     * Diagnósticos web (misión diagnosticos-admin, 10/12/2026): todos los que completaron el formulario de
     * comerciocity.com/diagnostico (sean o no calificados) con sus respuestas, para contactar a los
     * calificados por WhatsApp. Va pegado a Leads en el menú (ver MENU_LAYOUT de nav.js). El perfil
     * «Sólo Leads» no la ve: no figura en solo_leads.js y la API le responde 403.
     */
    path: '/diagnosticos',
    name: 'diagnosticos',
    text: 'Diagnósticos',
    component: () => import('@/views/Diagnosticos.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'clipboard-check', title: 'Diagnósticos web' },
  },
  {
    /**
     * Pipelines (CRM) — misión pipelines-crm, 27/9/2026. Campañas configurables (la primera:
     * ofrecer los agentes a los clientes activos) con etapas, campos por etapa, historial y
     * próxima acción, sobre clientes y leads. Va pegado a Leads porque es el mismo trabajo
     * comercial. Cualquier admin entra. Redirige al Tablero, que es la pantalla de entrada.
     * `meta.title` es lo que muestra la barra de arriba en el teléfono para los hijos.
     */
    path: '/pipelines',
    name: 'pipelines',
    text: 'Pipelines',
    redirect: '/pipelines/tablero',
    meta: { requiresAuth: true, nav: true, icon: 'kanban' },
    children: [
      {
        /** Tablero kanban / listado del pipeline elegido, con filtros y embudo. */
        path: '/pipelines/tablero',
        name: 'pipelines_tablero',
        text: 'Tablero',
        component: () => import('@/views/pipelines/Tablero.vue'),
        meta: { requiresAuth: true, nav: false, title: 'Pipelines · Tablero' },
      },
      {
        /** Próximas acciones: vencidas, hoy, próximos 7 días, más adelante y sin próxima. */
        path: '/pipelines/agenda',
        name: 'pipelines_agenda',
        text: 'Agenda',
        component: () => import('@/views/pipelines/Agenda.vue'),
        meta: { requiresAuth: true, nav: false, title: 'Pipelines · Agenda' },
      },
      {
        /** ABM de pipelines, etapas, campos por etapa y motivos de pérdida. */
        path: '/pipelines/configuracion',
        name: 'pipelines_configuracion',
        text: 'Configuración',
        component: () => import('@/views/pipelines/Configuracion.vue'),
        meta: { requiresAuth: true, nav: false, title: 'Pipelines · Configuración' },
      },
    ],
  },
  {
    /** Módulo Agente: variantes A/B de mensajes y análisis automático. */
    path: '/agente',
    name: 'agente',
    text: 'Agente',
    component: () => import('@/views/Agente.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'robot' },
  },
  {
    path: '/soporte',
    name: 'support',
    text: 'Soporte',
    component: () => import('@/views/Support.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'life-preserver' },
  },
  {
    /**
     * Centro de recursos (misión centro-de-recursos-clientes, 13/10/2026): las preguntas que los
     * clientes dejan en los videos de recursos.comerciocity.com, cómo puntúan cada video y cuánto
     * avanzó cada cliente. Va pegado a Soporte porque es el mismo trabajo de atender al cliente.
     */
    path: '/centro-de-recursos',
    name: 'centro_recursos',
    text: 'Centro de recursos',
    component: () => import('@/views/recursos/CentroRecursos.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'collection-play' },
  },
  {
    path: '/tareas',
    name: 'tasks',
    text: 'Tareas',
    component: () => import('@/views/Tasks.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'check2-square' },
  },
  {
    path: '/task-templates',
    redirect: { path: '/cuenta', hash: '#task-templates' },
    meta: { requiresAuth: true, nav: false },
  },
  {
    path: '/versiones',
    name: 'versions',
    text: 'Versiones',
    model_name: 'version',
    component: () => import('@/views/Versions.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'box-seam' },
  },
  {
    /**
     * Versiones del ecommerce (misión versiones-tienda, 1/10/2026): los releases de tienda-spa +
     * tienda-api que instalar/actualizar una tienda despliega. Va pegada a Versiones (empresa) y como
     * ítem propio —no como hijo de /versiones— para no cambiarle la URL ni el nombre a esa pantalla.
     */
    path: '/versiones/ecommerce',
    name: 'ecommerce_versions',
    text: 'Versiones ecommerce',
    model_name: 'ecommerce_version',
    component: () => import('@/views/EcommerceVersions.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'bag-check' },
  },
  {
    path: '/clientes',
    name: 'clients',
    text: 'Clientes',
    model_name: 'client',
    component: () => import('@/views/Clients.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'people' },
  },
  {
    /**
     * Consumo de IA de todos los clientes juntos (misión tokens-por-cliente, 17/9/2026): total del
     * período, serie por día, ranking de clientes y desglose por acción. Va pegado a Clientes
     * porque es el mismo objeto mirado desde la plata, y el ranking manda a leer la pestaña
     * "Tokens" de la ficha de quien empujó el número.
     */
    path: '/tokens',
    name: 'tokens',
    text: 'Tokens',
    component: () => import('@/views/Tokens.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'cpu' },
  },
  {
    /**
     * Videos a editar (misión meta-campanas-agente, 14/12/2026): la cola de los crudos de video que suben los comercios desde el
     * Asistente. Lucas reserva uno, descarga el crudo por un enlace firmado, sube el editado por partes (retomable) o lo rechaza
     * con una nota. Habla con `admin/meta-videos/*`. Va pegada a Serper porque es otro servicio que se atiende desde el admin.
     */
    path: '/videos-a-editar',
    name: 'videos_a_editar',
    text: 'Videos a editar',
    component: () => import('@/views/VideosAEditar.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'camera-reels', title: 'Videos a editar' },
  },
  {
    path: '/serper',
    name: 'serper',
    text: 'Serper',
    component: () => import('@/views/Serper.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'search' },
  },
  {
    /**
     * Pruebas gratuitas (misión prueba-alta-instancia, 3/11/2026): el pool de instancias `prueba-NN`
     * del VPS, qué negocio tiene cada una, en qué etapa va la que se está armando y las acciones
     * (dormir, despertar, reintentar, borrar con respaldo). Va pegado a Clientes porque cada prueba
     * es un cliente en estado `prueba`; los días se editan en la ficha (solapa «Prueba»).
     */
    path: '/pruebas',
    name: 'pruebas',
    text: 'Pruebas',
    component: () => import('@/views/Pruebas.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'hourglass-split', title: 'Pruebas gratuitas' },
  },
  {
    /**
     * Módulo Cobranzas (misión modulo-cobranzas, 18/9/2026): la planilla de administración de
     * Lucas adentro del admin. Mensualidades (una fila por cliente, una columna por mes, con
     * emitir factura / registrar pago / traer empleados), Ventas (lo que se le vendió a cada
     * cliente con sus cuotas; ex Licencias) y Comisiones (lo que le corresponde a cada vendedor,
     * con sus pagos) — estas dos últimas de la misión ventas-y-comisiones, 28/10/2026. Va pegado
     * a Clientes y Tokens porque es el mismo objeto mirado desde la plata que entra. Redirige a
     * Mensualidades, que es la pantalla de entrada.
     */
    path: '/cobranzas',
    name: 'cobranzas',
    text: 'Cobranzas',
    redirect: '/cobranzas/mensualidades',
    meta: { requiresAuth: true, nav: true, icon: 'cash-coin' },
    children: [
      {
        /** Seguimiento mes a mes de la mensualidad de cada cliente. */
        path: '/cobranzas/mensualidades',
        name: 'cobranzas_mensualidades',
        text: 'Mensualidades',
        component: () => import('@/views/cobranzas/Mensualidades.vue'),
        meta: { requiresAuth: true, nav: false },
      },
      {
        /**
         * Ventas de cada cliente (misión ventas-y-comisiones, 28/10/2026; reemplaza a Licencias):
         * por cliente y por venta, el total, lo cobrado, lo que debe y la comisión del vendedor.
         */
        path: '/cobranzas/ventas',
        name: 'cobranzas_ventas',
        text: 'Ventas',
        component: () => import('@/views/cobranzas/Ventas.vue'),
        meta: { requiresAuth: true, nav: false },
      },
      {
        /**
         * Comisiones de los vendedores (misma misión): cuánto le corresponde a cada uno por venta,
         * cuánto está liberado y cuánto se le pagó, con el registro de los pagos.
         */
        path: '/cobranzas/comisiones',
        name: 'cobranzas_comisiones',
        text: 'Comisiones',
        component: () => import('@/views/cobranzas/Comisiones.vue'),
        meta: { requiresAuth: true, nav: false },
      },
    ],
  },
  {
    /**
     * Ex "Cobranzas > Licencias": desde la misión ventas-y-comisiones (28/10/2026) esa pantalla es
     * Cobranzas > Ventas. Queda el redirect para que un link viejo o un marcador no termine en un
     * 404. Fuera del array de children a propósito: el Nav pinta TODOS los hijos de un grupo sin
     * mirar meta.nav (mismo criterio que `/actualizaciones/demo`).
     */
    path: '/cobranzas/licencias',
    redirect: '/cobranzas/ventas',
    meta: { requiresAuth: true, nav: false },
  },
  {
    /**
     * Mis comisiones (misión ventas-y-comisiones, 28/10/2026): la pantalla del vendedor, de solo
     * lectura, con lo que tiene para cobrar, lo que ya cobró y lo que se le libera cuando paguen
     * los clientes. `meta.solo_vendedor` la saca del menú a los admins que no están marcados "Es
     * vendedor" (ver `get_nav_routes` en router/nav.js); la ruta en sí no tiene más guarda que la
     * sesión porque la API (`comisiones/mias`) ya filtra por el admin autenticado.
     */
    path: '/mis-comisiones',
    name: 'mis_comisiones',
    text: 'Mis comisiones',
    component: () => import('@/views/MisComisiones.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'wallet2', solo_vendedor: true },
  },
  {
    // Ítem padre con submenú: Sistema / Ecommerce. Redirige a Sistema por compatibilidad
    // con el link directo a "/instalaciones" que ya pueda existir.
    path: '/instalaciones',
    name: 'installations',
    text: 'Instalaciones',
    redirect: '/instalaciones/sistema',
    meta: { requiresAuth: true, nav: true, icon: 'cloud-download' },
    children: [
      {
        /** Listado global de instalaciones iniciales del sistema (ex ítem único "Instalaciones"). */
        path: '/instalaciones/sistema',
        name: 'installations_sistema',
        text: 'Sistema',
        component: () => import('@/views/Installations.vue'),
        meta: { requiresAuth: true, nav: false },
      },
      {
        /** Instalaciones desde cero del ecommerce (tienda-spa + tienda-api) de un cliente. */
        path: '/instalaciones/ecommerce',
        name: 'installations_ecommerce',
        text: 'Ecommerce',
        component: () => import('@/views/EcommerceInstallations.vue'),
        meta: { requiresAuth: true, nav: false },
      },
    ],
  },
  {
    /** Gestión de instalaciones de un cliente específico (sin ítem en el menú). */
    path: '/clientes/:clientId/instalaciones',
    name: 'client_installations',
    component: () => import('@/views/ClientInstallations.vue'),
    meta: { requiresAuth: true, nav: false },
  },
  {
    // Ítem padre con submenú: Actualizaciones / Sistema y Ecommerce (prompt 587). El submódulo
    // Demo se fue al módulo Demos propio (misión demos-instalacion-y-ecommerce, 31/8/2026).
    // Redirige a Sistema por compatibilidad con el link directo a "/actualizaciones"
    // que ya existe en version/extra-props/Index.vue.
    path: '/actualizaciones',
    name: 'updates',
    text: 'Actualizaciones',
    redirect: '/actualizaciones/sistema',
    meta: { requiresAuth: true, nav: true, icon: 'arrow-up-circle' },
    children: [
      {
        /** Ex "Empresa": renombrado a "Sistema" para alinear con Implementaciones. */
        path: '/actualizaciones/sistema',
        name: 'updates_sistema',
        text: 'Sistema',
        model_name: 'update',
        component: () => import('@/views/Updates.vue'),
        meta: { requiresAuth: true, nav: false },
      },
      {
        /** Submódulo de gestión de actualizaciones del ecommerce (prompt 587): crear
         * actualización eligiendo cliente, sin selector de versión (siempre master). */
        path: '/actualizaciones/ecommerce',
        name: 'updates_ecommerce',
        text: 'Ecommerce',
        component: () => import('@/views/EcommerceUpdates.vue'),
        meta: { requiresAuth: true, nav: false },
      },
    ],
  },
  {
    /**
     * Ex "Actualizaciones > Demo". Desde la misión demos-instalacion-y-ecommerce (31/8/2026) esa
     * pantalla es la pestaña "Sistema" de Demos > Actualizaciones, así que acá queda solo el
     * redirect: es la única forma de que un link viejo o un marcador no termine en un 404.
     * Fuera del array de children a propósito — el Nav pinta TODOS los hijos de un grupo sin
     * mirar meta.nav, así que ahí adentro seguiría apareciendo en el submenú.
     */
    path: '/actualizaciones/demo',
    redirect: '/demos/actualizaciones',
    meta: { requiresAuth: true, nav: false },
  },
  {
    /**
     * Módulo Demos (misión demos-instalacion-y-ecommerce, 31/8/2026): todo lo que se hace sobre
     * una instancia de demo, que hasta ahora estaba repartido entre un modal de Leads (el
     * catálogo) y un submódulo de Actualizaciones (las de sistema). Va pegado a Instalaciones y
     * Actualizaciones de clientes porque es el mismo tipo de trabajo, sobre la otra máquina.
     * Redirige a Catálogo, que es la pantalla de entrada del módulo.
     */
    path: '/demos',
    name: 'demos',
    text: 'Demos',
    redirect: '/demos/catalogo',
    meta: { requiresAuth: true, nav: true, icon: 'easel' },
    children: [
      {
        /** CRUD del catálogo de demos, antes escondido en un modal de Leads.vue. */
        path: '/demos/catalogo',
        name: 'demos_catalogo',
        text: 'Catálogo',
        model_name: 'demo',
        component: () => import('@/views/demos/Catalogo.vue'),
        meta: { requiresAuth: true, nav: false },
      },
      {
        /** Instalación desde cero de una demo, con pestañas Sistema / Ecommerce. */
        path: '/demos/instalaciones',
        name: 'demos_instalaciones',
        text: 'Instalaciones',
        component: () => import('@/views/demos/Instalaciones.vue'),
        meta: { requiresAuth: true, nav: false },
      },
      {
        /** Actualización de una demo ya instalada, con pestañas Sistema / Ecommerce. */
        path: '/demos/actualizaciones',
        name: 'demos_actualizaciones',
        text: 'Actualizaciones',
        component: () => import('@/views/demos/Actualizaciones.vue'),
        meta: { requiresAuth: true, nav: false },
      },
    ],
  },
  {
    path: '/reglas-seguimiento',
    redirect: { path: '/cuenta', hash: '#followup-rules' },
    meta: { requiresAuth: true, nav: false },
  },
  {
    path: '/protocolo-ventas',
    redirect: { path: '/cuenta', hash: '#protocol-entries' },
    meta: { requiresAuth: true, nav: false },
  },
  {
    path: '/ai-system-prompt',
    redirect: { path: '/cuenta', hash: '#ai-system-prompt' },
    meta: { requiresAuth: true, nav: false },
  },
  {
    path: '/implementaciones',
    name: 'implementations',
    text: 'Implementaciones',
    component: () => import('@/views/ImplementationTimeline.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'gear' },
  },
  {
    path: '/implementaciones/sistema',
    name: 'implementations_sistema',
    text: 'Gestión de implementaciones',
    component: () => import('@/views/Implementations.vue'),
    meta: { requiresAuth: true, nav: false },
  },
  {
    path: '/implementaciones/ecommerce',
    name: 'implementations_ecommerce',
    text: 'Gestión de ecommerce',
    component: () => import('@/views/EcommerceImplementations.vue'),
    meta: { requiresAuth: true, nav: false },
  },
  {
    // Ítem padre con submenú: Sistema / Ecommerce (Grupo 190, Prompt 02), calcado del
    // patrón de Implementaciones. Redirige a Sistema por compatibilidad con el link
    // directo a "/env-template" que ya pueda existir. Se conserva el ícono actual.
    path: '/env-template',
    name: 'env_template',
    text: 'Plantilla .env',
    redirect: '/env-template/sistema',
    meta: { requiresAuth: true, nav: true, icon: 'file-earmark-code' },
    children: [
      {
        /** Plantilla base .env de empresa-api (ex ítem único "Plantilla .env"). */
        path: '/env-template/sistema',
        name: 'env_template_sistema',
        text: 'Sistema',
        component: () => import('@/views/EnvTemplate/Sistema.vue'),
        meta: { requiresAuth: true, nav: false },
      },
      {
        /** Plantilla base .env de tienda-api (ecommerce). */
        path: '/env-template/ecommerce',
        name: 'env_template_ecommerce',
        text: 'Ecommerce',
        component: () => import('@/views/EnvTemplate/Ecommerce.vue'),
        meta: { requiresAuth: true, nav: false },
      },
    ],
  },
  {
    /** Gestión de usuarios admin del equipo interno (CRUD + Google Calendar para closers). */
    path: '/usuarios-admin',
    name: 'admin_users',
    text: 'Usuarios admin',
    component: () => import('@/views/AdminUsers.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'people-fill' },
  },
  {
    /** Configuración fiscal (AFIP) propia de ComercioCity: fila única para la facturación de mensualidad. */
    path: '/configuracion-fiscal',
    name: 'comerciocity_afip_config',
    text: 'Configuración fiscal',
    component: () => import('@/views/ComerciocityAfipConfig.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'receipt' },
  },
  {
    /**
     * Pantalla admin de multimedia de la demo (grupo 300 · pagina-inmersiva-demo, prompt 06 --
     * contexto/demo_experiencia.md §3.18): carga/edita la URL de cada slot del catálogo
     * sincronizado desde GitHub, consumiendo GET/PUT /demo-media (DemoMediaController).
     */
    path: '/multimedia-demo',
    name: 'demo_media_config',
    text: 'Multimedia demo',
    component: () => import('@/views/config/DemoMediaConfig.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'camera-reels' },
  },
  {
    /**
     * Configuración de paquetes de IA (misión foto-sucursal-y-asistente-configurable, 17/9/2026):
     * CRUD de los planes de suscripción de IA (nombre, precio USD, tope de tokens/mes y de
     * interacciones/día, activo). Cada paquete se asigna a un cliente desde la solapa "Tokens" de
     * su ficha y, desde ahí, se empuja a su instancia. Va junto a las otras configuraciones del
     * admin (Configuración fiscal, Multimedia demo).
     */
    path: '/paquetes-ia',
    name: 'ai_plans_config',
    text: 'Paquetes de IA',
    component: () => import('@/views/config/AiPlansConfig.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'boxes' },
  },
  {
    path: '/cuenta',
    name: 'account',
    text: 'Cuenta',
    component: () => import('@/views/Account.vue'),
    meta: { requiresAuth: true, nav: true, icon: 'person-circle' },
  },
  {
    /** Vista de pantalla completa de la conversación WhatsApp de un lead específico. */
    path: '/leads/:lead_id/conversacion',
    name: 'lead_conversation',
    component: () => import('@/views/LeadConversationView.vue'),
    meta: { requiresAuth: true, nav: false, hide_app_nav: true },
  },
  {
    /**
     * Conversación de un ticket de soporte a pantalla completa (versión teléfono, como
     * /leads/:id/conversacion). Es la misma vista Support.vue: en teléfono muestra solo el hilo
     * con la flecha de volver; en escritorio, la bandeja y el hilo lado a lado con ese ticket.
     */
    path: '/soporte/ticket/:ticket_id',
    name: 'support_ticket_conversation',
    component: () => import('@/views/Support.vue'),
    meta: { requiresAuth: true, nav: false, hide_app_nav: true },
  },
  {
    /** Vista fullscreen de la conversación WhatsApp de una implementación. */
    path: '/implementaciones/:implementation_id/conversacion',
    name: 'implementation_conversation',
    component: () => import('@/views/ImplementationConversationView.vue'),
    meta: { requiresAuth: true, nav: false, hide_app_nav: true },
  },
  {
    path: '/login',
    name: 'login',
    text: 'Ingresar',
    component: () => import('@/views/Login.vue'),
    meta: { guest: true, nav: false },
  },
  {
    /**
     * Formulario de configuración inicial del cliente.
     * Ruta pública: no requiere autenticación ni es ruta de guest.
     * El token identifica al cliente y permite cargar/guardar sus respuestas.
     */
    path: '/configuracion/:token',
    name: 'implementation_form',
    component: () => import('@/views/ImplementationFormView.vue'),
    meta: { public: true, nav: false },
  },
  {
    /**
     * Página inmersiva de demo (Grupo 300, prompt 04). Ruta pública: sin login,
     * sin sidebar ni ningún elemento de la interfaz del admin (mismo patrón que
     * /configuracion/:token de arriba). El :uuid identifica el turno/lead y se
     * usa para cargar el payload de GET /demo-experiencia/{uuid} (admin-api).
     */
    path: '/experiencia/:uuid',
    name: 'demo_experiencia',
    component: () => import('@/views/demo/ExperienciaDemo.vue'),
    meta: { public: true, nav: false },
  },
]

export default routes_def

/**
 * Precarga el chunk lazy de una ruta (p. ej. al pasar el mouse por el menú lateral).
 *
 * @param {object|null} route_def Definición de ruta de routes.js
 * @returns {void}
 */
export function prefetch_route_component(route_def) {
  if (!route_def || typeof route_def.component !== 'function') {
    return
  }
  route_def.component()
}
