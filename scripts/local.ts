import { randomBytes, createHmac, createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";

export const authUrl = "http://127.0.0.1:55431";
export const host = "127.0.0.1:55432/postgres";
export const secret = () => randomBytes(32).toString("hex");
export function settings() {
  process.umask(0o077);
  mkdirSync(".local", { recursive: true, mode: 0o700 });
  const path = ".local/config.json";
  if (!existsSync(path))
    writeFileSync(
      path,
      JSON.stringify({
        db: secret(),
        jwt: secret(),
        web: secret(),
        auth: secret(),
        download: secret(),
      }),
      { flag: "wx" },
    );
  const config: Record<string, string> = JSON.parse(readFileSync(path, "utf8"));
  if (
    !["db", "jwt", "web", "auth", "download"].every((k) =>
      /^[a-f0-9]{64}$/.test(config[k]),
    )
  )
    throw Error("Configuración local no válida");
  return config;
}
export function adminToken() {
  const { jwt } = settings();
  const part = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString("base64url");
  const body =
    part({ alg: "HS256", typ: "JWT" }) +
    "." +
    part({ role: "service_role", exp: Math.floor(Date.now() / 1000) + 120 });
  return (
    body + "." + createHmac("sha256", jwt).update(body).digest("base64url")
  );
}
export function install() {
  const name =
    process.platform === "darwin" && process.arch === "arm64"
      ? "darwin-arm64"
      : process.platform === "linux"
        ? ({ arm64: "arm64", x64: "amd64" } as Record<string, string>)[
            process.arch
          ]
        : null;
  if (!name) throw Error("Usa macOS Apple Silicon o Linux x64/arm64.");
  const hash: Record<string, string> = {
    "darwin-arm64":
      "efd84a45ee53120da82cc469773c1cedd19c315dc4d271d57033b15b12b17a83",
    amd64: "99584134a45538a950f880ed53edc2a08164e08b1d5fd8c61afde968c856bb3f",
    arm64: "8f0445af13377c0c9e691dd74fa9488316edf66767f2937427c962763f894a18",
  };
  const ext = name === "amd64" ? "xz" : "gz";
  const archive = ".local/auth.tar." + ext;
  if (!existsSync(archive))
    execFileSync("curl", [
      "-fsSL",
      "https://github.com/supabase/auth/releases/download/v2.200.0/auth-v2.200.0-" +
        name +
        ".tar." +
        ext,
      "-o",
      archive,
    ]);
  if (
    createHash("sha256").update(readFileSync(archive)).digest("hex") !==
    hash[name]
  )
    throw Error("Descarga de Auth no válida");
  execFileSync("tar", ["xf", archive, "-C", ".local"]);
}
