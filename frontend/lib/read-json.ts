/**
 * Read a route handler's JSON reply. When the server answers with something else (an HTML error
 * page from a crash, a timeout at a proxy, a dev-server compile error), return an `{ ok: false }`
 * body that says so with the HTTP status, instead of throwing "Unexpected token '<'".
 */
export async function readJson<T extends { ok?: boolean; error?: string }>(res: Response): Promise<T> {
  const text = await res.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    const kind = /^\s*</.test(text) ? "an error page" : "a reply that is not JSON";
    const hint =
      res.status === 504 || res.status === 408
        ? " The request timed out; try a smaller file or try again."
        : res.status >= 500
          ? " The server hit an error; check the terminal running the app, then try again."
          : "";
    return { ok: false, error: `The server returned ${kind} (HTTP ${res.status}).${hint}` } as T;
  }
}
