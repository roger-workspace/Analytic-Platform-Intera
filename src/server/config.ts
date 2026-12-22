export function authGuard() {
  if (
    process.env.DATA_MODE !== "demo" ||
    process.env.AUTH_URL !== "http://127.0.0.1:55431" ||
    !process.env.DATABASE_URL?.endsWith("@127.0.0.1:55432/postgres") ||
    !process.env.DOWNLOAD_SECRET
  )
    throw Error("Revisa la configuración de la demo local");
}
