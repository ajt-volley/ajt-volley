// Quand rappeler ? Les tâches planifiées de GitHub partent souvent en retard (jusqu'à plusieurs heures) :
// on ne se fie donc pas à l'heure prévue. Le workflow passe tous les quarts d'heure, regarde l'heure RÉELLE de Paris
// et envoie ce qui est dû dans sa plage ; le journal (table envois) garantit un seul envoi. Trop tard = rien.
import fs from "node:fs";

/** decalage : jours entre aujourd'hui et la séance visée (null = prochaine séance). de / a : plage en heures décimales. */
export const CRENEAUX = [
  { ton: "midi", decalage: 0, de: 12.25, a: 15 },        // jour J à la pause déjeuner
  { ton: "dernier", decalage: 0, de: 16.25, a: 17 },     // dernier appel
  { ton: "veille", decalage: 1, de: 18.5, a: 21.5 },     // la veille au soir
  { ton: "apres", decalage: null, de: 20.5, a: 22.25 }   // le soir d'une séance, pour la suivante
];

/** Jour et heure (décimale) à Paris. */
export function paris(date) {
  const f = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const o = Object.fromEntries(f.formatToParts(date).map(p => [p.type, p.value]));
  return { jour: `${o.year}-${o.month}-${o.day}`, h: +o.hour + +o.minute / 60 };
}
export const dus = p => CRENEAUX.filter(c => p.h >= c.de && p.h < c.a);

// En ligne de commande : dit au workflow s'il y a quelque chose à faire (sinon il s'arrête en quelques secondes).
if (process.argv[1] && process.argv[1].endsWith("creneaux.mjs")) {
  const p = paris(new Date()), L = dus(p).map(c => c.ton);
  console.log(`Paris ${p.jour} ${p.h.toFixed(2)} h : ${L.join(", ") || "aucun rappel à cette heure"}`);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `du=${L.length ? "oui" : "non"}\n`);
}
