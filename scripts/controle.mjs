// Contrôle de sécurité du site et de la base en service (.github/workflows/controle.yml). Aucune donnée de joueur n'est modifiée.
// Journal public : seulement des oui / non et des nombres, jamais un prénom, une adresse ou une clé.
import fs from "node:fs";
import { sql, sqlJson } from "./base.mjs";
import { lireConfig } from "./relance.mjs";
import { SITE } from "./messages.mjs";
import { resume } from "./journal.mjs";

const PUBLIQUES = ["vacances"];   // dates officielles
const cfg = lireConfig(), lignes = [];
let ko = 0;
const dire = (ok, texte, detail = "") => { if (!ok) ko++; lignes.push(`- ${ok ? "✅" : "❌"} ${texte}${ok || !detail ? "" : " : " + detail}`); };
const info = t => lignes.push("- ℹ️ " + t);
const http = (u, o = {}) => fetch(u, { redirect: "manual", signal: AbortSignal.timeout(20000), ...o });
const rest = (chemin, o = {}) => http(`${cfg.supabaseUrl}/${chemin}`, { ...o, headers: { apikey: cfg.supabaseKey, "Content-Type": "application/json" } });
/** Un contrôle impossible à faire est un échec, pas un silence. */
async function bloc(nom, fn) { try { await fn(); } catch (e) { dire(false, nom, String(e.message).replace(/https?:\/\/\S+/g, "***").slice(0, 160)); } }

