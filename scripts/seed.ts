import pg from "pg";
import { AuthClient } from "@supabase/auth-js";
import { adminToken, settings, authUrl, host } from "./local";
import { seed } from "./seed-data";

if (process.env.DATA_MODE !== "demo" || process.env.AUTH_URL !== authUrl)
  throw Error("Solo para demo local");
const db = new pg.Client({
  connectionString: "postgres://postgres:" + settings().db + "@" + host,
});
await db.connect();
const { admin } = new AuthClient({
  url: authUrl,
  headers: { Authorization: "Bearer " + adminToken() },
  autoRefreshToken: false,
  persistSession: false,
});
await seed(db, admin, ".local/access.txt");
await db.end();
console.log("Demo preparada. Acceso privado en .local/access.txt");
