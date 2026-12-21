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
