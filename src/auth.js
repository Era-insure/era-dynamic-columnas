// Inicio de sesión con Microsoft Entra ID (MSAL Browser 5, copia fija con integridad SHA-384 en vendor/).
// Código de autorización con PKCE, loginRedirect, acquireTokenSilent con renovación en ventana emergente y caché
// en sessionStorage. El único token que se pide es el de Power Automate, porque las respuestas se guardan por un flujo.
// Adaptado del sistema comercial de ERA (Comercial/Analisis/Implementacion/Sistema_comercial_web_v1/src/auth.js).

const RESPALDO_INTERACTIVO = new Set(["interaction_required", "login_required", "consent_required", "no_tokens_found",
  "refresh_token_expired", "monitor_window_timeout", "timed_out", "token_refresh_required", "bad_token", "no_account_error"]);

export function crearAutenticacion(config, msal = globalThis.msal) {
  if (!msal || typeof msal.PublicClientApplication !== "function") throw new Error("No se cargó la biblioteca de inicio de sesión.");
  const { inquilino, cliente, redirectUri, postLogoutRedirectUri } = config.entra;
  const alcances = config.flujo.alcances;
  const pca = new msal.PublicClientApplication({
    auth: {
      clientId: cliente,
      authority: `https://login.microsoftonline.com/${inquilino}`,
      redirectUri: new URL(redirectUri, location.href).href,
      postLogoutRedirectUri: new URL(postLogoutRedirectUri, location.href).href
    },
    cache: { cacheLocation: "sessionStorage" },
    system: { loggerOptions: { piiLoggingEnabled: false, logLevel: msal.LogLevel.Error, loggerCallback: () => {} } }
  });
  let cuenta = null;

  return {
    async iniciar() {
      await pca.initialize();
      const r = await pca.handleRedirectPromise();
      if (r && r.account) cuenta = r.account;
      if (!cuenta) cuenta = pca.getAllAccounts().find(a => a.tenantId === inquilino) || null;
      if (cuenta) pca.setActiveAccount(cuenta);
      return cuenta ? { nombre: cuenta.name || cuenta.username, usuario: cuenta.username, oid: cuenta.idTokenClaims?.oid || cuenta.localAccountId } : null;
    },
    iniciarSesion: () => pca.loginRedirect({ scopes: alcances, prompt: "select_account" }),
    async obtenerToken() {
      if (!cuenta) throw new Error("No hay sesión iniciada.");
      try {
        return (await pca.acquireTokenSilent({ scopes: alcances, account: cuenta })).accessToken;
      } catch (e) {
        if (e instanceof msal.InteractionRequiredAuthError || RESPALDO_INTERACTIVO.has(e?.errorCode)) {
          const r = await pca.acquireTokenPopup({ scopes: alcances, account: cuenta });
          return r.accessToken;
        }
        throw e;
      }
    },
    cerrarSesion: () => pca.logoutRedirect({ account: cuenta })
  };
}
