// Relance WhatsApp des joueurs qui n'ont pas répondu — lancé par .github/workflows/relances.yml
// Lit config.js et la base Supabase (clé publique, lecture seule), compose le message
// et te l'envoie sur Telegram avec un bouton « Envoyer au groupe WhatsApp » (secrets TELEGRAM_TOKEN,
// TELEGRAM_CHAT_ID facultatif).
// Sans ces secrets, le message s'affiche seulement dans le résumé du workflow.
// Rappels e-mail personnels (soir de la séance précédente + veille) aux joueurs sans réponse qui les ont
// acceptés dans leur profil : envoi Gmail SMTP (secrets SMTP_USER, SMTP_PASS = mot de passe d'application),
// adresses lues avec SUPABASE_DB_URL (table profils illisible avec la clé publique).
// Notifications sur le téléphone (soir de séance, veille, midi du jour J) aux sans-réponse abonnés, boutons Oui / Non.
import fs from "node:fs";
import vm from "node:vm";
import { execFileSync } from "node:child_process";

const ROOT = new URL("..", import.meta.url);
const SITE = process.env.SITE_URL || "https://ajt-volley.github.io/ajt-volley/";
const HABITUE_JOURS = 60;          // un joueur sans aucune réponse depuis 60 jours n'est plus cité
const MAX_NOMS = 25;
const ASSEZ = 8;                   // 8 « oui » ou plus : pas de relance

// ---------- réglages (config.js) ----------
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL("config.js", ROOT), "utf8"), ctx);
const CFG = ctx.window.VOLLEY_CONFIG || {};
const CLUB = CFG.club || "Volley AJT";
const CREN = {};
Object.entries(CFG.creneaux || { 1: [17.5, 19.5], 4: [17.5, 19.5] })
  .forEach(([k, v]) => { if (Array.isArray(v) && v[1] > v[0]) CREN[+k] = [+v[0], +v[1]]; });
const PONTS = CFG.ponts !== false;
let VACANCES = Array.isArray(CFG.vacances) ? CFG.vacances.slice() : [];

// ---------- dates (mêmes règles que app.js) ----------
const pad = n => String(n).padStart(2, "0");
const iso = d => d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
const parse = s => { const p = s.split("-").map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2])); };
const addD = (s, n) => { const d = parse(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const dow = s => parse(s).getUTCDay();
const hhs = h => Math.floor(h) + "h" + pad(Math.round((h % 1) * 60));
function paques(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return iso(new Date(Date.UTC(y, Math.floor(n / 31) - 1, n % 31 + 1)));
}
function ferie(s) {
  const y = +s.slice(0, 4), p = paques(y);
  return [y + "-01-01", addD(p, 1), y + "-05-01", y + "-05-08", addD(p, 39), addD(p, 50),
    y + "-07-14", y + "-08-15", y + "-11-01", y + "-11-11", y + "-12-25"].includes(s);
}
const pont = s => PONTS && ((dow(s) === 1 && ferie(addD(s, 1))) || (dow(s) === 5 && ferie(addD(s, -1))));
const enVacances = s => VACANCES.some(p => p.debut <= s && s < p.fin);

// Séance du jour s : null si pas de séance, sinon [début, fin] en heures décimales
function seance(s, mod) {
  if (mod) {
    if (mod.annulee) return null;
    if (mod.debut != null && mod.fin != null) return [+mod.debut, +mod.fin];
    return CREN[dow(s)] || null;
  }
  const r = CREN[dow(s)];
  if (!r || ferie(s) || pont(s) || enVacances(s)) return null;
  return r;
}

// ---------- heure de Paris ----------
function paris(date) {
  const f = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const o = Object.fromEntries(f.formatToParts(date).map(p => [p.type, p.value]));
  return { jour: `${o.year}-${o.month}-${o.day}`, h: +o.hour + +o.minute / 60, hm: `${o.hour}:${o.minute}` };
}

// Créneaux de relance (heure de Paris). Le workflow tourne aux deux heures UTC possibles
// (hiver / été) ; seule celle qui tombe à la bonne heure de Paris envoie.
const CRENEAUX_RELANCE = {
  "20:30": { decalage: null, ton: "apres" }, // le soir d'une séance, pour la suivante (motivation au top)
  "18:30": { decalage: 1, ton: "veille" },   // la veille au soir
  "12:15": { decalage: 0, ton: "midi" },     // le jour J à la pause déjeuner
  "16:15": { decalage: 0, ton: "dernier" }   // dernier appel, ~1 h avant
};

function choisirCreneau() {
  const forcer = process.env.FORCER;            // lancement manuel : "veille", "midi", "dernier" ou "auto"
  const cron = process.env.CRON || "";
  if (forcer && forcer !== "") {
    const p = paris(new Date());
    if (forcer !== "auto") {
      const c = Object.values(CRENEAUX_RELANCE).find(x => x.ton === forcer);
      return c && { ...c, jourParis: p.jour, maintenant: p.h, test: true };
    }
    return { decalage: p.h >= 17 ? 1 : 0, ton: p.h >= 17 ? "veille" : p.h >= 14 ? "dernier" : "midi", jourParis: p.jour, maintenant: p.h, test: true };
  }
  const m = cron.trim().split(/\s+/);
  if (m.length < 2) return null;
  const now = new Date();
  const prevu = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), +m[1], +m[0]));
  if (prevu > now) prevu.setUTCDate(prevu.getUTCDate() - 1); // run très en retard après minuit UTC
  const p = paris(prevu), c = CRENEAUX_RELANCE[p.hm];
  return c && { ...c, jourParis: p.jour, maintenant: p.h };
}

