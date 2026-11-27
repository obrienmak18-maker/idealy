import { NextRequest, NextResponse } from "next/server";

const LEGACY_SESSION_COOKIE_NAMES = [
  "authjs.session-token",
  "__Secure-authjs.session-token",
  "__Host-authjs.session-token",
  "next-auth.session-token",
  "__Secure-next-auth.session-token",
  "__Host-next-auth.session-token",
  "authjs.callback-url",
  "__Secure-authjs.callback-url",
  "next-auth.callback-url",
  "__Secure-next-auth.callback-url",
  "authjs.csrf-token",
  "__Host-authjs.csrf-token",
  "next-auth.csrf-token",
  "__Host-next-auth.csrf-token",
];

const LEGACY_SESSION_COOKIE_PATTERN = /^(?:__Secure-|__Host-)?(?:authjs|next-auth)\.(?:session-token|callback-url|csrf-token)(?:\.\d+)?$/;

export async function POST(request: NextRequest) {
  const response = NextResponse.json({ signedOut: true });
  // Auth.js can split a large session cookie into numbered chunks. Clearing
  // only the base cookie leaves those chunks behind and can resurrect the old
  // account on the next request after Firebase has signed out.
  const cookieNames = new Set([
    ...LEGACY_SESSION_COOKIE_NAMES,
    ...request.cookies
      .getAll()
      .map(({ name }) => name)
      .filter((name) => LEGACY_SESSION_COOKIE_PATTERN.test(name)),
  ]);

  for (const name of cookieNames) {
    response.cookies.set(name, "", {
      httpOnly: name.includes("session-token"),
      maxAge: 0,
      path: "/",
      sameSite: "lax",
      secure: name.startsWith("__Secure-") || name.startsWith("__Host-"),
    });
  }
  response.headers.set("Cache-Control", "no-store");
  return response;
}
