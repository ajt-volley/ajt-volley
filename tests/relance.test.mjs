import test from "node:test";
import assert from "node:assert/strict";
import { creerCalendrier } from "../js/calendrier.js";
import { paris, dus } from "../scripts/creneaux.mjs";
import { viser, compter, lireConfig } from "../scripts/relance.mjs";
import { composer, composerAnniv, composerMail, composerPush, lienClub } from "../scripts/messages.mjs";
import { sansAdresse } from "../scripts/canaux.mjs";
import { lire } from "../scripts/base.mjs";
import { chiffrer, dechiffrer } from "../scripts/sauvegarde.mjs";
import { CRENEAUX } from "../scripts/creneaux.mjs";

const cal = creerCalendrier({}), c = ton => CRENEAUX.find(x => x.ton === ton), tons = d => dus(paris(new Date(d))).map(x => x.ton);

test("heure de Paris, hiver et été", () => {
  assert.deepEqual(tons("2027-01-07T11:20:00Z"), ["midi"]);
  assert.deepEqual(tons("2027-06-07T10:20:00Z"), ["midi"]);
  assert.deepEqual(tons("2027-01-07T10:20:00Z"), []);
});
test("tâche très en retard : rien n'est envoyé hors plage (nuit, après la séance)", () => {
  assert.deepEqual(tons("2027-01-07T20:13:00Z"), ["veille", "apres"]);   // 21h13 : plus de rappel « midi »
  assert.deepEqual(tons("2027-01-07T22:06:00Z"), []);
});
test("séance visée", () => {
  const p = (jour, h) => ({ jour, h });
  assert.deepEqual(viser(c("midi"), p("2027-01-07", 12.5), cal, {}), { jour: "2027-01-07", r: [17.5, 19.5] });
  assert.ok(viser(c("midi"), p("2027-01-07", 12.5), cal, { "2027-01-07": { annulee: true } }).rien);
  assert.ok(viser(c("dernier"), p("2027-01-07", 16.5), cal, { "2027-01-07": { annulee: false, debut: 16.5, fin: 18 } }).rien);
  assert.equal(viser(c("veille"), p("2027-01-06", 19), cal, {}).jour, "2027-01-07");
  assert.equal(viser(c("apres"), p("2027-01-07", 21), cal, {}).jour, "2027-01-11");
  assert.ok(viser(c("apres"), p("2027-01-06", 21), cal, {}).rien);
});
test("qui relancer", () => {
  const J = (cle, cree) => ({ cle, nom: cle.toUpperCase(), cree });
  const n = compter({ jour: "2027-01-07", joueurs: [J("ana", "2026-01-01"), J("bob", "2026-01-01"), J("cam", "2027-01-02"), J("dan", "2026-01-01"), J("eve", "2026-01-01")],
    reponses: [{ cle: "ana", statut: "y" }], recents: [{ cle: "dan" }, { cle: "eve" }], absences: [{ cle: "eve", jour: 4 }] });
  assert.deepEqual(n.sans.map(x => x.cle), ["cam", "dan"]);   // bob inactif depuis 60 j, eve jamais le jeudi
  assert.deepEqual([n.oui, n.non], [1, 1]);
});
test("messages : aucune variable oubliée, prénom échappé", () => {
  const x = { jour: "2027-01-07", r: [17.5, 19.5], oui: 3, non: 1 };
  for (const { ton } of CRENEAUX) assert.doesNotMatch(composer({ ...x, ton, sans: ["Ana"], anniv: ["Bob"] }), /[{}]|undefined/);
  for (const ton of ["apres", "veille"]) {
    const m = composerMail({ ...x, ton, prenom: "<b>Ana", jeton: "J" });
    assert.doesNotMatch(m.sujet + m.texte, /[{}]|undefined/);
    assert.ok(!m.html.includes("<b>Ana") && m.html.includes("?rep=J&amp;j=2027-01-07&amp;r=y"));
  }
  for (const ton of ["apres", "veille", "midi"]) assert.doesNotMatch(JSON.stringify(Object.values(composerPush({ ...x, ton, prenom: "Ana", jeton: "J" }))), /[{}]|undefined/);
});
test("journaux publics : ni e-mail ni adresse", () => {
  assert.equal(sansAdresse("550 <ana.b@exemple.fr> refusé https://push.x/abc"), "550 <***> refusé ***");
});
test("lecture de la base : nouvel essai après une panne passagère, erreur si elle dure", () => {
  let n = 0;
  assert.equal(lire("q", 1, () => { if (++n < 3) throw new Error("coupure"); return "ok"; }), "ok"); assert.equal(n, 3);
  assert.throws(() => lire("q", 1, () => { n++; throw new Error("coupure"); }), /coupure/); assert.equal(n, 6);
});
test("messages pour le groupe : avec le lien du club ; e-mails personnels : jamais", () => {
  const x = { ton: "veille", jour: "2027-01-07", r: [17.5, 19.5], oui: 3, non: 1 }, lien = lienClub("abc");
  assert.ok(composer({ ...x, sans: ["Ana"], lien }).endsWith("/#club=abc")); assert.ok(composerAnniv({ jour: x.jour, anniv: ["Bob"], lien }).endsWith("/#club=abc"));
  assert.ok(!JSON.stringify(composerMail({ ...x, prenom: "Ana", jeton: "J" })).includes("club="));
});
test("sauvegarde chiffrée : relisible avec la clé, illisible sans", () => {
  const b = chiffrer('{"nom":"Zoé"}', "une phrase secrète assez longue");
  assert.equal(dechiffrer(b, "une phrase secrète assez longue"), '{"nom":"Zoé"}');
  assert.ok(!b.includes("Zoé"));
  assert.throws(() => dechiffrer(b, "mauvaise clé"), /SAUVEGARDE_CLE/);
});
test("config.js est lisible", () => { const k = lireConfig(); assert.ok(k.supabaseUrl && k.club && k.creneaux); });