// ---------- Supabase (lecture seule, clé publique) ----------
async function lire(table, query) {
  const r = await fetch(`${CFG.supabaseUrl}/rest/v1/${table}?${query}`, { headers: { apikey: CFG.supabaseKey } });
  if (!r.ok) throw new Error(`Supabase ${table} : HTTP ${r.status} ${await r.text()}`);
  return r.json();
}

async function rpc(f) {
  const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/${f}`, { method: "POST", headers: { apikey: CFG.supabaseKey, "Content-Type": "application/json" }, body: "{}" });
  if (r.status === 404) return []; // fonction pas encore créée : on ignore
  if (!r.ok) throw new Error(`Supabase ${f} : HTTP ${r.status} ${await r.text()}`);
  return r.json();
}

// ---------- message ----------
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

// Textes : scripts/textes-relances.json (ton amical, plusieurs tournures pour ne pas lasser).
let T;
try { T = JSON.parse(fs.readFileSync(new URL("textes-relances.json", import.meta.url), "utf8")); }
catch (e) { throw new Error("scripts/textes-relances.json illisible (guillemet ou virgule manquant ?) : " + e.message); }
const remplir = (t, v) => String(t).replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
const tirer = (L, d) => Array.isArray(L) ? L[d.getUTCDate() % L.length] : L;
const dateLongue = jour => { const d = parse(jour); return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`; };

export function composer({ ton, jour, r, oui, non, sans, anniv = [] }) {
  const d = parse(jour), v = { date: dateLongue(jour), heures: `${hhs(r[0])}–${hhs(r[1])}`, oui, non, attente: sans.length };
  const noms = sans.slice(0, MAX_NOMS).join(", ") + (sans.length > MAX_NOMS ? ` +${sans.length - MAX_NOMS}` : "");
  const L = [remplir(T.titres[ton] || T.titres.veille, v), remplir(T.compteur, v)];
  if (sans.length) L.push(`${remplir(tirer(T.phrases[ton] || T.phrases.veille, d), v)} : ${noms}`);
  if (anniv.length) L.push(remplir(tirer(T.anniversaire, d), { ...v, noms: anniv.join(", ") }));
  L.push("👉 " + SITE);
  return L.join("\n");
}

export function composerAnniv({ jour, anniv }) {
  return remplir(tirer(T.anniversaireSeul, parse(jour)), { date: dateLongue(jour), noms: anniv.join(", ") }) + "\n👉 " + SITE;
}

// Anniversaires souhaités à la séance s : la séance la plus proche, 3 jours max (égalité → la plus tôt).
function annivDe(s, liste, estSeance) {
  const y = +s.slice(0, 4), out = [];
  for (const a of liste) for (const yy of [y - 1, y, y + 1]) {
    const b = iso(parse(`${yy}-${a.anniv}`)), dist = Math.round((parse(s) - parse(b)) / 864e5);
    if (Math.abs(dist) > 3) continue;
    let mieux = false;
    for (let k = -3; k <= 3 && !mieux; k++) {
      const t = addD(b, k);
      if (t !== s && estSeance(t) && (Math.abs(k) < Math.abs(dist) || (Math.abs(k) === Math.abs(dist) && t < s))) mieux = true;
    }
    if (!mieux) out.push(a.nom);
  }
  return out;
}

