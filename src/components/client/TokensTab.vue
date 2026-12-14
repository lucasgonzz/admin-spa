<template>
  <div class="p-3 tokens-tab">
    <!-- Sin cliente guardado todavía: no hay id al que pedirle el consumo -->
    <p v-if="!record || !record.id" class="text-muted small fst-italic mb-0">
      Guardá el cliente primero para ver su consumo de IA.
    </p>

    <template v-else>
      <!-- ============================================================ -->
      <!-- Paquete de IA del cliente. El paquete define el tope de       -->
      <!-- tokens/mes e interacciones/día que se empujan a su instancia  -->
      <!-- al asignarlo, y acá se ve en la misma solapa que el consumo   -->
      <!-- real contra ese tope. "Sincronizar ahora" asigna el paquete   -->
      <!-- elegido y lo empuja al sistema del cliente en un solo paso.   -->
      <!-- Va fuera del bloque de carga del consumo: su estado sale del  -->
      <!-- `record`, así que se ve aunque el GET del consumo falle.      -->
      <!-- ============================================================ -->
      <div class="card border-0 tokens-panel mb-4">
        <div class="card-body">
          <p class="tokens-panel__titulo mb-3">Paquete de IA para el chat</p>

          <div v-if="cargando_paquetes" class="text-muted small">
            <span class="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true" />
            Cargando paquetes...
          </div>

          <template v-else>
            <div class="row g-3 align-items-end">
              <div class="col-12 col-md-7">
                <label class="form-label small text-muted mb-1 d-block">Paquete asignado</label>
                <select v-model="ai_plan_id_elegido" class="form-select form-select-sm">
                  <option :value="null">Sin paquete (sin tope)</option>
                  <option v-for="paquete in paquetes_para_select" :key="paquete.id" :value="paquete.id">
                    {{ paquete.nombre }} — {{ precio_del_paquete_visible(paquete) }}{{ paquete.activo ? '' : ' (dado de baja)' }}
                  </option>
                </select>
              </div>

              <div class="col-12 col-md-5 d-flex">
                <button
                  type="button"
                  class="btn btn-outline-primary btn-sm"
                  :disabled="sincronizando"
                  @click="sincronizar_plan"
                >
                  <span
                    v-if="sincronizando"
                    class="spinner-border spinner-border-sm me-1"
                    role="status"
                    aria-hidden="true"
                  />
                  Sincronizar ahora
                </button>
              </div>
            </div>

            <!-- Con tope de gasto se muestra ése y no el de tokens, que del lado del cliente ya no corta. -->
            <p v-if="paquete_elegido_obj" class="tokens-tabla__nota mb-0 mt-2">
              Tope:
              <template v-if="tope_gasto_elegido > 0">{{ precio_visible(tope_gasto_elegido) }} de gasto/mes (reemplaza al de tokens)</template>
              <template v-else>{{ tope_visible(paquete_elegido_obj.tope_tokens_mensual) }} tokens/mes</template>
              ·
              {{ tope_visible(paquete_elegido_obj.tope_interacciones_diarias) }} interacciones/día ·
              {{ tope_busquedas_visible(paquete_elegido_obj.tope_busquedas_web_diarias) }} búsquedas por código de barras/día.
            </p>
            <p v-else class="tokens-tabla__nota mb-0 mt-2">
              Sin paquete asignado: el sistema del cliente no corta por tope.
            </p>

            <!-- ============================================================ -->
            <!-- Gasto del mes contra el tope (misión plan-ia-por-gasto,       -->
            <!-- 2/11/2026). Solo aparece si el paquete tiene tope de gasto:   -->
            <!-- sin él, esta solapa queda exactamente como estaba. El número  -->
            <!-- sale del espejo del admin, así que puede ir atrás del que     -->
            <!-- corta en el sistema del cliente, y el pie lo dice.            -->
            <!-- ============================================================ -->
            <div v-if="muestra_gasto_del_mes" class="tokens-gasto mt-3">
              <div class="d-flex flex-wrap justify-content-between align-items-baseline column-gap-3">
                <span class="tokens-gasto__rotulo">Gasto de este mes</span>
                <span class="tokens-gasto__valor">
                  {{ costo_visible(gasto_del_mes.costo_usd) }} de {{ precio_visible(tope_gasto_elegido) }}<template v-if="porcentaje_del_tope !== null"> ({{ porcentaje_del_tope }} %)</template>
                </span>
              </div>

              <div
                class="progress tokens-gasto__barra mt-1"
                role="progressbar"
                aria-label="Gasto de este mes contra el tope del paquete"
                :aria-valuenow="ancho_de_la_barra"
                aria-valuemin="0"
                aria-valuemax="100"
              >
                <div class="progress-bar" :class="clase_de_la_barra" :style="{ width: ancho_de_la_barra + '%' }" />
              </div>

              <p class="tokens-tabla__nota mb-0 mt-1">
                Del {{ dia_corto(gasto_del_mes.desde) }} al {{ dia_corto(gasto_del_mes.hasta) }}, según la última
                recolección. El sistema del cliente corta con su propia cuenta, al momento.
              </p>
              <p v-if="renglon_serper_del_mes" class="tokens-tabla__nota mb-0 mt-1">
                El gasto incluye {{ usd_serper_visible(renglon_serper_del_mes.costo_usd) }} de búsquedas en internet.
              </p>
              <p v-if="renglon_imagenes_del_mes" class="tokens-tabla__nota mb-0 mt-1">
                El gasto incluye {{ usd_serper_visible(renglon_imagenes_del_mes.costo_usd) }} de imágenes generadas.
              </p>
              <p v-if="gasto_modelos_sin_precio_texto" class="tokens-tabla__nota mb-0 mt-1">
                No incluye {{ gasto_modelos_sin_precio_texto }}: sin precio cargado. El sistema del cliente los
                cuenta a la tarifa más cara, así que allá el gasto puede dar más alto.
              </p>
            </div>

            <!-- Búsquedas en internet (Serper) del mes: misión serper-cobro-por-negocio. Se muestra con o sin  -->
            <!-- tope siempre que admin-api mande `gasto_del_mes.serper`; con un admin-api viejo no aparece.    -->
            <p v-if="renglon_serper_del_mes" class="tokens-serper-mes mt-3 mb-0">
              <span class="tokens-gasto__rotulo">Búsquedas en internet este mes:</span>
              <span class="tokens-gasto__valor">
                {{ numero(renglon_serper_del_mes.consultas) }}
                {{ renglon_serper_del_mes.consultas === 1 ? 'consulta' : 'consultas' }}
                · {{ usd_serper_visible(renglon_serper_del_mes.costo_usd) }}
              </span>
            </p>

            <!-- Imágenes de OpenAI del mes (misión saldo-mensual-agentes): salen del mismo saldo. Sólo si admin-api -->
            <!-- manda `gasto_del_mes.imagenes`; con un admin-api viejo no aparece.                                  -->
            <p v-if="renglon_imagenes_del_mes" class="tokens-serper-mes mt-2 mb-0">
              <span class="tokens-gasto__valor">{{ texto_imagenes_del_mes }}</span>
              <span v-if="renglon_imagenes_del_mes.sin_uso_informado > 0" class="tokens-tabla__nota">
                ({{ renglon_imagenes_del_mes.sin_uso_informado }} sin consumo informado, a costo estimado)
              </span>
            </p>
            <p v-if="texto_tokens_imagenes_del_mes" class="tokens-tabla__nota mt-1 mb-0">
              Consumo real de imágenes: {{ texto_tokens_imagenes_del_mes }}
            </p>

            <div class="mt-3">
              <p class="mb-1 small text-muted">{{ plan_sync_texto }}</p>

              <div v-if="plan_sync_status === 'no_soportado'" class="alert alert-warning py-2 small mb-0">
                <strong>Este cliente todavía no acepta el plan por sincronización.</strong>
                Su sistema no conoce el endpoint que recibe el paquete (versión vieja), así que el
                tope no se aplica todavía y el cliente sigue sin límite. El paquete queda asignado y
                se aplica solo cuando el cliente se actualice.
              </div>

              <div v-else-if="plan_sync_status === 'failed'" class="alert alert-danger py-2 small mb-0">
                {{ plan_sync_message || 'La última sincronización del plan falló.' }}
              </div>

              <!-- Activación automática de Agentes de IA al asignar el paquete: se activó, o el motivo de que no -->
              <div
                v-if="agentes_ia_resultado"
                class="alert py-2 small mb-0"
                :class="[
                  agentes_ia_resultado.estado === 'ok' ? 'alert-success' : 'alert-warning',
                  plan_sync_status === 'no_soportado' || plan_sync_status === 'failed' ? 'mt-2' : '',
                ]"
                role="status"
              >
                <template v-if="agentes_ia_resultado.estado === 'ok'">
                  <strong>Se activó Agentes de IA</strong> en el sistema del cliente junto con el paquete.
                </template>
                <template v-else-if="agentes_ia_resultado.estado === 'version_vieja'">
                  <strong>El paquete quedó asignado, pero Agentes de IA no se activó.</strong>
                  {{ agentes_ia_resultado.mensaje }}
                  Primero hay que actualizar el sistema del cliente; después se activa desde la solapa Extensiones.
                </template>
                <template v-else>
                  <strong>El paquete quedó asignado, pero Agentes de IA no se activó.</strong>
                  {{ agentes_ia_resultado.mensaje }}
                  Cuando se resuelva, se activa con el botón de la solapa Extensiones.
                </template>
              </div>
            </div>
          </template>
        </div>
      </div>

      <ImagePlanCard :key="record.id" :client-id="record.id" />

    <!-- Carga inicial -->
    <div v-if="loading" class="text-center py-4">
      <span class="spinner-border spinner-border-sm text-primary" role="status" aria-hidden="true" />
      <p class="text-muted small mt-2 mb-0">Cargando consumo...</p>
    </div>

    <!-- Error de carga -->
    <div v-else-if="load_error" class="alert alert-danger py-2 small mb-0">
      {{ load_error }}
    </div>

    <div v-else class="tokens-cuerpo">
      <!-- ============================================================ -->
      <!-- Qué inteligencia eligió el dueño (misión proveedores-ia-     -->
      <!-- deepseek, 22/9/2026). Es la foto de la última recolección,   -->
      <!-- no depende del rango, y por eso va arriba del período.       -->
      <!--                                                              -->
      <!-- 🔴 Un cliente con la versión anterior no informa nada y se   -->
      <!-- dice con todas las letras: null NO se muestra como "Claude", -->
      <!-- porque adivinar el default del sistema del cliente desde     -->
      <!-- acá sería inventar un dato.                                  -->
      <!-- ============================================================ -->
      <p class="tokens-config mb-4">
        <span class="tokens-config__rotulo">Modelo elegido:</span>
        <template v-if="configuracion.proveedor">
          <span class="tokens-config__valor">
            {{ nombre_proveedor(configuracion.proveedor) }}<template v-if="configuracion.pensamiento"> · {{ nombre_pensamiento(configuracion.pensamiento) }}</template>
          </span>
          <span v-if="configuracion.modelo" class="tokens-config__modelo">(<code>{{ configuracion.modelo }}</code>)</span>
        </template>
        <span v-else class="tokens-config__vacio">
          Todavía no informó qué modelo usa (versión anterior del sistema).
        </span>
      </p>

      <!-- ============================================================ -->
      <!-- Rango del período. Los tres atajos cubren el 99% de las      -->
      <!-- consultas; las fechas a mano quedan para el caso puntual.    -->
      <!-- ============================================================ -->
      <div class="d-flex flex-wrap align-items-end gap-3 mb-4">
        <div>
          <label class="form-label small text-muted mb-1 d-block">Período</label>
          <div class="btn-group btn-group-sm" role="group">
            <button
              v-for="opcion in atajos"
              :key="opcion.dias"
              type="button"
              class="btn"
              :class="dias_elegidos === opcion.dias ? 'btn-dark' : 'btn-outline-secondary'"
              @click="elegir_atajo(opcion.dias)"
            >
              {{ opcion.label }}
            </button>
          </div>
        </div>

        <div>
          <label class="form-label small text-muted mb-1">Desde</label>
          <input v-model="desde" type="date" class="form-control form-control-sm" @change="fechas_a_mano" />
        </div>

        <div>
          <label class="form-label small text-muted mb-1">Hasta</label>
          <input v-model="hasta" type="date" class="form-control form-control-sm" @change="fechas_a_mano" />
        </div>

        <button
          type="button"
          class="btn btn-outline-primary btn-sm"
          :disabled="recargando"
          @click="cargar_consumo(true)"
        >
          <span
            v-if="recargando"
            class="spinner-border spinner-border-sm me-1"
            role="status"
            aria-hidden="true"
          />
          Ver
        </button>
      </div>

      <!-- ============================================================ -->
      <!-- Los tres números grandes. Sin colores ni iconos: el dato es  -->
      <!-- el dato.                                                     -->
      <!-- ============================================================ -->
      <div class="row g-3 mb-4">
        <div class="col-12 col-md-4">
          <div class="card h-100 border-0 tokens-cifra">
            <div class="card-body">
              <p class="tokens-cifra__rotulo mb-1">Costo estimado</p>
              <p class="tokens-cifra__valor mb-0">{{ costo_visible(totales.costo_usd) }}</p>
              <p v-if="hay_sin_precio" class="tokens-cifra__pie mb-0">
                No incluye {{ modelos_sin_precio_texto }}: sin precio cargado.
              </p>
            </div>
          </div>
        </div>

        <div class="col-6 col-md-4">
          <div class="card h-100 border-0 tokens-cifra">
            <div class="card-body">
              <p class="tokens-cifra__rotulo mb-1">Tokens</p>
              <p class="tokens-cifra__valor mb-0">{{ numero(totales.tokens) }}</p>
              <!-- En dos renglones y no separados por un punto: a 360px de ancho la línea única
                   se parte por la mitad de un número y se lee como si fueran tres cifras. -->
              <p class="tokens-cifra__pie mb-0">
                <span class="d-block">{{ numero(totales.input_tokens) }} de entrada</span>
                <span class="d-block">{{ numero(totales.output_tokens) }} de salida</span>
              </p>
            </div>
          </div>
        </div>

        <div class="col-6 col-md-4">
          <div class="card h-100 border-0 tokens-cifra">
            <div class="card-body">
              <p class="tokens-cifra__rotulo mb-1">Llamadas</p>
              <p class="tokens-cifra__valor mb-0">{{ numero(totales.llamadas) }}</p>
              <p class="tokens-cifra__pie mb-0">{{ dias_del_rango.length }} días</p>
            </div>
          </div>
        </div>
      </div>

      <!-- ============================================================ -->
      <!-- Gasto en embeddings de OpenAI, con nombre propio. Ya está     -->
      <!-- sumado en las tres cifras de arriba: acá sólo se desglosa.   -->
      <!-- ============================================================ -->
      <div class="card border-0 tokens-panel mb-4">
        <div class="card-body">
          <p class="tokens-panel__titulo mb-3">Embeddings (OpenAI)</p>

          <p v-if="!resumen_embeddings.hay_consumo" class="text-muted small fst-italic mb-0">
            Sin consumo de embeddings en el período.
          </p>

          <div v-else>
            <div class="row g-3">
              <div class="col-12 col-md-4">
                <p class="tokens-cifra__rotulo mb-1">Total</p>
                <p class="tokens-embeddings__valor mb-0">{{ costo_visible(resumen_embeddings.costo_usd) }}</p>
                <!-- En dos renglones: a 360px una línea única se parte por la mitad de un número. -->
                <p class="tokens-cifra__pie mb-0">
                  <span class="d-block">{{ numero(resumen_embeddings.tokens) }} tokens</span>
                  <span class="d-block">{{ numero(resumen_embeddings.llamadas) }} llamadas</span>
                </p>
              </div>
              <div class="col-6 col-md-4">
                <p class="tokens-cifra__rotulo mb-1">Indexar catálogo</p>
                <p class="tokens-embeddings__valor mb-0">{{ resumen_embeddings.indexar ? costo_visible(resumen_embeddings.indexar.costo_usd) : '—' }}</p>
                <p class="tokens-cifra__pie mb-0">
                  {{ resumen_embeddings.indexar ? numero(resumen_embeddings.indexar.tokens) + ' tokens' : 'sin consumo' }}
                </p>
              </div>
              <div class="col-6 col-md-4">
                <p class="tokens-cifra__rotulo mb-1">Búsqueda</p>
                <p class="tokens-embeddings__valor mb-0">{{ resumen_embeddings.busqueda ? costo_visible(resumen_embeddings.busqueda.costo_usd) : '—' }}</p>
                <p class="tokens-cifra__pie mb-0">
                  {{ resumen_embeddings.busqueda ? numero(resumen_embeddings.busqueda.tokens) + ' tokens' : 'sin consumo' }}
                </p>
              </div>
            </div>

            <p v-if="resumen_embeddings.otros.length > 0" class="tokens-tabla__nota mb-0 mt-2">
              Otros:
              <span v-for="(parte, indice) in resumen_embeddings.otros" :key="parte.proceso">
                {{ indice > 0 ? ', ' : '' }}{{ parte.nombre }} {{ numero(parte.tokens) }} tokens · {{ costo_visible(parte.costo_usd) }}
              </span>
            </p>

            <p
              v-if="resumen_embeddings.modelos_sin_precio.length > 0 && (resumen_embeddings.costo_parcial || resumen_embeddings.costo_usd === null)"
              class="tokens-tabla__nota mb-0 mt-2"
            >
              No incluye {{ resumen_embeddings.modelos_sin_precio.join(', ') }}: sin precio cargado.
            </p>

            <p class="tokens-tabla__nota mb-0 mt-2">
              Indexar catálogo: los vectores de cada artículo para buscarlo por significado.
              Búsqueda: uno por cada consulta, por ejemplo cada respuesta del agente de WhatsApp.
              Ya están sumados en el total de arriba.
            </p>
          </div>
        </div>
      </div>

      <!-- ============================================================ -->
      <!-- Serie por día. Barras con divs: no se estrena una librería   -->
      <!-- de gráficos para una serie diaria.                           -->
      <!-- ============================================================ -->
      <div class="card border-0 tokens-panel mb-4">
        <div class="card-body">
          <p class="tokens-panel__titulo mb-3">Por día</p>

          <p v-if="!hay_consumo" class="text-muted small fst-italic mb-0">
            Sin consumo registrado en este período.
          </p>

          <div v-else class="tokens-serie">
            <div
              v-for="dia in dias_del_rango"
              :key="dia.fecha"
              class="tokens-serie__col"
              :title="titulo_del_dia(dia)"
            >
              <div class="tokens-serie__pista">
                <div class="tokens-serie__barra" :style="{ height: alto_de(dia) }" />
              </div>
              <span class="tokens-serie__dia">{{ dia_corto(dia.fecha) }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- ============================================================ -->
      <!-- Los dos desgloses: por acción (lo que pidió Lucas) y por     -->
      <!-- modelo (donde se ve si el gasto está bien repartido).        -->
      <!-- ============================================================ -->
      <div class="row g-3 mb-4">
        <div class="col-12 col-lg-6">
          <div class="card border-0 tokens-panel h-100">
            <div class="card-body">
              <p class="tokens-panel__titulo mb-3">Por acción</p>

              <p v-if="por_proceso.length === 0" class="text-muted small fst-italic mb-0">
                Sin datos.
              </p>

              <div v-else class="table-responsive">
                <table class="table table-sm align-middle mb-0 tokens-tabla">
                  <thead>
                    <tr>
                      <th>Acción</th>
                      <th class="text-end">Llamadas</th>
                      <th class="text-end">Tokens</th>
                      <th class="text-end">Costo</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="fila in por_proceso" :key="fila.proceso">
                      <td :title="fila.proceso">{{ nombre_de_proceso(fila.proceso) }}</td>
                      <td class="text-end">{{ numero(fila.llamadas) }}</td>
                      <td class="text-end">{{ numero(fila.tokens) }}</td>
                      <td class="text-end">{{ costo_visible(fila.costo_usd) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        <div class="col-12 col-lg-6">
          <div class="card border-0 tokens-panel h-100">
            <div class="card-body">
              <p class="tokens-panel__titulo mb-3">Por modelo</p>

              <p v-if="por_modelo.length === 0" class="text-muted small fst-italic mb-0">
                Sin datos.
              </p>

              <div v-else class="table-responsive">
                <table class="table table-sm align-middle mb-0 tokens-tabla">
                  <thead>
                    <tr>
                      <th>Modelo</th>
                      <th class="text-end">Tokens</th>
                      <th class="text-end">Costo</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="fila in por_modelo" :key="fila.modelo + '|' + fila.proveedor">
                      <td>
                        <span class="d-block">{{ fila.modelo || '(sin modelo)' }}</span>
                        <span class="tokens-tabla__nota">{{ fila.proveedor }}</span>
                      </td>
                      <td class="text-end">{{ numero(fila.tokens) }}</td>
                      <td class="text-end">
                        <span v-if="fila.tiene_precio">{{ costo_visible(fila.costo_usd) }}</span>
                        <span v-else class="tokens-tabla__nota">sin precio cargado</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- ============================================================ -->
      <!-- Quién lo gastó, y con qué modelo.                            -->
      <!--                                                              -->
      <!-- La plata sale del corte por persona y modelo, que el         -->
      <!-- sistema del cliente informa desde proveedores-ia-deepseek.   -->
      <!-- Un cliente con la versión anterior sigue viéndose como       -->
      <!-- antes —tokens y llamadas, guion en el costo— y el pie lo     -->
      <!-- dice. 🔴 Lo que NO se hace en ningún caso es repartir el     -->
      <!-- costo total en proporción a los tokens: sería inventar un    -->
      <!-- número que parece medido. Y una persona con un modelo sin    -->
      <!-- precio cargado queda SIN costo total, no con la suma de los  -->
      <!-- otros: cero es "no costó nada", un guion es "no sé".         -->
      <!--                                                              -->
      <!-- Las sub-filas por modelo van siempre visibles y atenuadas,   -->
      <!-- sin botón de "ver modelos": son una o dos por persona, y un  -->
      <!-- toggle es un estado más para esconder lo que se vino a ver.  -->
      <!-- ============================================================ -->
      <div class="card border-0 tokens-panel mb-4">
        <div class="card-body">
          <p class="tokens-panel__titulo mb-3">Por persona</p>

          <p v-if="por_persona.length === 0" class="text-muted small fst-italic mb-0">
            Sin datos por persona en este período.
          </p>

          <div v-else>
            <div class="table-responsive">
              <table class="table table-sm align-middle mb-0 tokens-tabla">
                <thead>
                  <tr>
                    <th>Persona</th>
                    <th class="text-end">Llamadas</th>
                    <th class="text-end">Tokens</th>
                    <th class="text-end">Costo (USD)</th>
                  </tr>
                </thead>
                <tbody>
                  <template v-for="fila in por_persona" :key="clave_de_persona(fila)">
                    <tr>
                      <td>
                        {{ fila.nombre }}
                        <span v-if="etiqueta_de_rol(fila)" class="badge bg-light text-dark border ms-1">{{ etiqueta_de_rol(fila) }}</span>
                        <span v-if="fila.es_automatico" class="tokens-tabla__nota d-block">
                          embeddings del catálogo, informes por comando y demás tareas sin nadie atrás
                        </span>
                      </td>
                      <td class="text-end">{{ numero(fila.llamadas) }}</td>
                      <td class="text-end">{{ numero(fila.tokens) }}</td>
                      <td class="text-end">
                        <!-- Sin corte por modelo: guion. Con corte pero un modelo sin precio: se
                             dice. Con todo: la plata. Y si el corte por modelo no cubre todas las
                             llamadas de la persona, el importe es PARCIAL y se dice cuántas cubre:
                             sin eso, US$ 0,60 al lado de 3M tokens se lee como el total. -->
                        <span v-if="!tiene_modelos(fila)">—</span>
                        <template v-else>
                          <span v-if="tiene_costo(fila)">{{ costo_visible(fila.costo_usd) }}</span>
                          <span v-else class="tokens-tabla__nota">sin precio cargado</span>
                          <span v-if="fila.cobertura_parcial" class="tokens-tabla__nota d-block">
                            (parcial: {{ numero(fila.llamadas_costeadas) }} de {{ numero(fila.llamadas) }} llamadas)
                          </span>
                        </template>
                      </td>
                    </tr>
                    <tr
                      v-for="modelo in modelos_de(fila)"
                      :key="clave_de_persona(fila) + '|' + modelo.proveedor + '|' + modelo.modelo"
                      class="tokens-tabla__subfila"
                    >
                      <td>
                        <!-- Proveedor y modelo en dos renglones: a 360px un id como
                             `deepseek-v4-pro` al lado del nombre del proveedor no entra. -->
                        <span class="tokens-tabla__subfila-proveedor d-block">{{ nombre_proveedor(modelo.proveedor) }}</span>
                        <code class="tokens-tabla__modelo">{{ modelo.modelo || '(sin modelo)' }}</code>
                      </td>
                      <td class="text-end">{{ numero(modelo.llamadas) }}</td>
                      <td class="text-end">{{ numero(modelo.tokens) }}</td>
                      <td class="text-end">
                        <span v-if="modelo.tiene_precio">{{ costo_visible(modelo.costo_usd) }}</span>
                        <span v-else class="tokens-tabla__nota">sin precio cargado</span>
                      </td>
                    </tr>
                  </template>
                </tbody>
              </table>
            </div>

            <p v-if="informa_modelo_por_persona" class="tokens-tabla__nota mb-0 mt-2">
              La plata sale del corte por modelo que informa el sistema del cliente; un modelo sin
              precio cargado deja la persona sin costo total.
            </p>
            <p v-else class="tokens-tabla__nota mb-0 mt-2">
              Este corte va en tokens, no en dólares: el sistema del cliente no informa con qué
              modelo gastó cada persona, y sin el modelo no hay precio que aplicar.
            </p>
            <!-- El caso real del mes posterior a que el cliente se actualiza: el corte por persona
                 ya cubre los 30 días y el corte por modelo recién los últimos. -->
            <p v-if="hay_cobertura_parcial" class="tokens-tabla__nota mb-0 mt-1">
              Hay personas con plata parcial: el corte por modelo empezó a llegar después que el
              corte por persona. Se completa solo con la recolección nocturna, o ahora con Traer
              ahora.
            </p>
          </div>
        </div>
      </div>

      <!-- ============================================================ -->
      <!-- Estado de la recolección + "Traer ahora".                    -->
      <!--                                                              -->
      <!-- 🔴 El cartel de `no_soportado` no es decorativo: sin él, un  -->
      <!-- cliente con una versión vieja se ve EXACTAMENTE igual que    -->
      <!-- uno que no gastó nada, y la conclusión equivocada ("este     -->
      <!-- cliente no usa la IA") no tiene cómo corregirse sola.        -->
      <!-- ============================================================ -->
      <div class="card border-0 tokens-panel">
        <div class="card-body">
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div>
              <p class="tokens-panel__titulo mb-1">Recolección</p>
              <p class="mb-0 small text-muted">{{ sync_texto }}</p>
            </div>

            <button
              type="button"
              class="btn btn-outline-primary btn-sm"
              :disabled="trayendo || no_soportado_en_esta_sesion"
              @click="traer_ahora"
            >
              <span
                v-if="trayendo"
                class="spinner-border spinner-border-sm me-1"
                role="status"
                aria-hidden="true"
              />
              Traer ahora
            </button>
          </div>

          <div v-if="sync_status === 'no_soportado'" class="alert alert-warning py-2 small mt-3 mb-0">
            <strong>Este cliente todavía no tiene la versión que informa el consumo.</strong>
            Su sistema no conoce el endpoint que trae los tokens, así que lo que se ve acá es lo que
            se haya podido traer antes (o nada). Se arregla solo cuando el cliente se actualice.
          </div>

          <div v-else-if="sync_status === 'failed'" class="alert alert-danger py-2 small mt-3 mb-0">
            {{ sync_message || 'La última recolección falló.' }}
          </div>

          <p v-if="nota_refresco" class="text-muted small fst-italic mt-3 mb-0">
            {{ nota_refresco }}
          </p>
        </div>
      </div>
    </div>
    </template>
  </div>
</template>

<script>
import api, { resolve_error_message } from '@/utils/axios'
import { nombre_proveedor, nombre_pensamiento } from '@/utils/ia'
import ImagePlanCard from './ImagePlanCard.vue'
import { etiqueta_de_rol } from './tokens/rol_de_persona'
import { renglon_serper, usd_serper_visible } from './tokens/serper_del_mes'
import { renglon_imagenes, texto_renglon_imagenes, texto_tokens_imagenes, tokens_reales_imagenes, precio_del_paquete_visible } from './tokens/imagenes_del_mes'
import { nombre_de_proceso, resumen_de_embeddings } from './tokens/procesos_ia'

/**
 * Pestaña "Tokens" del detalle del cliente (admin-spa).
 *
 * Muestra cuánto gastó ese cliente en IA: qué inteligencia eligió su dueño, el total en dólares y
 * en tokens, la serie por día, el desglose por acción, por modelo y por persona (con el costo de
 * cada persona abierto por modelo cuando el cliente lo informa), y el estado de la última
 * recolección, con un botón para traerla a mano.
 *
 * Tres cosas que NO se hacen acá, a propósito:
 *
 *  1. **No se calcula ningún costo en el front.** La tabla de precios vive en el admin-api y viaja
 *     ya aplicada. Si el precio de un modelo cambia, cambia en un solo lugar. Vale también para el
 *     costo por persona: la suma de sus modelos la hace el backend, y decide él cuándo es null.
 *  2. **No se estrena una librería de gráficos.** Las barras por día son divs con alto porcentual:
 *     alcanza de sobra para una serie diaria y no le agrega peso ni riesgo al build.
 *  3. **No se inventa un costo cero.** Un modelo sin precio cargado llega con `costo_usd: null` y
 *     se muestra como "sin precio cargado". Cero significaría que no costó nada. Y un cliente que
 *     todavía no informa el modelo por persona llega con `costo_usd: null` y `modelos: []` en cada
 *     persona: guion, no cero.
 *
 * El GET lee del espejo local del admin y no sale a la red, así que abrir la pestaña es barato. El
 * único camino que le pega al sistema del cliente es "Traer ahora", y por eso tiene su propio
 * spinner y su propio estado.
 *
 * El gasto del mes contra el tope del paquete (misión plan-ia-por-gasto, 2/11/2026) respeta el punto 1:
 * el gasto viene calculado del backend y acá solo se lo compara con el tope del paquete elegido. Se
 * apoya en el mes calendario, no en el período de los atajos, porque ésa es la ventana del tope.
 */
export default {
  name: 'ClientTokensTab',
  components: { ImagePlanCard },
  props: {
    /** Cliente actualmente abierto en el modal de detalle de ResourceView. */
    record: { type: Object, default: null },
  },
  data() {
    return {
      // true mientras se hace la carga inicial (muestra el esqueleto entero).
      loading: false,
      // true mientras se recarga por un cambio de rango (no tapa lo que ya está en pantalla).
      recargando: false,
      // true mientras corre "Traer ahora".
      trayendo: false,
      // Mensaje de error de la carga (null = sin error).
      load_error: null,
      // Extremos del rango, en AAAA-MM-DD.
      desde: '',
      hasta: '',
      // Atajo activo, o null cuando las fechas se tocaron a mano.
      dias_elegidos: 30,
      // Totales del período, tal como los manda el backend.
      totales: {
        llamadas: 0,
        tokens: 0,
        costo_usd: 0,
        input_tokens: 0,
        output_tokens: 0,
        cache_creation_input_tokens: 0,
        cache_read_input_tokens: 0,
        modelos_sin_precio: [],
      },
      // Serie por día: [{ fecha, llamadas, tokens, costo_usd, ... }].
      por_dia: [],
      // Desglose por acción, ya ordenado por costo desde el backend.
      por_proceso: [],
      // Desglose por modelo, con `tiene_precio` resuelto por el backend.
      por_modelo: [],
      /*
       * Desglose por persona, ya plegado y ordenado por el backend. Cada fila trae `costo_usd`
       * (null si el cliente no informa el corte por modelo o si algún modelo no tiene precio),
       * `modelos[]` con el desglose (vacío para un cliente de versión anterior),
       * `cobertura_parcial` + `llamadas_costeadas` (cuando el corte por modelo no cubre todas las
       * llamadas del corte por persona) y `tiene_precio_completo` (true solo cuando la plata es
       * toda la verdad). Ver el panel "Por persona".
       */
      por_persona: [],
      /*
       * true cuando el sistema del cliente informó al menos una fila del corte por persona y
       * modelo en el rango: es lo que decide el texto del pie de "Por persona". Un cliente con la
       * versión anterior lo trae en false (o directamente no lo trae, con la API vieja).
       */
      informa_modelo_por_persona: false,
      /*
       * Qué inteligencia eligió el dueño, según la última recolección: proveedor (anthropic |
       * deepseek), pensamiento (agil | equilibrado | profundo) y el id del modelo del asistente.
       * Los tres en null = el cliente nunca lo informó (versión anterior del sistema).
       */
      configuracion: {
        proveedor: null,
        pensamiento: null,
        modelo: null,
      },
      /*
       * Gasto del mes calendario en curso, tal como lo manda el backend: { desde, hasta, costo_usd,
       * modelos_sin_precio }. No depende del período elegido. null = todavía no llegó, o el GET falló,
       * o la API es anterior: en los tres casos no se muestra el bloque.
       */
      gasto_del_mes: null,
      // Estado persistido de la última recolección.
      sync_status: null,
      sync_message: '',
      sync_synced_at: null,
      /*
       * 🔴 Se deshabilita el botón solo cuando el `no_soportado` lo devolvió un intento de ESTA
       * sesión (molde: MensualidadTab). El estado persistido puede ser de hace días y el cliente
       * puede haberse actualizado desde entonces: dejarlo deshabilitado para siempre obligaría a
       * esperar a la corrida de la noche para poder siquiera probar.
       */
      no_soportado_en_esta_sesion: false,
      // Aviso cuando el refresco a mano tuvo que recortar el rango (lo manda el backend).
      nota_refresco: '',
      // ---- Paquete de IA del cliente (misión foto-sucursal-y-asistente-configurable, 17/9/2026) ----
      // Paquetes disponibles (GET /ai-plan) para el <select> de asignación.
      paquetes: [],
      // true mientras se cargan los paquetes.
      cargando_paquetes: false,
      // Id del paquete elegido en el <select> (null = sin paquete).
      ai_plan_id_elegido: null,
      // true mientras corre "Sincronizar ahora" (POST client/{id}/ai-plan).
      sincronizando: false,
      // Estado de la última sincronización del plan (columnas del cliente): success | no_soportado | failed.
      plan_sync_status: null,
      plan_sync_message: '',
      plan_synced_at: null,
      // Resultado de la activación automática de «Agentes de IA» de la ÚLTIMA asignación de un paquete
      // ({ estado, mensaje, activa }); null = esa asignación no intentó activarla (quitó el paquete o dejó el mismo).
      agentes_ia_resultado: null,
      // Atajos de período. Tres alcanzan: el mes es el corte natural del gasto.
      atajos: [
        { dias: 7, label: '7 días' },
        { dias: 30, label: '30 días' },
        { dias: 90, label: '90 días' },
      ],
    }
  },
  computed: {
    /**
     * Resumen del gasto en embeddings de OpenAI, calculado de `por_proceso`.
     * @returns {Object} ver `resumen_de_embeddings`
     */
    resumen_embeddings() {
      return resumen_de_embeddings(this.por_proceso)
    },
    /**
     * Días del rango completo, con los que no tuvieron consumo rellenados en cero.
     *
     * El backend solo devuelve los días que gastaron algo; un gráfico con los huecos tapados
     * miente sobre la forma de la serie (tres días salteados parecerían consecutivos).
     * @returns {Array<Object>}
     */
    dias_del_rango() {
      if (!this.desde || !this.hasta) {
        return []
      }
      const por_fecha = {}
      this.por_dia.forEach(function (fila) {
        por_fecha[String(fila.fecha || '').slice(0, 10)] = fila
      })

      const dias = []
      const cursor = new Date(this.desde + 'T00:00:00')
      const fin = new Date(this.hasta + 'T00:00:00')
      /* Red de seguridad, no un recorte real: el backend rechaza con 422 cualquier rango de más
         de 366 días, así que este bucle nunca llega a 400 vueltas con una respuesta legítima. Está
         para que un `desde`/`hasta` corrupto en el estado local no cuelgue el navegador. Si algún
         día sube el techo del backend, este número tiene que subir con él o la tarjeta de "N días"
         empieza a mentir. */
      let vueltas = 0
      while (cursor <= fin && vueltas < 400) {
        const clave =
          cursor.getFullYear() +
          '-' +
          String(cursor.getMonth() + 1).padStart(2, '0') +
          '-' +
          String(cursor.getDate()).padStart(2, '0')
        dias.push(
          por_fecha[clave] || { fecha: clave, llamadas: 0, tokens: 0, costo_usd: 0 }
        )
        cursor.setDate(cursor.getDate() + 1)
        vueltas++
      }
      return dias
    },
    /**
     * El día más alto de la serie, que define el 100% de las barras.
     * @returns {number}
     */
    pico_de_la_serie() {
      let pico = 0
      this.dias_del_rango.forEach(function (dia) {
        if (Number(dia.tokens || 0) > pico) {
          pico = Number(dia.tokens || 0)
        }
      })
      return pico
    },
    /**
     * true si hubo algún consumo en el período.
     * @returns {boolean}
     */
    hay_consumo() {
      return this.pico_de_la_serie > 0
    },
    /**
     * true si el total dejó afuera algún modelo por no tener precio cargado.
     * @returns {boolean}
     */
    hay_sin_precio() {
      return Array.isArray(this.totales.modelos_sin_precio) && this.totales.modelos_sin_precio.length > 0
    },
    /**
     * Los modelos sin precio, listos para meter en una frase.
     *
     * Una fila con el `modelo` vacío es un caso real —el cliente no informó con qué modelo gastó—
     * y llega como cadena vacía. Sin esto, la frase queda "No incluye : sin precio cargado.", que
     * se lee como un error de la pantalla en vez de como el dato que es.
     * @returns {string}
     */
    modelos_sin_precio_texto() {
      return this.nombres_de_modelos(this.totales.modelos_sin_precio)
    },
    /**
     * Tope de gasto del paquete elegido, como número. 0 = sin tope de gasto (null, vacío o sin paquete).
     * @returns {number}
     */
    tope_gasto_elegido() {
      const paquete = this.paquete_elegido_obj
      if (!paquete) {
        return 0
      }
      const tope = Number(paquete.tope_gasto_usd_mensual)
      return isNaN(tope) || tope < 0 ? 0 : tope
    },
    /**
     * true si hay tope de gasto y ya se sabe el gasto del mes. Sin tope no se muestra nada: la solapa
     * tiene que quedar igual que antes hasta que Lucas cargue el valor.
     * @returns {boolean}
     */
    muestra_gasto_del_mes() {
      return this.tope_gasto_elegido > 0 && this.gasto_del_mes !== null
    },
    /**
     * Renglón de búsquedas en internet (Serper) del mes: {consultas, costo_usd}, o null si admin-api
     * todavía no manda `gasto_del_mes.serper` (versión vieja). No depende de que haya tope.
     * @returns {{consultas: number, costo_usd: number}|null}
     */
    renglon_serper_del_mes() {
      return renglon_serper(this.gasto_del_mes)
    },
    /**
     * Renglón de imágenes generadas del mes: {cantidad, costo_usd, sin_uso_informado}, o null si admin-api
     * todavía no manda `gasto_del_mes.imagenes` (versión vieja).
     * @returns {{cantidad: number, costo_usd: number, sin_uso_informado: number}|null}
     */
    renglon_imagenes_del_mes() {
      return renglon_imagenes(this.gasto_del_mes)
    },
    /**
     * Texto del renglón de imágenes («Imágenes generadas este mes: N · US$ X»).
     * @returns {string}
     */
    texto_tokens_imagenes_del_mes() {
      return texto_tokens_imagenes(tokens_reales_imagenes(this.gasto_del_mes))
    },
    texto_imagenes_del_mes() {
      return this.renglon_imagenes_del_mes ? texto_renglon_imagenes(this.renglon_imagenes_del_mes) : ''
    },
    /**
     * Qué parte del tope se gastó, en porcentaje entero y sin techo: 112 % es un dato que se tiene que
     * leer. null cuando el gasto es "no sé" (todos sus modelos sin precio): no es un 0 %.
     * @returns {number|null}
     */
    porcentaje_del_tope() {
      if (!this.muestra_gasto_del_mes) {
        return null
      }
      const gasto = this.gasto_del_mes.costo_usd
      if (gasto === null || gasto === undefined) {
        return null
      }
      return Math.round((Number(gasto) / this.tope_gasto_elegido) * 100)
    },
    /**
     * Ancho de la barra, de 0 a 100: la barra sí tiene techo, para no salirse de su pista.
     * @returns {number}
     */
    ancho_de_la_barra() {
      return Math.min(100, this.porcentaje_del_tope === null ? 0 : this.porcentaje_del_tope)
    },
    /**
     * Color de la barra: oscura como las de la serie por día, ámbar desde el 80 % (el mismo umbral de
     * "cerca" que usa el sistema del cliente) y roja al llegar al tope.
     * @returns {string}
     */
    clase_de_la_barra() {
      if (this.porcentaje_del_tope !== null && this.porcentaje_del_tope >= 100) {
        return 'bg-danger'
      }
      if (this.porcentaje_del_tope !== null && this.porcentaje_del_tope >= 80) {
        return 'bg-warning'
      }
      return 'tokens-gasto__relleno'
    },
    /**
     * Los modelos sin precio del gasto del mes, listos para meter en una frase ('' = ninguno).
     * @returns {string}
     */
    gasto_modelos_sin_precio_texto() {
      return this.gasto_del_mes ? this.nombres_de_modelos(this.gasto_del_mes.modelos_sin_precio) : ''
    },
    /**
     * true si alguna persona tiene la plata parcial (el corte por modelo no cubre todas sus
     * llamadas): dispara la línea del pie que explica por qué y cómo se completa.
     * @returns {boolean}
     */
    hay_cobertura_parcial() {
      return this.por_persona.some(function (fila) {
        return fila.cobertura_parcial === true
      })
    },
    /**
     * Texto de la línea de estado de la recolección.
     * @returns {string}
     */
    sync_texto() {
      if (this.sync_status === 'success') {
        return this.sync_synced_at
          ? 'Traído el ' + this.formatear_fecha_hora(this.sync_synced_at) + '.'
          : 'Traído.'
      }
      if (this.sync_status === 'no_soportado') {
        return 'El sistema de este cliente todavía no informa su consumo.'
      }
      if (this.sync_status === 'failed') {
        return 'La última recolección falló.'
      }
      return 'Todavía no se trajo nada de este cliente.'
    },
    /**
     * Paquetes que se ofrecen en el <select>: los activos, más el actualmente asignado si quedó
     * dado de baja (para no perder la referencia de lo que el cliente tiene hoy).
     * @returns {Array<Object>}
     */
    paquetes_para_select() {
      const activos = this.paquetes.filter(function (paquete) {
        return !!paquete.activo
      })
      const elegido = this.ai_plan_id_elegido
      const ya_esta = activos.some(function (paquete) {
        return paquete.id === elegido
      })
      if (elegido && !ya_esta) {
        const obj = this.paquetes.find(function (paquete) {
          return paquete.id === elegido
        })
        if (obj) {
          return activos.concat([obj])
        }
      }
      return activos
    },
    /**
     * Objeto del paquete actualmente elegido, o null si no hay ninguno.
     * @returns {Object|null}
     */
    paquete_elegido_obj() {
      const elegido = this.ai_plan_id_elegido
      if (!elegido) {
        return null
      }
      return (
        this.paquetes.find(function (paquete) {
          return paquete.id === elegido
        }) || null
      )
    },
    /**
     * Texto de la línea de estado de la última sincronización del plan.
     * @returns {string}
     */
    plan_sync_texto() {
      if (this.plan_sync_status === 'success') {
        return this.plan_synced_at
          ? 'Plan sincronizado el ' + this.formatear_fecha_hora(this.plan_synced_at) + '.'
          : 'Plan sincronizado.'
      }
      if (this.plan_sync_status === 'no_soportado') {
        return 'El sistema de este cliente todavía no acepta el plan por sincronización.'
      }
      if (this.plan_sync_status === 'failed') {
        return 'La última sincronización del plan falló.'
      }
      return 'Todavía no se sincronizó ningún plan con este cliente.'
    },
  },
  watch: {
    /** Si cambia el cliente abierto en el modal, recarga su consumo y su paquete de IA. */
    'record.id': function (nuevo_id, viejo_id) {
      if (nuevo_id && nuevo_id !== viejo_id) {
        this.elegir_atajo(this.dias_elegidos || 30)
        this.inicializar_plan()
      }
    },
  },
  mounted() {
    this.elegir_atajo(30)
    this.inicializar_plan()
  },
  methods: {
    /**
     * Nombre legible de un proceso de IA (cae al slug si es nuevo, '(sin acción)' si viene vacío).
     * @param {string|null} proceso
     * @returns {string}
     */
    nombre_de_proceso(proceso) {
      return nombre_de_proceso(proceso)
    },
    /**
     * Etiqueta «Dueño» / «Empleado» de una fila de "Por persona" ('' si no hay rol).
     * @param {Object} fila
     * @returns {string}
     */
    etiqueta_de_rol(fila) {
      return etiqueta_de_rol(fila)
    },
    /**
     * Fija el rango a los últimos N días y recarga.
     * @param {number} dias
     * @returns {void}
     */
    elegir_atajo(dias) {
      this.dias_elegidos = dias
      const hoy = new Date()
      const inicio = new Date()
      inicio.setDate(inicio.getDate() - (dias - 1))
      this.hasta = this.a_iso(hoy)
      this.desde = this.a_iso(inicio)
      this.cargar_consumo()
    },
    /**
     * Marca que las fechas se tocaron a mano (apaga el resaltado del atajo).
     * @returns {void}
     */
    fechas_a_mano() {
      this.dias_elegidos = null
    },
    /**
     * Fecha de un objeto Date en AAAA-MM-DD, en hora local (no UTC: `toISOString()` corre el día
     * para cualquiera que esté al oeste de Greenwich, que es todo el país).
     * @param {Date} fecha
     * @returns {string}
     */
    a_iso(fecha) {
      return (
        fecha.getFullYear() +
        '-' +
        String(fecha.getMonth() + 1).padStart(2, '0') +
        '-' +
        String(fecha.getDate()).padStart(2, '0')
      )
    },
    /**
     * Trae el consumo del período (GET admin/client/{id}/tokens).
     * @param {boolean} recarga true cuando ya hay algo en pantalla y no se quiere tapar.
     * @returns {void}
     */
    cargar_consumo(recarga) {
      const self = this
      if (!this.record || !this.record.id) {
        return
      }
      if (recarga) {
        self.recargando = true
      } else {
        self.loading = true
      }
      self.load_error = null
      api
        .get('/client/' + this.record.id + '/tokens', {
          params: { desde: this.desde, hasta: this.hasta },
          silent_error: true,
        })
        .then(function (res) {
          self.aplicar_payload(res.data || {})
          self.loading = false
          self.recargando = false
        })
        .catch(function (error) {
          self.load_error = resolve_error_message(error)
          self.loading = false
          self.recargando = false
        })
    },
    /**
     * Le pide el consumo al sistema del cliente en el momento
     * (POST admin/client/{id}/tokens/sync) y aplica el payload que vuelve ya releído.
     * @returns {void}
     */
    traer_ahora() {
      const self = this
      if (!this.record || !this.record.id) {
        return
      }
      self.trayendo = true
      self.nota_refresco = ''
      api
        .post(
          '/client/' + this.record.id + '/tokens/sync',
          { desde: this.desde, hasta: this.hasta },
          { silent_error: true }
        )
        .then(function (res) {
          const cuerpo = res.data || {}
          self.aplicar_payload(cuerpo)
          self.trayendo = false
          self.avisar_del_refresco(cuerpo.refresco || {})
        })
        .catch(function (error) {
          self.trayendo = false
          window.dispatchEvent(
            new CustomEvent('admin-spa-toast', {
              detail: { message: resolve_error_message(error), variant: 'danger' },
            })
          )
        })
    },
    /**
     * Traduce el desenlace del refresco a un aviso, distinguiendo el 404 (versión vieja) de un
     * fallo real: son dos cosas distintas y el operador tiene que poder saber cuál le tocó.
     * @param {Object} refresco
     * @returns {void}
     */
    avisar_del_refresco(refresco) {
      this.nota_refresco = refresco.nota || ''

      if (refresco.estado === 'success') {
        window.dispatchEvent(
          new CustomEvent('admin-spa-toast', {
            detail: {
              message: 'Consumo actualizado (' + (refresco.filas || 0) + ' renglones).',
              variant: 'success',
            },
          })
        )
        return
      }

      if (refresco.estado === 'no_soportado') {
        this.no_soportado_en_esta_sesion = true
        window.dispatchEvent(
          new CustomEvent('admin-spa-toast', {
            detail: {
              message: 'Este cliente todavía no tiene la versión que informa el consumo.',
              variant: 'warning',
            },
          })
        )
        return
      }

      window.dispatchEvent(
        new CustomEvent('admin-spa-toast', {
          detail: { message: refresco.mensaje || 'No se pudo traer el consumo.', variant: 'danger' },
        })
      )
    },
    /**
     * Vuelca al estado local un payload del backend (respuesta del GET o del POST).
     * @param {Object} payload
     * @returns {void}
     */
    aplicar_payload(payload) {
      const cuerpo = payload || {}
      if (cuerpo.desde) {
        this.desde = String(cuerpo.desde)
      }
      if (cuerpo.hasta) {
        this.hasta = String(cuerpo.hasta)
      }
      if (cuerpo.totales) {
        this.totales = cuerpo.totales
      }
      this.por_dia = Array.isArray(cuerpo.por_dia) ? cuerpo.por_dia : []
      this.por_proceso = Array.isArray(cuerpo.por_proceso) ? cuerpo.por_proceso : []
      this.por_modelo = Array.isArray(cuerpo.por_modelo) ? cuerpo.por_modelo : []
      this.por_persona = Array.isArray(cuerpo.por_persona) ? cuerpo.por_persona : []

      /* Los dos bloques de proveedores-ia-deepseek. Un admin-api anterior no los manda: el
         corte por persona queda como antes (sin plata) y el modelo elegido como "no informó". */
      this.informa_modelo_por_persona = cuerpo.informa_modelo_por_persona === true

      // Un admin-api anterior no lo manda: el bloque del gasto del mes queda sin mostrarse.
      this.gasto_del_mes = cuerpo.gasto_del_mes || null

      const config = cuerpo.configuracion || {}
      this.configuracion = {
        proveedor: config.proveedor || null,
        pensamiento: config.pensamiento || null,
        modelo: config.modelo || null,
      }

      const sync = cuerpo.sincronizacion || {}
      this.sync_status = sync.estado || null
      this.sync_message = sync.mensaje || ''
      this.sync_synced_at = sync.sincronizado_at || null
    },
    /**
     * Una lista de modelos, lista para meter en una frase.
     *
     * Una fila con el `modelo` vacío es un caso real —el cliente no informó con qué modelo gastó—
     * y llega como cadena vacía. Sin esto, la frase queda "No incluye : sin precio cargado.", que
     * se lee como un error de la pantalla en vez de como el dato que es.
     * @param {Array<string>|undefined} modelos
     * @returns {string}
     */
    nombres_de_modelos(modelos) {
      const lista = Array.isArray(modelos) ? modelos : []
      return lista
        .map(function (modelo) {
          return String(modelo || '').trim() === '' ? '(sin modelo)' : String(modelo)
        })
        .join(', ')
    },
    /**
     * Clave estable de una fila de "Por persona": los procesos automáticos no tienen id.
     * @param {Object} fila
     * @returns {string}
     */
    clave_de_persona(fila) {
      return fila.es_automatico ? 'auto' : String(fila.auth_user_id)
    },
    /**
     * Los modelos de una persona, o una lista vacía si el cliente no informa ese corte (o si la
     * API es anterior y la clave directamente no viene).
     * @param {Object} fila
     * @returns {Array<Object>}
     */
    modelos_de(fila) {
      return Array.isArray(fila.modelos) ? fila.modelos : []
    },
    /**
     * true si la persona tiene desglose por modelo. Es lo que separa el guion ("no hay corte")
     * de "sin precio cargado" ("hay corte, pero a un modelo le falta el precio").
     * @param {Object} fila
     * @returns {boolean}
     */
    tiene_modelos(fila) {
      return this.modelos_de(fila).length > 0
    },
    /**
     * true si la persona tiene un importe para mostrar. El backend deja `costo_usd` en null
     * cuando algún modelo no tiene precio, así que esto no se deduce de `tiene_precio_completo`
     * —que también se apaga por cobertura parcial, y en ese caso el importe SÍ se muestra, con
     * la nota de cuántas llamadas cubre.
     * @param {Object} fila
     * @returns {boolean}
     */
    tiene_costo(fila) {
      return fila.costo_usd !== null && fila.costo_usd !== undefined
    },
    /**
     * Nombre humano de un proveedor: el mapa compartido de `@/utils/ia`, expuesto como método
     * para que el template lo pueda llamar.
     * @param {string} proveedor
     * @returns {string}
     */
    nombre_proveedor(proveedor) {
      return nombre_proveedor(proveedor)
    },
    /**
     * Nombre humano del nivel de pensamiento, del mismo mapa compartido.
     * @param {string} pensamiento
     * @returns {string}
     */
    nombre_pensamiento(pensamiento) {
      return nombre_pensamiento(pensamiento)
    },
    /**
     * Alto de la barra de un día, como porcentaje del día más alto de la serie.
     * @param {Object} dia
     * @returns {string}
     */
    alto_de(dia) {
      if (this.pico_de_la_serie <= 0) {
        return '0%'
      }
      const proporcion = Number(dia.tokens || 0) / this.pico_de_la_serie
      /* Un día con consumo pero chiquito tiene que verse: por debajo del 2% la barra desaparece y
       * se lee como "ese día no gastó nada", que es otra cosa. */
      if (proporcion > 0 && proporcion < 0.02) {
        return '2%'
      }
      return Math.round(proporcion * 100) + '%'
    },
    /**
     * Texto del tooltip de un día de la serie.
     * @param {Object} dia
     * @returns {string}
     */
    titulo_del_dia(dia) {
      return (
        this.fecha_larga(dia.fecha) +
        ': ' +
        this.numero(dia.tokens) +
        ' tokens · ' +
        this.costo_visible(dia.costo_usd)
      )
    },
    /**
     * Día y mes de una fecha ISO, para el pie de la barra.
     * @param {string} fecha
     * @returns {string}
     */
    dia_corto(fecha) {
      const partes = String(fecha || '').slice(0, 10).split('-')
      if (partes.length !== 3) {
        return ''
      }
      return partes[2] + '/' + partes[1]
    },
    /**
     * Fecha ISO en formato largo local.
     * @param {string} fecha
     * @returns {string}
     */
    fecha_larga(fecha) {
      const partes = String(fecha || '').slice(0, 10).split('-')
      if (partes.length !== 3) {
        return String(fecha || '')
      }
      return partes[2] + '/' + partes[1] + '/' + partes[0]
    },
    /**
     * Fecha y hora legible de un timestamp del backend.
     * @param {string} valor
     * @returns {string}
     */
    formatear_fecha_hora(valor) {
      const fecha = new Date(String(valor).replace(' ', 'T'))
      if (isNaN(fecha.getTime())) {
        return String(valor)
      }
      return fecha.toLocaleString('es-AR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    },
    /**
     * Número entero con separadores de miles.
     * @param {number} valor
     * @returns {string}
     */
    numero(valor) {
      return Number(valor || 0).toLocaleString('es-AR')
    },
    /**
     * Dólares de Serper con hasta cuatro decimales (US$ 0,011), usado en el renglón de búsquedas.
     * @param {number|null} valor
     * @returns {string}
     */
    usd_serper_visible(valor) {
      return usd_serper_visible(valor)
    },
    /**
     * Precio de un paquete para el selector: pesos si tiene mensualidad fija, dólares si no.
     * @param {Object} paquete
     * @returns {string}
     */
    precio_del_paquete_visible(paquete) {
      return precio_del_paquete_visible(paquete)
    },
    /**
     * Costo en dólares, listo para mostrar.
     *
     * 🔴 `null` NO se muestra como cero: se muestra como un guion. Cero significa "no costó nada"
     * y null significa "no sé cuánto costó"; mostrarlos igual es exactamente lo que el backend se
     * cuidó de no hacer.
     *
     * Los importes muy chicos van con cuatro decimales: con dos, medio centavo de gasto real se
     * ve como US$ 0,00 y parece que el registro no anduvo.
     * @param {number|null} valor
     * @returns {string}
     */
    costo_visible(valor) {
      if (valor === null || valor === undefined) {
        return '—'
      }
      const numero = Number(valor)
      if (numero > 0 && numero < 0.01) {
        return 'US$ ' + numero.toLocaleString('es-AR', { minimumFractionDigits: 4, maximumFractionDigits: 4 })
      }
      return (
        'US$ ' + numero.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      )
    },
    /**
     * Inicializa el bloque de paquete de IA para el cliente abierto: lee el estado persistido del
     * plan desde el `record` y carga la lista de paquetes disponibles.
     * @returns {void}
     */
    inicializar_plan() {
      // El aviso de la activación automática es de la última asignación de ESTE cliente: no se arrastra al siguiente.
      this.agentes_ia_resultado = null
      /* Tampoco su gasto del mes: el bloque vive afuera del `load_error`, así que si el GET del cliente
         nuevo falla, seguiría mostrando la plata del anterior. */
      this.gasto_del_mes = null
      this.aplicar_estado_plan(this.record || {})
      this.cargar_paquetes()
    },
    /**
     * Trae los paquetes de IA (GET /ai-plan). Silencioso a propósito: mientras el admin-api todavía
     * no expone el endpoint, un 404 no debe romper la solapa de consumo; el <select> queda solo con
     * "Sin paquete".
     * @returns {void}
     */
    cargar_paquetes() {
      const self = this
      self.cargando_paquetes = true
      api
        .get('/ai-plan', { silent_error: true })
        .then(function (res) {
          self.paquetes = self.extraer_lista_paquetes(res.data)
          self.cargando_paquetes = false
        })
        .catch(function () {
          self.paquetes = []
          self.cargando_paquetes = false
        })
    },
    /**
     * Normaliza la lista de paquetes, tolerando varias envolturas de la respuesta.
     * @param {*} cuerpo
     * @returns {Array<Object>}
     */
    extraer_lista_paquetes(cuerpo) {
      if (Array.isArray(cuerpo)) {
        return cuerpo
      }
      if (cuerpo && Array.isArray(cuerpo.data)) {
        return cuerpo.data
      }
      if (cuerpo && Array.isArray(cuerpo.ai_plans)) {
        return cuerpo.ai_plans
      }
      if (cuerpo && Array.isArray(cuerpo.planes)) {
        return cuerpo.planes
      }
      return []
    },
    /**
     * Asigna el paquete elegido al cliente y lo empuja a su instancia en un solo paso
     * (POST client/{id}/ai-plan). La respuesta trae el estado del push, que se aplica y se avisa.
     * @returns {void}
     */
    sincronizar_plan() {
      const self = this
      if (!this.record || !this.record.id) {
        return
      }
      self.sincronizando = true
      api
        .post(
          '/client/' + this.record.id + '/ai-plan',
          { ai_plan_id: this.ai_plan_id_elegido },
          { silent_error: true }
        )
        .then(function (res) {
          const cuerpo = res.data || {}
          self.aplicar_estado_plan(cuerpo)
          // El backend manda `agentes_ia` solo si esta asignación pasó a tener un paquete (si no, viene null).
          self.agentes_ia_resultado = cuerpo.agentes_ia || null
          self.sincronizando = false
          self.avisar_sync_plan()
          self.avisar_agentes_ia()
        })
        .catch(function (error) {
          self.sincronizando = false
          window.dispatchEvent(
            new CustomEvent('admin-spa-toast', {
              detail: { message: resolve_error_message(error), variant: 'danger' },
            })
          )
        })
    },
    /**
     * Vuelca a estado local el estado del plan, sea del `record` (al abrir) o de la respuesta del
     * POST. Tolera la forma plana (columnas del cliente) y una anidada por si el backend la envuelve.
     * @param {Object} fuente
     * @returns {void}
     */
    aplicar_estado_plan(fuente) {
      const f = fuente || {}
      const sync = f.sincronizacion || f.sync || f.push || f.ai_plan_sync || {}
      this.plan_sync_status = f.ai_plan_sync_status || sync.estado || sync.status || null
      this.plan_sync_message = f.ai_plan_sync_message || sync.mensaje || sync.message || ''
      this.plan_synced_at = f.ai_plan_synced_at || sync.sincronizado_at || sync.synced_at || null
      /* La asignación deja el ai_plan_id en el cliente aunque el push falle o no esté soportado:
         se refleja en el <select> con lo que devuelve la fuente. */
      if (Object.prototype.hasOwnProperty.call(f, 'ai_plan_id')) {
        this.ai_plan_id_elegido = f.ai_plan_id !== undefined ? f.ai_plan_id : null
      }
    },
    /**
     * Toast de éxito de la activación automática de Agentes de IA (misión agentes-ia-extension-unica,
     * 22/10/2026). No hace nada si la asignación no intentó activarla o si no se pudo.
     * @returns {void}
     */
    avisar_agentes_ia() {
      const resultado = this.agentes_ia_resultado
      // Solo si se activó: cuando no, el motivo queda a la vista en el aviso del panel y no se repite en un toast.
      if (!resultado || resultado.estado !== 'ok') {
        return
      }
      window.dispatchEvent(
        new CustomEvent('admin-spa-toast', {
          detail: { message: 'Se activó Agentes de IA en el sistema del cliente.', variant: 'success' },
        })
      )
    },
    /**
     * Toast según el desenlace de la sincronización del plan.
     * @returns {void}
     */
    avisar_sync_plan() {
      if (this.plan_sync_status === 'success') {
        window.dispatchEvent(
          new CustomEvent('admin-spa-toast', {
            detail: {
              message: 'Paquete asignado y sincronizado con el sistema del cliente.',
              variant: 'success',
            },
          })
        )
        return
      }
      if (this.plan_sync_status === 'no_soportado') {
        window.dispatchEvent(
          new CustomEvent('admin-spa-toast', {
            detail: {
              message:
                'Paquete asignado. El sistema del cliente todavía no acepta el plan (versión vieja); se aplicará al actualizarse.',
              variant: 'warning',
            },
          })
        )
        return
      }
      if (this.plan_sync_status === 'failed') {
        window.dispatchEvent(
          new CustomEvent('admin-spa-toast', {
            detail: {
              message: this.plan_sync_message || 'No se pudo sincronizar el plan con el cliente.',
              variant: 'danger',
            },
          })
        )
        return
      }
      window.dispatchEvent(
        new CustomEvent('admin-spa-toast', {
          detail: { message: 'Paquete asignado.', variant: 'success' },
        })
      )
    },
    /**
     * Precio de un paquete, listo para mostrar.
     * @param {number|null} valor
     * @returns {string}
     */
    precio_visible(valor) {
      const numero = Number(valor || 0)
      return 'US$ ' + numero.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    },
    /**
     * Tope de un paquete, listo para mostrar. null/0 = "sin tope".
     * @param {number|null} valor
     * @returns {string}
     */
    tope_visible(valor) {
      if (valor === null || valor === undefined || Number(valor) === 0) {
        return 'sin tope'
      }
      return Number(valor).toLocaleString('es-AR')
    },

    /**
     * Tope de búsquedas por código de barras del paquete (misión asistente-fotos-barras-y-compras,
     * 24/9/2026), listo para mostrar. A diferencia de `tope_visible`, null/0 NO es "sin tope": el
     * sistema del cliente aplica su defecto de 30 por día. Mismo criterio que la columna de
     * AiPlansConfig.vue.
     * @param {number|null} valor
     * @returns {string}
     */
    tope_busquedas_visible(valor) {
      if (valor === null || valor === undefined || Number(valor) === 0) {
        return '30 (defecto)'
      }
      return Number(valor).toLocaleString('es-AR')
    },
  },
}
</script>

<style scoped>

/* 🔴 Los `.row` de Bootstrap traen margen horizontal NEGATIVO (-.5rem por lado con `g-3`) para
   compensar el padding que sus columnas ponen por dentro. Adentro de un contenedor sin padding
   horizontal ese margen no lo compensa nadie y la fila se sale 8px por la derecha: medido, 1360
   contra 1352. No tapa nada ni genera scroll de página, pero es ancho fantasma y se ve.

   Se le devuelve al contenedor el padding que el gutter espera —la mitad de `--bs-gutter-x` de
   `g-3`, o sea 8px—, que además es lo que deja el contenido de las columnas alineado con el de
   los paneles que NO están en una fila. */
.tokens-cuerpo {
  padding-left: 0.5rem;
  padding-right: 0.5rem;
}
/* Tarjetas de cifra: fondo tenue, sin borde y sin sombra. El número es lo único que pesa. */
.tokens-cifra {
  background: #f7f7f8;
  border-radius: 0.75rem;
}

.tokens-cifra__rotulo {
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #6c757d;
}

.tokens-cifra__valor {
  font-size: 1.75rem;
  font-weight: 600;
  line-height: 1.15;
  letter-spacing: -0.02em;
}

/* Cifras del panel de embeddings: más chicas que las tarjetas del total, con el mismo peso. */
.tokens-embeddings__valor {
  font-size: 1.5rem;
  font-weight: 600;
  line-height: 1.15;
  letter-spacing: -0.02em;
}

.tokens-cifra__pie {
  font-size: 0.75rem;
  color: #6c757d;
  margin-top: 0.25rem;
}

.tokens-panel {
  background: #ffffff;
  border: 1px solid #ededf0;
  border-radius: 0.75rem;
}

.tokens-panel__titulo {
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #6c757d;
  font-weight: 600;
}

/* Serie por día: una columna por día, con scroll horizontal cuando no entran (teléfono con 90
   días). Nunca se achica la tipografía para que entre: se desplaza. */
.tokens-serie {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  overflow-x: auto;
  padding-bottom: 0.25rem;
}

.tokens-serie__col {
  /* 🔴 28px y no 14px: "19/08" necesita 25px a 0.625rem (medido), y con la columna más angosta la
     etiqueta se sale de su caja y se pisa con la de al lado — a 820px la columna daba 21px y a
     360px, 14px. Una fecha cortada a la mitad es lo peor de los dos mundos: ni se lee ni se sabe
     que falta. Si con eso no entran todos los días, la serie scrollea, que es el patrón que ya
     usa el resto de la pantalla para lo ancho.
     El techo es para el otro extremo: con 7 días y `flex-grow`, las barras se volvían losas. */
  flex: 1 0 28px;
  min-width: 28px;
  max-width: 56px;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.tokens-serie__pista {
  width: 100%;
  height: 120px;
  display: flex;
  align-items: flex-end;
  background: #f2f2f4;
  border-radius: 3px;
}

.tokens-serie__barra {
  width: 100%;
  background: #1f1f24;
  border-radius: 3px;
  transition: height 0.15s ease-out;
}

.tokens-serie__dia {
  font-size: 0.625rem;
  color: #8a8a8f;
  margin-top: 0.25rem;
  white-space: nowrap;
}

.tokens-tabla th {
  font-size: 0.7rem;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: #8a8a8f;
  font-weight: 600;
  border-bottom-width: 1px;
}

.tokens-tabla td {
  font-size: 0.875rem;
}

.tokens-tabla__nota {
  font-size: 0.7rem;
  color: #8a8a8f;
}

/* La línea "Modelo elegido": el rótulo en el mismo tono que los títulos de panel, el valor al
   lado, y el id del modelo en `code` porque es un identificador y no una palabra. Se deja que
   envuelva: a 360px "DeepSeek · Profundo (deepseek-v4-pro)" no entra en un renglón y partirlo es
   mejor que recortarlo. */
.tokens-config {
  font-size: 0.875rem;
  line-height: 1.6;
}

.tokens-config__rotulo {
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #6c757d;
  font-weight: 600;
  margin-right: 0.35rem;
}

.tokens-config__valor {
  font-weight: 600;
}

.tokens-config__modelo {
  margin-left: 0.35rem;
  color: #6c757d;
}

.tokens-config__modelo code,
.tokens-tabla__modelo {
  font-size: 0.8em;
  color: #1f1f24;
  background: #f2f2f4;
  border-radius: 3px;
  padding: 0.05rem 0.3rem;
}

.tokens-config__vacio {
  color: #8a8a8f;
  font-style: italic;
}

/* Gasto del mes contra el tope: el rótulo en el tono de los títulos de panel y el monto al lado. Con
   `flex-wrap` del contenedor, a 360px el monto baja de renglón en vez de partirse a la mitad. */
.tokens-gasto__rotulo {
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #6c757d;
  font-weight: 600;
}

.tokens-gasto__valor {
  font-size: 0.875rem;
  font-weight: 600;
}

.tokens-serper-mes {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 0.75rem;
  row-gap: 0.1rem;
}

.tokens-gasto__barra {
  height: 0.5rem;
  background: #f2f2f4;
}

/* Mismo tono que las barras de la serie por día: oscura mientras no haya nada que avisar. */
.tokens-gasto__relleno {
  background: #1f1f24;
}

/* Sub-filas por modelo, debajo de cada persona: atenuadas, más chicas y con el nombre corrido a
   la derecha, para que se lean como "de esta persona" y no como personas más. Las divisorias de
   Bootstrap quedan (van por `border-bottom` de cada celda, no vale la pena pelearlas): con la
   indentación y el tono alcanza para que el bloque se entienda. */
.tokens-tabla__subfila td {
  font-size: 0.8rem;
  color: #6c757d;
  padding-top: 0.15rem;
  padding-bottom: 0.15rem;
}

.tokens-tabla__subfila td:first-child {
  padding-left: 1.25rem;
}

.tokens-tabla__subfila-proveedor {
  font-size: 0.7rem;
  color: #8a8a8f;
  line-height: 1.1;
}

/* Teléfono: las etiquetas de los días se saltean solas por el scroll, y las columnas se achican
   lo justo para que la serie siga siendo legible. */
@media (max-width: 575.98px) {
  .tokens-cifra__valor {
    font-size: 1.4rem;
  }

  .tokens-embeddings__valor {
    font-size: 1.25rem;
  }

  .tokens-serie__pista {
    height: 90px;
  }
}
</style>
