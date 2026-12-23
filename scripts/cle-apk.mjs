// Clé de signature de l'appli Android : créée une seule fois, gardée dans la base (table apk_cle, illisible depuis la page).
// Toutes les versions doivent avoir la même clé, sinon Android refuse la mise à jour. Lancé par .github/workflows/apk.yml.
// Usage : node scripts/cle-apk.mjs <dossier>   → écrit cle.p12 et cle.properties (jamais affichés)
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { sql, sqlJson } from "./base.mjs";

const dossier = path.resolve(process.argv[2] || "."), p12 = path.join(dossier, "cle.p12");
// supabase.sql est appliqué par un autre workflow, parfois juste après celui-ci : on attend la table
for (let i = 0; sql("select to_regclass('public.apk_cle') is not null") !== "t"; i++) {
  if (i >= 60) throw new Error("table apk_cle absente : lancer d'abord le workflow « Mise à jour Supabase »");
  await new Promise(ok => setTimeout(ok, 10000));
}
const lire = () => sqlJson("select json_build_object('p12', p12, 'mdp', mdp) from public.apk_cle where id = 1");
let c = lire();
if (!c) {
  const mdp = randomBytes(24).toString("hex");
  fs.rmSync(p12, { force: true });
  execFileSync("keytool", ["-genkeypair", "-storetype", "PKCS12", "-keystore", p12, "-alias", "ajt", "-keyalg", "RSA", "-keysize", "3072",
    "-validity", "36500", "-dname", "CN=Volley AJT", "-storepass:env", "MDP_CLE"], { env: { ...process.env, MDP_CLE: mdp }, stdio: "pipe" });
  sql(`insert into public.apk_cle(id, p12, mdp) values (1, '${fs.readFileSync(p12, "base64")}', '${mdp}') on conflict (id) do nothing;`);
  c = lire(); console.log("Clé de signature créée.");
} else console.log("Clé de signature : déjà créée.");
fs.writeFileSync(p12, Buffer.from(c.p12, "base64"), { mode: 0o600 });
fs.writeFileSync(path.join(dossier, "cle.properties"), `fichier=${p12}\nmdp=${c.mdp}\n`, { mode: 0o600 });