// Envoi sur Telegram (API officielle, gratuite, sans risque de ban) au bot privé de l'organisateur,
// avec un bouton qui ouvre WhatsApp, message pré-rempli : il ne reste qu'à choisir le groupe.
const TG = (m, body) => fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_TOKEN}/${m}`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {})
}).then(r => r.json()).catch(e => ({ ok: false, description: e.message }));

async function chatId() {
  if (process.env.TELEGRAM_CHAT_ID) return process.env.TELEGRAM_CHAT_ID;
  // Pas encore de secret TELEGRAM_CHAT_ID : on prend la dernière personne qui a écrit au bot (24 h max).
  const u = await TG("getUpdates");
  if (!u.ok) throw new Error(`Telegram refuse le jeton : ${u.description} (secret TELEGRAM_TOKEN faux ?)`);
  const m = (u.result || []).map(x => x.message || x.my_chat_member).filter(Boolean).pop();
  if (!m) throw new Error("Telegram : envoie /start à ton bot depuis ton téléphone, puis relance ce test dans les 24 h.");
  resume([`ℹ️ Ajoute le secret **TELEGRAM_CHAT_ID** = \`${m.chat.id}\` (Settings → Secrets and variables → Actions) pour ne plus dépendre de ton dernier message au bot.`, ""]);
  return m.chat.id;
}

async function envoyer(texte) {
  if (!process.env.TELEGRAM_TOKEN) { console.log("Secret TELEGRAM_TOKEN absent : message non envoyé (voir le résumé)."); return false; }
  const id = await chatId(), wa = "https://wa.me/?text=" + encodeURIComponent(texte);
  const body = { chat_id: id, text: texte, disable_web_page_preview: true };
  if (wa.length < 4000) body.reply_markup = { inline_keyboard: [[{ text: "📲 Envoyer au groupe WhatsApp", url: wa }]] };
  for (let i = 1; i <= 3; i++) {
    const r = await TG("sendMessage", body);
    if (r.ok) { console.log("Envoyé sur Telegram."); return true; }
    if (r.error_code && r.error_code < 500 && r.error_code !== 429) throw new Error(`Telegram refuse : ${r.error_code} ${r.description}`);
    console.log(`Telegram essai ${i} : ${r.error_code || ""} ${r.description}`);
    await new Promise(ok => setTimeout(ok, 10000 * i));
  }
  throw new Error("Telegram n'a pas accepté le message (voir les lignes ci-dessus).");
}

// ---------- rappels e-mail personnels ----------
function abonnes() {
  // e-mails des joueurs ayant accepté les rappels (accord coché dans leur profil)
  const q = "select coalesce(json_agg(json_build_object('cle', cle, 'email', email, 'jeton', jeton)), '[]') from profils where rappel and email is not null";
  let out;   // le message d'erreur ne reprend que stderr (jamais l'adresse de la base, qui contient le mot de passe)
  try { out = execFileSync("psql", [process.env.SUPABASE_DB_URL, "-At", "-v", "ON_ERROR_STOP=1", "-c", q], { encoding: "utf8", timeout: 60000, stdio: ["ignore", "pipe", "pipe"] }); }
  catch (e) { throw new Error("lecture des e-mails impossible : " + String(e.stderr || "psql").trim().split("\n")[0]); }
  return JSON.parse(out.trim() || "[]");
}

