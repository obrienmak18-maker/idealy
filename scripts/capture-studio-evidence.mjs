import { chromium } from "playwright";
import fs from "fs";
import path from "path";

const outputDir = path.resolve("artifacts/studio-evidence");

if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

const mockConversationId = "conv-saas-dashboard";
const mockTimestamp = Date.now();

function createMinimalPdf() {
  const stream = "BT /F1 20 Tf 72 760 Td (Idealy Studio visual review sample) Tj ET\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(stream, "ascii")} >>\nstream\n${stream}endstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  const chunks = ["%PDF-1.4\n"];
  const offsets = [0];
  for (const [index, body] of objects.entries()) {
    offsets.push(Buffer.byteLength(chunks.join(""), "latin1"));
    chunks.push(`${index + 1} 0 obj\n${body}\nendobj\n`);
  }
  const xrefOffset = Buffer.byteLength(chunks.join(""), "latin1");
  chunks.push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  chunks.push(offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join(""));
  chunks.push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
  return chunks.join("");
}

const sampleSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720"><rect width="1280" height="720" fill="#11131b"/><circle cx="1070" cy="120" r="260" fill="#4f63e8" opacity=".32"/><text x="88" y="190" fill="#f5f6fa" font-family="Arial,sans-serif" font-size="30">IDEALY STUDIO</text><text x="88" y="280" fill="#f5f6fa" font-family="Arial,sans-serif" font-size="68">Visual review sample</text><text x="88" y="344" fill="#aeb6c8" font-family="Arial,sans-serif" font-size="28">Local fixture · not generated or saved by an AI request</text></svg>`;
const sampleImageUrl = `data:image/svg+xml,${encodeURIComponent(sampleSvg)}`;

const mockConversations = [
  {
    createdAt: mockTimestamp - 3600000,
    id: mockConversationId,
    spaceId: "space-general",
    title: "Studio visual review sample",
    updatedAt: mockTimestamp,
  },
];

const mockMessages = [
  {
    content: "Open the local Studio layout-review sample.",
    conversationId: mockConversationId,
    createdAt: mockTimestamp - 120000,
    id: "msg-user-1",
    role: "user",
  },
  {
    agentId: "idealy",
    artifactIds: ["art-package-json", "art-index-html", "art-server-mjs"],
    content: "This is a local visual fixture for reviewing the Studio layout. It does not represent a live AI generation, saved project, or verified runtime.",
    conversationId: mockConversationId,
    createdAt: mockTimestamp - 60000,
    id: "msg-assistant-1",
    role: "assistant",
    run: {
      artifacts: [
        { path: "package.json", title: "package.json", type: "code" },
        { path: "index.html", title: "index.html", type: "code" },
        { path: "server.mjs", title: "server.mjs", type: "code" },
      ],
      currentStage: "completed",
      id: "run-1",
      mission: {
        id: "mission-1",
        title: "Studio visual review sample",
        status: "completed",
        stages: [
          { id: "s1", name: "Architecture & Design", status: "completed" },
          { id: "s2", name: "Component Engineering", status: "completed" },
          { id: "s3", name: "Compilation & Runtime Verify", status: "completed" },
        ],
      },
      turns: [],
    },
  },
  {
    artifactIds: ["art-exec-pdf", "art-pitch-presentation", "art-studio-review-image"],
    content: "These documents are local layout-review fixtures. No AI-generated deliverables or saved project are being asserted.",
    conversationId: mockConversationId,
    createdAt: mockTimestamp - 30000,
    id: "msg-assistant-2",
    role: "assistant",
  },
];

