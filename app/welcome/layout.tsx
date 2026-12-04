import type { Metadata } from "next";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { SITE_URL } from "@/lib/seo/site-url";

const metadataByLanguage = {
  en: {
    description:
      "Idealy helps you clarify an idea, plan a project, and build an application with an AI-powered workspace.",
    language: "en-US",
    ogDescription:
      "Turn an intention into a mission, plan, and visible application with Idealy.",
    ogLocale: "en_US",
    title: "Turn an idea into a project",
    twitterDescription:
      "Describe an idea, plan your project, and build with an AI-powered workspace.",
  },
  es: {
    description:
      "Idealy te ayuda a aclarar una idea, planificar un proyecto y crear una aplicación con un espacio de trabajo asistido por IA.",
    language: "es-ES",
    ogDescription:
      "Convierte una idea en una misión, un plan y una aplicación visible con Idealy.",
    ogLocale: "es_ES",
    title: "Convierte una idea en un proyecto",
    twitterDescription:
      "Describe una idea, planifica tu proyecto y construye con un espacio de trabajo asistido por IA.",
  },
  fr: {
    description:
      "Idealy vous aide à clarifier une idée, planifier un projet et créer une application dans un espace de travail assisté par IA.",
    language: "fr-FR",
    ogDescription:
      "Transformez une idée en mission, en plan et en application visible avec Idealy.",
    ogLocale: "fr_FR",
    title: "Passez de l’idée à un projet",
    twitterDescription:
      "Décrivez une idée, planifiez votre projet et construisez avec un espace de travail assisté par IA.",
  },
} as const;

type Locale = keyof typeof metadataByLanguage;

function resolveLocale(value: string | undefined): Locale {
  return value === "fr" || value === "es" ? value : "en";
}

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const locale = resolveLocale((await cookies()).get("NEXT_LOCALE")?.value);
  const page = metadataByLanguage[locale];

  return {
    alternates: { canonical: "/welcome" },
    description: page.description,
    openGraph: {
      description: page.ogDescription,
      locale: page.ogLocale,
      title: `Idealy — ${page.title}`,
      type: "website",
      url: "/welcome",
    },
    title: page.title,
    twitter: {
      card: "summary_large_image",
      description: page.twitterDescription,
      title: `Idealy — ${page.title}`,
    },
  };
}

export default async function WelcomeLayout({
  children,
}: {
  children: ReactNode;
}) {
  await connection();
  const locale = resolveLocale((await cookies()).get("NEXT_LOCALE")?.value);
  const baseUrl = SITE_URL;
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    applicationCategory: "BusinessApplication",
    description: metadataByLanguage[locale].description,
    inLanguage: metadataByLanguage[locale].language,
    name: "Idealy",
    operatingSystem: "Web",
    url: `${baseUrl}/welcome`,
  };

  return (
    <>
      <script
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        type="application/ld+json"
      />
      {children}
    </>
  );
}
