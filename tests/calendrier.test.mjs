import test from "node:test";
import assert from "node:assert/strict";
import { creerCalendrier, annivDe, addD, ferie, hhs, dateLongue } from "../js/calendrier.js";

const cal = creerCalendrier({ vacances: [{ nom: "Noël 2026", debut: "2026-12-19", fin: "2027-01-04" }] });

test("jours fériés, fixes et mobiles", () => {
  assert.equal(ferie("2027-03-29"), "Lundi de Pâques");
  assert.equal(ferie("2027-05-06"), "Ascension");
  assert.equal(ferie("2028-06-05"), "Lundi de Pentecôte");
  assert.equal(ferie("2027-03-30"), null);
});
test("séance normale, vacances (reprise comprise), férié, pont", () => {
  assert.deepEqual(cal.seance("2026-12-17"), [17.5, 19.5]);
  assert.equal(cal.prevu("2026-12-21").kind, "vac");
  assert.equal(cal.prevu("2027-01-04").kind, "ok");      // jour de la reprise
  assert.equal(cal.prevu("2027-05-06").kind, "fer");
  assert.equal(cal.prevu("2028-07-13").kind, "ok");
  assert.equal(cal.prevu("2026-07-13").kind, "pont");    // lundi avant le mardi 14 juillet
  assert.equal(creerCalendrier({ ponts: false }).prevu("2026-07-13").kind, "ok");
  assert.equal(cal.prevu("2027-01-05").kind, "none");
});
test("les modifications de l'administrateur l'emportent", () => {
  assert.equal(cal.seance("2027-01-07", { annulee: true }), null);
  assert.deepEqual(cal.seance("2026-12-21", { annulee: false, debut: null, fin: null }), [17.5, 19.5]);
  assert.deepEqual(cal.seance("2027-01-06", { annulee: false, debut: "18.00", fin: "20.00" }), [18, 20]);
  assert.equal(cal.seance("2027-01-06", { annulee: false, debut: null, fin: null }), null);
});
test("les vacances enregistrées dans la base remplacent celles de config.js", () => {
  const c = creerCalendrier({ vacances: [{ nom: "x", debut: "2027-01-01", fin: "2027-02-01" }] });
  c.vacances = [];
  assert.equal(c.prevu("2027-01-07").on, true);
});
test("anniversaire fêté à la séance la plus proche, 3 jours max, une seule fois", () => {
  const on = s => cal.prevu(s).on, L = [{ nom: "Zoé", anniv: "01-09" }];   // samedi 9 janvier 2027
  assert.deepEqual(annivDe("2027-01-07", L, on), ["Zoé"]);                 // jeudi (2 j) = lundi 11 (2 j) → la plus tôt
  assert.deepEqual(annivDe("2027-01-11", L, on), []);
  assert.deepEqual(annivDe("2027-01-04", [{ nom: "Léo", anniv: "01-01" }], on), ["Léo"]);   // passage d'année
});
test("dates et heures en français", () => {
  assert.equal(addD("2026-12-31", 1), "2027-01-01");
  assert.equal(addD("2027-03-27", 2), "2027-03-29");     // changement d'heure
  assert.equal(hhs(17.5), "17h30");
  assert.equal(dateLongue("2027-01-04"), "lundi 4 janvier");
});

// ---------- vérification avec les sources officielles ----------
const { lireOfficiel, comparerVacances, comparerFeries } = await import("../js/calendrier.js");
const LIGNES = [   // format de data.education.gouv.fr : heures UTC, une ligne par académie, élèves et enseignants
  { description: "Vacances de Noël", start_date: "2027-12-17T23:00:00+00:00", end_date: "2028-01-02T23:00:00+00:00" },
  { description: "Vacances de Noël", start_date: "2027-12-17T23:00:00+00:00", end_date: "2028-01-02T23:00:00+00:00" },
  { description: "Vacances d'Hiver", start_date: "2028-02-18T23:00:00+00:00", end_date: "2028-03-05T23:00:00+00:00" },
  { description: "Pont de l'Ascension", start_date: "2028-05-24T22:00:00+00:00", end_date: "2028-05-28T22:00:00+00:00" },
  { description: "Début des Vacances d'Été", start_date: "2028-07-04T22:00:00+00:00", end_date: "2028-07-04T22:00:00+00:00" }
];
const OFF = lireOfficiel(LIGNES), comparer = l => comparerVacances(l, OFF, "2027-12-01", "2027-05-15");
const noel = { nom: "Noël 2027", debut: "2027-12-18", fin: "2028-01-03" }, trouve = (l, nom) => l.find(r => r.nom === nom);