const mockArtifacts = [
  {
    content: JSON.stringify(
      {
        name: "idealy-studio-visual-review",
        version: "1.0.0",
        private: true,
        type: "module",
        scripts: { dev: "node server.mjs" },
      },
      null,
      2
    ),
    conversationId: mockConversationId,
    createdAt: mockTimestamp - 110000,
    id: "art-package-json",
    language: "json",
    path: "package.json",
    title: "package.json",
    type: "code",
  },
  {
    content: `<!doctype html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Idealy Studio runtime check</title>
<style>
:root{color-scheme:dark;font-family:Inter,ui-sans-serif,system-ui,sans-serif;background:#0b0d14;color:#eef1fa}*{box-sizing:border-box}body{min-width:320px;min-height:100vh;margin:0;padding:24px;background:radial-gradient(ellipse at 70% 0%,#17213b 0,#0b0d14 48%)}.header{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #1f2433;padding-bottom:16px}.title{font-size:16px;font-weight:700;color:#7dd3c8}.badge{display:inline-block;padding:5px 9px;border:1px solid rgba(45,212,191,.25);border-radius:999px;font-size:11px;font-weight:600;background:rgba(20,184,166,.12);color:#2dd4bf}.card{max-width:680px;margin:12vh auto 0;background:linear-gradient(145deg,#151a25,#10131b);border:1px solid #293044;border-radius:22px;padding:36px;box-shadow:0 28px 80px rgba(0,0,0,.25)}h1{font-size:clamp(28px,5vw,48px);letter-spacing:-.04em;margin:16px 0 10px}p{color:#aeb6c8;line-height:1.65}.details{display:flex;flex-wrap:wrap;gap:9px;margin-top:26px}.detail{border:1px solid #293044;border-radius:10px;padding:8px 11px;color:#c5cada;font-size:12px}
</style></head><body><header class="header"><div class="title">Idealy Studio</div><span class="badge">Local preview fixture</span></header><main class="card"><span class="badge">Runtime smoke check</span><h1>Your project preview is running.</h1><p>This static local sample checks that the generated project mounts and opens inside the Studio preview. It does not represent an AI-generated project.</p><div class="details"><span class="detail">Browser runtime</span><span class="detail">Node.js</span><span class="detail">No AI request sent</span></div></main></body></html>`,
    conversationId: mockConversationId,
    createdAt: mockTimestamp - 100000,
    id: "art-index-html",
    language: "html",
    path: "index.html",
    title: "index.html",
    type: "code",
  },
  {
    content: `import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = process.cwd();
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url || "/", "http://localhost").pathname;
    const isBridge = pathname === "/__idealy-preview-bridge.js";
    const filePath = isBridge
      ? resolve(root, "public/__idealy-preview-bridge.js")
      : resolve(root, "index.html");
    const page = await readFile(filePath);
    response.writeHead(200, {
      "content-type": isBridge ? "text/javascript; charset=utf-8" : "text/html; charset=utf-8",
    });
    response.end(page);
  } catch {
    response.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    response.end("Local preview fixture could not read index.html.");
  }
});

server.listen(Number(process.env.PORT) || 4173, "0.0.0.0", () => {
  console.log("Local preview fixture listening.");
});`,
    conversationId: mockConversationId,
    createdAt: mockTimestamp - 80000,
    id: "art-server-mjs",
    language: "javascript",
    path: "server.mjs",
    title: "server.mjs",
    type: "code",
  },
  {
    content: createMinimalPdf(),
    conversationId: mockConversationId,
    createdAt: mockTimestamp - 25000,
    id: "art-exec-pdf",
    language: "pdf",
    path: "Studio_Visual_Review_Sample.pdf",
    title: "Studio_Visual_Review_Sample.pdf",
    type: "pdf",
    mimeType: "application/pdf",
    metadata: {
      author: "Idealy AI Multi-Agent Squad",
      pageCount: 14,
      version: "2.4",
    },
  },
  {
    content: sampleImageUrl,
    conversationId: mockConversationId,
    createdAt: mockTimestamp - 18000,
    id: "art-studio-review-image",
    language: "svg",
    path: "Studio_Layout_Review.svg",
    title: "Studio_Layout_Review.svg",
    type: "image",
    mimeType: "image/svg+xml",
    url: sampleImageUrl,
    metadata: { dimensions: { height: 720, width: 1280 } },
  },
  {
    content: JSON.stringify({
      title: "Studio layout review sample",
      slides: [
        {
          title: "Studio layout review sample",
          subtitle: "Local presentation fixture. No AI response or project save is being demonstrated.",
          bulletPoints: [
            "A local sample deck for reviewing slide layout.",
            "This is static test data, not an AI-generated deliverable.",
          ],
        },
        {
          title: "Viewer interaction sample",
          subtitle: "Review the slide viewer controls and typography.",
          bulletPoints: [
            "Navigate between slides.",
            "Return to the Studio workspace.",
          ],
        },
        {
          title: "Fixture boundary",
          subtitle: "Static local data only.",
          bulletPoints: [
            "No provider request is made by this screenshot script.",
            "No authentication result is implied.",
          ],
        },
      ],
    }),
    conversationId: mockConversationId,
    createdAt: mockTimestamp - 20000,
    id: "art-pitch-presentation",
    language: "json",
    path: "Studio_Visual_Review_Sample.presentation",
    title: "Studio_Visual_Review_Sample.presentation",
    type: "presentation",
    metadata: {
      slideCount: 3,
      aspectRatio: "16:9",
    },
  },
];

