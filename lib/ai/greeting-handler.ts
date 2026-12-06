export function isSimpleGreeting(text: string): boolean {
  if (!text) {
    return false;
  }
  const clean = text
    .toLowerCase()
    .trim()
    .replace(/[!?,;.:\s]+/g, " ")
    .trim();

  if (!clean) {
    return false;
  }

  const words = clean.split(" ").filter(Boolean);
  if (words.length > 5) {
    return false;
  }

  const greetingTokens = new Set([
    "bonjour",
    "salut",
    "hey",
    "hello",
    "hi",
    "coucou",
    "yo",
    "bonsoir",
    "hola",
    "buenas",
    "buenos",
    "dias",
    "tardes",
    "good",
    "morning",
    "afternoon",
    "evening",
    "cc",
    "slt",
    "bjr",
    "wesh",
    "re",
  ]);

  const conversationalPhrases = [
    "ca va",
    "ça va",
    "comment vas tu",
    "comment tu vas",
    "comment ca va",
    "comment ça va",
    "how are you",
    "what's up",
    "whats up",
    "como estas",
    "cómo estás",
    "que tal",
    "qué tal",
  ];

  if (
    conversationalPhrases.some(
      (phrase) => clean.startsWith(phrase) || clean === phrase
    )
  ) {
    return true;
  }

  // If 1 to 3 words and all are greeting tokens
  return (
    words.length <= 3 && words.every((w) => greetingTokens.has(w) || w === "")
  );
}

export function getGreetingReply({
  agentName,
  displayName,
  language = "en",
  tone,
  way = "professional",
}: {
  agentName?: string | null;
  displayName?: string | null;
  language?: string | null;
  tone?: string | null;
  way?: string | null;
}): string {
  const nameGreeting = displayName ? ` ${displayName}` : "";
  const lang = (language ?? "en").toLowerCase().slice(0, 2);

  if (lang === "fr") {
    switch (way) {
      case "ninja":
        return `Salut${nameGreeting} ! Droit au but — décris ce que tu veux construire et on s’y met tout de suite.`;
      case "mage":
        return `Bonjour${nameGreeting} ! Quelle idée ou interface veux-tu façonner aujourd’hui ?`;
      case "hunter":
        return `Salut${nameGreeting} ! Quelle piste ou application veut-on explorer et mettre au point aujourd’hui ?`;
      default:
        return `Bonjour${nameGreeting} ! Décris ton projet ou ta question technique, et avançons étape par étape.`;
    }
  }

  if (lang === "es") {
    switch (way) {
      case "ninja":
        return `¡Hola${nameGreeting}! Directo al grano: cuéntame qué quieres construir y nos ponemos ya.`;
      case "mage":
        return `¡Hola${nameGreeting}! ¿Qué idea o experiencia visual quieres dar forma hoy?`;
      case "hunter":
        return `¡Hola${nameGreeting}! ¿Qué reto técnico o aplicación vamos a explorar hoy?`;
      default:
        return `¡Hola${nameGreeting}! Cuéntame qué quieres crear o resolver y avancemos paso a paso.`;
    }
  }

  // English (default)
  switch (way) {
    case "ninja":
      return `Hey${nameGreeting}! Ready to ship cleanly at full speed — tell me what you'd like to create today.`;
    case "mage":
      return `Hello${nameGreeting}! What creative idea or interface shall we design and build today?`;
    case "hunter":
      return `Hello${nameGreeting}! Ready to track down the sharpest architecture and build something solid? What's your idea?`;
    default:
      return `Hello${nameGreeting}! Describe what you'd like to create or refine, and we'll move step by step.`;
  }
}
