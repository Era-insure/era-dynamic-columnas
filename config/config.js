// Configuración del formulario de columnas de Dynamic. Nada de esto es secreto: el identificador de la
// aplicación (cliente) de una aplicación de una sola página no lleva secreto, y el flujo sólo acepta tokens de
// Microsoft Entra ID de las personas permitidas en el flujo.
export default {
  version: "1.2.0",
  formulario: "Columnas obligatorias del registro de siniestros de Dynamic",
  entra: {
    inquilino: "08e983ed-9de9-4ef9-a751-f7dc53faf9be",
    // Mismo registro de aplicación del sistema comercial; la página puente de este repositorio se registra aparte
    cliente: "352849c6-46bd-4067-949f-7847fa86d6a6",
    redirectUri: "redirect.html",
    postLogoutRedirectUri: "./"
  },
  flujo: {
    alcances: ["https://service.flow.microsoft.com//Flows.Read.Plans"],
    guardar: "https://default08e983ed9de94ef9a751f7dc53faf9.be.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/04/workflows/60e1d4802427448ab9fd29416bcfbdaa/triggers/manual/paths/invoke?api-version=1",
    tiempoLimiteMs: 60000
  }
};