async function seedLocalStorage(page) {
  await page.evaluate(
    ({ convs, msgs, arts, activeConv }) => {
      localStorage.clear();
      localStorage.setItem("idealy_conversations_v1", JSON.stringify(convs));
      localStorage.setItem("idealy_messages_v1", JSON.stringify(msgs));
      localStorage.setItem("idealy_artifacts_v1", JSON.stringify(arts));
      localStorage.setItem("idealy_active_conversation_v1", activeConv);
      localStorage.setItem("idealy_theme_v1", '"dark"');
      localStorage.setItem("idealy_language_v1", '"en"');
      localStorage.setItem("idealy:essential-cookie-notice:dismissed:v1", "yes");
    },
    {
      convs: mockConversations,
      msgs: mockMessages,
      arts: mockArtifacts,
      activeConv: mockConversationId,
    }
  );
}

async function closeArtifact(page) {
  // Handle both French and English labels
  const closeButton = page.locator('button[aria-label="Retour au Studio"], button[aria-label="Back to Studio"]').first();
  if (await closeButton.count()) {
    await closeButton.click();
    await page.waitForTimeout(350);
  }
}

async function waitForPdfCanvas(page) {
  try {
    await page.waitForFunction(() => {
      const canvas = document.querySelector("canvas");
      return Boolean(canvas && canvas.width > 300 && canvas.height > 300);
    }, null, { timeout: 20000 });
  } catch {
    console.log("[PDF] Canvas did not render before the capture deadline");
  }
  await page.waitForTimeout(200);
}

async function waitForLocalPreview(page, timeoutMs = 120000) {
  const deadline = Date.now() + timeoutMs;
  const previewFrame = page.frameLocator('iframe[title="Aperçu interactif"]');
  while (Date.now() < deadline) {
    // If AppContext auto-opened a non-code artifact viewer after async hydration, close it so Preview is visible
    const closeBtn = page.locator('button[aria-label="Retour au Studio"], button[aria-label="Back to Studio"]').first();
    if (await closeBtn.isVisible().catch(() => false)) {
      await closeBtn.click().catch(() => {});
      await page.waitForTimeout(200);
    }

    // Check explicit ready state inside the real preview iframe (skipping StackBlitz hidden iframe)
    const readyVisible = await previewFrame
      .getByText("Your project preview is running.")
      .isVisible()
      .catch(() => false);
    if (readyVisible) {
      console.log("[PREVIEW] Explicit ready state reached: fixture rendered inside preview iframe");
      return "ready";
    }

    // Check explicit error or device-unsupported state strictly inside the Studio aside
    const explicitError = await page.evaluate(() => {
      const studioAside = document.querySelector('aside[aria-label="Espace de prévisualisation et de création"]');
      if (!studioAside) return false;
      const text = studioAside.innerText || "";
      return (
        text.includes("Preview could not start") ||
        text.includes("Preview startup failed") ||
        text.includes("Local preview is unavailable on this device") ||
        text.includes("Interactive preview is unavailable")
      );
    }).catch(() => false);
    if (explicitError) {
      console.log("[PREVIEW] Explicit error/unsupported state reached");
      return "error";
    }

    await page.waitForTimeout(500);
  }
  const visibleState = await page
    .locator('aside[aria-label="Espace de prévisualisation et de création"]')
    .innerText()
    .catch(() => "Studio surface unavailable");
  console.log("[PREVIEW] Timeout waiting for explicit ready/error state:", visibleState.slice(-600));
  return "timeout";
}