// ---------- vu de l'extérieur, comme n'importe quel visiteur ----------
await bloc("Accès public à la base", async () => {
  const tables = sqlJson("select json_agg(tablename) from pg_tables where schemaname = 'public';"), fuites = [];
  for (const t of tables.filter(x => !PUBLIQUES.includes(x))) if ((await rest(`rest/v1/${t}?limit=1`)).ok) fuites.push(t);
  for (const c of ["secret", "nom"]) if ((await rest(`rest/v1/joueurs?select=${c}&limit=1`)).ok) fuites.push("joueurs." + c);
  dire(!fuites.length, "Tables privées illisibles depuis Internet", fuites.join(", "));
  const ecrit = [];   // filtre impossible : même si l'écriture était permise, aucune ligne ne serait touchée
  for (const t of ["joueurs", "reponses", "seances", "vacances"]) if ((await rest(`rest/v1/${t}?${t === "vacances" ? "nom" : t === "seances" ? "jour" : "cle"}=eq.__controle__`, { method: "DELETE" })).ok) ecrit.push(t);
  dire(!ecrit.length, "Aucune écriture directe possible", ecrit.join(", "));
});
await bloc("Comptes Supabase", async () => {
  const r = await (await rest("auth/v1/settings")).json();
  info(`Création de comptes Supabase par des inconnus : ${r.disable_signup ? "fermée" : "ouverte (inutile au site, à fermer)"}. Comptes existants : ${sql("select count(*) from auth.users;")}`);
});
await bloc("Site publié", async () => {
  const r = await http(SITE), h = await r.text();
  dire(r.status === 200 && h.includes(`connect-src 'self' ${cfg.supabaseUrl} `), "Page publiée avec sa politique de sécurité (CSP) limitée à notre base");
  dire(/name="robots" content="noindex/.test(h), "Prénoms tenus hors des moteurs de recherche");
  dire(/^https:/.test((await http(SITE.replace("https:", "http:"))).headers.get("location") || ""), "http:// renvoyé vers https://");
});

// ---------- réglages de la base ----------
await bloc("Droits dans la base", async () => {
  dire(sql("select 1;") === "1" && process.env.PGSSLMODE === "verify-full", "Connexion des tâches GitHub chiffrée, serveur authentifié");
  dire(sql("select count(*) from pg_tables where schemaname = 'public' and not rowsecurity;") === "0", "Protection par ligne (RLS) active sur toutes les tables");
  const sqlFichier = fs.readFileSync(new URL("../supabase.sql", import.meta.url), "utf8");
  const g = sqlFichier.slice(sqlFichier.lastIndexOf("grant execute on function")), prevues = new Set([...g.slice(0, g.indexOf("to anon")).matchAll(/public\.(\w+)\(/g)].map(m => m[1]));
  const L = sqlJson(`select coalesce(json_agg(p.proname), '[]') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'));`).filter(f => !prevues.has(f));
  dire(!L.length, "Seules les fonctions prévues sont appelables", L.join(", "));
  dire(sql("select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosecdef and p.proconfig is null;") === "0", "Fonctions privilégiées verrouillées (search_path)");
  dire(sql("select count(*) from storage.buckets where public;") === "0", "Aucun espace de fichiers public");
});
await bloc("Reconnaissance des adresses", async () => {   // sans elle, le blocage admin et les limites redeviennent communs à tous
  const r = await (await rest("rest/v1/rpc/widget_creer", { method: "POST", body: "{}" })).json();
  if (!r.ok || !/^[0-9a-f-]{36}$/.test(r.code)) throw new Error("réponse inattendue " + (r.erreur || ""));
  const n = sql("with x as (delete from securite where ctid = (select ctid from securite where quoi = 'widget' and le > now() - interval '1 minute' order by le desc limit 1) returning 1) select count(*) from x;");
  sql(`delete from widgets where cle is null and code = '${r.code}';`);
  dire(n === "1", "Limites par adresse Internet actives");
});
await bloc("Lecture réservée au club", async () => {
  const lireAvec = async k => (await rest("rest/v1/rpc/club_mois", { method: "POST", body: JSON.stringify({ p_acces: k, p_debut: "2000-01-01", p_fin: "2000-01-02" }) })).json();
  dire((await lireAvec("00000000-0000-0000-0000-000000000000")).erreur === "ACCES" && (await lireAvec(sql("select code from club;"))).ok === true, "Lecture protégée : ouverte avec le lien du club, refusée sans");
  const i = await (await rest("rest/v1/rpc/inscrire", { method: "POST", body: JSON.stringify({ p_nom: "Contrôle" }) })).json();
  dire(i.erreur === "ACCES", "Inscription refusée sans le lien du club");
  const x = sqlJson("select json_build_object('n', count(*), 'vus', count(*) filter (where vu > now() - interval '3 days')) from widgets where cle is not null;");
  info(`Widgets autorisés : ${x.n}, dont ${x.vus} avec une version de l'appli à jour vue depuis 3 jours`);
});
await bloc("Direct", async () => {   // vrai signal, sur un canal d'essai tiré au hasard
  const canal = "essai-" + crypto.randomUUID(), sujet = "realtime:" + canal;
  const ws = new WebSocket(`${cfg.supabaseUrl.replace("https:", "wss:")}/realtime/v1/websocket?apikey=${cfg.supabaseKey}&vsn=1.0.0`);
  try {
    await new Promise((ok, non) => {
      const fin = setTimeout(() => non(new Error("aucun signal reçu en 20 s")), 20000), arret = t => { clearTimeout(fin); non(new Error(t)); };
      ws.onerror = () => arret("connexion refusée");
      ws.onopen = () => ws.send(JSON.stringify({ topic: sujet, event: "phx_join", ref: "1", join_ref: "1", payload: { config: { broadcast: { ack: false, self: false }, presence: { key: "" }, postgres_changes: [], private: false } } }));
      ws.onmessage = m => {
        const x = JSON.parse(m.data);
        if (x.topic !== sujet) return;
        if (x.event === "phx_reply" && x.ref === "1") {
          if (x.payload.status !== "ok") return arret("canal refusé");
          try { sql(`select realtime.send('{"t":"essai"}'::jsonb, 'maj', '${canal}', false);`); } catch (e) { arret(e.message); }
        }
        if (x.event === "broadcast" && x.payload.event === "maj") { clearTimeout(fin); ok(); }
      };
    });
    dire(true, "Direct : le signal de la base arrive aux écrans ouverts");
  } finally { ws.close(); }
});
await bloc("Chiffres", async () => {
  const x = sqlJson(`select json_build_object(
    'joueurs', (select count(*) from joueurs), 'anciens', (select count(*) from joueurs where not remis),
    'code', (select left(code_hash, 7) from admin), 'age', (select count(*) from reponses where jour < to_char(now() - interval '1 year 15 days', 'YYYY-MM-DD')),
    'push', (select count(*) from push_abos), 'noms', (select count(*) from joueurs where nettoyer_nom(nom) <> nom));`);
  info(`Joueurs : ${x.joueurs}, dont ${x.anciens} jamais revenus depuis les clés secrètes. Prénoms contenant un lien ou un caractère invisible : ${x.noms}`);
  info(`Code administrateur : hachage ${/^\$2[aby]\$1\d/.test(x.code || "") ? "renforcé" : "ancien, renforcé à la prochaine connexion admin"}`);
  dire(!x.age, "Réponses de plus d'un an effacées", `${x.age} restante(s)`);
});

resume(["### Contrôle de sécurité", "", ...lignes, "", ko ? `**${ko} point(s) à corriger**` : "**Tout est bon**"]);
if (ko) { console.error(`::error::Contrôle de sécurité : ${ko} point(s) à corriger (voir le résumé).`); process.exitCode = 1; }
