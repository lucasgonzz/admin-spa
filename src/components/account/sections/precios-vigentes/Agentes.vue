<template>
  <div class="precios-agentes">
    <h3 class="h6 mb-2">Agentes de IA (un solo paquete, mensualidad fija en pesos)</h3>
    <p class="text-muted small mb-2">
      Según el negocio se ofrece el Agente personal, el Agente de WhatsApp o ambos; esa implementación se contrata
      aparte y es independiente del saldo mensual. Lo que cambia es el paquete: cada uno tiene una mensualidad fija
      en pesos y un saldo mensual en dólares para tokens, búsquedas e imágenes. La mensualidad se carga a mano: la
      cotización y la ganancia son sólo referencias y no recalculan las mensualidades cargadas.
    </p>

    <!-- Textos que lee Martín y la landing: qué incluye y para qué sirven los tokens. -->
    <div class="row g-2 mb-2">
      <div class="col-12 col-md-6">
        <label class="form-label small" for="precios_agentes_incluye">Qué incluye</label>
        <textarea
          id="precios_agentes_incluye"
          v-model="precios.agentes.incluye"
          rows="2"
          maxlength="400"
          class="form-control form-control-sm"
          :class="{ 'is-invalid': errors['agentes.incluye'] }"
          :disabled="disabled"
        ></textarea>
        <div class="invalid-feedback d-block">{{ errors['agentes.incluye'] }}</div>
      </div>
      <div class="col-12 col-md-6">
        <label class="form-label small" for="precios_agentes_uso_de_tokens">Para qué sirven los tokens</label>
        <textarea
          id="precios_agentes_uso_de_tokens"
          v-model="precios.agentes.uso_de_tokens"
          rows="2"
          maxlength="400"
          class="form-control form-control-sm"
          :class="{ 'is-invalid': errors['agentes.uso_de_tokens'] }"
          :disabled="disabled"
        ></textarea>
        <div class="invalid-feedback d-block">{{ errors['agentes.uso_de_tokens'] }}</div>
      </div>
    </div>

    <!-- Cotización del dólar, ganancia sobre los tokens y aviso de consumo. -->
    <div class="row g-2 mb-2">
      <div class="col-12 col-sm-6 col-lg-3">
        <label class="form-label small" for="precios_agentes_cotizacion_valor">Cotización del dólar (referencia, no cambia la mensualidad)</label>
        <div class="input-group input-group-sm flex-nowrap">
          <span class="input-group-text">$</span>
          <input
            id="precios_agentes_cotizacion_valor"
            v-model.number="precios.agentes.cotizacion_usd.valor"
            type="number"
            min="0"
            step="0.01"
            class="form-control text-end"
            :class="{ 'is-invalid': errors['agentes.cotizacion_usd.valor'] }"
            :disabled="disabled"
          />
        </div>
        <div class="invalid-feedback d-block">{{ errors['agentes.cotizacion_usd.valor'] }}</div>
      </div>
      <div class="col-12 col-sm-6 col-lg-3">
        <label class="form-label small" for="precios_agentes_cotizacion_referencia">De dónde sale</label>
        <input
          id="precios_agentes_cotizacion_referencia"
          v-model="precios.agentes.cotizacion_usd.referencia"
          type="text"
          maxlength="80"
          class="form-control form-control-sm"
          :class="{ 'is-invalid': errors['agentes.cotizacion_usd.referencia'] }"
          :disabled="disabled"
        />
        <div class="invalid-feedback d-block">{{ errors['agentes.cotizacion_usd.referencia'] }}</div>
      </div>
      <div class="col-12 col-sm-6 col-lg-3">
        <label class="form-label small" for="precios_agentes_cotizacion_fecha">Cotización del día</label>
        <input
          id="precios_agentes_cotizacion_fecha"
          v-model="precios.agentes.cotizacion_usd.fecha"
          type="date"
          class="form-control form-control-sm"
          :class="{ 'is-invalid': errors['agentes.cotizacion_usd.fecha'] }"
          :disabled="disabled"
        />
        <div class="invalid-feedback d-block">{{ errors['agentes.cotizacion_usd.fecha'] }}</div>
      </div>
      <div class="col-12 col-sm-6 col-lg-3">
        <label class="form-label small" for="precios_agentes_ganancia">Ganancia sobre los tokens (%) (referencia, no cambia la mensualidad)</label>
        <div class="input-group input-group-sm flex-nowrap">
          <input
            id="precios_agentes_ganancia"
            v-model.number="precios.agentes.ganancia_porcentaje"
            type="number"
            min="0"
            max="1000"
            step="0.01"
            class="form-control text-end"
            :class="{ 'is-invalid': errors['agentes.ganancia_porcentaje'] }"
            :disabled="disabled"
          />
          <span class="input-group-text">%</span>
        </div>
        <div class="invalid-feedback d-block">{{ errors['agentes.ganancia_porcentaje'] }}</div>
      </div>
      <div class="col-12 col-sm-6 col-lg-3">
        <label class="form-label small" for="precios_agentes_aviso">Aviso de consumo (% de los tokens)</label>
        <div class="input-group input-group-sm flex-nowrap">
          <input
            id="precios_agentes_aviso"
            v-model.number="precios.agentes.aviso_consumo_porcentaje"
            type="number"
            min="1"
            max="100"
            step="1"
            class="form-control text-end"
            :class="{ 'is-invalid': errors['agentes.aviso_consumo_porcentaje'] }"
            :disabled="disabled"
          />
          <span class="input-group-text">%</span>
        </div>
        <div class="invalid-feedback d-block">{{ errors['agentes.aviso_consumo_porcentaje'] }}</div>
      </div>
    </div>

    <!-- Los tres paquetes: nombre, saldo en USD y mensualidad fija en pesos, todos editables. -->
    <div class="table-responsive">
      <table class="table table-sm align-middle precios-tabla mb-1">
        <thead>
          <tr>
            <th scope="col">Paquete</th>
            <th scope="col" class="text-end">Saldo del mes (USD)</th>
            <th scope="col" class="text-end">Mensualidad</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="paquete in precios.agentes.paquetes" :key="paquete.clave">
            <td>
              <input
                v-model="paquete.nombre"
                type="text"
                maxlength="60"
                class="form-control form-control-sm"
                :class="{ 'is-invalid': errors['agentes.paquetes.' + paquete.clave + '.nombre'] }"
                :aria-label="'Nombre del paquete ' + paquete.clave"
                :disabled="disabled"
              />
              <div class="invalid-feedback d-block">{{ errors['agentes.paquetes.' + paquete.clave + '.nombre'] }}</div>
            </td>
            <td>
              <div class="input-group input-group-sm flex-nowrap">
                <span class="input-group-text">USD</span>
                <input
                  v-model.number="paquete.tokens_usd"
                  type="number"
                  min="0"
                  step="0.0001"
                  class="form-control text-end"
                  :class="{ 'is-invalid': errors['agentes.paquetes.' + paquete.clave + '.tokens_usd'] }"
                  :aria-label="'Saldo del mes en dólares, paquete ' + paquete.nombre"
                  :disabled="disabled"
                />
              </div>
              <div class="invalid-feedback d-block">{{ errors['agentes.paquetes.' + paquete.clave + '.tokens_usd'] }}</div>
            </td>
            <!-- Mensualidad fija en pesos: se edita y no se recalcula por cotización ni ganancia. -->
            <td>
              <div class="input-group input-group-sm flex-nowrap">
                <span class="input-group-text">$</span>
                <input
                  v-model.number="paquete.mensualidad"
                  type="number"
                  min="0"
                  step="1"
                  class="form-control text-end"
                  :class="{ 'is-invalid': errors['agentes.paquetes.' + paquete.clave + '.mensualidad'] }"
                  :aria-label="'Mensualidad en pesos, paquete ' + paquete.nombre"
                  :disabled="disabled"
                />
                <span class="input-group-text">por mes</span>
              </div>
              <div class="invalid-feedback d-block">{{ errors['agentes.paquetes.' + paquete.clave + '.mensualidad'] }}</div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="text-muted small mb-0">
      Al guardar, la pantalla muestra lo que confirma el servidor.
    </p>
  </div>
</template>

<script>
/**
 * Bloque de Agentes de IA: cotización del dólar y ganancia (referencia), aviso de consumo, textos y tabla de los
 * tres paquetes (inicial, pro y max) con su saldo mensual en USD y su mensualidad fija en pesos, editable.
 *
 * Subcomponente de «Precios vigentes»: edita en el lugar el contrato que le pasa el orquestador. La mensualidad
 * NO se calcula con la cotización; al guardar, el orquestador reemplaza el contrato por lo que devuelve la API.
 */
export default {
  name: 'PreciosAgentes',
  props: {
    /** Contrato de precios completo (§2.6 del plan, versión 2). */
    precios: {
      type: Object,
      required: true,
    },
    /** Errores por ruta de campo (cliente y servidor), con cada paquete nombrado por su `clave` (ej. `agentes.paquetes.pro.tokens_usd`). */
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
}
</script>

<style scoped>
.precios-tabla {
  min-width: 28rem;
}
.precios-tabla input {
  min-width: 5rem;
}
</style>
