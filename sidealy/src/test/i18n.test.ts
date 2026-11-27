import { describe, expect, it } from "vitest";
import { DICTIONARIES, type LanguageCode } from "../services/i18n";

describe("application language dictionaries", () => {
  it.each(["fr", "es"] as const)(
    "keeps %s complete for every English interface label",
    (language: LanguageCode) => {
      const missingKeys = Object.keys(DICTIONARIES.en).filter(
        (key) => !DICTIONARIES[language][key]?.trim(),
      );

      expect(missingKeys).toEqual([]);
    },
  );
});
