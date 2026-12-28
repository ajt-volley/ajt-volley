// Schéma, droits et fonctions de supabase.sql, sur une base PostgreSQL VIDE et jetable (BASE_TEST), jamais sur Supabase.
import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const URL_DB = process.env.BASE_TEST;
if (!URL_DB) throw new Error("BASE_TEST absent (ex. postgresql://postgres:postgres@localhost:5432/postgres)");
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(URL_DB)) throw new Error("BASE_TEST doit être une base locale : ces tests effacent tout");
process.env.SUPABASE_DB_URL = URL_DB;
const { sql, sqlJson, lit, envois } = await import("../scripts/base.mjs");
const { creer, restaurer } = await import("../scripts/sauvegarde.mjs");
const { addD } = await import("../js/calendrier.js");
const fichier = f => execFileSync("psql", [URL_DB, "-qX", "-v", "ON_ERROR_STOP=1", "--single-transaction", "-f", fileURLToPath(new URL(f, import.meta.url))], { stdio: "pipe" });

fichier("preparer-base.sql");
fichier("../supabase.sql");
const anon = q => sql(`set role anon; ${q}`), rpc = (f, ...a) => JSON.parse(anon(`select public.${f}(${a.map(x => x === null ? "null" : typeof x === "boolean" ? x : lit(typeof x === "object" ? JSON.stringify(x) : x)).join(", ")});`) || "null");
const auj = sql("select (now() at time zone 'Europe/Paris')::date;"), demain = addD(auj, 1), CODE = "code-admin";
sql(`select definir_code_admin('${CODE}');`);
const interdit = q => assert.throws(() => anon(q), /permission denied/, q);
const lien = () => sql("select code from club;");
const nReponses = () => +sql("select count(*) from reponses;");

test("supabase.sql se relance sans erreur sur une base existante", () => fichier("../supabase.sql"));

test("droits : seules les fonctions prévues sont appelables depuis la page", () => {
  const L = sqlJson(`select json_agg(p.proname order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute');`);
  assert.deepEqual(L, ["admin_club", "admin_connexion", "admin_lien", "admin_profils", "admin_renommer_joueur", "admin_reponse", "admin_retablir", "admin_seance",
    "admin_supprimer_joueur", "admin_vacances", "club_fiches", "club_mois", "inscrire", "joueur_profil", "lien_perso", "mon_profil", "push_abonner", "push_cle",
    "push_retirer", "rappel_stop", "renommer_joueur", "repondre", "reponse_mail", "reponse_push", "widget_creer", "widget_etat", "widget_lier", "widget_repondre", "widget_seances"]);
});
test("droits : secrets illisibles, aucune écriture directe", () => {
  for (const t of ["admin", "profils", "renoms", "push_abos", "push_vapid", "envois", "widgets", "apk_cle", "securite", "club", "joueurs", "reponses", "seances"]) interdit(`select * from ${t};`);
  interdit("select secret from joueurs;"); interdit("select * from joueurs;");
  interdit(`insert into reponses(cle, nom, jour, statut) values ('x', 'x', '${demain}', 'y');`);
  interdit("delete from reponses;"); interdit("update joueurs set nom = 'x';"); interdit("delete from seances;"); interdit("insert into vacances values ('2027-01-01','2027-01-02','x');");
  interdit("select nom from joueurs;"); interdit("select * from anniversaires();"); interdit("select * from absences();"); anon("select * from vacances;");
  assert.equal(sql("select count(*) from pg_publication_tables where pubname = 'supabase_realtime';"), "0");
  assert.equal(sql("select count(*) from pg_tables where schemaname = 'public' and not rowsecurity;"), "0");
});

