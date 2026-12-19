<template>
  <!--
    Fecha de la reunión de un diagnóstico, editable a mano (misión diagnostico-embudo-propio, U3). Lucas acuerda otro día u hora con el lead por
    fuera del sistema y lo deja asentado acá: fecha + hora + link de Meet, «Guardar» y «Dejar sin fecha». NO le manda nada al lead; la API mueve o
    borra el evento de Google sin avisar y, si no puede, devuelve un aviso que se muestra abajo. Se usa en el detalle y en el encabezado de la conversación.
  -->
  <div class="diagnosticos-fecha" @click.stop @keydown.enter.stop>
    <div class="row g-2">
      <div class="col-7 col-sm-4">
        <label :for="id_del_campo('fecha')" class="form-label mb-1">Día</label>
        <input :id="id_del_campo('fecha')" v-model="fecha" type="date" class="form-control" :disabled="ocupado" @input="sucio = true" />
      </div>
      <div class="col-5 col-sm-3">
        <label :for="id_del_campo('hora')" class="form-label mb-1">Hora</label>
        <input :id="id_del_campo('hora')" v-model="hora" type="time" class="form-control" :disabled="ocupado" @input="sucio = true" />
      </div>
      <div class="col-12 col-sm-5">
        <label :for="id_del_campo('meet')" class="form-label mb-1">Link de Meet</label>
        <input
          :id="id_del_campo('meet')"
          v-model="meet_url"
          type="url"
          class="form-control"
          placeholder="https://meet.google.com/…"
          :disabled="ocupado"
          @input="sucio = true"
        />
      </div>
    </div>

    <div class="d-flex flex-wrap align-items-center gap-2 mt-2">
      <button type="button" class="btn btn-primary btn-sm diagnosticos-fecha__boton" :disabled="ocupado" @click="guardar">
        <span v-if="ocupado" class="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
        Guardar
      </button>
      <button type="button" class="btn btn-outline-secondary btn-sm diagnosticos-fecha__boton" :disabled="ocupado || !tiene_fecha" @click="dejar_sin_fecha">
        Dejar sin fecha
      </button>
      <span class="text-muted small">No se le avisa al lead.</span>
    </div>

    <p v-if="error" class="text-danger small mb-0 mt-2" role="alert">{{ error }}</p>
    <p v-if="aviso" class="text-warning-emphasis small mb-0 mt-2" role="status">{{ aviso }}</p>
    <p v-if="aviso_de_la_grabacion" class="text-warning-emphasis small mb-0 mt-2" role="status">{{ aviso_de_la_grabacion }}</p>
    <p v-else-if="confirmacion" class="text-success small mb-0 mt-2" role="status">{{ confirmacion }}</p>
  </div>
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import { mensaje_de_error_del_listado } from '@/utils/diagnosticos'
import { armar_cuerpo_de_la_reunion, cuerpo_sin_fecha, partes_del_inicio, texto_del_aviso_de_calendario, texto_del_aviso_de_la_grabacion } from '@/utils/cuestionario_lead'

/** Contador para que cada formulario montado tenga ids de campo propios. */
let contador_de_formularios = 0

/** Milisegundos después de guardar en los que una lectura vieja del servidor no pisa lo recién guardado. */
const MS_PARA_CONSERVAR_LO_GUARDADO = 60000

/**
 * Formulario de la fecha de la reunión de un diagnóstico. Hace su propio pedido (`PUT cuestionarios/{id}/reunion`) y avisa al orquestador con
 * `guardada` (el registro presentado que devolvió la API y el mensaje para mostrar) para que recargue la lista. Muestra `aviso_calendario` si la API
 * no pudo mover el evento de Google («Movelo a mano en el calendario.») y `aviso_grabacion` si canceló el bot programado de la videollamada.
 */
