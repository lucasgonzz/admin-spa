/**
 * Punto de entrada para `node --test tests/recursos`: desde Node 22 el comando recibe la carpeta como si
 * fuera un módulo y no la recorre, así que esta carpeta se resuelve a este archivo, que carga las pruebas.
 */
import './buscador.test.mjs'
import './barra-carpetas.test.mjs'
import './busquedas.test.mjs'
import './panel-busquedas-texto.test.mjs'
import './recorrido.test.mjs'
import './estado-recorrido.test.mjs'
import './guided-courses.test.mjs'