let ana, bob;
const inscrire = (n, k = lien()) => rpc("inscrire", n, k);
test("inscription : refusée sans le lien, sans dire si un prénom est pris", () => {
  for (const k of [null, "00000000-0000-0000-0000-000000000000"]) assert.deepEqual(rpc("inscrire", "Ana", k), { erreur: "ACCES" });
  assert.deepEqual(rpc("inscrire", "Ana"), { erreur: "ACCES" });
});
test("inscription : prénom unique, espaces nettoyés", () => {
  ana = inscrire("  Ana   B. ").jeton; bob = inscrire("Bob").jeton;
  assert.equal(sql("select nom from joueurs where cle = 'ana b.';"), "Ana B.");
  assert.equal(inscrire("BOB").erreur, "PRIS"); assert.equal(inscrire("   ").erreur, "INVALIDE");
});
test("répondre : avec sa clé seulement, dates vérifiées, tout ou rien", () => {
  assert.ok(rpc("repondre", ana, [{ jour: demain, statut: "y" }, { jour: addD(auj, 7), statut: "n" }]).ok);
  assert.equal(nReponses(), 2);
  assert.ok(rpc("repondre", ana, [{ jour: addD(auj, 7), statut: null }]).ok); assert.equal(nReponses(), 1);
  assert.equal(rpc("repondre", "00000000-0000-0000-0000-000000000000", []).erreur, "JETON");
  const bon = { jour: addD(auj, 2), statut: "y" };
  for (const [x, e] of [[{ jour: "2026-99-99", statut: "y" }, "INVALIDE"], [{ jour: addD(auj, -3), statut: "y" }, "DATE"], [{ jour: "2099-01-01", statut: "y" }, "DATE"], [{ jour: demain, statut: "z" }, "INVALIDE"], [{}, "INVALIDE"]])
    assert.equal(rpc("repondre", ana, [bon, x]).erreur, e);
  assert.equal(rpc("repondre", ana, { a: 1 }).erreur, "INVALIDE"); assert.equal(rpc("repondre", ana, null).erreur, "INVALIDE");
  assert.equal(nReponses(), 1);
});
test("profil, réponse par e-mail, arrêt des rappels", () => {
  assert.ok(rpc("joueur_profil", ana, "Ana@Exemple.fr", "01-09", null, true).ok);
  assert.equal(rpc("joueur_profil", ana, "pas un mail", null, null, null).erreur, "INVALIDE");
  assert.deepEqual(rpc("mon_profil", ana), { ok: true, email: "ana@exemple.fr", anniv: "01-09", absent: null, rappel: true });   // autre appareil
  assert.deepEqual(rpc("mon_profil", bob), { ok: true, email: null, anniv: null, absent: null, rappel: false });
  for (const k of [lien(), null, "00000000-0000-0000-0000-000000000000"]) assert.deepEqual(rpc("mon_profil", k), { erreur: "JETON" });   // le lien du club ne suffit pas
  const j = sql("select jeton from profils where cle = 'ana b.';");
  assert.equal(rpc("reponse_mail", j, demain, null).statut, "y");
  assert.equal(rpc("reponse_mail", j, demain, "n").statut, "n");
  assert.equal(rpc("reponse_mail", j, addD(auj, 60), "y").erreur, "DATE");
  assert.ok(rpc("rappel_stop", j).ok); assert.equal(sql("select rappel from profils where cle = 'ana b.';"), "f");
  assert.doesNotMatch(sql("select * from anniversaires();"), /@/);
});
test("notification : abonnement puis réponse", () => {
  assert.ok(rpc("push_abonner", bob, "https://fcm.googleapis.com/fcm/send/abcdefghij", "A".repeat(87), "B".repeat(22)).ok);
  const j = sql("select jeton from push_abos;");
  assert.equal(rpc("reponse_push", j, demain, "y").nom, "Bob"); assert.equal(rpc("reponse_push", j, demain, "z").erreur, "INVALIDE");
});
test("widget : autorisé par le joueur, ne peut que répondre, coupé avec le lien perso", () => {
  const w = rpc("widget_creer"), autre = rpc("widget_creer");
  assert.equal(rpc("widget_etat", w.code).cle, null); assert.equal(rpc("widget_repondre", w.secret, demain, "y").erreur, "INCONNU");
  assert.equal(rpc("widget_lier", autre.secret, w.code).erreur, "JETON");
  assert.equal(rpc("widget_lier", bob, w.code).nom, "Bob"); assert.equal(rpc("widget_etat", w.code).cle, "bob");
  assert.equal(rpc("widget_lier", ana, w.code).erreur, "PERIME");                     // déjà pris par un autre joueur
  assert.equal(rpc("widget_repondre", w.code, demain, "y").erreur, "INCONNU");         // le code du lien ne permet pas de répondre
  assert.equal(rpc("repondre", w.secret, []).erreur, "JETON");                         // ni le secret d'agir comme le joueur
  assert.equal(rpc("widget_repondre", w.secret, demain, "n").statut, "n");
  assert.equal(sql(`select statut from reponses where cle = 'bob' and jour = '${demain}';`), "n");
  assert.equal(rpc("widget_repondre", w.secret, demain, "z").erreur, "INVALIDE"); assert.equal(rpc("widget_repondre", w.secret, addD(auj, 60), "y").erreur, "DATE");
  sql(`update widgets set cree = now() - interval '16 minutes' where code = '${autre.code}';`);
  assert.equal(rpc("widget_lier", bob, autre.code).erreur, "PERIME");
  for (let i = 0; i < 6; i++) assert.ok(rpc("widget_lier", ana, rpc("widget_creer").code).ok);
  assert.equal(sql("select count(*) from widgets where cle = 'ana b.';"), "5");
  sql("insert into widgets(cle) select null from generate_series(1, 60);"); assert.equal(rpc("widget_creer").erreur, "TROP");
  sql("delete from widgets where cle is null;");
});
test("renommer garde réponses, profil, clé et abonnement", () => {
  assert.equal(rpc("renommer_joueur", bob, "Ana B.").erreur, "PRIS");
  assert.equal(rpc("renommer_joueur", bob, "Bob M.").cle, "bob m.");
  assert.equal(rpc("lien_perso", bob).nom, "Bob M.");
  assert.equal(sql("select (select count(*) from reponses where cle = 'bob m.') || '-' || (select count(*) from push_abos where cle = 'bob m.');"), "1-1");
  assert.ok(rpc("repondre", bob, [{ jour: demain, statut: "n" }]).ok);
});
test("admin : séance, vacances, lien changé, blocage après 5 codes faux", () => {
  assert.ok(rpc("admin_seance", CODE, demain, false, 18, 20, "note").ok);
  assert.equal(rpc("admin_seance", CODE, demain, false, 20, 18, null).erreur, "INVALIDE");
  assert.ok(rpc("admin_vacances", CODE, [{ nom: "Noël", debut: "2026-12-19", fin: "2027-01-04" }]).ok);
  assert.equal(rpc("admin_vacances", CODE, [{ nom: "x", debut: "2027-02-01", fin: "2027-01-01" }]).erreur, "INVALIDE");
  assert.equal(sql("select count(*) from vacances;"), "1");   // liste refusée : l'ancienne est gardée
  assert.equal(sql("select officiel is null from vacances;"), "t");   // page d'avant le suivi : origine inconnue
  assert.ok(rpc("admin_vacances", CODE, [{ nom: "Noël", debut: "2026-12-19", fin: "2027-01-04", officiel: true }, { nom: "Tournoi", debut: "2026-12-19", fin: "2026-12-21", officiel: false }]).ok);   // même premier jour
  fichier("../supabase.sql");   // relancer le fichier ne perd ni période ni origine
  assert.equal(anon("select string_agg(nom || '=' || officiel, ',' order by nom) from vacances;"), "Noël=true,Tournoi=false");
  const n = rpc("admin_lien", CODE, "bob m.", true).jeton;
  assert.equal(rpc("repondre", bob, []).erreur, "JETON"); assert.ok(rpc("lien_perso", n).ok);
  assert.equal(sql("select count(*) from widgets where cle = 'bob m.';"), "0");
  for (let i = 0; i < 4; i++) assert.equal(rpc("admin_connexion", "faux").erreur, "CODE");
  assert.equal(rpc("admin_connexion", "faux").erreur, "BLOQUE"); assert.equal(rpc("admin_connexion", CODE).erreur, "BLOQUE");
  sql("update admin set bloque_jusqua = null;"); assert.ok(rpc("admin_connexion", CODE).ok);
});
// ---------- lecture réservée au club ----------
test("lecture : clé d'un joueur ou lien du club, rien pour les autres", () => {
  const X = "00000000-0000-0000-0000-000000000000", fin = addD(auj, 30), mois = k => rpc("club_mois", k, auj, fin), fiches = k => rpc("club_fiches", k);
  for (const k of [X, null]) for (const r of [mois(k), fiches(k)]) assert.deepEqual(r, { erreur: "ACCES" });
  assert.equal(rpc("admin_club", "faux").erreur, "CODE"); assert.ok(rpc("admin_connexion", CODE).ok);
  const k = rpc("admin_club", CODE).code; assert.equal(rpc("admin_club", CODE).code, k);
  for (const c of [ana, k]) {
    const m = mois(c); assert.ok(m.ok && m.reponses.length); assert.equal(m.seances[0].note, "note"); assert.deepEqual(Object.keys(m.reponses[0]), ["cle", "nom", "jour", "statut"]);
    const f = fiches(c); assert.deepEqual(f.joueurs.map(j => j.nom), ["Ana B.", "Bob M."]); assert.deepEqual(f.anniversaires, [{ nom: "Ana B.", anniv: "01-09" }]);
    assert.doesNotMatch(JSON.stringify([m, f]), /@|secret|jeton/);
  }
  assert.equal(mois(ana).reponses.filter(r => r.jour >= fin).length, 0);
  const canal = mois(k).canal, n = rpc("admin_club", CODE, true).code;                       // lien changé
  assert.notEqual(n, k); assert.equal(mois(k).erreur, "ACCES"); assert.ok(mois(n).ok); assert.ok(mois(ana).ok); assert.notEqual(mois(n).canal, canal);
  for (const f of ["repondre", "renommer_joueur"]) assert.equal(rpc(f, n, f === "repondre" ? [] : "Zed").erreur, "JETON");   // le lien ne permet d'agir pour personne
  const z = inscrire("Parti", ana).jeton; assert.ok(mois(z).ok);
  rpc("admin_supprimer_joueur", CODE, "parti", true); assert.equal(mois(z).erreur, "ACCES");   // joueur retiré
});
test("widget : ne lit que ses séances, et rien d'autre avec son secret", () => {
  const w = rpc("widget_creer"); assert.equal(rpc("widget_seances", w.secret).erreur, "INCONNU");   // pas encore autorisé
  rpc("widget_lier", ana, w.code); const s = rpc("widget_seances", w.secret);
  assert.equal(s.nom, "Ana B."); assert.equal(s.mods[0].jour, demain); assert.equal(s.vac.length, 2); assert.equal(s.jamais, -1);
  const S = sqlJson(`select json_object_agg(jour, statut) from reponses where cle = 'ana b.' and jour >= '${auj}'`); assert.deepEqual(s.moi, S);
  assert.ok(!JSON.stringify(s.oui).includes("Ana")); assert.ok(!JSON.stringify(s).includes("bob m.")); assert.equal(sql(`select vu is not null from widgets where secret = '${w.secret}'`), "t");
  assert.equal(rpc("club_mois", w.secret, auj, demain).erreur, "ACCES"); assert.equal(rpc("widget_seances", w.code).erreur, "INCONNU");
  sql(`delete from widgets where code = '${w.code}'`);
});
test("direct : un signal sans contenu, sur le canal secret, une fois par enregistrement", () => {
  const lire = () => sqlJson("select coalesce(json_agg(x), '[]') from realtime.essai x"), canal = rpc("club_mois", ana, auj, demain).canal; sql("delete from realtime.essai");
  rpc("repondre", ana, [3, 4, 5].map(i => ({ jour: addD(auj, i), statut: "y" })));
  assert.deepEqual(lire(), [{ payload: { t: "reponses" }, event: "maj", topic: canal, private: false }]);
  sql("alter function realtime.send(jsonb, text, text, boolean) rename to coupe;");           // direct en panne : la réponse passe quand même
  assert.ok(rpc("repondre", ana, [3, 4, 5].map(i => ({ jour: addD(auj, i), statut: null }))).ok); assert.equal(sql(`select count(*) from reponses where cle = 'ana b.' and jour = '${addD(auj, 3)}'`), "0");
  sql("alter function realtime.coupe(jsonb, text, text, boolean) rename to send;");
});
// ---------- attaques ----------
/** Appel fait depuis une adresse Internet donnée (en-tête posé par le pare-feu de Supabase). */
const depuis = (ip, f, ...a) => JSON.parse(sql(`set role anon; set request.headers = '${JSON.stringify({ "cf-connecting-ip": ip })}'; select public.${f}(${a.map(x => x === null ? "null" : lit(x)).join(", ")});`));
test("admin : un inconnu ne peut ni bloquer l'admin, ni essayer plus de 5 codes en changeant d'adresse", () => {
  sql("update admin set code_hash = crypt('code-admin', gen_salt('bf', 6)); delete from securite;".replaceAll("crypt(", "extensions.crypt(").replaceAll("gen_salt(", "extensions.gen_salt("));
  assert.ok(depuis("9.9.9.9", "admin_connexion", CODE).ok);
  assert.match(sql("select code_hash from admin;"), /^\$2a\$10\$/); assert.ok(depuis("9.9.9.9", "admin_connexion", CODE).ok);   // hachage renforcé, même code
  for (let i = 1; i <= 4; i++) assert.equal(depuis("6.6.6." + i, "admin_connexion", "faux").erreur, "CODE");
  assert.equal(depuis("6.6.6.5", "admin_connexion", "faux").erreur, "BLOQUE"); assert.equal(depuis("6.6.6.6", "admin_connexion", CODE).erreur, "BLOQUE");
  assert.ok(depuis("9.9.9.9", "admin_connexion", CODE).ok);                                    // l'admin travaille
  assert.equal(depuis("6.6.6.7", "admin_connexion", CODE).erreur, "BLOQUE");                   // sans débloquer les inconnus
  for (let i = 0; i < 4; i++) assert.equal(depuis("9.9.9.9", "admin_connexion", "faux").erreur, "CODE");
  assert.equal(depuis("9.9.9.9", "admin_connexion", "faux").erreur, "BLOQUE"); assert.equal(depuis("9.9.9.9", "admin_connexion", CODE).erreur, "BLOQUE");
  assert.equal(sql("select count(*) from securite where quoi = 'admin_bloque';"), "2");
  assert.equal(sql("select count(*) from securite where qui like '%.%' or qui like '%:%';"), "0");   // jamais l'adresse elle-même
  assert.ok(depuis("2001:db8:1:2::1", "admin_connexion", "x").erreur); sql("update admin set echecs = 0, bloque_jusqua = null; delete from securite;");
  assert.ok(depuis("2001:db8:1:2::1", "admin_connexion", CODE).ok); assert.ok(depuis("2001:db8:1:2:ffff::9", "admin_connexion", CODE).ok);
  assert.equal(sql("select count(*) from securite;"), "1");                                    // IPv6 : même réseau /64
  assert.ok(depuis("n'importe quoi".replace("'", ""), "admin_connexion", CODE).ok); assert.ok(rpc("admin_connexion", CODE).ok);
  sql("delete from securite;");
});
test("limites par adresse : les autres ne sont pas gênés", () => {
  for (let i = 0; i < 20; i++) assert.ok(depuis("6.6.6.6", "inscrire", "robot" + i, lien()).ok);
  assert.equal(depuis("6.6.6.6", "inscrire", "robot20", lien()).erreur, "TROP"); assert.ok(depuis("7.7.7.7", "inscrire", "robot21", lien()).ok);
  for (let i = 0; i < 20; i++) assert.ok(depuis("6.6.6.6", "widget_creer").ok);
  assert.equal(depuis("6.6.6.6", "widget_creer").erreur, "TROP"); assert.ok(depuis("7.7.7.7", "widget_creer").ok);
  sql("delete from joueurs where cle like 'robot%'; delete from widgets where cle is null; delete from securite;");
});
test("prénoms : ni lien, ni sosie invisible ; prénoms ordinaires intacts", () => {
  for (const n of ["Gagne https://x.y", "bit.ly/abc", "www.x", "Promo toto.fr", "\u200b", "a@b.com"]) assert.equal(inscrire(n).erreur, "INVALIDE", n);
  assert.equal(inscrire("A\u200bna B.\u202e").erreur, "PRIS"); assert.equal(rpc("renommer_joueur", ana, "www.x").erreur, "INVALIDE");
  for (const n of ["J.Paul", "Marie.D", "Jean-Co", "Zoé 🏐", "Paul/Marie", "Bob & co", "L'Hélène", "Анна"]) assert.equal(sql(`select nettoyer_nom(${lit(n)});`), n);
});
test("notifications et e-mails : pas de serveur inconnu, pas de boîte inondée", () => {
  const abo = u => rpc("push_abonner", ana, u, "A".repeat(87), "B".repeat(22));
  for (const u of ["https://attaquant.exemple/abcdefghij", "https://fcm.googleapis.com.attaquant.fr/abcdef", "https://x@attaquant.fr/fcm.googleapis.com/", "https://script.google.com/macros/abcdef"]) assert.equal(abo(u).erreur, "INVALIDE", u);
  for (const u of ["https://updates.push.services.mozilla.com/wpush/v2/abc", "https://web.push.apple.com/abcdefgh", "https://wns2-par02p.notify.windows.com/w/?token=abc", "https://jmt17.google.com/fcm/send/abc"]) assert.ok(abo(u).ok, u);
  sql("delete from push_abos where cle = 'ana b.'; insert into profils(cle, email) select 'x' || i, 'tiers@exemple.fr' from generate_series(1, 5) i;");
  assert.equal(rpc("joueur_profil", ana, "Tiers@exemple.fr", null, null, true).erreur, "INVALIDE"); sql("delete from profils where cle like 'x_';");
});
test("un robot ne peut pas remplir la liste (60 inscriptions par heure)", () => {
  sql("insert into joueurs(cle, nom) select 'robot' || i, 'robot' || i from generate_series(1, 60) i;");
  assert.equal(inscrire("Zoé").erreur, "TROP"); assert.equal(inscrire("robot1").erreur, "PRIS");
  sql("delete from joueurs where cle like 'robot%';"); assert.ok(inscrire("Zoé").ok);
});
test("journal des envois : jamais deux fois, sauf échec", () => {
  assert.deepEqual([...envois.reserver(demain, "veille", "mail", ["ana b.", "l'autre"])], ["ana b.", "l'autre"]);
  assert.equal(envois.reserver(demain, "veille", "mail", ["ana b.", "l'autre"]).size, 0);
  envois.liberer(demain, "veille", "mail", ["l'autre"]);
  assert.deepEqual([...envois.reserver(demain, "veille", "mail", ["ana b.", "l'autre"])], ["l'autre"]);
  envois.purger();
});
test("sauvegarde puis restauration : base identique", () => {
  const avant = creer();
  sql("delete from reponses where true; delete from joueurs where true; delete from profils where true; delete from admin where true;");
  restaurer(avant);
  sql("insert into apk_cle(p12, mdp) values ('a', 'b');"); restaurer(avant);   // sauvegarde d'avant l'appli : la clé reste
  assert.equal(sql("select p12 from apk_cle"), "a"); sql("delete from apk_cle where true;");
  const apres = creer(); delete avant.le; delete apres.le;
  for (const d of [avant, apres]) for (const t in d) d[t].sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : 1);   // l'ordre des lignes ne compte pas
  assert.deepEqual(apres, avant); assert.ok(apres.push_abos.length + apres.joueurs.length > 1);
  assert.ok(rpc("repondre", ana, [{ jour: demain, statut: "y" }]).ok);
});
test("rappel de bout en bout : un seul message malgré plusieurs passages, e-mail en panne signalé une fois", async t => {
  const { passage } = await import("../scripts/relance.mjs");
  Object.assign(process.env, { TELEGRAM_TOKEN: "t", TELEGRAM_CHAT_ID: "1", SMTP_USER: "asso@exemple.fr", SMTP_PASS: "x", SMTP_HOST: "127.0.0.1" });
  sql(`delete from securite; delete from envois; delete from seances; delete from vacances; delete from push_abos; delete from reponses;
    insert into seances(jour, annulee, debut, fin) values ('${demain}', false, 17.5, 19.5); update profils set email = 'ana@exemple.fr', rappel = true;`);
  const recus = [], logs = [];
  for (const m of ["log", "error"]) t.mock.method(console, m, x => logs.push(String(x)));
  t.mock.method(globalThis, "fetch", async (u, o) => {
    u = new URL(u);
    if (u.host === "api.telegram.org") { recus.push(JSON.parse(o.body).text); return Response.json({ ok: true }); }
    throw new Error("adresse inattendue : " + u.host);   // la base se lit par psql, plus par Internet
  });
  const cfg = { creneaux: {} }, veille = { jour: auj, h: 19 };
  assert.ok(await passage(veille, cfg)); assert.ok(await passage({ ...veille, h: 19.25 }, cfg));
  assert.equal(recus.filter(x => x.includes("Ana B.")).length, 1, recus.join("\n---\n"));
  assert.ok(recus.find(x => x.includes("Ana B.")).endsWith("#club=" + sql("select code from club;")));
  assert.equal(recus.filter(x => x.startsWith("⚠️")).length, 1);
  assert.equal(recus.length, 2);
  assert.equal(sql("select count(*) from envois where canal = 'mail';"), "0");   // libéré : réessayé au passage suivant
  assert.doesNotMatch(logs.join("\n"), /Ana|exemple\.fr/);                       // journaux publics
  assert.ok(await passage({ ...veille, h: 23 }, cfg)); assert.equal(recus.length, 2);
  sql("insert into securite(quoi) values ('admin_bloque');");                    // codes admin faux : prévenu une seule fois
  const vieux = j => sql(`insert into reponses(cle, nom, jour, statut) values ('ana b.', 'Ana B.', '${j}', 'y');`); vieux(addD(auj, -370)); vieux(addD(auj, -350));
  await passage({ ...veille, h: 23 }, cfg); await passage({ ...veille, h: 23.25 }, cfg);
  assert.equal(recus.length, 3); assert.match(recus[2], /^🔐/);
  assert.equal(sql(`select string_agg(jour, ',') from reponses where jour < '${addD(auj, -300)}';`), addD(auj, -350));   // effacées après un an, pas avant
});
