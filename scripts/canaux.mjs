// Canaux d'envoi : Telegram (organisateur), e-mail (Gmail SMTP), notifications (web push).
// Les journaux GitHub d'un dépôt public sont lisibles par tous : ni prénom, ni e-mail, ni secret n'y est écrit.
import { SITE } from "./messages.mjs";
import { sqlJson, sql, lit } from "./base.mjs";
import { resume } from "./journal.mjs";

// Une seule ligne, sans « :: » : un texte venu d'ailleurs ne peut pas se faire passer pour une commande GitHub Actions.
export const sansAdresse = t => String(t || "").replace(/[^\s<>@]+@[^\s<>@]+/g, "***").replace(/https?:\/\/\S+/g, "***").replace(/[\s\x00-\x1f\x7f]+/g, " ").replace(/::|##\[/g, " ").slice(0, 160);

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

export async function telegram(texte, { bouton = true } = {}) {
  if (!process.env.TELEGRAM_TOKEN) { console.log("Secret TELEGRAM_TOKEN absent : message non envoyé (voir le résumé)."); return false; }
  const id = await chatId(), wa = "https://wa.me/?text=" + encodeURIComponent(texte);
  const body = { chat_id: id, text: texte, disable_web_page_preview: true };
  if (bouton && wa.length < 4000) body.reply_markup = { inline_keyboard: [[{ text: "📲 Envoyer au groupe WhatsApp", url: wa }]] };
  for (let i = 1; i <= 3; i++) {
    const r = await TG("sendMessage", body);
    if (r.ok) { console.log("Envoyé sur Telegram."); return true; }
    if (r.error_code && r.error_code < 500 && r.error_code !== 429) throw new Error(`Telegram refuse : ${r.error_code} ${r.description}`);
    console.log(`Telegram essai ${i} : ${r.error_code || ""} ${r.description}`);
    await new Promise(ok => setTimeout(ok, 10000 * i));
  }
  throw new Error("Telegram n'a pas accepté le message (voir les lignes ci-dessus).");
}

// ---------- e-mail ----------
// Identifiants tolérants : espaces, retours à la ligne et guillemets copiés par erreur sont retirés.
export const smtpUser = () => String(process.env.SMTP_USER || "").trim().replace(/^["'<]+|["'>]+$/g, "").toLowerCase();
const smtpPass = () => String(process.env.SMTP_PASS || "").replace(/[\s"'\u200b-\u200d\ufeff-]+/g, "");
// Diagnostic sans secret pour le résumé du run
export function diagSmtp() {
  const u = smtpUser(), p = smtpPass(), [n = "", dom = ""] = u.split("@");
  const masque = n ? n[0] + "****@" + dom : "(vide)";
  return [`Adresse d'envoi (SMTP_USER) : ${masque}` + (/^[^@\s]+@[^@\s]+\.[a-z]+$/.test(u) ? "" : " ⚠️ format invalide"),
    `Mot de passe (SMTP_PASS) : ${p.length} caractères` + (p.length === 16 ? " ✅" : " ⚠️ attendu 16") + (/^[a-z]{16}$/.test(p) ? ", minuscules ✅" : /^[a-zA-Z]+$/.test(p) ? ", contient des majuscules ⚠️" : ", contient autre chose que des lettres ⚠️")];
}
export const aideSmtp = e => /535|BadCredentials|Username and Password/i.test(String(e && e.message))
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

export const fermerMail = () => { if (smtp) smtp.close(); smtp = null; };

export async function envoyerMail(a, m, club) {
  const t = await mailer(), de = smtpUser();
  await t.sendMail({ from: { name: club || "Volley AJT", address: de }, to: { name: "", address: a }, subject: m.sujet, text: m.texte, html: m.html,
    headers: { "List-Unsubscribe": `<${m.stop}>, <mailto:${de}?subject=stop>` } });
}

// ---------- notifications ----------
// Abonnement expiré (404/410) = supprimé. Renvoie les jetons en échec pour permettre un nouvel essai.
export async function pousser(liste, charge, ttl) {
  if (!liste.length) return { ok: 0, ko: [], echecs: [], morts: 0 };
  const cles = sqlJson("select json_build_object('pub', pub, 'priv', priv) from push_vapid where id = 1");
  if (!cles) return { ok: 0, ko: ["clés VAPID pas encore créées (workflow « Mise à jour Supabase »)"], echecs: liste.map(a => a.jeton), morts: 0 };
  const wp = (await import("web-push")).default;
  const opts = { vapidDetails: { subject: SITE, publicKey: cles.pub, privateKey: cles.priv }, TTL: Math.max(600, Math.min(ttl, 4 * 86400)), urgency: "high", timeout: 10000 };   // un serveur muet ne bloque pas les suivants
  let ok = 0, morts = 0; const ko = [], echecs = [];
  for (const a of liste) {
    try {
      await wp.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, JSON.stringify(charge(a)), { ...opts, topic: "s" + String(a.jeton).replace(/-/g, "").slice(0, 20) });
      ok++;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) {   // téléphone désabonné ou appli désinstallée
        morts++;
        try { sql(`delete from push_abos where endpoint = ${lit(a.endpoint)}`); } catch (x) { /* réessayé au prochain rappel */ }
      } else { echecs.push(a.jeton); ko.push(`${e.statusCode || ""} ${sansAdresse(e.body || e.message)}`.trim()); }
    }
  }
  return { ok, ko, echecs, morts };
}
