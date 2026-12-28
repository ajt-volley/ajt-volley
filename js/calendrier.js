// Règles du calendrier (jours fériés, ponts, vacances, séances, anniversaires) — SOURCE UNIQUE.
// Utilisé par la page (app.js) et par les rappels (scripts/relance.mjs). Aucun accès à la page ni au réseau.
// Les jours sont des textes « AAAA-MM-JJ », calculés en UTC : le résultat ne dépend pas du fuseau de l'appareil.
const pad = n => String(n).padStart(2, "0");
const parse = s => { const p = String(s).split("-").map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2])); };
const iso = d => d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());

export const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
export const MOISL = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export const addD = (s, n) => { const d = parse(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export const dow = s => parse(s).getUTCDay();
export const jourMois = s => parse(s).getUTCDate();
export const dateLongue = s => `${JOURS[dow(s)]} ${jourMois(s)} ${MOISL[parse(s).getUTCMonth()]}`;
/** 17.5 → « 17h30 » */
export const hhs = h => { const H = Math.floor(h); return H + "h" + pad(Math.round((h - H) * 60)); };

function paques(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return `${y}-${pad(Math.floor(n / 31))}-${pad(n % 31 + 1)}`;
}
const parAnnee = {};
function feries(y) {
  if (parAnnee[y]) return parAnnee[y];
  const p = paques(y);
  return parAnnee[y] = {
    [y + "-01-01"]: "Jour de l'an", [addD(p, 1)]: "Lundi de Pâques", [y + "-05-01"]: "Fête du Travail", [y + "-05-08"]: "Victoire 1945",
    [addD(p, 39)]: "Ascension", [addD(p, 50)]: "Lundi de Pentecôte", [y + "-07-14"]: "Fête nationale", [y + "-08-15"]: "Assomption",
    [y + "-11-01"]: "Toussaint", [y + "-11-11"]: "Armistice", [y + "-12-25"]: "Noël"
  };
}
export const ferie = s => feries(+s.slice(0, 4))[s] || null;

/** Créneaux habituels valides de config.js : { jour de semaine: [début, fin] } en heures décimales. */
export function lireCreneaux(cfg) {
  const out = {};
  Object.entries(cfg.creneaux || { 1: [17.5, 19.5], 4: [17.5, 19.5] })
    .forEach(([k, v]) => { if (Array.isArray(v) && v[1] > v[0]) out[+k] = [+v[0], +v[1]]; });
  return out;
}

/** Calendrier d'un club. Les vacances peuvent changer ensuite (`cal.vacances = …`, liste enregistrée par l'admin). */
export function creerCalendrier(cfg = {}) {
  const creneaux = lireCreneaux(cfg), ponts = cfg.ponts !== false;
  const pont = s => {
    if (!ponts) return null;
    if (dow(s) === 1 && ferie(addD(s, 1))) return "Pont (" + ferie(addD(s, 1)) + " le mardi)";
    if (dow(s) === 5 && ferie(addD(s, -1))) return "Pont (" + ferie(addD(s, -1)) + " le jeudi)";
    return null;
  };
  const cal = {
    creneaux,
    vacances: Array.isArray(cfg.vacances) ? cfg.vacances.slice() : [],

    /** État prévu un jour donné, sans modification de l'administrateur. kind : none | fer | pont | vac | ok */
    prevu(s) {
      const r = creneaux[dow(s)] || null;
      if (!r) return { on: false, r: null, kind: "none", why: "Pas de séance habituelle le " + JOURS[dow(s)] };
      const f = ferie(s); if (f) return { on: false, r, kind: "fer", why: "Férié · " + f };
      const p = pont(s); if (p) return { on: false, r, kind: "pont", why: p };
      const v = cal.vacances.find(x => x.debut <= s && s < x.fin); if (v) return { on: false, r, kind: "vac", why: "Vacances · " + v.nom, v };
      return { on: true, r, kind: "ok", why: "" };
    },

    /** Horaires [début, fin] de la séance du jour, ou null. mod = modification de l'administrateur (table seances). */
    seance(s, mod) {
      if (!mod) { const c = cal.prevu(s); return c.on ? c.r : null; }
      if (mod.annulee) return null;
      return mod.debut != null && mod.fin != null ? [+mod.debut, +mod.fin] : creneaux[dow(s)] || null;
    }
  };
  return cal;
}

/** Prénoms fêtés à la séance s : la séance la plus proche de l'anniversaire, 3 jours max (égalité → la plus tôt). */
export function annivDe(s, liste, estSeance) {
  const y = +s.slice(0, 4), out = [];
  for (const a of liste) for (const yy of [y - 1, y, y + 1]) {
    const b = iso(parse(`${yy}-${a.anniv}`)), dist = Math.round((parse(s) - parse(b)) / 864e5);
    if (Math.abs(dist) > 3) continue;
    let mieux = false;
    for (let k = -3; k <= 3 && !mieux; k++) {
      const t = addD(b, k);
      mieux = t !== s && estSeance(t) && (Math.abs(k) < Math.abs(dist) || (Math.abs(k) === Math.abs(dist) && t < s));
    }
    if (!mieux) out.push(String(a.nom));
  }
  return out;
}

// ---------- Vérification avec les sources officielles (bouton de l'administrateur) ----------
const sansAccent = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/’/g, "'").toLowerCase().trim();
const OFFICIELLES = [["toussaint", "Toussaint"], ["noel", "Noël"], ["hiver", "Hiver"], ["printemps", "Printemps"], ["ascension", "Pont de l'Ascension"], ["ete", "Été"]];
/** Vacances désignées par un nom entier (« Noël 2026 », « Vacances de Noël ») ; null pour « Tournoi de Noël ». */
const typeNom = nom => (sansAccent(nom).match(/^(?:vacances (?:de la |de l'|de |d')?|pont de l')?(toussaint|noel|hiver|printemps|ascension|ete)(?: \d{4})?(?: \(.*\))?$/) || [])[1] || null;
const jours = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const jourParis = ts => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(new Date(ts));
export const A_VERIFIER = " (reprise à vérifier)";

/** Réponse de data.education.gouv.fr → [{ nom, type, debut, fin, sur }]. sur = false : date de reprise pas encore publiée. */
export function lireOfficiel(lignes) {
  const per = {};
  for (const r of lignes || []) {
    const d = sansAccent(r.description), t = OFFICIELLES.find(([k]) => new RegExp(`\\b${k}\\b`).test(d));
    if (!t || !r.start_date) continue;
    const debut = jourParis(r.start_date);
    let fin = r.end_date ? jourParis(r.end_date) : debut, sur = true;
    if (fin <= debut) {
      if (t[0] === "ete") { fin = debut.slice(0, 4) + "-09-01"; sur = false; }
      else { fin = debut; do fin = addD(fin, 1); while (dow(fin) !== 1); }
    }
    const k = t[0] + debut.slice(0, 4), c = per[k];
    if (!c || (sur && !c.sur) || (sur === c.sur && fin > c.fin)) per[k] = { nom: `${t[1]} ${debut.slice(0, 4)}${sur ? "" : A_VERIFIER}`, type: t[0], debut, fin, sur };
  }
  return Object.values(per).sort((a, b) => a.debut.localeCompare(b.debut));
}
export const conforme = (r, o) => r.debut === o.debut && (r.fin === o.fin || !o.sur);
/** Mêmes vacances ? Même nom à 45 jours près, ou au moins la moitié de la plus longue en commun (un tournoi pendant Noël n'est pas Noël). */
function memes(r, o) {
  if (typeNom(r.nom) === o.type && Math.abs(jours(r.debut, o.debut)) <= 45) return true;
  const commun = jours(r.debut > o.debut ? r.debut : o.debut, r.fin < o.fin ? r.fin : o.fin);
  return commun * 2 >= Math.max(jours(r.debut, r.fin), jours(o.debut, o.fin));
}

/**
 * Compare les périodes en place aux officielles. Ne retire et ne modifie JAMAIS une période : ajoute seulement celles qui manquent.
 * officiel : true = officielle, false = ajoutée à la main, null = origine inconnue (enregistrée avant ce suivi).
 * etat : ok | diff (dates officielles dans `o`) | nouv | manu (`o` si l'officiel diffère) | absent | "" (hors des dates publiées).
 */
export function comparerVacances(liste, off, auj, depuis) {
  const out = liste.map(r => ({ nom: r.nom, debut: r.debut, fin: r.fin, officiel: r.officiel ?? null, etat: "", o: null })), pris = new Set();
  const note = (r, o) => (conforme(r, o) ? 1000 : 0) + (r.officiel ? 100 : r.officiel === null ? 50 : 0) - Math.abs(jours(r.debut, o.debut));
  for (const o of off) {
    const r = out.filter(x => !pris.has(x) && x.etat !== "nouv" && x.debut && x.fin && memes(x, o)).sort((a, b) => note(b, o) - note(a, o))[0];
    if (!r) { if (o.fin > auj) out.push({ nom: o.nom, debut: o.debut, fin: o.fin, officiel: true, etat: "nouv", o: null }); continue; }
    pris.add(r);
    const ok = conforme(r, o);
    if (r.officiel === false) { r.etat = "manu"; r.o = ok ? null : o; }
    else if (ok) { r.etat = "ok"; r.officiel = true; }
    else { r.etat = "diff"; r.o = o; }
  }
  const dernier = off.length ? off[off.length - 1].fin : "";
  for (const r of out) if (!r.etat) {
    if (r.officiel === false) r.etat = "manu";
    else if (r.fin > depuis && r.debut < dernier) { r.etat = r.officiel ? "absent" : "manu"; r.officiel = !!r.officiel; }
  }
  return out.sort((a, b) => a.debut.localeCompare(b.debut));
}

/** Fériés calculés comparés à la liste du service public { "AAAA-MM-JJ": nom }, de `du` à `au` exclu → { n, ecarts }. */
export function comparerFeries(table, du, au) {
  if (!Object.keys(table || {}).some(s => s >= au)) throw new Error("années non publiées");
  const ecarts = []; let n = 0;
  for (let s = du; s < au; s = addD(s, 1)) { if (ferie(s)) n++; if (!ferie(s) !== !table[s]) ecarts.push(s); }
  return { n, ecarts };
}
