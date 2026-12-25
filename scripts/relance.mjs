// Rappels aux joueurs sans réponse — lancé par .github/workflows/relances.yml.
// Ce fichier décide et enchaîne ; le reste est rangé par rôle :
//   ../js/calendrier.js  y a-t-il séance ? (mêmes règles que la page)     creneaux.mjs  quel rappel à cette heure ?
//   messages.mjs         rédaction (textes : textes-relances.json)       canaux.mjs    Telegram, e-mail, notifications
//   base.mjs             lecture de la base, journal des envois          journal.mjs   résumé du run (public)
import fs from "node:fs";
import vm from "node:vm";
import { creerCalendrier, annivDe, addD, dow } from "../js/calendrier.js";
import { CRENEAUX, paris, dus } from "./creneaux.mjs";
import { T, composer, composerAnniv, composerMail, composerPush, lienClub } from "./messages.mjs";
import { envois, lire, lit, sql, sqlJson } from "./base.mjs";
import { telegram, envoyerMail, fermerMail, diagSmtp, aideSmtp, smtpUser, pousser, sansAdresse } from "./canaux.mjs";
import { resume } from "./journal.mjs";

const HABITUE_JOURS = 60;   // un joueur sans aucune réponse depuis 60 jours n'est plus relancé
const ASSEZ = 8;            // 8 « oui » ou plus : pas de relance

export function lireConfig() {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(new URL("../config.js", import.meta.url), "utf8"), ctx);
  return ctx.window.VOLLEY_CONFIG || {};
}

// ---------- décisions (sans réseau, testées dans tests/relance.test.mjs) ----------
/** Séance visée par un créneau : { jour, r } ou { rien: raison }. p = { jour, h } à Paris. */
export function viser(c, p, cal, mods, test = false) {
  if (c.decalage == null) {   // le soir d'une séance, pour la prochaine (dès demain : la veille s'en charge)
    if (!test && !cal.seance(p.jour, mods[p.jour])) return { rien: "Pas de séance ce soir : pas de relance d'après-séance." };
    for (let i = 2; i <= 8; i++) { const j = addD(p.jour, i), r = cal.seance(j, mods[j]); if (r) return { jour: j, r }; }
    return { rien: "Pas de prochaine séance dans la semaine : aucune relance." };
  }
  const jour = addD(p.jour, c.decalage), r = cal.seance(jour, mods[jour]);
  if (!r) return { rien: `Pas de séance le ${jour} : aucune relance.` };
  if (c.decalage === 0 && !test && r[0] - p.h < 0.5) return { rien: `Séance du ${jour} trop proche ou passée : pas de relance.` };
  return { jour, r };
}

/** Compte les réponses et trouve les joueurs à relancer. */
export function compter({ jour, joueurs, reponses, recents, absences }) {
  const repondu = new Map(reponses.map(x => [x.cle, x.statut])), actifs = new Set(recents.map(x => x.cle)), depuis = addD(jour, -HABITUE_JOURS);
  // « jamais le lundi/jeudi » (profil) : compté absent, jamais relancé ce jour-là
  const absents = new Set(absences.filter(a => +a.jour === dow(jour) && !repondu.has(a.cle)).map(a => a.cle));
  const sans = joueurs.filter(j => !repondu.has(j.cle) && !absents.has(j.cle) && (actifs.has(j.cle) || String(j.cree).slice(0, 10) >= depuis))
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  return { sans, oui: reponses.filter(x => x.statut === "y").length, non: reponses.filter(x => x.statut === "n").length + absents.size };
}

// ---------- envois aux joueurs ----------
async function rappelsMail({ ton, jour, r, oui, non, sans }) {
  if (!["apres", "veille"].includes(ton)) return null;
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return { texte: "E-mails : secrets SMTP_USER / SMTP_PASS absents, aucun e-mail envoyé." };
  const noms = new Map(sans.map(j => [j.cle, j.nom]));
  const abonnes = sqlJson("select coalesce(json_agg(json_build_object('cle', cle, 'email', email, 'jeton', jeton)), '[]') from profils where rappel and email is not null;")
    .filter(a => noms.has(a.cle));
  const neufs = envois.reserver(jour, ton, "mail", abonnes.map(a => a.cle)), ko = [], rates = [];
  try {
    for (const a of abonnes.filter(x => neufs.has(x.cle))) {
      try { await envoyerMail(a.email, composerMail({ ton, jour, r, oui, non, prenom: noms.get(a.cle), jeton: a.jeton }), lireConfig().club); }
      catch (e) { rates.push(a.cle); ko.push(`${e.responseCode || ""} ${sansAdresse(e.message)}`.trim()); }
    }
  } finally { fermerMail(); envois.liberer(jour, ton, "mail", rates); }
  return { texte: `E-mails de rappel : ${neufs.size - rates.length} envoyé(s), ${abonnes.length - neufs.size} déjà fait(s), ${rates.length} échec(s).`, ko };
}

