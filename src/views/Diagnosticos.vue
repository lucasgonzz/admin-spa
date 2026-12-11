<template>
  <!-- Vista fina del módulo «Diagnósticos web»: el título y el orquestador, que tiene toda la lógica. -->
  <div class="diagnosticos-view p-3">
    <h5 class="mb-3">Diagnósticos web</h5>
    <diagnosticos-index />
  </div>
</template>

<script>
import DiagnosticosIndex from '@/components/diagnosticos/Index.vue'

/**
 * Lista de todos los que completaron el formulario de comerciocity.com/diagnostico (sean o no calificados)
 * con sus respuestas (misión diagnosticos-admin, 10/12/2026). Accesible desde el menú, debajo de Leads.
 */
export default {
  name: 'DiagnosticosView',
  components: { DiagnosticosIndex },
}
</script>