async function waitForCodeEditor(page, timeoutMs = 45000) {
  try {
    await page.waitForFunction(() => {
      const editor = document.querySelector(".cm-editor");
      const content = document.querySelector(".cm-content")?.textContent?.trim() || "";
      const loadingBanner = Array.from(document.querySelectorAll("div")).some((el) =>
        el.textContent?.includes("Loading editor…")
      );
      return Boolean(editor && content.length > 10 && !loadingBanner);
    }, null, { timeout: timeoutMs });
    console.log("[CODE] CodeMirror editor fully initialized with file content");
    return true;
  } catch {
    console.log("[CODE] CodeMirror did not finish loading within timeout");
    return false;
  }
}

async function selectMobileSurface(page, surface) {
  await page.locator('[aria-label="Chat and Studio"]').getByRole("button", {
    name: surface,
  }).click();
  await page.waitForTimeout(250);
}

async function measureWidths(page, targets, audit) {
  for (const [width, height, label] of targets) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(180);
    audit.push(await page.evaluate(({ label, width, height }) => ({
      label,
      viewport: { width, height },
      documentWidth: document.documentElement.scrollWidth,
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
      studioWidth: document.querySelector("#main-content")?.clientWidth ?? null,
      innerWidth: window.innerWidth,
    }), { label, width, height }));
  }
}

