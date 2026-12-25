// Sauvegarde chiffrée de la base (joueurs, réponses, réglages) et restauration.
//   node scripts/sauvegarde.mjs creer <fichier>        node scripts/sauvegarde.mjs restaurer <fichier>
// Secrets : SUPABASE_DB_URL, SAUVEGARDE_CLE (phrase de 20 caractères au moins, à garder aussi hors de GitHub).
// Le dépôt est public : le fichier n'en sort que chiffré (AES-256-GCM, clé dérivée par scrypt).
import fs from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { sql, sqlJson, lit } from "./base.mjs";

// Ordre d'insertion : push_abos dépend de joueurs.
const TABLES = ["joueurs", "reponses", "seances", "vacances", "profils", "renoms", "admin", "push_vapid", "push_abos", "widgets", "apk_cle", "club"];
const ENTETE = Buffer.from("VOLLEY1\n");
const derive = (cle, sel) => scryptSync(cle, sel, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 });

export function chiffrer(texte, cle) {
  const sel = randomBytes(16), iv = randomBytes(12), c = createCipheriv("aes-256-gcm", derive(cle, sel), iv);
  const corps = Buffer.concat([c.update(gzipSync(texte)), c.final()]);
  return Buffer.concat([ENTETE, sel, iv, c.getAuthTag(), corps]);
}
export function dechiffrer(b, cle) {
  const n = ENTETE.length;
  if (!b.subarray(0, n).equals(ENTETE)) throw new Error("ce fichier n'est pas une sauvegarde volley");
  const d = createDecipheriv("aes-256-gcm", derive(cle, b.subarray(n, n + 16)), b.subarray(n + 16, n + 28));
  d.setAuthTag(b.subarray(n + 28, n + 44));
  try { return gunzipSync(Buffer.concat([d.update(b.subarray(n + 44)), d.final()])).toString("utf8"); }
  catch (e) { throw new Error("clé SAUVEGARDE_CLE différente de celle de la sauvegarde, ou fichier abîmé"); }
}

export function creer() {
  // une seule requête = une seule image cohérente de la base
  return sqlJson(`select json_build_object('le', now(), ${TABLES.map(t => `'${t}', (select coalesce(json_agg(x), '[]') from public.${t} x)`).join(", ")});`);
}
export function restaurer(d) {
  d = { widgets: [], apk_cle: [], club: [], ...d };   // table absente des sauvegardes d'avant son ajout
  const abs = TABLES.filter(t => !Array.isArray(d[t]));
  if (abs.length) throw new Error("sauvegarde incomplète : " + abs.join(", "));
  // clé de l'appli Android ou lien du club absents de la sauvegarde : ceux de la base sont gardés
  // tout ou rien ; push_vapid et admin compris : les téléphones abonnés et le code admin restent valables
  sql(`begin;\n${[...TABLES].reverse().filter(t => !["apk_cle", "club"].includes(t) || d[t].length).map(t => `delete from public.${t} where true;`).join("\n")}\n${
    TABLES.map(t => `insert into public.${t} select * from json_populate_recordset(null::public.${t}, ${lit(JSON.stringify(d[t]))}::json);`).join("\n")}\ncommit;`);
}
const bilan = d => TABLES.slice(0, 5).map(t => `${d[t].length} ${t}`).join(" · ");

if (process.argv[1] && process.argv[1].endsWith("sauvegarde.mjs")) {
  try {
    const [, , action, fichier] = process.argv, cle = (process.env.SAUVEGARDE_CLE || "").trim();
    if (!fichier || !["creer", "restaurer"].includes(action)) throw new Error("usage : creer|restaurer <fichier>");
    if (cle.length < 20) throw new Error("secret SAUVEGARDE_CLE absent ou trop court (20 caractères au moins)");
    if (action === "creer") {
      const d = creer(), t = JSON.stringify(d), b = chiffrer(t, cle);
      if (dechiffrer(b, cle) !== t) throw new Error("relecture de la sauvegarde impossible");
      fs.writeFileSync(fichier, b); console.log("Sauvegarde vérifiée : " + bilan(d));
    } else { const d = JSON.parse(dechiffrer(fs.readFileSync(fichier), cle)); restaurer(d); console.log(`Base restaurée à l'état du ${d.le} : ${bilan(d)}`); }
  } catch (e) { console.error("::error::" + e.message); process.exit(1); }
}
