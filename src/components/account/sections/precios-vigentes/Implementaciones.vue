<template>
  <div class="precios-implementaciones">
    <h3 class="h6 mb-2">Implementaciones (pago único, en pesos)</h3>
    <p class="text-muted small mb-2">
      Implementaciones por producto: gestión, tienda, Agentes y el paquete de Agentes que incluye el agente que
      contesta el WhatsApp. Cada una tiene su monto y se suman: no hay combos de dos. El descuento de «los tres
      juntos» sólo cuenta gestión, tienda y Agentes (el paquete con el agente de WhatsApp no entra) y no se usa
      si está en 0 %.
    </p>
    <p class="text-muted small mb-2">
      <template v-if="precios.implementaciones.reembolsable">Reembolsable.</template>
      <template v-else>No reembolsable.</template>
      Se arranca pagando «Para arrancar»: si cargás un monto fijo abajo, es ese monto en todas las filas; si lo
      dejás vacío, se calcula solo con el porcentaje de anticipo.
    </p>

    <div class="table-responsive">
      <table class="table table-sm align-middle precios-tabla mb-2">
        <thead>
          <tr>
            <th scope="col">Qué se implementa</th>
            <th scope="col" class="text-end">Precio</th>
            <th scope="col" class="text-end">Para arrancar</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in precios.implementaciones.items" :key="item.clave">
            <th scope="row" class="fw-normal">{{ item.nombre }}</th>
            <td>
              <div class="input-group input-group-sm flex-nowrap">
                <span class="input-group-text">$</span>
                <input
                  v-model.number="item.precio"
                  type="number"
                  min="0"
                  step="0.01"
                  class="form-control text-end"
                  :class="{ 'is-invalid': errors['implementaciones.items.' + item.clave + '.precio'] }"
                  :aria-label="'Precio de la implementación: ' + item.nombre"
                  :disabled="disabled"
                />
              </div>
              <div class="invalid-feedback d-block">{{ errors['implementaciones.items.' + item.clave + '.precio'] }}</div>
            </td>
            <!-- Calculado: el monto fijo «para arrancar» o, si no hay, precio * anticipo / 100. Sólo lectura, en gris. -->
            <td class="text-end text-muted precios-calculado">{{ down_payment_label(item) }}</td>
          </tr>
          <!-- Los tres juntos: precio de lista (suma) y precio con descuento, de sólo lectura. -->
          <tr v-if="has_together_discount" class="precios-tres-juntos">
            <th scope="row" class="fw-normal">
              Los tres juntos
              <span class="d-block text-muted small">Precio de lista: {{ list_price_label }}</span>
            </th>
            <td class="text-end text-muted precios-calculado">{{ together_price_label }}</td>
            <td class="text-end text-muted precios-calculado">{{ together_down_payment_label }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="!has_together_discount" class="text-muted small mb-2">
      Sin descuento por combo: cada implementación se suma (la fila «Los tres juntos» aparece sólo si el
      descuento es mayor que 0).
    </p>
    <p class="text-muted small mb-2">
      Vista previa mientras editás; al guardar, la pantalla muestra lo que calcula el servidor.
    </p>

    <div class="row g-2 align-items-start">
      <div class="col-12 col-sm-6 col-md-4">
        <label class="form-label small" for="precios_para_arrancar">Para arrancar (monto fijo, $)</label>
        <div class="input-group input-group-sm">
          <span class="input-group-text">$</span>
          <input
            id="precios_para_arrancar"
            v-model.number="precios.implementaciones.para_arrancar"
            type="number"
            min="0"
            step="0.01"
            class="form-control text-end"
            placeholder="Vacío: usa el porcentaje"
            :class="{ 'is-invalid': errors['implementaciones.para_arrancar'] }"
            :disabled="disabled"
          />
        </div>
        <div class="form-text">Es lo que alcanza para empezar a trabajar. Vacío = se usa el porcentaje.</div>
        <div class="invalid-feedback d-block">{{ errors['implementaciones.para_arrancar'] }}</div>
      </div>
      <!-- «Para arrancar (USD)» (C4): sólo si la API lo manda; con una API vieja no se muestra. -->
      <div v-if="tiene_para_arrancar_usd" class="col-12 col-sm-6 col-md-4">
        <label class="form-label small" for="precios_para_arrancar_usd">Para arrancar (USD)</label>
        <div class="input-group input-group-sm">
          <span class="input-group-text">US$</span>
          <input
            id="precios_para_arrancar_usd"
            v-model.number="precios.implementaciones.para_arrancar_usd"
            type="number"
            min="0"
            step="0.01"
            class="form-control text-end"
            placeholder="Vacío: monto por defecto"
            :class="{ 'is-invalid': errors['implementaciones.para_arrancar_usd'] }"
            :disabled="disabled"
          />
        </div>
        <div class="form-text">Lo que muestra el diagnóstico de la web en la pregunta de cuánto invertir para arrancar.</div>
        <div class="invalid-feedback d-block">{{ errors['implementaciones.para_arrancar_usd'] }}</div>
      </div>
      <div class="col-12 col-sm-6 col-md-4">
        <label class="form-label small" for="precios_tres_juntos_descuento">Descuento de los tres juntos (%)</label>
        <div class="input-group input-group-sm">
          <input
            id="precios_tres_juntos_descuento"
            v-model.number="precios.implementaciones.tres_juntos.descuento_porcentaje"
            type="number"
            min="0"
            max="100"
            step="0.01"
            class="form-control text-end"
            :class="{ 'is-invalid': errors['implementaciones.tres_juntos.descuento_porcentaje'] }"
            :disabled="disabled"
          />
          <span class="input-group-text">%</span>
        </div>
        <div class="invalid-feedback d-block">{{ errors['implementaciones.tres_juntos.descuento_porcentaje'] }}</div>
      </div>
      <div class="col-12 col-sm-6 col-md-4">
        <label class="form-label small" for="precios_anticipo_porcentaje">Anticipo en porcentaje (%)</label>
        <div class="input-group input-group-sm">
          <input
            id="precios_anticipo_porcentaje"
            v-model.number="precios.implementaciones.anticipo_porcentaje"
            type="number"
            min="0"
            max="100"
            step="0.01"
            class="form-control text-end"
            :class="{ 'is-invalid': errors['implementaciones.anticipo_porcentaje'] }"
            :disabled="disabled"
          />
          <span class="input-group-text">%</span>
        </div>
        <div class="form-text">Se usa sólo si «Para arrancar» está vacío.</div>
        <div class="invalid-feedback d-block">{{ errors['implementaciones.anticipo_porcentaje'] }}</div>
      </div>
    </div>
  </div>
</template>

<script>
import { calculate_start_amount, format_pesos, preview_three_together } from '@/utils/precios_vigentes'

/**
 * Tabla editable de los precios de implementación (gestión, tienda, Agentes y el paquete con el agente de WhatsApp), con la columna
 * «Para arrancar» al lado (monto fijo o anticipo en porcentaje) y el descuento de los tres juntos con su precio
 * de lista y su precio con descuento (suma sólo gestión, tienda y Agentes).
 *
 * Subcomponente de «Precios vigentes»: edita en el lugar el contrato que le pasa el orquestador.
 */
export default {
  name: 'PreciosImplementaciones',
  props: {
    /** Contrato de precios completo (§2.6 del plan). */
    precios: {
      type: Object,
      required: true,
    },
    /** Errores por ruta de campo (cliente y servidor), con cada ítem nombrado por su `clave` (ej. `implementaciones.items.gestion.precio`). */
    errors: {
      type: Object,
      default: function () {
        return {}
      },
    },
    /** Deshabilita los inputs mientras se guarda. */
    disabled: {
      type: Boolean,
      default: false,
    },
  },
  computed: {
    /**
     * Indica si la API mandó `implementaciones.para_arrancar_usd` (C4, puede venir null): con una API vieja
     * que no trae la clave el campo no se muestra, así no se inventa un valor al guardar.
     *
     * @returns {boolean} true si la clave existe en el contrato cargado.
     */
    tiene_para_arrancar_usd() {
      return Object.prototype.hasOwnProperty.call(this.precios.implementaciones, 'para_arrancar_usd')
    },
    /**
     * Vista previa de los tres juntos con lo que se está editando (misma fórmula de la API).
     *
     * @returns {{precio_lista: (number|null), precio: (number|null)}}
     */
    together() {
      return preview_three_together(this.precios.implementaciones)
    },
    /**
     * Indica si hay descuento por combo (mayor que 0): sólo entonces se muestra la fila «Los tres juntos».
     *
     * @returns {boolean} true si el porcentaje de descuento de los tres juntos es mayor que 0.
     */
    has_together_discount() {
      const porcentaje = this.precios.implementaciones.tres_juntos.descuento_porcentaje
      return typeof porcentaje === 'number' && porcentaje > 0
    },
    /**
     * Texto del precio de lista de los tres juntos (la suma de los tres productos).
     *
     * @returns {string} Importe o «—» si falta algún dato.
     */
    list_price_label() {
      return this.together.precio_lista === null ? '—' : format_pesos(this.together.precio_lista)
    },
    /**
     * Texto del precio de los tres juntos con el descuento aplicado.
     *
     * @returns {string} Importe o «—» si falta algún dato.
     */
    together_price_label() {
      return this.together.precio === null ? '—' : format_pesos(this.together.precio)
    },
    /**
     * Texto de «Para arrancar» de los tres juntos: el monto fijo si hay, o el anticipo en porcentaje del precio.
     *
     * @returns {string} Importe o «—» si no se puede calcular.
     */
    together_down_payment_label() {
      const monto = calculate_start_amount(this.together.precio, this.precios.implementaciones.anticipo_porcentaje, this.precios.implementaciones.para_arrancar)
      return monto === null ? '—' : format_pesos(monto)
    },
  },
  methods: {
    /**
     * Texto de «Para arrancar» de una implementación: el monto fijo (el mismo en todas las filas) o, si no hay,
     * el precio por el porcentaje de anticipo.
     *
     * @param {{precio: number}} item Ítem de implementación.
     * @returns {string} Importe formateado o «—» si no se puede calcular (precio o porcentaje incompletos).
     */
    down_payment_label(item) {
      const monto = calculate_start_amount(item.precio, this.precios.implementaciones.anticipo_porcentaje, this.precios.implementaciones.para_arrancar)
      return monto === null ? '—' : format_pesos(monto)
    },
  },
}
</script>

<style scoped>
.precios-tabla {
  min-width: 28rem;
}
.precios-tabla input {
  min-width: 5rem;
}
.precios-calculado {
  white-space: nowrap;
}
</style>