const abosPush = (filtre = "") => sqlJson(`select coalesce(json_agg(json_build_object('endpoint', endpoint, 'cle', cle, 'p256dh', p256dh, 'auth', auth, 'jeton', jeton)), '[]') from push_abos ${filtre};`);

async function rappelsPush({ ton, jour, r, oui, non, sans, h }) {
  if (!["apres", "veille", "midi"].includes(ton)) return null;
  const noms = new Map(sans.map(j => [j.cle, j.nom])), abos = abosPush().filter(a => noms.has(a.cle));
  const neufs = envois.reserver(jour, ton, "push", abos.map(a => a.jeton));
  const jours = ton === "midi" ? 0 : ton === "veille" ? 1 : Math.round((Date.parse(jour) - Date.parse(paris(new Date()).jour)) / 864e5);
  let res = { ok: 0, ko: [], echecs: abos.map(a => a.jeton).filter(j => neufs.has(j)), morts: 0 };
  try {   // la notification expire à la fin de la séance
    res = await pousser(abos.filter(a => neufs.has(a.jeton)), a => composerPush({ ton, jour, r, oui, non, prenom: noms.get(a.cle), jeton: a.jeton }),
      Math.round((jours * 24 + r[1] - h) * 3600));
  } finally { envois.liberer(jour, ton, "push", res.echecs); }
  return { texte: `Notifications : ${res.ok} envoyée(s), ${abos.length - neufs.size} déjà faite(s), ${res.ko.length} échec(s), ${res.morts} abonnement(s) expiré(s) retiré(s).`, ko: res.ko };
}

/** Un canal en panne ne bloque pas les autres ; l'organisateur est prévenu une fois sur Telegram. */
async function canal(nom, fn, { ton, jour }) {
  let x;
  try { x = await fn(); } catch (e) { x = { texte: `${nom} : erreur`, ko: [sansAdresse(e.message)] }; }
  if (!x) return;
  resume([x.texte]);
  if (!x.ko || !x.ko.length) return;
  const detail = [...new Set(x.ko)].join(" ; ");
  console.error(`::error::${nom} : ${detail}`);
  try {
    if (envois.reserver(jour, `${ton}-alerte-${nom}`, "telegram", [""]).size) await telegram(`⚠️ Rappels volley, ${nom} : ${x.ko.length} échec(s). ${detail}`, { bouton: false });
  } catch (e) { console.error("::error::Alerte Telegram impossible : " + sansAdresse(e.message)); }
}

// ---------- un créneau, du début à la fin ----------
async function traiter(c, p, { cfg, test }) {
  const cal = creerCalendrier(cfg), liste = q => `coalesce((select json_agg(x) from (${q}) x), '[]'::json)`;
  const { seances, vac, annivs, code } = lire(`select json_build_object(
    'seances', ${liste(`select jour, annulee, debut, fin, note from seances where jour between ${lit(addD(p.jour, -4))} and ${lit(addD(p.jour, 12))}`)},
    'vac', ${liste("select nom, debut, fin from vacances order by debut")}, 'annivs', ${liste("select * from anniversaires()")}, 'code', (select code from club));`);
  if (vac.length) cal.vacances = vac;
  const mods = Object.fromEntries(seances.map(m => [m.jour, m])), lien = lienClub(code);
  const { rien, jour, r } = viser(c, p, cal, mods, test);
  if (rien) return resume([rien]);

  const { joueurs, reponses, recents, absences } = lire(`select json_build_object(
    'joueurs', ${liste("select cle, nom, cree from joueurs")}, 'reponses', ${liste(`select cle, statut from reponses where jour = ${lit(jour)}`)},
    'recents', ${liste(`select distinct cle from reponses where jour >= ${lit(addD(jour, -HABITUE_JOURS))} and jour < ${lit(jour)}`)}, 'absences', ${liste("select * from absences()")});`);
  const n = compter({ jour, joueurs, reponses, recents, absences }), { oui, non, sans } = n;
  const anniv = annivDe(jour, annivs, j => !!cal.seance(j, mods[j]));

  let texte;
  if (oui >= ASSEZ || !sans.length) {
    const pourquoi = oui >= ASSEZ ? `déjà ${oui} oui (seuil ${ASSEZ})` : `tout le monde a répondu (${oui} oui, ${non} non)`;
    if (!(anniv.length && c.ton === "veille")) return resume([`Séance du ${jour} : ${pourquoi}. Pas de relance.`]);
    texte = composerAnniv({ jour, anniv, lien });   // pas de relance, mais on n'oublie pas l'anniversaire
  } else {
    texte = composer({ ton: c.ton, jour, r, oui, non, sans: sans.map(j => j.nom), anniv, lien });
    if (!test) {
      const x = { ton: c.ton, jour, r, oui, non, sans, h: p.h };
      await canal("E-mails", () => rappelsMail(x), x);
      await canal("Notifications", () => rappelsPush(x), x);
    }
  }
  if (!process.env.TELEGRAM_TOKEN) return resume(["### Relance non envoyée : secret TELEGRAM_TOKEN absent"]);
  if (!test && !envois.reserver(jour, c.ton, "telegram", [""]).size) return resume([`Séance du ${jour} (${c.ton}) : message Telegram déjà envoyé.`]);
  try { await telegram(texte); }
  catch (e) { if (!test) envois.liberer(jour, c.ton, "telegram", [""]); throw e; }
  resume([`### Relance « ${c.ton} » envoyée sur Telegram (séance du ${jour})`, "", `${oui} oui · ${non} non · ${sans.length} sans réponse`]);
}

