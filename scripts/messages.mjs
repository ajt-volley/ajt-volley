// Rédaction des messages (Telegram/WhatsApp, e-mail, notification). Aucun envoi, aucun accès à la base.
import fs from "node:fs";
import { JOURS, dow, jourMois, dateLongue, hhs } from "../js/calendrier.js";

export const SITE = process.env.SITE_URL || "https://ajt-volley.github.io/ajt-volley/";
/** Adresse pour le groupe : avec le code du club, elle ouvre aussi le site aux nouveaux. */
export const lienClub = code => SITE + (code ? "#club=" + code : "");
const MAX_NOMS = 25;

// Textes : scripts/textes-relances.json (ton amical, plusieurs tournures pour ne pas lasser).
export let T;
try { T = JSON.parse(fs.readFileSync(new URL("textes-relances.json", import.meta.url), "utf8")); }
catch (e) { throw new Error("scripts/textes-relances.json illisible (guillemet ou virgule manquant ?) : " + e.message); }
const remplir = (t, v) => String(t).replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
const tirer = (L, d) => Array.isArray(L) ? L[jourMois(d) % L.length] : L;
const plage = r => `${hhs(r[0])}–${hhs(r[1])}`;

export function composer({ ton, jour, r, oui, non, sans, anniv = [], lien = SITE }) {
  const v = { date: dateLongue(jour), heures: plage(r), oui, non, attente: sans.length };
  const noms = sans.slice(0, MAX_NOMS).join(", ") + (sans.length > MAX_NOMS ? ` +${sans.length - MAX_NOMS}` : "");
  const L = [remplir(T.titres[ton] || T.titres.veille, v), remplir(T.compteur, v)];
  if (sans.length) L.push(`${remplir(tirer(T.phrases[ton] || T.phrases.veille, jour), v)} : ${noms}`);
  if (anniv.length) L.push(remplir(tirer(T.anniversaire, jour), { ...v, noms: anniv.join(", ") }));
  L.push("👉 " + lien);
  return L.join("\n");
}

export function composerAnniv({ jour, anniv, lien = SITE }) {
  return remplir(tirer(T.anniversaireSeul, jour), { date: dateLongue(jour), noms: anniv.join(", ") }) + "\n👉 " + lien;
}

const echap = t => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function composerMail({ ton, jour, r, oui, non, prenom, jeton }) {
  const M = T.mail, v = { date: dateLongue(jour), heures: plage(r), oui, non, prenom };
  const stop = `${SITE}?stop=${jeton}`;
  // Boutons de réponse directe : lien personnel (jeton secret + séance), la page enregistre puis permet de changer d'avis.
  const rep = x => `${SITE}?rep=${jeton}&j=${jour}&r=${x}`;
  const sujet = remplir(M.sujet[ton] || M.sujet.veille, v);
  const corps = [remplir(M.bonjour, v), remplir(tirer(M.phrases[ton] || M.phrases.veille, jour), v), remplir(M.compteur, v)];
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

export function composerPush({ ton, jour, r, oui, non, prenom, jeton }) {
  const P = T.push, v = { prenom, jour: JOURS[dow(jour)], date: dateLongue(jour), heures: plage(r), oui, non };
  return { titre: remplir(P.titre[ton] || P.titre.veille, v), corps: remplir(P.corps, v), jour, k: jeton,
    oui: P.oui, non: P.non, fy: remplir(P.fait.y, v), fn: remplir(P.fait.n, v) };
}
