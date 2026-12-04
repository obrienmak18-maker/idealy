export const FREE_GENERATION_LIMIT_DEFAULT = 200;
export const FREE_GENERATION_LIMIT_MAX = 200;

/** Keep the legacy environment override within the free-plan allocation. */
export function resolveFreeGenerationLimit(value?: string): number {
  if (!value?.trim()) {
    return FREE_GENERATION_LIMIT_DEFAULT;
  }

  const configured = Number(value.trim());
  if (!Number.isInteger(configured) || configured < 1) {
    return FREE_GENERATION_LIMIT_DEFAULT;
  }

  return Math.min(configured, FREE_GENERATION_LIMIT_MAX);
}
