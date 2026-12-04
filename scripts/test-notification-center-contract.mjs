import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

const service = read("../sidealy/src/services/notificationCenter.ts");
const center = read(
  "../sidealy/src/components/pages/NotificationCenterPage.tsx"
);
const account = read("../sidealy/src/components/layout/AccountChip.tsx");
const onboarding = read("../sidealy/src/components/auth/OnboardingPage.tsx");
const app = read("../sidealy/src/App.tsx");
const i18n = read("../sidealy/src/services/i18n.ts");

assert.match(service, /buildNotificationEntries/);
assert.match(service, /markNotificationsRead/);
assert.match(service, /storage/);
assert.match(center, /notifications\.whatsNew/);
assert.match(center, /openArtifact/);
assert.match(account, /onAuthStateChanged/);
assert.match(account, /sessionStatus:\s*"connected"/);
assert.doesNotMatch(account, /requiresSignIn/);
assert.match(onboarding, /setStoredVoicePreference\(preferredVoice\)/);
assert.match(onboarding, /setCompleted\(true\)/);
assert.match(onboarding, /previewVoiceSample/);
assert.match(app, /activePage === "notifications"/);

for (const key of [
  "sidebar.notifications",
  "notifications.title",
  "notifications.whatsNew",
  "notifications.newVoiceTitle",
  "notifications.missionReadyTitle",
]) {
  assert.ok(i18n.includes(JSON.stringify(key)), `Missing translation: ${key}`);
}

console.log(
  "Notification center, What's New, onboarding voice and Firebase session contracts passed."
);
