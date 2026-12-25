// Accès à la base pour les scripts : psql, avec SUPABASE_DB_URL.
import { execFileSync } from "node:child_process";

export const lit = t => "'" + String(t).replace(/'/g, "''") + "'";

/** Exécute du SQL (transmis par l'entrée standard) et renvoie le texte brut.
 *  L'erreur ne reprend que le message de psql, jamais l'adresse de la base (elle contient le mot de passe). */
export function sql(q) {
  if (!process.env.SUPABASE_DB_URL) throw new Error("secret SUPABASE_DB_URL absent");
  try {
    return execFileSync("psql", [process.env.SUPABASE_DB_URL, "-qAtX", "-v", "ON_ERROR_STOP=1", "-f", "-"],
      { encoding: "utf8", input: q, timeout: 60000, maxBuffer: 64 * 1024 * 1024, stdio: ["pipe", "pipe", "pipe"] }).trim();
  } catch (e) {
    const l = String(e.stderr || "").split("\n").find(x => /ERROR|FATAL|error/.test(x)) || "psql indisponible ou délai dépassé";
    throw new Error("base de données : " + l.replace(/postgres(ql)?:\/\/\S+/g, "***").trim());
  }
}
export const sqlJson = q => JSON.parse(sql(q) || "null");

/** Lecture seule, avec 3 essais : GitHub lance peu de passages, une coupure passagère ne doit pas en gâcher un. */
export function lire(q, attente = 3000, executer = sqlJson) {
  for (let i = 1; ; i++) {
    try { return executer(q); }
    catch (e) { if (i >= 3) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, attente * i); }
  }
}

/** Journal des envois (table envois) : réserve AVANT d'envoyer, donc jamais deux fois le même rappel. */
export const envois = {
  reserver(jour, ton, canal, cles) {
    if (!cles.length) return new Set();
    const v = cles.map(c => `(${lit(jour)}, ${lit(ton)}, ${lit(canal)}, ${lit(c)})`).join(", ");
    return new Set(sqlJson(`with n as (insert into envois(jour, ton, canal, cle) values ${v} on conflict do nothing returning cle)
      select coalesce(json_agg(cle), '[]') from n;`));
  },
  /** Envoi raté : le passage suivant pourra réessayer. */
  liberer(jour, ton, canal, cles) {
    if (cles.length) sql(`delete from envois where jour = ${lit(jour)} and ton = ${lit(ton)} and canal = ${lit(canal)} and cle in (${cles.map(lit).join(", ")});`);
  },
  /** Ménage à chaque passage : journal de plus de 60 jours, réponses de plus d'un an (durée annoncée aux joueurs, « Mes données »). */
  purger() {
    sql(`delete from envois where le < now() - interval '60 days';
      delete from reponses where jour < to_char((now() at time zone 'Europe/Paris') - interval '1 year', 'YYYY-MM-DD');`);
  }
};
