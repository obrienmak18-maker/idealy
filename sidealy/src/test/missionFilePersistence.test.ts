import { describe, expect, it, vi } from "vitest";
import { persistMissionFileEdit } from "../services/missionFilePersistence";

const file = { content: "old", path: "src/App.tsx", version: 4 };
const missionId = "42f10142-e2c6-4d10-a5dc-80f2ac5abc77";

describe("persistMissionFileEdit", () => {
  it("uses the canonical versioned PATCH endpoint and returns the confirmed file", async () => {
    const saved = { ...file, content: "new", missionId, status: "saved", version: 5 };
    const fetcher = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(Response.json({ files: [file] }))
      .mockResolvedValueOnce(Response.json({ file: saved }));

    await expect(
      persistMissionFileEdit(fetcher, missionId, file.path, "new")
    ).resolves.toEqual(saved);
    expect(fetcher).toHaveBeenNthCalledWith(
      1,
      `/api/idealy/missions/${missionId}/files`,
      { credentials: "same-origin" }
    );
    expect(fetcher).toHaveBeenNthCalledWith(
      2,
      `/api/idealy/missions/${missionId}/files/edit`,
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ content: "new", expectedVersion: 4, path: file.path }),
      })
    );
  });

  it("keeps the edit unsaved when the backend reports a stale version", async () => {
    const fetcher = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(Response.json({ files: [file] }))
      .mockResolvedValueOnce(
        Response.json({ error: "File version conflict" }, { status: 409 })
      );

    await expect(
      persistMissionFileEdit(fetcher, "mission-1", file.path, "new")
    ).rejects.toThrow("File version conflict");
  });

  it("rejects a success response with an unchanged or mismatched canonical version", async () => {
    const fetcher = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(Response.json({ files: [file] }))
      .mockResolvedValueOnce(Response.json({
        file: { ...file, content: "new", status: "saved", version: 4 },
      }));

    await expect(
      persistMissionFileEdit(fetcher, "mission-1", file.path, "new")
    ).rejects.toThrow("The server did not confirm the saved file content and version.");
  });

  it("does not claim success when the file list cannot be loaded", async () => {
    const fetcher = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(Response.json({}, { status: 401 }));

    await expect(
      persistMissionFileEdit(fetcher, "mission-1", file.path, "new")
    ).rejects.toThrow("Unable to load project files (401).");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