export default {
  name: 'FechaDeLaReunion',
  props: {
    /** Registro del diagnóstico (necesita `id`; usa `reunion.inicio` y `reunion.meet_url`). */
    cuestionario: { type: Object, required: true },
  },
  emits: ['guardada'],
  data() {
    /** Valores iniciales sacados del registro. */
    const inicial = this.valores_del_registro(this.cuestionario)
    contador_de_formularios++
    return {
      /** Número de este formulario (para los ids de los campos). */
      uid: contador_de_formularios,
      /** Día elegido (`AAAA-MM-DD`). */
      fecha: inicial.fecha,
      /** Hora elegida (`HH:MM`). */
      hora: inicial.hora,
      /** Link de la videollamada. */
      meet_url: inicial.meet_url,
      /** El usuario tocó algún campo: una lectura nueva del servidor no pisa lo que está escribiendo. */
      sucio: false,
      /** Momento (ms) del último guardado, para ignorar lecturas viejas un rato. */
      guardado_en: 0,
      /** Hay un pedido en vuelo (evita el doble toque). */
      ocupado: false,
      /** Error del último pedido. */
      error: '',
      /** Aviso del calendario del último guardado ('' si no hubo). */
      aviso: '',
      /** Aviso de que se canceló el bot programado de la videollamada por el cambio de fecha ('' si no hubo). */
      aviso_de_la_grabacion: '',
      /** Texto de lo que se hizo en el último guardado. */
      confirmacion: '',
    }
  },
  computed: {
    /** Hay una fecha cargada en el registro (habilita «Dejar sin fecha»). */
    tiene_fecha() {
      return this.fecha !== '' || this.hora !== ''
    },
  },
  watch: {
    /**
     * Llegó otro registro del servidor (recarga de la lista o refresco de la conversación): vuelve a llenar los campos, salvo que el usuario esté
     * escribiendo o se acabe de guardar (una lectura vieja no tiene que borrar lo recién puesto).
     *
     * @param {Object} nuevo Registro nuevo de la prop.
     */
    cuestionario(nuevo) {
      if (this.sucio || Date.now() - this.guardado_en < MS_PARA_CONSERVAR_LO_GUARDADO) {
        return
      }
      this.llenar_con(nuevo)
    },
  },
  methods: {
    /**
     * Id único de un campo (el formulario puede estar en el detalle y en la conversación a la vez).
     *
     * @param {string} campo Nombre corto del campo.
     * @returns {string}
     */
    id_del_campo(campo) {
      return 'fecha-reunion-' + this.cuestionario.id + '-' + campo + '-' + this.uid
    },
    /**
     * Valores del formulario que corresponden a un registro.
     *
     * @param {Object} registro Registro del diagnóstico.
     * @returns {{fecha: string, hora: string, meet_url: string}}
     */
    valores_del_registro(registro) {
      /** Bloque de la reunión (null si no hay). */
      const reunion = registro ? registro.reunion : null
      /** Día y hora de Argentina del inicio. */
      const partes = partes_del_inicio(reunion)
      return { fecha: partes.fecha, hora: partes.hora, meet_url: reunion && reunion.meet_url ? reunion.meet_url : '' }
    },
    /**
     * Llena los campos con lo que dice un registro.
     *
     * @param {Object} registro Registro del diagnóstico.
     */
    llenar_con(registro) {
      /** Valores del registro. */
      const valores = this.valores_del_registro(registro)
      this.fecha = valores.fecha
      this.hora = valores.hora
      this.meet_url = valores.meet_url
    },
    /** Guarda la fecha, la hora y el link escritos. Pide completar día y hora si falta alguno. */
    guardar() {
      /** Cuerpo del pedido (null si falta o no sirve la fecha o la hora). */
      const cuerpo = armar_cuerpo_de_la_reunion({ fecha: this.fecha, hora: this.hora, meet_url: this.meet_url })
      if (cuerpo === null) {
        this.error = 'Completá el día y la hora de la reunión.'
        this.aviso = ''
        this.confirmacion = ''
        return
      }
      this.enviar(cuerpo, 'Fecha de la reunión guardada.')
    },
    /** Deja la reunión sin fecha (vacía estado, inicio y texto). */
    dejar_sin_fecha() {
      this.enviar(cuerpo_sin_fecha(), 'La reunión quedó sin fecha.')
    },
    /**
     * Manda el cambio a la API y refleja el resultado.
     *
     * @param {Object} cuerpo Cuerpo del `PUT`.
     * @param {string} texto_de_exito Qué se muestra si salió bien.
     */
    enviar(cuerpo, texto_de_exito) {
      const self = this
      if (this.ocupado) {
        return
      }
      this.ocupado = true
      this.error = ''
      this.aviso = ''
      this.aviso_de_la_grabacion = ''
      this.confirmacion = ''
      api.put('cuestionarios/' + this.cuestionario.id + '/reunion', cuerpo, { silent_error: true })
        .then(function (respuesta) {
          /** Cuerpo de la respuesta: `{cuestionario, aviso_calendario}`. */
          const datos = respuesta.data || {}
          self.ocupado = false
          self.sucio = false
          self.guardado_en = Date.now()
          if (datos.cuestionario) {
            self.llenar_con(datos.cuestionario)
          }
          self.aviso = texto_del_aviso_de_calendario(datos)
          self.aviso_de_la_grabacion = texto_del_aviso_de_la_grabacion(datos)
          self.confirmacion = texto_de_exito
          self.$emit('guardada', { cuestionario: datos.cuestionario || null, mensaje: self.aviso || self.aviso_de_la_grabacion || texto_de_exito })
        })
        .catch(function (falla) {
          self.ocupado = false
          self.error = mensaje_de_error_del_listado(falla) || resolve_error_message(falla)
        })
    },
  },
}
</script>

<style scoped>
/* Botones al menos de 44 px de alto en pantallas táctiles. */
@media (max-width: 991.98px) {
  .diagnosticos-fecha__boton {
    min-height: 44px;
  }
}
</style>