/** Codes administrateur faux en série depuis 24 h : l'organisateur est prévenu sur Telegram, une fois par jour. */
async function alerteAdmin(p) {
  if (!process.env.TELEGRAM_TOKEN) return;
  const n = +sql("select count(*) from securite where quoi = 'admin_bloque' and le > now() - interval '24 hours';");
  if (!n || !envois.reserver(p.jour, "alerte-admin", "telegram", [""]).size) return;
  try { await telegram(`🔐 Site volley : 5 codes administrateur faux d'affilée, ${n} fois en 24 h. Si ce n'est pas toi, change le code (README, « Changer le code administrateur »).`, { bouton: false }); }
  catch (e) { envois.liberer(p.jour, "alerte-admin", "telegram", [""]); throw e; }
}

/** Un passage planifié : tout ce qui est dû à l'heure p. Renvoie false si un créneau a échoué. */
export async function passage(p, cfg) {
  let ok = true;
  for (const c of dus(p)) {
    try { await traiter(c, p, { cfg, test: false }); }
    catch (e) { console.error(`::error::${c.ton} : ${sansAdresse(e.message)}`); ok = false; }
  }
  try { await alerteAdmin(p); } catch (e) { console.error("::error::Alerte de sécurité impossible : " + sansAdresse(e.message)); }
  envois.purger();
  return ok;
}

// ---------- essais manuels ----------
const ESSAIS = {
  async test() { resume([await telegram("✅ Test des relances volley : ça marche ! Touche le bouton ci-dessous pour vérifier l'ouverture de WhatsApp.")
    ? "### Message de test envoyé sur Telegram" : "### Test non envoyé : secret TELEGRAM_TOKEN absent"]); },
  async mail(cfg) {   // e-mail d'essai à l'adresse d'envoi
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) throw new Error("Secrets SMTP_USER et SMTP_PASS absents (Settings → Secrets and variables → Actions).");
    resume(["### Diagnostic e-mail", "", ...diagSmtp().map(l => "- " + l), ""]);
    try { await envoyerMail(smtpUser(), composerMail({ ton: "veille", jour: addD(paris(new Date()).jour, 1), r: [17.5, 19.5], oui: 5, non: 2, prenom: "Test", jeton: "00000000-0000-0000-0000-000000000000" }), cfg.club); }
    catch (e) { const a = aideSmtp(e); if (a) resume(["**" + a + "**"]); throw e; }
    finally { fermerMail(); }
    let n = "?";
    try { n = sqlJson("select count(*) from profils where rappel and email is not null;"); } catch (e) { n = "lecture impossible (" + e.message + ")"; }
    resume(["### E-mail d'essai envoyé ✅ (voir la boîte de réception de l'adresse ci-dessus)", "", `Joueurs abonnés aux rappels e-mail : ${n}`]);
  },
  async push(cfg) {   // notification d'essai aux téléphones activés depuis moins de 2 h
    const liste = abosPush("where cree > now() - interval '2 hours'"), res = await pousser(liste, () => ({ titre: T.push.essai, corps: cfg.club }), 3600);
    resume([`### Notifications d'essai : ${res.ok} envoyée(s) sur ${liste.length} téléphone(s) activé(s) depuis moins de 2 h`, "",
      `Téléphones abonnés en tout : ${abosPush().length}`, ...(res.ko.length ? ["Échecs : " + res.ko.join(" ; ")] : [])]);
    if (res.ko.length && !res.ok) process.exitCode = 1;
  }
};

async function main() {
  const cfg = lireConfig(), forcer = process.env.FORCER || "", p = paris(new Date());
  if (Object.hasOwn(ESSAIS, forcer)) return ESSAIS[forcer](cfg);
  if (forcer) {   // vraie relance lancée à la main : Telegram seulement, hors journal
    const ton = forcer !== "auto" ? forcer : p.h >= 17 ? "veille" : p.h >= 14 ? "dernier" : "midi";
    const c = CRENEAUX.find(x => x.ton === ton);
    if (!c) throw new Error("Relance inconnue : " + forcer);
    return traiter(c, p, { cfg, test: true });
  }
  if (!await passage(p, cfg)) process.exitCode = 1;
}

if (process.argv[1] && process.argv[1].endsWith("relance.mjs")) {
  main().catch(e => { console.error("::error::" + sansAdresse(e.message)); process.exit(1); });
}
