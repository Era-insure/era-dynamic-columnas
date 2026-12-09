# Columnas del registro de siniestros de Dynamic

Formulario para decidir qué columnas del BDX de siniestros de Dynamic son obligatorias en el nuevo sistema. Cada columna trae una sugerencia con su evidencia (sesiones con el equipo de siniestros del 7 y 8 de diciembre de 2026); la persona la acepta o la cambia y envía.

- Inicio de sesión con Microsoft Entra ID (MSAL Browser 5, copia fija con integridad SHA-384 en `vendor/`).
- Las respuestas se envían a un flujo de Power Automate con disparador HTTP autenticado con Entra ID; el flujo sólo acepta a las personas permitidas y guarda cada envío como archivo JSON en SharePoint de ERA, con su evento de registro (caso, actividad, responsable, hora UTC y versión).
- El avance se guarda en el navegador (`localStorage`) mientras se contesta.
- Vista de prueba sin inicio de sesión y sin envío: agregar `?demo=1` a la dirección.
- `datos/columnas.json` sólo contiene títulos de columnas, explicaciones y sugerencias; ningún dato de asegurados ni montos.

Publicación: GitHub Pages desde la rama `main` (`.github/workflows/publicar.yml`).