const echap = t => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function composerMail({ ton, jour, r, oui, non, prenom, jeton }) {
  const M = T.mail, d = parse(jour), v = { date: dateLongue(jour), heures: `${hhs(r[0])}–${hhs(r[1])}`, oui, non, prenom };
  const stop = `${SITE}?stop=${jeton}`;
  // Boutons de réponse directe : lien personnel (jeton secret + séance), la page enregistre puis permet de changer d'avis.
  const rep = x => `${SITE}?rep=${jeton}&j=${jour}&r=${x}`;
  const sujet = remplir(M.sujet[ton] || M.sujet.veille, v);
  const corps = [remplir(M.bonjour, v), remplir(tirer(M.phrases[ton] || M.phrases.veille, d), v), remplir(M.compteur, v)];
  const texte = [...corps, "", `${M.oui} : ${rep("y")}`, `${M.non} : ${rep("n")}`, "", `${M.bouton} : ${SITE}`, "", "—", remplir(M.pied, v), `${M.stop} : ${stop}`].join("\n");
  const bt = (x, fond) => `<td style="padding:0 6px 0 0" width="50%"><a href="${echap(rep(x))}" style="display:block;background:${fond};color:#fff;text-decoration:none;padding:16px 8px;border-radius:10px;font-weight:bold;font-size:18px;text-align:center">${echap(M[x === "y" ? "oui" : "non"])}</a></td>`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1b1b1b;max-width:480px">`
    + corps.map(l => `<p style="margin:0 0 12px">${echap(l)}</p>`).join("")
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 8px;border-collapse:collapse"><tr>${bt("y", "#1e8e3e")}${bt("n", "#c5221f")}</tr></table>`
    + `<p style="margin:0 0 12px;font-size:13px;color:#555">${echap(remplir(M.aideBoutons, v))}</p>`
    + `<p style="margin:12px 0"><a href="${echap(SITE)}" style="color:#0b5cad">${echap(M.bouton)}</a></p>`
    + `<p style="margin:24px 0 0;font-size:12px;color:#777">${echap(remplir(M.pied, v))}<br><a href="${echap(stop)}" style="color:#777">${echap(M.stop)}</a></p></div>`;
  return { sujet, texte, html, stop };
}

