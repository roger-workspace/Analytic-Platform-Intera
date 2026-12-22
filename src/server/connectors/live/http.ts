import { check, SyncError } from "./model";
export type Transport = (url: string, init: RequestInit) => Promise<Response>;
export const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

// Never include provider responses, URLs, auth headers or network errors in logs.
export function client(send: Transport, wait = sleep) {
  return async function request(
    url: string,
    init: RequestInit = {},
  ): Promise<unknown> {
    for (let attempt = 0; attempt < 3; attempt++) {
      let response: Response;
      try {
        response = await send(url, {
          ...init,
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(15000),
        });
      } catch {
        if (attempt === 2) throw new SyncError("offline");
        await wait(500 * 2 ** attempt);
        continue;
      }
      if (response.ok) {
        try {
          return await response.json();
        } catch {
          throw new SyncError("invalid");
        }
      }
      await response.body?.cancel().catch(() => {});
      if (response.status === 401) throw new SyncError("auth");
      if (response.status === 403) throw new SyncError("permission");
      const quota = response.status === 429;
      if (!quota && response.status < 500) throw new SyncError("invalid");
      const retry = response.headers.get("retry-after");
      const delay =
        retry === null
          ? 500 * 2 ** attempt
          : /^\d+$/.test(retry)
            ? Number(retry) * 1000
            : Date.parse(retry) - Date.now();
      if (attempt === 2 || !Number.isFinite(delay) || delay > 15000)
        throw new SyncError(quota ? "quota" : "offline");
      await wait(Math.max(250, delay));
    }
    throw new SyncError("offline");
  };
}
export type RequestJSON = ReturnType<typeof client>;
export function record(input: unknown): Record<string, unknown> {
  check(input && typeof input === "object" && !Array.isArray(input));
  return input as Record<string, unknown>;
}
export function list(input: unknown) {
  check(Array.isArray(input));
  return input as unknown[];
}
export function count(input: unknown) {
  check(
    typeof input === "number" ||
      (typeof input === "string" && /^\d+$/.test(input)),
  );
  const n = Number(input);
  check(Number.isSafeInteger(n) && n >= 0);
  return n;
}