test("dates officielles lues à l'heure de Paris, sans doublon, reprise d'été inconnue signalée", () => {
  assert.deepEqual(OFF.map(o => [o.nom, o.debut, o.fin, o.sur]), [["Noël 2027", "2027-12-18", "2028-01-03", true], ["Hiver 2028", "2028-02-19", "2028-03-06", true],
    ["Pont de l'Ascension 2028", "2028-05-25", "2028-05-29", true], ["Été 2028 (reprise à vérifier)", "2028-07-05", "2028-09-01", false]]);
});
test("vérification : aucune période en place n'est retirée ni modifiée", () => {
  const avant = [{ nom: "Vieille", debut: "2026-02-01", fin: "2026-02-10", officiel: null }, { nom: "Tournoi", debut: "2027-12-18", fin: "2027-12-21", officiel: false },
    { ...noel, fin: "2028-01-10", officiel: true }, { nom: "Hiver 2028", debut: "2028-02-21", fin: "2028-03-06", officiel: false }, { nom: "Gymnase fermé", debut: "2028-03-20", fin: "2028-03-27", officiel: null },
    { nom: "Fantôme", debut: "2028-04-01", fin: "2028-04-03", officiel: true }, { nom: "Plus tard", debut: "2029-01-01", fin: "2029-01-08", officiel: true }];
  const copie = structuredClone(avant), l = comparer(avant);
  assert.deepEqual(avant, copie);
  for (const r of avant) assert.ok(l.some(x => x.nom === r.nom && x.debut === r.debut && x.fin === r.fin), r.nom);
  const e = n => { const { etat, officiel, o } = trouve(l, n); return [etat, officiel, o && o.debut]; };
  assert.deepEqual(e("Vieille"), ["", null, null]); assert.deepEqual(e("Tournoi"), ["manu", false, null]);   // un tournoi pendant Noël n'est pas Noël
  assert.deepEqual(e("Noël 2027"), ["diff", true, "2027-12-18"]); assert.deepEqual(e("Hiver 2028"), ["manu", false, "2028-02-19"]);
  assert.deepEqual(e("Gymnase fermé"), ["manu", false, null]); assert.deepEqual(e("Fantôme"), ["absent", true, null]); assert.deepEqual(e("Plus tard"), ["", true, null]);
  assert.deepEqual(l.filter(r => r.etat === "nouv").map(r => r.nom), ["Pont de l'Ascension 2028", "Été 2028 (reprise à vérifier)"]);   // pas d'Hiver en double
});
test("vérification : origine inconnue, identique à l'officiel → officielle ; relancée, rien ne bouge", () => {
  const l = comparer([noel]); assert.deepEqual([l[0].etat, l[0].officiel], ["ok", true]);
  const l2 = comparer(l); assert.equal(l2.length, l.length); assert.ok(l2.every(r => r.etat === "ok"));
  assert.equal(comparer([{ nom: "Tournoi de Noël", debut: "2027-12-20", fin: "2027-12-22", officiel: null }]).filter(r => r.etat === "nouv").length, 4);
  assert.equal(comparerVacances([], OFF, "2028-02-01", "2027-07-15").some(r => r.nom === "Noël 2027"), false);   // vacances passées : pas proposées
});
test("les vacances de config.js sont reconnues", async () => {
  globalThis.window = {}; await import("../config.js"); const v = globalThis.window.VOLLEY_CONFIG.vacances; delete globalThis.window;
  const l = comparer(v); assert.equal(l.length, v.length + 1);   // seul l'été 2028 manque
  assert.equal(l.filter(r => r.etat === "ok").length, 3);
});
test("jours fériés comparés au service public", () => {
  const t = { "2027-01-01": "1er janvier", "2027-03-29": "Lundi de Pâques", "2027-05-01": "1er mai", "2027-05-06": "Ascension", "2027-05-08": "8 mai", "2027-05-17": "Lundi de Pentecôte", "2027-07-14": "14 juillet",
    "2027-08-15": "Assomption", "2027-11-01": "Toussaint", "2027-11-11": "11 novembre", "2027-12-25": "Jour de Noël", "2028-01-01": "1er janvier" };
  assert.deepEqual(comparerFeries(t, "2027-01-01", "2028-01-01"), { n: 11, ecarts: [] });
  delete t["2027-05-17"]; assert.deepEqual(comparerFeries(t, "2027-01-01", "2028-01-01").ecarts, ["2027-05-17"]);
  assert.throws(() => comparerFeries({}, "2027-01-01", "2028-01-01"));
});
