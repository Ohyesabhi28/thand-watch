import { useState, useEffect } from "react";
import { UserManager, WebStorageStateStore } from "oidc-client-ts";
let manager, logoutUrl;
export async function headers() {
  if (!__HOSTED__ || !manager) return {};
  const user = await manager.getUser();
  if (!user || user.expired) {
    await manager.removeUser();
    location.replace("/");
    throw Error("Session ended");
  }
  return { Authorization: "Bearer " + user.access_token };
}
export async function logout() {
  await manager.removeUser();
  location.replace(logoutUrl);
}
export function Session({ children }) {
  const [mode, set] = useState("Loading sign-in…");
  useEffect(() => {
    async function start() {
      const c = await (
        await fetch("/api/config", { cache: "no-store" })
      ).json();
      if (!c.pool || !c.client || !c.domain)
        throw Error("Configuration missing");
      const region = c.pool.split("_")[0];
      const issuer =
        "https://cognito-idp." + region + ".amazonaws.com/" + c.pool;
      const host =
        "https://" + c.domain + ".auth." + region + ".amazoncognito.com";
      const redirect = location.origin + "/";
      logoutUrl =
        host +
        "/logout?" +
        new URLSearchParams({ client_id: c.client, logout_uri: redirect });
      manager = new UserManager({
        authority: issuer,
        client_id: c.client,
        redirect_uri: redirect,
        response_type: "code",
        scope: "openid email",
        userStore: new WebStorageStateStore({ store: sessionStorage }),
        automaticSilentRenew: true,
        loadUserInfo: false,
        metadata: {
          issuer,
          authorization_endpoint: host + "/oauth2/authorize",
          token_endpoint: host + "/oauth2/token",
        },
      });
      manager.events.addAccessTokenExpired(() => set("Sign in"));
      if (location.search) {
        const query = new URLSearchParams(location.search);
        if (query.has("code") || query.has("error")) {
          try {
            await manager.signinRedirectCallback();
          } finally {
            history.replaceState({}, "", "/");
          }
        }
      }
      const user = await manager.getUser();
      set(user && !user.expired ? "ready" : "Sign in");
    }
    start().catch(() => set("Unable to sign in. Please retry."));
  }, []);
  if (mode === "ready") return children;
  return (
    <main className="session">
      <section>
        <img src="/winter-nav.png" alt="" />
        <h1>Thand Watch</h1>
        <p>
          Sign in with your family invitation to check in or view your
          dashboard.
        </p>
        {mode === "Sign in" ? (
          <button
            className="primary"
            onClick={() =>
              manager
                .signinRedirect()
                .catch(() => set("Unable to sign in. Please retry."))
            }
          >
            Sign in
          </button>
        ) : (
          <p role="status">
            {mode}{" "}
            {mode.includes("retry") && (
              <button onClick={() => location.reload()}>Retry</button>
            )}
          </p>
        )}
      </section>
    </main>
  );
}