// Identifiants tolérants : espaces, retours à la ligne et guillemets copiés par erreur sont retirés.
const smtpUser = () => String(process.env.SMTP_USER || "").trim().replace(/^["'<]+|["'>]+$/g, "").toLowerCase();
const smtpPass = () => String(process.env.SMTP_PASS || "").replace(/[\s"'\u200b-\u200d\ufeff-]+/g, "");
// Diagnostic sans secret pour le résumé du run
function diagSmtp() {
  const u = smtpUser(), p = smtpPass(), [n = "", dom = ""] = u.split("@");
  const masque = n ? n[0] + "****@" + dom : "(vide)";
  return [`Adresse d'envoi (SMTP_USER) : ${masque}` + (/^[^@\s]+@[^@\s]+\.[a-z]+$/.test(u) ? "" : " ⚠️ format invalide"),
    `Mot de passe (SMTP_PASS) : ${p.length} caractères` + (p.length === 16 ? " ✅" : " ⚠️ attendu 16") + (/^[a-z]{16}$/.test(p) ? ", minuscules ✅" : /^[a-zA-Z]+$/.test(p) ? ", contient des majuscules ⚠️" : ", contient autre chose que des lettres ⚠️")];
}
const aideSmtp = e => /535|BadCredentials|Username and Password/i.test(String(e && e.message))
  ? "Gmail refuse l'identifiant : le code d'application doit venir du MÊME compte que SMTP_USER (vérifie l'adresse masquée ci-dessus), créé APRÈS l'activation de la validation en 2 étapes, 16 lettres minuscules. Compte Google Workspace/scolaire : mots de passe d'application souvent interdits par l'administrateur."
  : "";

let smtp;
async function mailer() {
  if (smtp) return smtp;
  const nm = (await import("nodemailer")).default;
  smtp = nm.createTransport({ host: process.env.SMTP_HOST || "smtp.gmail.com", port: 465, secure: true, pool: true, maxConnections: 1,
    auth: { user: smtpUser(), pass: smtpPass() } });
  return smtp;
}

async function envoyerMail(a, m) {
  const t = await mailer(), de = smtpUser();
  await t.sendMail({ from: { name: CLUB, address: de }, to: a, subject: m.sujet, text: m.texte, html: m.html,
    headers: { "List-Unsubscribe": `<${m.stop}>, <mailto:${de}?subject=stop>` } });
}

// Rappels e-mail aux sans-réponse (soir de la séance précédente et veille seulement, jamais lors d'un essai manuel).
async function rappelsMail({ ton, jour, r, oui, non, sansJ }) {
  if (!["apres", "veille"].includes(ton) || !sansJ.length) return [];
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS || !process.env.SUPABASE_DB_URL) {
    return ["E-mails : secrets SMTP_USER / SMTP_PASS (ou SUPABASE_DB_URL) absents, aucun e-mail envoyé."];
  }
  const parCle = new Map(sansJ.map(j => [j.cle, j.nom]));
  const liste = abonnes().filter(a => parCle.has(a.cle));
  let ok = 0; const ko = [];
  for (const a of liste) {
    try { await envoyerMail(a.email, composerMail({ ton, jour, r, oui, non, prenom: parCle.get(a.cle), jeton: a.jeton })); ok++; }
    catch (e) { ko.push(`${parCle.get(a.cle)} (${e.responseCode || ""} ${e.message})`); }
  }
  if (smtp) smtp.close();
  if (ko.length && !ok) { console.error("::error::E-mails refusés : " + ko.join(" ; ")); diagSmtp().forEach(l => console.log(l)); }
  return [`E-mails de rappel : ${ok} envoyé(s) sur ${liste.length} abonné(s) sans réponse.` + (ko.length ? ` Échecs : ${ko.join(" ; ")}` : "")];
}

// ---------- notifications sur le téléphone (web push, boutons Oui / Non) ----------
// Abonnements et clés VAPID lus avec SUPABASE_DB_URL (tables illisibles avec la clé publique).
// Envoi avec la bibliothèque web-push (installée par le workflow) ; abonnement expiré (404/410) = supprimé.
function sqlJson(q) {
  let out;
  try { out = execFileSync("psql", [process.env.SUPABASE_DB_URL, "-At", "-v", "ON_ERROR_STOP=1", "-c", q], { encoding: "utf8", timeout: 60000, stdio: ["ignore", "pipe", "pipe"] }); }
  catch (e) { throw new Error("lecture des notifications impossible : " + String(e.stderr || "psql").trim().split("\n")[0]); }
  return JSON.parse(out.trim() || "null");
}
const lit = t => "'" + String(t).replace(/'/g, "''") + "'";

export function composerPush({ ton, jour, r, oui, non, prenom, jeton }) {
  const P = T.push, v = { prenom, jour: JOURS[dow(jour)], date: dateLongue(jour), heures: `${hhs(r[0])}–${hhs(r[1])}`, oui, non };
  return { titre: remplir(P.titre[ton] || P.titre.veille, v), corps: remplir(P.corps, v), jour, k: jeton,
    oui: P.oui, non: P.non, fy: remplir(P.fait.y, v), fn: remplir(P.fait.n, v) };
}

async function pousser(liste, charge, ttl) {
  if (!liste.length) return { ok: 0, ko: [], morts: 0 };
  const cles = sqlJson("select json_build_object('pub', pub, 'priv', priv) from push_vapid where id = 1");
  if (!cles) return { ok: 0, ko: ["clés VAPID pas encore créées (workflow « Mise à jour Supabase »)"], morts: 0 };
  const wp = (await import("web-push")).default;
  const opts = { vapidDetails: { subject: SITE, publicKey: cles.pub, privateKey: cles.priv }, TTL: Math.max(600, Math.min(ttl, 4 * 86400)), urgency: "high" };
  let ok = 0, morts = 0; const ko = [];
  for (const a of liste) {
    try {
      await wp.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, JSON.stringify(charge(a)), { ...opts, topic: "s" + String(a.jeton).replace(/-/g, "").slice(0, 20) });
      ok++;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) {   // téléphone désabonné ou appli désinstallée
        morts++;
        try { sqlJson(`delete from push_abos where endpoint = ${lit(a.endpoint)} returning null`); } catch (x) {}
      } else ko.push(`${a.cle} (${e.statusCode || ""} ${String(e.body || e.message).slice(0, 120)})`);
    }
  }
  return { ok, ko, morts };
}

const abosPush = filtre => sqlJson(`select coalesce(json_agg(json_build_object('endpoint', endpoint, 'cle', cle, 'p256dh', p256dh, 'auth', auth, 'jeton', jeton)), '[]') from push_abos ${filtre || ""}`);

// Rappels push aux sans-réponse (soir de la séance précédente, veille, midi du jour J).
async function rappelsPush({ ton, jour, r, oui, non, sansJ }) {
  if (!["apres", "veille", "midi"].includes(ton) || !sansJ.length) return [];
  if (!process.env.SUPABASE_DB_URL) return ["Notifications : secret SUPABASE_DB_URL absent."];
  const parCle = new Map(sansJ.map(j => [j.cle, j.nom]));
  const liste = abosPush().filter(a => parCle.has(a.cle));
  const fin = parse(jour).getTime() + r[1] * 3600e3 - 2 * 3600e3;   // ~ fin de séance (heure de Paris, à 1-2 h près)
  const res = await pousser(liste, a => composerPush({ ton, jour, r, oui, non, prenom: parCle.get(a.cle), jeton: a.jeton }), Math.round((fin - Date.now()) / 1000));
  if (res.ko.length && !res.ok) console.error("::error::Notifications refusées : " + res.ko.join(" ; "));
  return [`Notifications : ${res.ok} envoyée(s) sur ${liste.length} téléphone(s) sans réponse` + (res.morts ? `, ${res.morts} abonnement(s) expiré(s) retiré(s)` : "") + "." + (res.ko.length ? ` Échecs : ${res.ko.join(" ; ")}` : "")];
}

function resume(lignes) {
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lignes.join("\n") + "\n");
  console.log(lignes.join("\n"));
}

async function main() {
  if (process.env.FORCER === "mail") {   // lancement manuel « mail » : e-mail d'essai à l'adresse d'envoi
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) throw new Error("Secrets SMTP_USER et SMTP_PASS absents (Settings → Secrets and variables → Actions).");
    const j = addD(paris(new Date()).jour, 1);
    resume(["### Diagnostic e-mail", "", ...diagSmtp().map(l => "- " + l), ""]);
    try { await envoyerMail(smtpUser(), composerMail({ ton: "veille", jour: j, r: [17.5, 19.5], oui: 5, non: 2, prenom: "Test", jeton: "00000000-0000-0000-0000-000000000000" })); }
    catch (e) { const a = aideSmtp(e); if (a) resume(["**" + a + "**"]); throw e; }
    finally { if (smtp) smtp.close(); }
    let n = "?";
    if (process.env.SUPABASE_DB_URL) { try { n = abonnes().length; } catch (e) { n = "lecture impossible (" + e.message.split("\n")[0] + ")"; } }
    resume([`### E-mail d'essai envoyé ✅ (voir la boîte de réception de l'adresse ci-dessus)`, "", `Joueurs abonnés aux rappels e-mail : ${n}`]); return;
  }
  if (process.env.FORCER === "push") {   // lancement manuel « push » : notification d'essai aux téléphones activés depuis moins de 2 h
    if (!process.env.SUPABASE_DB_URL) throw new Error("Secret SUPABASE_DB_URL absent.");
    const liste = abosPush("where cree > now() - interval '2 hours'"), total = abosPush().length;
    const res = await pousser(liste, () => ({ titre: T.push.essai, corps: CLUB }), 3600);
    resume([`### Notifications d'essai : ${res.ok} envoyée(s) sur ${liste.length} téléphone(s) activé(s) depuis moins de 2 h`, "",
      `Téléphones abonnés en tout : ${total}`, ...(res.ko.length ? ["Échecs : " + res.ko.join(" ; ")] : [])]);
    if (res.ko.length && !res.ok) process.exitCode = 1;
    return;
  }
  if (process.env.FORCER === "test") {   // lancement manuel « test » : vérifie seulement l'envoi
    const ok = await envoyer("✅ Test des relances volley : ça marche ! Touche le bouton ci-dessous pour vérifier l'ouverture de WhatsApp.");
    resume([ok ? "### Message de test envoyé sur Telegram" : "### Test non envoyé : secret TELEGRAM_TOKEN absent"]); return;
  }
  const c = choisirCreneau();
  if (!c) { console.log("Pas un créneau de relance à l'heure de Paris (doublon hiver/été) : rien à faire."); return; }
  if (!CFG.supabaseUrl || !CFG.supabaseKey) throw new Error("config.js : supabaseUrl / supabaseKey vides.");
  const fin = addD(c.jourParis, 12);
  const [modsL, vac, annivs] = await Promise.all([lire("seances", `jour=gte.${addD(c.jourParis, -4)}&jour=lte.${fin}&select=*`),
    lire("vacances", "select=nom,debut,fin"), rpc("anniversaires")]);
  if (Array.isArray(vac) && vac.length) VACANCES = vac;
  const mods = Object.fromEntries(modsL.map(m => [m.jour, m]));
  let jour = c.decalage == null ? null : addD(c.jourParis, c.decalage);
  if (c.ton === "apres") {
    // seulement le soir d'une séance, pour la prochaine (si elle n'est pas dès demain : la veille s'en charge)
    if (!c.test && !seance(c.jourParis, mods[c.jourParis])) { resume(["Pas de séance ce soir : pas de relance d'après-séance."]); return; }
    for (let i = 2; i <= 8 && !jour; i++) { const j = addD(c.jourParis, i); if (seance(j, mods[j])) jour = j; }
    if (!jour) { resume(["Pas de prochaine séance dans la semaine : aucune relance."]); return; }
  }
  const r = seance(jour, mods[jour]);
  if (!r) { resume([`Pas de séance le ${jour} : aucune relance.`]); return; }
  if (c.decalage === 0 && !c.test && r[0] - c.maintenant < 0.5) { resume([`Séance du ${jour} trop proche : pas de relance.`]); return; }

  const depuis = addD(jour, -HABITUE_JOURS);
  const [joueurs, rep, recents, absences] = await Promise.all([
    lire("joueurs", "select=cle,nom,cree"),
    lire("reponses", `jour=eq.${jour}&select=cle,statut`),
    lire("reponses", `jour=gte.${depuis}&jour=lt.${jour}&select=cle`),
    rpc("absences").catch(() => [])
  ]);
  const repondu = new Map(rep.map(x => [x.cle, x.statut]));
  const actifs = new Set(recents.map(x => x.cle));
  // « jamais le lundi/jeudi » (profil) : compté absent, jamais relancé ce jour-là
  const absents = new Set((Array.isArray(absences) ? absences : []).filter(a => +a.jour === dow(jour) && !repondu.has(a.cle)).map(a => a.cle));
  const sansJ = joueurs
    .filter(j => !repondu.has(j.cle) && !absents.has(j.cle) && (actifs.has(j.cle) || String(j.cree).slice(0, 10) >= depuis));
  const sans = sansJ.map(j => j.nom).sort((a, b) => a.localeCompare(b, "fr"));
  const oui = rep.filter(x => x.statut === "y").length, non = rep.filter(x => x.statut === "n").length + absents.size;

  const anniv = annivDe(jour, Array.isArray(annivs) ? annivs : [], j => !!seance(j, mods[j]));
  let texte;
  if (oui >= ASSEZ || !sans.length) {
    const pourquoi = oui >= ASSEZ ? `déjà ${oui} oui (seuil ${ASSEZ})` : `tout le monde a répondu (${oui} oui, ${non} non)`;
    if (!(anniv.length && c.ton === "veille")) { resume([`Séance du ${jour} : ${pourquoi}. Pas de relance.`]); return; }
    texte = composerAnniv({ jour, anniv });   // pas de relance, mais on n'oublie pas l'anniversaire
  } else {
    texte = composer({ ton: c.ton, jour, r, oui, non, sans, anniv });
    // e-mails personnels d'abord : un souci Telegram ne doit pas les bloquer
    let lm = [];
    if (!c.test) { try { lm = await rappelsMail({ ton: c.ton, jour, r, oui, non, sansJ }); } catch (e) { console.error("::error::E-mails : " + e.message); lm = ["E-mails : erreur " + e.message]; } }
    if (lm.length) resume(lm);
    lm = [];
    if (!c.test) { try { lm = await rappelsPush({ ton: c.ton, jour, r, oui, non, sansJ }); } catch (e) { console.error("::error::Notifications : " + e.message); lm = ["Notifications : erreur " + e.message]; } }
    if (lm.length) resume(lm);
  }
  const ok = await envoyer(texte);
  resume([ok ? "### Relance envoyée sur Telegram" : "### Relance (non envoyée : secret TELEGRAM_TOKEN absent)", "", "```", texte, "```"]);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  main().catch(e => { console.error("::error::" + e.message); process.exit(1); });
}
