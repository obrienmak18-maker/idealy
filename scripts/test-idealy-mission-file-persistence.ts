import assert from "node:assert/strict";
import { persistMissionFileEdit } from "../sidealy/src/services/missionFilePersistence";

async function main() {
  const missionId = "42f10142-e2c6-4d10-a5dc-80f2ac5abc77";
  const currentFile = { content: "before", path: "src/App.tsx", version: 7 };

  const calls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
  const fetcher = async (input: RequestInfo | URL, init?: RequestInit) => {
  calls.push({ input, init });
  if (calls.length === 1) return Response.json({ files: [currentFile], lastSequence: 9 });
  return Response.json({
    file: {
      ...currentFile,
      content: "after",
      missionId,
      status: "saved",
      version: 8,
    },
    lastSequence: 10,
  });
  };

  const saved = await persistMissionFileEdit(fetcher, missionId, currentFile.path, "after");
assert.equal(saved.version, 8);
assert.equal(saved.content, "after");
assert.equal(calls[0]?.input, `/api/idealy/missions/${missionId}/files`);
assert.equal(calls[1]?.input, `/api/idealy/missions/${missionId}/files/edit`);
assert.equal(calls[1]?.init?.method, "PATCH");
assert.deepEqual(JSON.parse(String(calls[1]?.init?.body)), {
  content: "after",
  expectedVersion: 7,
  path: currentFile.path,
});

  const stale = async (_input: RequestInfo | URL, init?: RequestInit) =>
    init?.method === "PATCH"
      ? Response.json({ error: "File version conflict" }, { status: 409 })
      : Response.json({ files: [currentFile] });
  await assert.rejects(
    persistMissionFileEdit(stale, missionId, currentFile.path, "stale edit"),
    /File version conflict/,
  );

  console.log("Mission file persistence contract passed (canonical version, PATCH, conflict).");
}

void main();
