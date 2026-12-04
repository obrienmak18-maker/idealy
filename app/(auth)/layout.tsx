import type { Metadata } from "next";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthPageShell } from "@/components/auth/auth-page-shell";

export const metadata: Metadata = {
  robots: { follow: true, index: false },
};

const authShellCopy = {
  en: {
    back: "Back to Idealy",
    brandAria: "Idealy Home",
    notice: "AI can make mistakes. Verify important information before acting.",
  },
  es: {
    back: "Volver a Idealy",
    brandAria: "Inicio de Idealy",
    notice:
      "La IA puede cometer errores. Verifica la información importante antes de actuar.",
  },
  fr: {
    back: "Retour à Idealy",
    brandAria: "Accueil Idealy",
    notice:
      "L’IA peut se tromper. Vérifiez les informations importantes avant d’agir.",
  },
} as const;

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<AuthShellFallback />}>
      <AuthShell>{children}</AuthShell>
    </Suspense>
  );
}

async function AuthShell({ children }: { children: React.ReactNode }) {
  await connection();
  const locale = (await cookies()).get("NEXT_LOCALE")?.value;
  const copy =
    authShellCopy[locale === "fr" || locale === "es" ? locale : "en"];

  return (
    <AuthPageShell
      backHref="/welcome"
      backLabel={copy.back}
      brandAriaLabel={copy.brandAria}
      notice={copy.notice}
    >
      {children}
    </AuthPageShell>
  );
}

function AuthShellFallback() {
  return (
    <main
      aria-busy="true"
      aria-label="Idealy authentication"
      className="idealy-auth-page"
      role="status"
    >
      <div className="idealy-auth-page__inner">
        <div className="idealy-auth-skeleton" />
      </div>
    </main>
  );
}
