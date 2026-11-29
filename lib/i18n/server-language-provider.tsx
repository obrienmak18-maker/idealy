import { LanguageProvider } from "./provider";
import { cookies } from "next/headers";
import type { SupportedLanguage } from "./language-store";

/**
 * Resolves the cookie-backed language within a Suspense boundary, then passes
 * that locale into the client provider so SSR and hydration render the same text.
 */
export async function ServerLanguageProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieLanguage = (await cookies()).get("NEXT_LOCALE")?.value;
  const initialLanguage: SupportedLanguage =
    cookieLanguage === "fr" || cookieLanguage === "es"
      ? cookieLanguage
      : "en";

  return (
    <LanguageProvider initialLanguage={initialLanguage}>
      {children}
    </LanguageProvider>
  );
}
