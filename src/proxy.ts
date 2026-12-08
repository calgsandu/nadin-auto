import { auth } from "@/lib/auth/server";
import { NextRequest, NextResponse } from "next/server";
import {
  PUBLIC_LOCALE_HEADER,
  publicLocaleFromPath,
  russianCatalogRewritePath,
} from "@/lib/vitrina/request-locale";

// Lazy: Netlify evaluates this bundle at deploy time without env vars.
let authMiddlewareInstance: ReturnType<typeof auth.middleware> | undefined;
const authMiddleware = (request: NextRequest) =>
  (authMiddlewareInstance ??= auth.middleware({ loginUrl: "/auth/sign-in" }))(request);

export default function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isPublicCatalog =
    pathname === "/catalog" ||
    pathname.startsWith("/catalog/") ||
    pathname === "/ru/catalog" ||
    pathname.startsWith("/ru/catalog/");

  if (!isPublicCatalog) {
    // Neon Auth 0.4.1-beta: middleware forwards the raw method+body to the
    // upstream get-session endpoint, so non-GET requests (server actions)
    // always read as unauthenticated and get 307'd to the sign-in page —
    // the client then throws "An unexpected response was received from the
    // server". Run the session check on a GET clone with the same cookies.
    const authRequest =
      request.method === "GET"
        ? request
        : new NextRequest(request.url, {
            method: "GET",
            headers: request.headers,
          });
    return authMiddleware(authRequest);
  }

  const requestHeaders = new Headers(request.headers);
  const locale = publicLocaleFromPath(pathname);
  requestHeaders.set(PUBLIC_LOCALE_HEADER, locale);

  if (locale === "ru") {
    const destination = request.nextUrl.clone();
    destination.pathname = russianCatalogRewritePath(pathname);
    return NextResponse.rewrite(destination, {
      request: { headers: requestHeaders },
    });
  }

  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: [
    "/catalog/:path*",
    "/ru/catalog/:path*",
    // `opengraph-image` trebuie să rămână public: cardul de link e cerut de
    // WhatsApp/Facebook fără cookie, iar în spatele gardei primeau un 307 spre
    // sign-in și linkul apărea fără imagine.
    "/((?!$|api/auth|auth|catalog|ru/catalog|robots.txt|sitemap.xml|opengraph-image|twitter-image|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
