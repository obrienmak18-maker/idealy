import { NextResponse } from "next/server";
import { getSafeToken } from "@/lib/auth/session-token";
import { ChatbotError } from "@/lib/errors";
import { searchPexelsImages } from "@/lib/idealy/connectors/pexels";
import { checkIpRateLimit } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

function json(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, {
    headers: { "Cache-Control": "no-store" },
    status,
  });
}

function requestIp(request: Request) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    undefined
  );
}

export async function GET(request: Request) {
  const token = await getSafeToken(request);
  if (!token) {
    return json({ error: "Une session Idealy authentifiée est requise." }, 401);
  }

  try {
    await checkIpRateLimit(requestIp(request), {
      keyPrefix: "ip-rate-limit:idealy-images",
      maxRequests: 60,
      windowSeconds: 60 * 60,
    });
  } catch (error) {
    if (error instanceof ChatbotError) {
      return json(
        { error: "Trop de recherches d’images. Réessayez plus tard." },
        429
      );
    }
    return json(
      { error: "La recherche d’images est temporairement indisponible." },
      503
    );
  }

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("query") || searchParams.get("q");

  if (!query || query.trim().length === 0) {
    return json({ error: "Le paramètre 'query' est requis." }, 400);
  }

  const perPage = Number(searchParams.get("perPage") || "6");
  const orientation = searchParams.get("orientation") as
    | "landscape"
    | "portrait"
    | "square"
    | undefined;

  const result = await searchPexelsImages({
    orientation: ["landscape", "portrait", "square"].includes(orientation || "")
      ? orientation
      : undefined,
    perPage: Number.isFinite(perPage) ? perPage : 6,
    query,
  });

  return json(
    {
      ...result,
      attribution: {
        label: "Photos provided by Pexels",
        url: "https://www.pexels.com/",
      },
    },
    result.configured ? 200 : 503,
  );
}
