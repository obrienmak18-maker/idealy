import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compileProjectPreview } from "../lib/idealy/preview-compiler.ts";

const selfContained = compileProjectPreview({
  files: [
    {
      content: `import React, { useState } from "react";
import { ArrowRight as ContinueIcon } from "lucide-react";
export default function App() { const [count, setCount] = useState(0); return <button onClick={() => setCount(count + 1)}><ContinueIcon />{count}</button>; }`,
      path: "src/App.tsx",
    },
  ],
  projectTitle: "</title><script>parent.pwned=true</script>",
});
assert.equal(selfContained.status, "ready");
assert.match(selfContained.html, /const ContinueIcon = createDynamicIcon/);
assert.match(selfContained.html, /&lt;script&gt;parent\.pwned/);
assert.match(selfContained.html, /react@18\.3\.1/);
assert.match(selfContained.html, /react-dom@18\.3\.1/);
assert.match(selfContained.html, /@babel\/standalone@7\.28\.5/);
assert.doesNotMatch(selfContained.html, /lucide@latest/);
assert.doesNotMatch(selfContained.html, /Composant prêt sans export explicite/);

const modularProject = compileProjectPreview({
  files: [
    {
      content: '<script type="module" src="/src/main.tsx"></script>',
      path: "index.html",
    },
    {
      content:
        'import Header from "./components/Header"; export default function App() { return <Header />; }',
      path: "src/App.tsx",
    },
    {
      content:
        "export default function Header() { return <header>Ready</header>; }",
      path: "src/components/Header.tsx",
    },
  ],
});
assert.equal(modularProject.status, "error");
assert.match(modularProject.errorMessage ?? "", /unresolved project modules/);
assert.match(modularProject.html, /\.\/components\/Header/);

const artifact = readFileSync("components/chat/artifact.tsx", "utf8");
assert.match(artifact, /sandbox="allow-scripts"/);
assert.match(
  artifact,
  /event\.source !== previewIframeRef\.current\?\.contentWindow/
);
assert.match(artifact, /document\.querySelector\("iframe"\)\.srcdoc=/);

console.log("Preview compiler isolation and failure contract verified. ✓");
