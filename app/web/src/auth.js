// Sign-in with Microsoft Entra ID (MSAL, authorization code flow with PKCE; no client secret).
import { InteractionRequiredAuthError, PublicClientApplication } from "@azure/msal-browser";

const clientId = import.meta.env.VITE_ENTRA_CLIENT_ID;
export const API_SCOPE = `api://${clientId}/access_as_user`;

const msal = new PublicClientApplication({
  auth: {
    clientId,
    // "common" accepts work/school accounts from any tenant and personal Microsoft accounts.
    authority: "https://login.microsoftonline.com/common",
    // Must match a redirect URI in the app registration exactly, trailing slash included.
    redirectUri: `${window.location.origin}/`,
    postLogoutRedirectUri: `${window.location.origin}/`,
  },
  cache: { cacheLocation: "sessionStorage" },
});

/** Finishes a sign-in redirect if there is one, and returns the signed-in account or null. */
export async function initAuth() {
  await msal.initialize();
  const result = await msal.handleRedirectPromise();
  if (result?.account) msal.setActiveAccount(result.account);
  if (!msal.getActiveAccount()) {
    const [first] = msal.getAllAccounts();
    if (first) msal.setActiveAccount(first);
  }
  return msal.getActiveAccount();
}

export const signIn = () => msal.loginRedirect({ scopes: [API_SCOPE] });

export const signOut = () => msal.logoutRedirect({ account: msal.getActiveAccount() });

/** An access token for the Planora API. Renews silently; falls back to a redirect. */
export async function getToken() {
  const account = msal.getActiveAccount();
  if (!account) throw new Error("You are signed out. Sign in again.");
  try {
    const result = await msal.acquireTokenSilent({ scopes: [API_SCOPE], account });
    return result.accessToken;
  } catch (err) {
    if (err instanceof InteractionRequiredAuthError) {
      await msal.acquireTokenRedirect({ scopes: [API_SCOPE], account });
      return new Promise(() => {}); // the page navigates away
    }
    throw err;
  }
}
