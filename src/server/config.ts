const local = () =>
  process.env.AUTH_URL === "http://127.0.0.1:55431" &&
  !!process.env.DATABASE_URL?.endsWith("@127.0.0.1:55432/postgres");
// Online demo: hosted Supabase, restricted "hub" role and verified TLS.
export const hosted = () =>
  /^https:\/\/[a-z0-9]+\.supabase\.co\/auth\/v1$/.test(
    process.env.AUTH_URL ?? "",
  ) &&
  /^postgres:\/\/hub\.[a-z0-9]+:[a-f0-9]{64}@[a-z0-9.-]+\.pooler\.supabase\.com:6543\/postgres$/.test(
    process.env.DATABASE_URL ?? "",
  ) &&
  !!process.env.DATABASE_CA &&
  !!process.env.AUTH_KEY;
export function authGuard() {
  if (
    process.env.DATA_MODE !== "demo" ||
    !process.env.DOWNLOAD_SECRET ||
    !(local() || hosted())
  )
    throw Error("Revisa la configuración de la demo");
}
