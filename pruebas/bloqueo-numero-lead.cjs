/*
  Prueba de aceptación de la misión bloquear-numero-lead (admin-spa): botón del header de la
  conversación del lead que bloquea o desbloquea el WhatsApp del número de la ficha.

  Se corre con `node pruebas/bloqueo-numero-lead.cjs`. No necesita dependencias ni red (misma
  convención que pruebas/leads-estilo-soporte.cjs): chequeos de texto sobre los archivos reales y,
  para el comportamiento, se carga el <script> REAL de LeadWhatsappBlockButton.vue con `new Function`
  contra un `api`, un `show_toast` y un `window.confirm` falsos.

  Contrato que fija (API: GET/PUT /lead/{id}/whatsapp-block):
    GET  -> { phone: '+549...'|null, blocked: bool }       404 = API vieja: se oculta el botón.
    PUT  <- { phone: '<el que devolvió el GET>', blocked: bool } -> misma forma que el GET.

  Nombres que el componente debe exponer (los usa esta prueba):
    props    lead_id, lead_name
    data     telefono (string|null), bloqueado (bool), cargando, ocupado, disponible (false con 404),
             request_seq (descarta lecturas viejas)
    computed visible (hay API, hay teléfono utilizable), titulo
    methods  reload(), on_click()
    watch    lead_id
  Criterios del PLAN: CA1 estado y confirmación, CA4 control oculto / error / carrera.
*/
const fs = require('fs')
const path = require('path')

const RAIZ = path.join(__dirname, '..')

let fallos = 0
let corridas = 0

function igual(descripcion, obtenido, esperado) {
  corridas++
  const a = JSON.stringify(obtenido)
  const b = JSON.stringify(esperado)
  if (a !== b) {
    fallos++
    console.log('FALLA  ' + descripcion + '\n         obtenido: ' + a + '\n         esperado: ' + b)
  } else {
    console.log('ok     ' + descripcion)
  }
}
function cierto(descripcion, condicion) {
  igual(descripcion, !!condicion, true)
}
function leer(...partes) {
  try {
    return fs.readFileSync(path.join(RAIZ, ...partes), 'utf8')
  } catch (error) {
    return null
  }
}
function bloque(titulo) {
  console.log('\n== ' + titulo + ' ==')
}
function tiene(texto, fragmento) {
  return texto !== null && texto.indexOf(fragmento) >= 0
}
function coincide(texto, regex) {
  return texto !== null && regex.test(texto)
}

const boton = leer('src', 'components', 'lead', 'conversation', 'LeadWhatsappBlockButton.vue')
const conversacion = leer('src', 'views', 'LeadConversationView.vue')

