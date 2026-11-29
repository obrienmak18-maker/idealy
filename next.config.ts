import { withBotId } from "botid/next/config";
import type { NextConfig } from "next";

const basePath = process.env.IS_DEMO === "1" ? "/demo" : "";
const explicitClientDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE?.trim();
const clientDemoMode =
  explicitClientDemoMode === "true" || explicitClientDemoMode === "false"
    ? explicitClientDemoMode
    : process.env.DEMO_MODE === "true"
      ? "true"
      : "false";

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    "127.0.0.1",
    "127.0.0.1:3000",
    "127.0.0.1:3001",
    "127.0.0.1:3100",
    "127.0.0.1:3101",
    "localhost",
    "localhost:3000",
    "localhost:3001",
    "localhost:3100",
    "localhost:3101",
    "*.localhost",
  ],
  ...(basePath
    ? {
        assetPrefix: "/demo-assets",
        basePath,
        redirects: async () => [
          {
            basePath: false,
            destination: basePath,
            permanent: false,
            source: "/",
          },
        ],
      }
    : {}),
  cacheComponents: true,
  devIndicators: false,
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
    NEXT_PUBLIC_DEMO_MODE: clientDemoMode,
    // Prefer each project's configured Firebase Web credentials. Keep the
    // original project values as fallbacks for existing local environments.
    // The API key is public Firebase Web config, not a server secret.
    NEXT_PUBLIC_FIREBASE_API_KEY:
      process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() || process.env.apiKey_2,
    NEXT_PUBLIC_FIREBASE_APP_ID:
      process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() ||
      "1:796636377163:web:19372def99061e37021dce",
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN:
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() ||
      "gen-lang-client-0338545186.firebaseapp.com",
    NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID:
      process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID?.trim() || "G-XCSE5WPF9M",
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID:
      process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() ||
      "796636377163",
    NEXT_PUBLIC_FIREBASE_PROJECT_ID:
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
      "gen-lang-client-0338545186",
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET:
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() ||
      "gen-lang-client-0338545186.firebasestorage.app",
    NEXT_PUBLIC_FREE_GENERATION_LIMIT:
      process.env.IDEALY_FREE_GENERATION_LIMIT ?? "50",
    NEXT_PUBLIC_IDEALY_PAYMENTS_ENABLED:
      process.env.IDEALY_PAYMENTS_ENABLED === "true" ? "true" : "false",
    NEXT_PUBLIC_WEBCONTAINER_CLIENT_ID:
      process.env.NEXT_PUBLIC_WEBCONTAINER_CLIENT_ID ?? "",
  },
  experimental: {
    appNewScrollHandler: true,
    cachedNavigations: true,
    inlineCss: true,
    prefetchInlining: true,
    turbopackFileSystemCacheForDev: true,
  },
  async headers() {
    return [
      {
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(self), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*.firebaseapp.com https://*.googleapis.com https://apis.google.com https://*.gstatic.com https://cdn.jsdelivr.net https://cdn.tailwindcss.com https://unpkg.com",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' https://fonts.gstatic.com data:",
              "img-src 'self' data: blob: https:",
              "media-src 'self' data: blob: https:",
              "connect-src 'self' https: wss:",
              "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://stackblitz.com https://*.webcontainer-api.io https://*.staticblitz.com blob:",
              "worker-src 'self' blob:",
            ].join("; "),
          },
        ],
        source: "/(.*)",
      },
      {
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "credentialless" },
        ],
        source: "/studio",
      },
      {
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "credentialless" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
        source: "/studio/:path*",
      },
      ...[
        "/studio",
        "/settings",
        "/settings/:path*",
        "/connectors",
        "/connectors/:path*",
        "/plugins",
        "/plugins/:path*",
        "/chat",
        "/chat/:path*",
        "/onboarding",
        "/onboarding/:path*",
        "/library",
        "/library/:path*",
        "/login",
        "/register",
        "/forgot-password",
        "/reset-password",
        "/verify-email",
        "/auth/:path*",
        "/demo-flow",
        "/reference-layout",
        "/api/:path*",
        "/BingSiteAuth.xml",
      ].map((source) => ({
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
        source,
      })),
    ];
  },
  images: {
    remotePatterns: [
      {
        hostname: "avatar.vercel.sh",
      },
      {
        hostname: "*.public.blob.vercel-storage.com",
        protocol: "https",
      },
    ],
  },
  logging: {
    fetches: {
      fullUrl: false,
    },
    incomingRequests: false,
  },
  poweredByHeader: false,
  reactCompiler: true,
  async rewrites() {
    return {
      beforeFiles: [
        { destination: "/sidealy/index.html", source: "/studio" },
        { destination: "/sidealy/index.html", source: "/studio/:path*" },
      ],
    };
  },
};

export default withBotId(nextConfig);
