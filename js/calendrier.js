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
