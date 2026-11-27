export type IdealyServiceState =
  | "checking"
  | "configured"
  | "ready"
  | "demo"
  | "offline";

export function resolveIdealyServiceState(
  responseOk: boolean,
  payload: { mode?: unknown; status?: unknown }
): Exclude<IdealyServiceState, "checking"> {
  if (!responseOk) return "offline";
  if (payload.mode === "demo" || payload.status === "demo") return "demo";
  if (payload.status === "ready") return "ready";
  if (payload.status === "configured") return "configured";
  return "offline";
}
