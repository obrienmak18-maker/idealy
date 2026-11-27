import type { MissionWorkspaceFile } from "../types";

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export async function persistMissionFileEdit(
  fetcher: FetchLike,
  missionId: string,
  path: string,
  content: string
): Promise<MissionWorkspaceFile> {
  const endpoint = `/api/idealy/missions/${encodeURIComponent(missionId)}/files`;
  const filesResponse = await fetcher(endpoint, { credentials: "same-origin" });
  if (!filesResponse.ok) {
    throw new Error(`Unable to load project files (${filesResponse.status}).`);
  }

  const filesPayload = (await filesResponse.json()) as {
    files?: MissionWorkspaceFile[];
  };
  const canonicalFile = filesPayload.files?.find(
    (file) => file.path.replace(/\\/g, "/") === path.replace(/\\/g, "/")
  );
  const canonicalVersion = canonicalFile?.version;
  if (
    !canonicalFile ||
    typeof canonicalVersion !== "number" ||
    !Number.isSafeInteger(canonicalVersion) ||
    canonicalVersion < 1
  ) {
    throw new Error("The saved file version could not be found. Reload the project and try again.");
  }

  const response = await fetcher(`${endpoint}/edit`, {
    body: JSON.stringify({
      content,
      expectedVersion: canonicalVersion,
      path: canonicalFile.path,
    }),
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
  });
  const payload = (await response.json().catch(() => null)) as {
    error?: string;
    file?: MissionWorkspaceFile & { missionId?: string };
  } | null;
  if (!response.ok) {
    throw new Error(payload?.error || `Save failed (${response.status}).`);
  }
  const savedFile = payload?.file;
  const normalizedPath = (value: string) =>
    value.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !savedFile ||
    savedFile.content !== content ||
    normalizedPath(savedFile.path) !== normalizedPath(canonicalFile.path) ||
    !Number.isSafeInteger(savedFile.version) ||
    savedFile.version !== canonicalVersion + 1 ||
    savedFile.status !== "saved" ||
    (savedFile.missionId !== undefined && savedFile.missionId !== missionId)
  ) {
    throw new Error("The server did not confirm the saved file content and version.");
  }
  return savedFile;
}