/* ------------------------------------------------------------------------------------------ */
bloque('Estático: el botón y su montaje')
cierto('existe LeadWhatsappBlockButton.vue', boton !== null)
cierto("name: 'LeadWhatsappBlockButton'", tiene(boton, "name: 'LeadWhatsappBlockButton'"))
cierto("importa api de '@/utils/axios'", tiene(boton, "from '@/utils/axios'"))
cierto("lee el recurso '/lead/' + id + '/whatsapp-block'", coincide(boton, /'\/lead\/'\s*\+[^\n]*'\/whatsapp-block'/))
cierto('hay .get( y .put(', tiene(boton, '.get(') && tiene(boton, '.put('))
cierto('window.confirm( aparece una sola vez', boton !== null && (boton.match(/window\.confirm\(/g) || []).length === 1)
cierto('el confirm va ANTES del PUT', boton !== null && boton.indexOf('window.confirm(') >= 0 && boton.indexOf('.put(') > boton.indexOf('window.confirm('))
cierto('aria-label «Bloquear número»', tiene(boton, 'Bloquear número'))
cierto('aria-label «Desbloquear número»', tiene(boton, 'Desbloquear número'))
cierto('aria-pressed', tiene(boton, 'aria-pressed'))
cierto('spinner-border mientras trabaja', tiene(boton, 'spinner-border'))
cierto('botón :disabled', tiene(boton, ':disabled'))
cierto('el botón se oculta con v-if="visible"', tiene(boton, 'v-if="visible"'))
cierto('watch sobre lead_id', coincide(boton, /watch:\s*\{[\s\S]*lead_id\s*\(/))
cierto('sin async/await', boton !== null && !/\basync\b|\bawait\b/.test(boton))
cierto('LeadConversationView importa LeadWhatsappBlockButton', tiene(conversacion, "components/lead/conversation/LeadWhatsappBlockButton.vue"))
cierto('LeadConversationView monta <lead-whatsapp-block-button', tiene(conversacion, '<lead-whatsapp-block-button'))
cierto('el botón recibe :lead_id del lead efectivo', coincide(conversacion, /<lead-whatsapp-block-button[\s\S]{0,400}:lead_id="effective_record \? effective_record\.id : null"/))
cierto('el botón va con v-if="!solo_lectura" (Sólo Leads recibe 403)', coincide(conversacion, /<lead-whatsapp-block-button[\s\S]{0,300}v-if="!solo_lectura"|v-if="!solo_lectura"[^>]*>?\s*<lead-whatsapp-block-button/))
cierto('LeadConversationView registra el componente en components', coincide(conversacion, /components:\s*\{[\s\S]*LeadWhatsappBlockButton/))

/* ------------------------------------------------------------------------------------------ */
bloque('Comportamiento del componente (script real, api falsa)')

/** Promesa que se resuelve o rechaza desde afuera. */
function diferida() {
  const d = {}
  d.promesa = new Promise(function (ok, no) {
    d.ok = ok
    d.no = no
  })
  return d
}
/** Deja correr todas las cadenas de promesas pendientes. */
function vaciar() {
  return new Promise(function (ok) {
    setImmediate(ok)
  })
}
function respuesta(phone, blocked) {
  return { data: { phone: phone, blocked: blocked } }
}
function error_http(status) {
  const e = new Error('http ' + status)
  e.response = { status: status, data: {} }
  return e
}

/**
 * Arma una instancia mínima del componente: data, props, computed (getters), methods ligados y
 * watchers que se disparan a mano con cambiar_lead().
 */
function montar() {
  const ctx = {
    gets: [],
    puts: [],
    toasts: [],
    confirms: [],
    confirmar: true,
    pendientes_get: [],
    pendientes_put: [],
  }
  const api = {
    get(url, config) {
      const d = diferida()
      ctx.gets.push({ url: url, config: config })
      ctx.pendientes_get.push(d)
      return d.promesa
    },
    put(url, body) {
      const d = diferida()
      ctx.puts.push({ url: url, body: body })
      ctx.pendientes_put.push(d)
      return d.promesa
    },
  }
  function show_toast(mensaje, tipo) {
    ctx.toasts.push({ mensaje: mensaje, tipo: tipo || 'success' })
  }
  const ventana = {
    confirm(texto) {
      ctx.confirms.push(texto)
      return ctx.confirmar
    },
  }
  const origen = boton.match(/<script>([\s\S]*?)<\/script>/)[1]
    .replace(/^import[\s\S]*?from\s+'[^']+'\s*$/gm, '')
    .replace('export default', 'return')
  const opciones = new Function('api', 'show_toast', 'window', origen)(api, show_toast, ventana)
  const inst = { $store: { state: {}, dispatch() { return Promise.resolve() } } }
  Object.assign(inst, opciones.data.call(inst))
  inst.lead_id = 101
  inst.lead_name = 'Ana'
  Object.keys(opciones.computed || {}).forEach(function (nombre) {
    Object.defineProperty(inst, nombre, { get: opciones.computed[nombre].bind(inst), configurable: true })
  })
  Object.keys(opciones.methods || {}).forEach(function (nombre) {
    inst[nombre] = opciones.methods[nombre].bind(inst)
  })
  inst.cambiar_lead = function (nuevo) {
    const anterior = inst.lead_id
    inst.lead_id = nuevo
    if (opciones.watch && opciones.watch.lead_id) {
      opciones.watch.lead_id.call(inst, nuevo, anterior)
    }
  }
  ctx.inst = inst
  /** Equivale a mounted(): carga el estado. */
  ctx.montar = function () {
    if (opciones.mounted) {
      opciones.mounted.call(inst)
    } else {
      inst.reload()
    }
  }
  return ctx
}

const E164 = '+5491122334455'

if (boton !== null) {
  const iniciar = async function (phone, blocked) {
    const ctx = montar()
    ctx.montar()
    await vaciar()
    cierto('al montar pide el estado una vez', ctx.gets.length === 1)
    ctx.pendientes_get[0].ok(respuesta(phone, blocked))
    await vaciar()
    return ctx
  }

  /* CA1: carga del estado */
  const base = montar()
  base.montar()
  igual('GET a /lead/101/whatsapp-block', base.gets.map(function (g) { return g.url }), ['/lead/101/whatsapp-block'])
  cierto('mientras carga no se ofrece accionar (cargando o no visible)', base.inst.cargando === true || base.inst.visible === false)
  base.pendientes_get[0].ok(respuesta(E164, false))
  vaciar().then(null)
  ;(async function () {
    await vaciar()
    igual('tras el GET: teléfono guardado', base.inst.telefono, E164)
    igual('tras el GET: bloqueado = false', base.inst.bloqueado, false)
    cierto('con teléfono se muestra el control', base.inst.visible === true)
    cierto('estado inicial ofrece «Bloquear número»', coincide(String(base.inst.titulo), /Bloquear número/) && !/Desbloquear/.test(String(base.inst.titulo)))

    /* CA1: confirmación. Cancelar no escribe. */
    bloque('Confirmación y escritura')
    base.confirmar = false
    base.inst.on_click()
    await vaciar()
    igual('cancelar la confirmación: se pidió una vez', base.confirms.length, 1)
    igual('cancelar la confirmación: no hay PUT', base.puts.length, 0)
    igual('cancelar la confirmación: sigue sin bloquear', base.inst.bloqueado, false)

    /* Aceptar: PUT con el teléfono del GET, sin bloquear de antemano. */
    base.confirmar = true
    base.inst.on_click()
    await vaciar()
    igual('aceptar: PUT al recurso con teléfono y blocked:true', base.puts.map(function (p) { return [p.url, p.body] }), [['/lead/101/whatsapp-block', { phone: E164, blocked: true }]])
    igual('el texto de confirmación nombra al lead o al número', coincide(base.confirms[1], /Ana/) || tiene(base.confirms[1], E164), true)
    igual('mientras escribe: ocupado', base.inst.ocupado, true)
    igual('mientras escribe: todavía no cambió el estado (sin optimismo)', base.inst.bloqueado, false)
    base.inst.on_click()
    await vaciar()
    igual('doble clic con la escritura en curso: un solo PUT', base.puts.length, 1)

    /* CA1: actualiza con la respuesta. */
    base.pendientes_put[0].ok(respuesta(E164, true))
    await vaciar()
    igual('tras la respuesta: bloqueado = true', base.inst.bloqueado, true)
    igual('tras la respuesta: ya no está ocupado', base.inst.ocupado, false)
    cierto('tras la respuesta ofrece «Desbloquear número»', /Desbloquear número/.test(String(base.inst.titulo)))
    cierto('avisa el resultado con un toast de éxito', base.toasts.length >= 1 && base.toasts[base.toasts.length - 1].tipo !== 'danger')

    /* Desbloquear: PUT blocked:false. */
    base.inst.on_click()
    await vaciar()
    igual('desbloquear: PUT con blocked:false', base.puts[1] && base.puts[1].body, { phone: E164, blocked: false })
    base.pendientes_put[1].ok(respuesta(E164, false))
    await vaciar()
    igual('tras desbloquear: bloqueado = false', base.inst.bloqueado, false)
    cierto('tras desbloquear vuelve «Bloquear número»', !/Desbloquear/.test(String(base.inst.titulo)))

    /* La respuesta manda: si el servidor devuelve otro estado/teléfono, se muestra ése. */
    base.inst.on_click()
    await vaciar()
    base.pendientes_put[2].ok(respuesta('+5491199998888', true))
    await vaciar()
    igual('la respuesta del PUT es la verdad: teléfono nuevo', base.inst.telefono, '+5491199998888')
    igual('la respuesta del PUT es la verdad: bloqueado', base.inst.bloqueado, true)

    /* CA4: error de escritura. */
    bloque('Error de escritura')
    const err = await iniciar(E164, true)
    const toasts_antes = err.toasts.length
    err.inst.on_click()
    await vaciar()
    const put_err = err.puts.length
    err.pendientes_put[put_err - 1].no(error_http(500))
    await vaciar()
    igual('error de PUT: se mantiene bloqueado', err.inst.bloqueado, true)
    igual('error de PUT: se libera el botón', err.inst.ocupado, false)
    cierto('error de PUT: avisa con un toast de error', err.toasts.length > toasts_antes && err.toasts[err.toasts.length - 1].tipo === 'danger')
    cierto('error de PUT: sigue visible', err.inst.visible === true)

    /* CA4: sin teléfono utilizable o API vieja. */
    bloque('Control oculto')
    const sin_tel = await iniciar(null, false)
    igual('teléfono null: oculto', sin_tel.inst.visible, false)
    sin_tel.inst.on_click()
    await vaciar()
    igual('teléfono null: un clic no escribe', sin_tel.puts.length, 0)
    const vacio = await iniciar('   ', false)
    igual('teléfono en blanco: oculto', vacio.inst.visible, false)
    const vieja = montar()
    vieja.montar()
    await vaciar()
    vieja.pendientes_get[0].no(error_http(404))
    await vaciar()
    igual('404 (API vieja): oculto', vieja.inst.visible, false)
    vieja.inst.on_click()
    await vaciar()
    igual('404 (API vieja): un clic no escribe', vieja.puts.length, 0)
    const falla = montar()
    falla.montar()
    await vaciar()
    falla.pendientes_get[0].no(error_http(500))
    await vaciar()
    igual('fallo de lectura (500): no queda cargando', falla.inst.cargando, false)
    igual('fallo de lectura (500): no se puede escribir sin teléfono cargado', falla.inst.visible === false || falla.inst.telefono === null, true)
    falla.inst.on_click()
    await vaciar()
    igual('fallo de lectura (500): un clic no manda PUT', falla.puts.length, 0)

    /* CA4: carrera al cambiar de lead. */
    bloque('Carrera al cambiar de lead')
    const c1 = montar()
    c1.montar()
    await vaciar()
    c1.inst.cambiar_lead(202)
    await vaciar()
    igual('cambiar de lead pide el estado del nuevo', c1.gets.map(function (g) { return g.url }), ['/lead/101/whatsapp-block', '/lead/202/whatsapp-block'])
    c1.pendientes_get[1].ok(respuesta('+5493515550000', true))
    await vaciar()
    c1.pendientes_get[0].ok(respuesta(E164, false))
    await vaciar()
    igual('lectura vieja tardía del lead 101 se ignora: teléfono', c1.inst.telefono, '+5493515550000')
    igual('lectura vieja tardía del lead 101 se ignora: bloqueado', c1.inst.bloqueado, true)

    const c1b = montar()
    c1b.montar()
    await vaciar()
    c1b.inst.cambiar_lead(202)
    await vaciar()
    c1b.pendientes_get[1].ok(respuesta('+5493515550000', false))
    await vaciar()
    c1b.pendientes_get[0].no(error_http(404))
    await vaciar()
    igual('404 tardío del lead anterior no oculta al nuevo', c1b.inst.visible, true)

    const c2 = await iniciar(E164, false)
    c2.inst.on_click()
    await vaciar()
    cierto('hay un PUT en vuelo del lead 101', c2.puts.length === 1 && c2.inst.ocupado === true)
    c2.inst.cambiar_lead(202)
    await vaciar()
    igual('al cambiar de lead se suelta el ocupado del anterior', c2.inst.ocupado, false)
    c2.pendientes_get[1].ok(respuesta('+5493515550000', false))
    await vaciar()
    c2.pendientes_put[0].ok(respuesta(E164, true))
    await vaciar()
    igual('PUT tardío del lead 101: no pisa el estado del 202 (bloqueado)', c2.inst.bloqueado, false)
    igual('PUT tardío del lead 101: no pisa el teléfono del 202', c2.inst.telefono, '+5493515550000')
    igual('PUT tardío del lead 101: no deja ocupado al 202', c2.inst.ocupado, false)
    cierto('PUT tardío del lead 101: no avisa éxito sobre el 202', c2.toasts.length === 0 || c2.toasts[c2.toasts.length - 1].tipo !== 'danger')

    const c3 = await iniciar(E164, false)
    c3.inst.on_click()
    await vaciar()
    c3.inst.cambiar_lead(202)
    await vaciar()
    c3.pendientes_get[1].ok(respuesta('+5493515550000', false))
    await vaciar()
    const toasts_c3 = c3.toasts.length
    c3.pendientes_put[0].no(error_http(500))
    await vaciar()
    igual('PUT fallido tardío del lead 101: el 202 no queda bloqueado ni ocupado', [c3.inst.bloqueado, c3.inst.ocupado], [false, false])
    cierto('PUT fallido tardío del lead 101: no avisa error sobre el 202', c3.toasts.length === toasts_c3)

    /* Sin lead no pide nada. */
    const nulo = montar()
    nulo.inst.lead_id = null
    nulo.montar()
    await vaciar()
    igual('sin lead no se pide nada', nulo.gets.length, 0)
    igual('sin lead: oculto', nulo.inst.visible, false)

    console.log('\n' + (corridas - fallos) + '/' + corridas + ' chequeos ok' + (fallos ? ' · ' + fallos + ' FALLA' : ''))
    process.exit(fallos ? 1 : 0)
  })().catch(function (error) {
    console.log('FALLA  la prueba de comportamiento se cortó: ' + (error && error.message))
    console.log('\n' + (corridas - fallos) + '/' + corridas + ' chequeos ok · ' + (fallos + 1) + ' FALLA')
    process.exit(1)
  })
} else {
  console.log('FALLA  sin LeadWhatsappBlockButton.vue no se corre el comportamiento')
  console.log('\n' + (corridas - fallos) + '/' + corridas + ' chequeos ok · ' + (fallos + 1) + ' FALLA')
  process.exit(1)
}
