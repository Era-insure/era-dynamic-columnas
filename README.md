# Dudas, reglas y columnas del registro de siniestros de Dynamic

Formulario para resolver las dudas del sistema de operación de siniestros y, después, confirmar sus reglas y qué columnas del BDX son obligatorias. Cada punto trae una sugerencia; la persona la acepta, elige otra respuesta o dice a quién preguntarle.

- «Dudas por resolver» va primero, por importancia. Cada duda dice por qué importa, a qué afecta y qué hace el sistema mientras no se conteste. Una sugerencia sin aceptar no cuenta como respuesta.
- Una duda sobre una columna enlaza con ella, y la columna enseña su duda abierta.
- Se puede enviar lo que se lleve. Sólo viaja lo contestado o comentado, y lo que se quitó después de haberlo enviado.
- Inicio de sesión con Microsoft Entra ID (MSAL Browser 5, copia fija con integridad SHA-384 en `vendor/`).
- Las respuestas se envían a un flujo de Power Automate con disparador HTTP autenticado con Entra ID; el flujo sólo acepta a las personas permitidas y guarda cada envío como archivo JSON en SharePoint de ERA, con su evento de registro (caso, actividad, responsable, hora UTC y versión).
- El avance se guarda en el navegador (`localStorage`) mientras se contesta. La versión 1.4 conserva el de la 1.3.
- Vista de prueba sin inicio de sesión y sin envío: agregar `?demo=1` a la dirección.
- `datos/` sólo contiene títulos de columnas, reglas, preguntas y sugerencias; ningún dato de asegurados, conteo ni monto.

Publicación: GitHub Pages desde la rama `main` (`.github/workflows/publicar.yml`).
