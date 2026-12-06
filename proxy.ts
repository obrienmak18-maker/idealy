import { type NextRequest, NextResponse } from "next/server";
import { getSafeToken } from "./lib/auth/session-token";
import { guestRegex, isDevelopmentEnvironment } from "./lib/constants";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/ping")) {
    return new Response("pong", { status: 200 });
  }

  // Local visual demo only: keep the full UI navigable without Auth.js/Postgres.
  if (process.env.DEMO_MODE === "true" && isDevelopmentEnvironment) {
    return NextResponse.next();
  }

  if (
    pathname.startsWith("/api/auth") ||
    pathname === "/api/public-config/firebase" ||
    pathname === "/api/idealy/health" ||
    (pathname === "/api/idealy/connectors" && request.method === "GET")
  ) {
    return NextResponse.next();
  }

  const token = await getSafeToken(request);

  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

  if (!token) {
    if (pathname === "/") {
      return NextResponse.redirect(new URL(`${base}/welcome`, request.url));
    }

    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Une session Idealy authentifiée est requise." },
        { status: 401 }
      );
    }

    if (
      [
        "/demo-flow",
        "/login",
        "/register",
        "/pricing",
        "/auth/action",
        "/welcome",
        "/faq",
        "/onboarding",
        "/connectors",
        "/plugins",
        "/about",
        "/docs",
        "/docs/vercel",
        "/eula",
        "/support",
        "/privacy",
        "/terms",
        "/verify-email",
        "/BingSiteAuth.xml",
      ].includes(pathname) ||
      pathname.startsWith("/connectors/") ||
      pathname.startsWith("/studio") ||
      pathname.startsWith("/sidealy/") ||
      pathname.startsWith("/images/agents/")
    ) {
      return NextResponse.next();
    }

    const loginUrl = new URL(`${base}/login`, request.url);
    loginUrl.searchParams.set("callbackUrl", request.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (pathname === "/") {
    return NextResponse.redirect(new URL(`${base}/studio`, request.url));
  }

  const isGuest = guestRegex.test(token?.email ?? "");

  if (token && !isGuest && ["/login", "/register"].includes(pathname)) {
    return NextResponse.redirect(new URL(`${base}/studio`, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/chat/:id",
    "/api/:path*",
    "/login",
    "/register",

    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|manifest.webmanifest).*)",
  ],
};
