import { createNeonAuth } from "@neondatabase/auth/next/server";

type NeonAuth = ReturnType<typeof createNeonAuth>;
let instance: NeonAuth | undefined;

// Lazy: Netlify evaluates the proxy bundle at deploy time without env vars,
// so nothing may throw (or call createNeonAuth) at import.
function getAuth(): NeonAuth {
  if (instance) return instance;
  const baseUrl = process.env.NEON_AUTH_BASE_URL ?? process.env.NEON_AUTH_URL;
  const cookieSecret =
    process.env.NEON_AUTH_COOKIE_SECRET ?? process.env.NEON_AUTH_SECRET_URL;

  if (!baseUrl) {
    throw new Error("Missing NEON_AUTH_BASE_URL or NEON_AUTH_URL");
  }

  if (!cookieSecret) {
    throw new Error("Missing NEON_AUTH_COOKIE_SECRET or NEON_AUTH_SECRET_URL");
  }

  instance = createNeonAuth({
    baseUrl,
    cookies: {
      secret: cookieSecret,
      // "lax" so the session cookie is sent on the top-level cross-site
      // navigation back from OAuth providers (Google). The default "strict"
      // drops the cookie on that redirect, causing an infinite sign-in loop.
      sameSite: "lax",
    },
  });
  return instance;
}

export const auth = new Proxy({} as NeonAuth, {
  get(_, key) {
    const target = getAuth();
    const value = Reflect.get(target, key);
    return typeof value === "function" ? value.bind(target) : value;
  },
});
