// Crée une seule fois les clés VAPID des notifications (table push_vapid, illisible depuis la page).
// Lancé par .github/workflows/supabase.yml après supabase.sql. Ne fait rien si les clés existent déjà.
// La clé privée ne sort jamais de la base ni des journaux.
import { generateKeyPairSync } from "node:crypto";
import { sql } from "./base.mjs";

if (sql("select count(*) from public.push_vapid") !== "0") { console.log("Clés des notifications : déjà créées."); process.exit(0); }
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const pj = publicKey.export({ format: "jwk" }), sj = privateKey.export({ format: "jwk" });
const b = s => Buffer.from(s, "base64url");
const pub = Buffer.concat([Buffer.from([4]), b(pj.x), b(pj.y)]).toString("base64url");   // format attendu par le navigateur
const ok = /^[A-Za-z0-9_-]+$/;
if (!ok.test(pub) || !ok.test(sj.d)) throw new Error("clé inattendue");
sql(`insert into public.push_vapid(id, pub, priv) values (1, '${pub}', '${sj.d}') on conflict (id) do nothing;\n`);
console.log("Clés des notifications créées.");
