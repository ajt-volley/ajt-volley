// Accès à la base pour les scripts : lecture publique (API REST, clé publique) et accès complet (psql, SUPABASE_DB_URL).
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

/** Client REST public, avec 3 essais (coupure passagère) et lecture page par page (1000 lignes au plus par réponse). */
export function clientPublic({ supabaseUrl, supabaseKey }, attente = 3000) {
  if (!supabaseUrl || !supabaseKey) throw new Error("config.js : supabaseUrl / supabaseKey vides.");
  const PAGE = 1000;
  async function appel(chemin, options = {}) {
    for (let i = 1; ; i++) {
      let r, err;
      try {
        r = await fetch(`${supabaseUrl}/rest/v1/${chemin}`, { ...options, signal: AbortSignal.timeout(20000),
          headers: { apikey: supabaseKey, "Content-Type": "application/json" } });
      } catch (e) { err = e.message; }
      if (r && r.ok) return r.json();
      if (r && r.status < 500 && r.status !== 429) throw Object.assign(new Error(`Supabase ${chemin.split("?")[0]} : HTTP ${r.status}`), { status: r.status });
      if (i >= 3) throw new Error(`Supabase ${chemin.split("?")[0]} : ${err || "HTTP " + r.status}`);
      await new Promise(ok => setTimeout(ok, attente * i));
    }
  }
  return {
    async lire(table, query, ordre) {
      const out = [];
      for (let i = 0; ; i += PAGE) {
        const L = await appel(`${table}?${query}&order=${ordre}&limit=${PAGE}&offset=${i}`);
        out.push(...L);
        if (L.length < PAGE) return out;
      }
    },
    async rpc(f) {
      try { return await appel(`rpc/${f}`, { method: "POST", body: "{}" }); }
      catch (e) { if (e.status === 404) return []; throw e; }   // fonction pas encore créée
    }
  };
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
