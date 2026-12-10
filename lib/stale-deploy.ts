// After a new deploy, a browser tab opened BEFORE the deploy still runs the old JavaScript.
// Its Server Action IDs no longer exist on the new server → Next.js answers 409 and throws
// "UnrecognizedActionError: Server Action "…" was not found on the server".
// The fix is to load the new version of the page. Client-side helpers only.

const RELOAD_KEY = "stale-deploy-reload-at";

/** True if this error means "this tab is running an old deploy". */
export function isStaleDeployError(err: unknown): boolean {
  const e = err as { name?: unknown; message?: unknown } | null;
  return (
    e?.name === "UnrecognizedActionError" ||
    /Server Action .* was not found on the server|failed-to-find-server-action/i.test(String(e?.message ?? ""))
  );
}

/**
 * Reloads the page to get the new deploy — at most once per 30 seconds,
 * so a real server problem can never cause an endless reload loop.
 * Returns false if it did NOT reload (already tried a moment ago).
 */
export function reloadForNewDeploy(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
    if (Date.now() - last < 30_000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    // storage blocked (private mode etc.) — still reload once
  }
  window.location.reload();
  return true;
}
