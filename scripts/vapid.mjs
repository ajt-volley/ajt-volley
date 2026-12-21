// Crée une seule fois les clés VAPID des notifications (table push_vapid, illisible depuis la page).
// Lancé par .github/workflows/supabase.yml après supabase.sql. Ne fait rien si les clés existent déjà.
// La clé privée ne sort jamais de la base ni des journaux.
import { generateKeyPairSync } from "node:crypto";
import { execFileSync } from "node:child_process";

const URL_DB = process.env.SUPABASE_DB_URL;
if (!URL_DB) throw new Error("SUPABASE_DB_URL absent");
const psql = (sql, input) => execFileSync("psql", [URL_DB, "-At", "-v", "ON_ERROR_STOP=1", ...(sql ? ["-c", sql] : [])],
  { encoding: "utf8", input, stdio: ["pipe", "pipe", "pipe"], timeout: 60000 }).trim();

if (psql("select count(*) from public.push_vapid") !== "0") { console.log("Clés des notifications : déjà créées."); process.exit(0); }
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const pj = publicKey.export({ format: "jwk" }), sj = privateKey.export({ format: "jwk" });
const b = s => Buffer.from(s, "base64url");
const pub = Buffer.concat([Buffer.from([4]), b(pj.x), b(pj.y)]).toString("base64url");   // format attendu par le navigateur
const ok = /^[A-Za-z0-9_-]+$/;
if (!ok.test(pub) || !ok.test(sj.d)) throw new Error("clé inattendue");
psql(null, `insert into public.push_vapid(id, pub, priv) values (1, '${pub}', '${sj.d}') on conflict (id) do nothing;\n`);
console.log("Clés des notifications créées.");
