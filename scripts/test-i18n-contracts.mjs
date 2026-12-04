import assert from "node:assert/strict";
import fs from "node:fs";

console.log("Verifying Idealy tri-lingual dictionary symmetry (EN, FR, ES)...");

const raw = fs.readFileSync("sidealy/src/services/i18n.ts", "utf8");
const content = raw.replace(/\r\n/g, "\n");

const enStart = content.indexOf("  en: {");
const frStart = content.indexOf("  fr: {");
const esStart = content.indexOf("  es: {");
const end = content.indexOf("\n};\n", Math.max(enStart, frStart, esStart));

assert.ok(
  enStart !== -1 && frStart !== -1 && esStart !== -1 && end !== -1,
  "Dictionary markers found"
);

const sections = [
  { key: "en", start: enStart },
  { key: "fr", start: frStart },
  { key: "es", start: esStart },
].sort((a, b) => a.start - b.start);

function sectionFor(key) {
  const index = sections.findIndex((item) => item.key === key);
  const start = sections[index].start;
  const nextEnd = index + 1 < sections.length ? sections[index + 1].start : end;
  return content.slice(start, nextEnd);
}

function getKeys(text) {
  const matches = [...text.matchAll(/"([^"]+)":/g)];
  return matches.map((m) => m[1]).sort();
}

const enKeys = getKeys(sectionFor("en"));
const frKeys = getKeys(sectionFor("fr"));
const esKeys = getKeys(sectionFor("es"));

assert.ok(
  enKeys.length >= 60,
  `EN dictionary must contain >= 60 keys, got ${enKeys.length}`
);
if (frKeys.length !== enKeys.length || esKeys.length !== enKeys.length) {
  const enSet = new Set(enKeys);
  const frSet = new Set(frKeys);
  const esSet = new Set(esKeys);
  console.error(
    "FR-EN:",
    frKeys.filter((k) => !enSet.has(k))
  );
  console.error(
    "EN-FR:",
    enKeys.filter((k) => !frSet.has(k))
  );
  console.error(
    "ES-EN:",
    esKeys.filter((k) => !enSet.has(k))
  );
  console.error(
    "EN-ES:",
    enKeys.filter((k) => !esSet.has(k))
  );
  console.error(
    "Dupes EN:",
    enKeys.filter((k, i) => enKeys.indexOf(k) !== i)
  );
  console.error(
    "Dupes FR:",
    frKeys.filter((k, i) => frKeys.indexOf(k) !== i)
  );
  console.error(
    "Dupes ES:",
    esKeys.filter((k, i) => esKeys.indexOf(k) !== i)
  );
}
assert.equal(
  frKeys.length,
  enKeys.length,
  `FR key count (${frKeys.length}) must match EN (${enKeys.length})`
);
assert.equal(
  esKeys.length,
  enKeys.length,
  `ES key count (${esKeys.length}) must match EN (${enKeys.length})`
);

for (let i = 0; i < enKeys.length; i++) {
  assert.equal(
    frKeys[i],
    enKeys[i],
    `Key mismatch at index ${i}: FR has "${frKeys[i]}" vs EN "${enKeys[i]}"`
  );
  assert.equal(
    esKeys[i],
    enKeys[i],
    `Key mismatch at index ${i}: ES has "${esKeys[i]}" vs EN "${enKeys[i]}"`
  );
}

console.log(
  `✓ All ${enKeys.length} dictionary keys are 100% symmetric across English (default), French, and Spanish.`
);