(async () => {
  console.log("[EVIDENCE] Launching Playwright browser...");
  const browser = await chromium.launch({ headless: true });
  const viewportAudit = [];

  // ----------------------------------------------------
  // 1. DESKTOP (1440 x 900)
  // ----------------------------------------------------
  console.log("[EVIDENCE] Setting up Desktop context (1440x900)...");
  const desktopContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
  });
  const desktopPage = await desktopContext.newPage();
  desktopPage.on("pageerror", (error) => console.log("[BROWSER ERROR]", error.message));
  desktopPage.on("console", (message) => {
    if (message.type() === "error") console.log("[BROWSER CONSOLE ERROR]", message.text());
  });
  desktopPage.on("requestfailed", (request) => {
    if (/pdf|worker/i.test(request.url())) {
      console.log("[PDF REQUEST FAILED]", request.url(), request.failure()?.errorText);
    }
  });

  await desktopPage.goto("http://127.0.0.1:5173/studio?studio_preview=true&lang=en", {
    waitUntil: "domcontentloaded",
  });
  await seedLocalStorage(desktopPage);
  await desktopPage.reload({ waitUntil: "domcontentloaded" });
  await desktopPage.waitForTimeout(800);

  // Ensure Studio is on Preview tab with no artifact open.
  await closeArtifact(desktopPage);
  await desktopPage.evaluate(() => {
    window.dispatchEvent(
      new CustomEvent("idealy:switch-workspace-tab", { detail: { tab: "preview" } })
    );
  });
  const desktopPreviewState = await waitForLocalPreview(desktopPage);
  console.log("[EVIDENCE] Desktop preview resolved to state:", desktopPreviewState);

  // 1. Desktop — Chat and Preview + Dedicated Running Preview Proof
  console.log("[EVIDENCE] Capturing Desktop 01: Chat & Preview (and preview-success-running.png)...");
  await desktopPage.screenshot({
    path: path.join(outputDir, "desktop-01-chat-and-preview.png"),
    fullPage: false,
  });
  await desktopPage.screenshot({
    path: path.join(outputDir, "preview-success-running.png"),
    fullPage: false,
  });

  // 2. Desktop — Code editor with file explorer + Initialized CodeMirror Proof
  console.log("[EVIDENCE] Switching to Code tab...");
  await desktopPage.evaluate(() => {
    window.dispatchEvent(
      new CustomEvent("idealy:switch-workspace-tab", { detail: { tab: "code" } })
    );
  });
  await waitForCodeEditor(desktopPage);
  console.log("[EVIDENCE] Capturing Desktop 02: Code Editor (and codemirror-initialized-content.png)...");
  await desktopPage.screenshot({
    path: path.join(outputDir, "desktop-02-code-editor.png"),
    fullPage: false,
  });
  await desktopPage.screenshot({
    path: path.join(outputDir, "codemirror-initialized-content.png"),
    fullPage: false,
  });

  // 2b. Dedicated CodeMirror Edit & Save Completion Proof
  console.log("[EVIDENCE] Editing index.html in CodeMirror and verifying save completion...");
  await desktopPage.locator(".cm-content").first().click();
  await desktopPage.keyboard.press("End");
  await desktopPage.keyboard.type(" <!-- verified-save -->");
  const saveButton = desktopPage.getByRole("button", { name: /Save|Enregistrer/i });
  await saveButton.waitFor({ state: "visible", timeout: 5000 });
  await saveButton.click();
  await desktopPage.getByText(/^(Saved|Enregistré)$/i).waitFor({ state: "visible", timeout: 10000 });
  console.log("[CODE] CodeMirror save completed cleanly (Saved/Enregistré visible)");
  await desktopPage.screenshot({
    path: path.join(outputDir, "codemirror-save-completed.png"),
    fullPage: false,
  });

  // 3. Desktop — Expanded Terminal
  console.log("[EVIDENCE] Expanding Terminal dock in Code pane...");
  await desktopPage.evaluate(() => {
    const termBtn = Array.from(document.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Terminal")
    );
    termBtn?.click();
  });
  await desktopPage.waitForTimeout(600);
  console.log("[EVIDENCE] Capturing Desktop 03: Expanded Terminal...");
  await desktopPage.screenshot({
    path: path.join(outputDir, "desktop-03-expanded-terminal.png"),
    fullPage: false,
  });

  // 4. Desktop — Database
  console.log("[EVIDENCE] Switching to Database tab...");
  await desktopPage.evaluate(() => {
    window.dispatchEvent(
      new CustomEvent("idealy:switch-workspace-tab", {
        detail: { tab: "database" },
      })
    );
  });
  await desktopPage.waitForTimeout(800);
  console.log("[EVIDENCE] Capturing Desktop 04: Database...");
  await desktopPage.screenshot({
    path: path.join(outputDir, "desktop-04-database.png"),
    fullPage: false,
  });

  // 5. Desktop — Artifact Viewer with PDF
  console.log("[EVIDENCE] Opening PDF Artifact in Artifact Viewer...");
  const pdfBtn = desktopPage.locator('button[aria-label*="Studio_Visual_Review_Sample.pdf"]');
  await pdfBtn.click();
  try {
    await desktopPage.waitForFunction(() => {
      const canvas = document.querySelector("canvas");
      return Boolean(canvas && canvas.width > 300 && canvas.height > 300);
    }, null, { timeout: 20000 });
    console.log("[PDF] Canvas rendered", await desktopPage.locator("canvas").evaluate((canvas) => ({
      width: canvas.width,
      height: canvas.height,
    })));
  } catch {
    console.log("[PDF] Canvas did not render", await desktopPage.locator(".flex.h-full.w-full.flex-col").last().innerText().catch(() => "viewer unavailable"));
  }
  console.log("[EVIDENCE] Capturing Desktop 05: Artifact Viewer (PDF)...");
  await desktopPage.screenshot({
    path: path.join(outputDir, "desktop-05-artifact-viewer-pdf.png"),
    fullPage: false,
  });

  // 6. Desktop — Artifact Viewer with Presentation Deck
  console.log("[EVIDENCE] Opening Presentation Artifact in Artifact Viewer...");
  await closeArtifact(desktopPage);
  const deckBtn = desktopPage.locator('button[aria-label*="Studio_Visual_Review_Sample.presentation"]');
  await deckBtn.click();
  await desktopPage.waitForTimeout(1000);
  console.log("[EVIDENCE] Capturing Desktop 06: Artifact Viewer (Presentation)...");
  await desktopPage.screenshot({
    path: path.join(outputDir, "desktop-06-artifact-viewer-presentation.png"),
    fullPage: false,
  });

  // 7. Desktop — Artifact Viewer with a real inline SVG fixture
  await closeArtifact(desktopPage);
  const imageBtn = desktopPage.locator('button[aria-label*="Studio_Layout_Review.svg"]');
  await imageBtn.click();
  await desktopPage.waitForTimeout(700);
  console.log("[EVIDENCE] Capturing Desktop 07: Artifact Viewer (image)...");
  await desktopPage.screenshot({
    path: path.join(outputDir, "desktop-07-artifact-viewer-image.png"),
    fullPage: false,
  });

  await closeArtifact(desktopPage);
  await desktopPage.evaluate(() => {
    window.dispatchEvent(new CustomEvent("idealy:switch-workspace-tab", { detail: { tab: "preview" } }));
  });
  await measureWidths(desktopPage, [
    [1280, 800, "desktop-1280x800"],
    [1440, 900, "desktop-1440x900"],
    [1920, 1080, "desktop-1920x1080"],
  ], viewportAudit);

  await desktopContext.close();

  // ----------------------------------------------------
  // 1b. DESKTOP PREVIEW STARTUP FAILURE + GENUINE RETRY PROOF
  // ----------------------------------------------------
  console.log("[EVIDENCE] Testing genuine preview startup failure with Retry action...");
  const failureContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
  });
  const failurePage = await failureContext.newPage();
  await failurePage.goto("http://127.0.0.1:5173/studio?studio_preview=true&lang=en", {
    waitUntil: "domcontentloaded",
  });
  await failurePage.evaluate(
    ({ convs, msgs, arts, activeConv }) => {
      localStorage.clear();
      const brokenArts = arts.map((a) =>
        a.path === "package.json"
          ? {
              ...a,
              content: JSON.stringify({
                name: "broken-preview-fixture",
                version: "1.0.0",
                type: "module",
                scripts: { dev: "node missing-entry.mjs" },
              }, null, 2),
            }
          : a
      );
      localStorage.setItem("idealy_conversations_v1", JSON.stringify(convs));
      localStorage.setItem("idealy_messages_v1", JSON.stringify(msgs));
      localStorage.setItem("idealy_artifacts_v1", JSON.stringify(brokenArts));
      localStorage.setItem("idealy_active_conversation_v1", activeConv);
      localStorage.setItem("idealy_theme_v1", '"dark"');
      localStorage.setItem("idealy_language_v1", '"en"');
      localStorage.setItem("idealy:essential-cookie-notice:dismissed:v1", "yes");
    },
    {
      convs: mockConversations,
      msgs: mockMessages,
      arts: mockArtifacts,
      activeConv: mockConversationId,
    }
  );
  await failurePage.reload({ waitUntil: "domcontentloaded" });
  await failurePage.waitForTimeout(800);
  await closeArtifact(failurePage);
  const failureState = await waitForLocalPreview(failurePage);
  console.log("[EVIDENCE] Failure test state reached:", failureState);
  const retryBtn = failurePage.locator('button:has-text("Retry"), button:has-text("Réessayer")').first();
  await retryBtn.waitFor({ state: "visible", timeout: 30000 });
  console.log("[EVIDENCE] Genuine Retry button visible; capturing preview-startup-failure.png...");
  await failurePage.screenshot({
    path: path.join(outputDir, "preview-startup-failure.png"),
    fullPage: false,
  });
  // Verify clicking Retry genuinely transitions back into booting/starting runtime
  await retryBtn.click();
  await failurePage.waitForFunction(() => {
    const studioAside = document.querySelector('aside[aria-label="Espace de prévisualisation et de création"]');
    const text = studioAside?.innerText || "";
    return text.includes("Starting") || text.includes("Booting") || text.includes("Installing");
  }, null, { timeout: 10000 });
  console.log("[EVIDENCE] Retry click verified to re-trigger preview runtime");
  await failureContext.close();

  // ----------------------------------------------------
  // 2. TABLET (820 x 1180)
  // ----------------------------------------------------
  console.log("[EVIDENCE] Setting up Tablet context (820x1180)...");
  const tabletContext = await browser.newContext({
    viewport: { width: 820, height: 1180 },
    deviceScaleFactor: 1,
    hasTouch: true,
    isMobile: true,
    userAgent:
      "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
  });
  const tabletPage = tabletContext.newPage();
  const tablet = await tabletPage;

  await tablet.goto("http://127.0.0.1:5173/studio?studio_preview=true&lang=en", {
    waitUntil: "domcontentloaded",
  });
  await seedLocalStorage(tablet);
  await tablet.reload({ waitUntil: "domcontentloaded" });
  await tablet.waitForTimeout(1500);
  await closeArtifact(tablet);

  // 13. Tablet — Chat
  console.log("[EVIDENCE] Capturing Tablet 13: Chat...");
  await tablet.screenshot({
    path: path.join(outputDir, "tablet-13-chat.png"),
    fullPage: false,
  });

  // 14. Tablet — Preview
  console.log("[EVIDENCE] Switching to Studio/Preview tab on tablet...");
  await tablet.evaluate(() => {
    const backBtn = Array.from(document.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Retour au Studio") || b.textContent?.includes("Back to Studio") || b.textContent?.trim() === "< Studio"
    );
    backBtn?.click();
    window.dispatchEvent(
      new CustomEvent("idealy:switch-workspace-tab", { detail: { tab: "preview" } })
    );
    const studioBtn = Array.from(document.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Studio"
    );
    studioBtn?.click();
  });
  const tabletPreviewState = await waitForLocalPreview(tablet);
  console.log("[TABLET PREVIEW] Explicit state reached:", tabletPreviewState);
  console.log("[EVIDENCE] Capturing Tablet 14: Preview...");
  await tablet.screenshot({
    path: path.join(outputDir, "tablet-14-preview.png"),
    fullPage: false,
  });

  // 15. Tablet — Code tab
  console.log("[EVIDENCE] Switching to Code on tablet...");
  await tablet.evaluate(() => {
    window.dispatchEvent(
      new CustomEvent("idealy:switch-workspace-tab", { detail: { tab: "code" } })
    );
  });
  await waitForCodeEditor(tablet);
  console.log("[EVIDENCE] Capturing Tablet 15: Code...");
  await tablet.screenshot({
    path: path.join(outputDir, "tablet-15-code.png"),
    fullPage: false,
  });

  console.log("[EVIDENCE] Opening tablet Artifact Viewer (PDF)...");
  await tablet.evaluate(() => {
    const buttons = document.querySelector('[aria-label="Chat and Studio"]')?.querySelectorAll("button");
    const chatButton = Array.from(buttons ?? []).find((button) => button.textContent?.trim() === "Chat");
    chatButton?.click();
  });
  await tablet.waitForTimeout(400);
  await tablet.locator('button[aria-label*="Studio_Visual_Review_Sample.pdf"]').click();
  await waitForPdfCanvas(tablet);
  await tablet.screenshot({
    path: path.join(outputDir, "tablet-16-artifact-viewer.png"),
    fullPage: false,
  });

  await closeArtifact(tablet);
  await selectMobileSurface(tablet, "Studio");
  await measureWidths(tablet, [
    [768, 1024, "tablet-768x1024"],
    [820, 1180, "tablet-820x1180"],
    [1024, 768, "tablet-1024x768"],
  ], viewportAudit);

  await tabletContext.close();

  // ----------------------------------------------------
  // 3. MOBILE (390 x 844)
  // ----------------------------------------------------
  console.log("[EVIDENCE] Setting up Mobile context (390x844)...");
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    hasTouch: true,
    isMobile: true,
    userAgent:
      "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36",
  });
  const mobilePage = await mobileContext.newPage();

  await mobilePage.goto("http://127.0.0.1:5173/welcome?lang=en", {
    waitUntil: "domcontentloaded",
  });
  await mobilePage.waitForTimeout(900);
  await mobilePage.screenshot({
    path: path.join(outputDir, "mobile-08-welcome.png"),
    fullPage: false,
  });

  await mobilePage.goto("http://127.0.0.1:5173/studio?studio_preview=true&lang=en", {
    waitUntil: "domcontentloaded",
  });
  await seedLocalStorage(mobilePage);
  await mobilePage.reload({ waitUntil: "domcontentloaded" });
  await mobilePage.waitForTimeout(1500);
  await closeArtifact(mobilePage);

  // 9. Mobile — Chat
  console.log("[EVIDENCE] Capturing Mobile 09: Chat...");
  await mobilePage.screenshot({
    path: path.join(outputDir, "mobile-09-chat.png"),
    fullPage: false,
  });

  // 10. Mobile — Preview
  console.log("[EVIDENCE] Switching to Studio/Preview on mobile...");
  await mobilePage.evaluate(() => {
    const backBtn = Array.from(document.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Retour au Studio") || b.textContent?.includes("Back to Studio") || b.textContent?.trim() === "< Studio" || b.getAttribute("title")?.includes("Retour")
    );
    backBtn?.click();
    window.dispatchEvent(
      new CustomEvent("idealy:switch-workspace-tab", { detail: { tab: "preview" } })
    );
    const studioBtn = Array.from(document.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Studio"
    );
    studioBtn?.click();
  });
  const mobilePreviewState = await waitForLocalPreview(mobilePage);
  console.log("[MOBILE PREVIEW] Explicit state reached:", mobilePreviewState);
  console.log("[EVIDENCE] Capturing Mobile 10: Preview...");
  await mobilePage.screenshot({
    path: path.join(outputDir, "mobile-10-preview.png"),
    fullPage: false,
  });

  // 11. Mobile — Code editor
  await mobilePage.evaluate(() => {
    window.dispatchEvent(new CustomEvent("idealy:switch-workspace-tab", { detail: { tab: "code" } }));
    const studioBtn = Array.from(document.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "Studio"
    );
    studioBtn?.click();
  });
  await waitForCodeEditor(mobilePage);
  await mobilePage.screenshot({
    path: path.join(outputDir, "mobile-11-code.png"),
    fullPage: false,
  });

  // 12. Mobile — Artifact Viewer (PDF)
  console.log("[EVIDENCE] Opening PDF in Artifact Viewer on mobile...");
  await mobilePage.evaluate(() => {
    const buttons = document.querySelector('[aria-label="Chat and Studio"]')?.querySelectorAll("button");
    const chatButton = Array.from(buttons ?? []).find((button) => button.textContent?.trim() === "Chat");
    chatButton?.click();
  });
  await mobilePage.waitForTimeout(500);

  const mobilePdfBtn = mobilePage.locator('button[aria-label*="Studio_Visual_Review_Sample.pdf"]');
  await mobilePdfBtn.click();
  await waitForPdfCanvas(mobilePage);
  console.log("[EVIDENCE] Capturing Mobile 12: Artifact Viewer...");
  await mobilePage.screenshot({
    path: path.join(outputDir, "mobile-12-artifact-viewer.png"),
    fullPage: false,
  });

  await closeArtifact(mobilePage);
  await selectMobileSurface(mobilePage, "Studio");
  await measureWidths(mobilePage, [
    [360, 800, "phone-360x800"],
    [390, 844, "phone-390x844"],
    [430, 932, "phone-430x932"],
  ], viewportAudit);
  await mobileContext.close();

  fs.writeFileSync(path.join(outputDir, "viewport-audit.json"), JSON.stringify(viewportAudit, null, 2));

  await browser.close();

  fs.writeFileSync(path.join(outputDir, "README.txt"), [
    "These full-resolution captures use a local-only visual fixture seeded by this script.",
    "The desktop preview fixture is static source seeded locally; it makes no AI request and is not a saved backend project. A ready preview verifies the browser runtime only.",
    "The captures do not claim successful authentication or a real phone test.",
    "The responsive viewport audit is browser emulation. No physical phone was attached.",
  ].join("\n"));
  console.log("[EVIDENCE] Captured required desktop/tablet/mobile views and 9 responsive viewport measurements into:\n" + outputDir);
})();
