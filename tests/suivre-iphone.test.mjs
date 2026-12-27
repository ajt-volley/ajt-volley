import test from "node:test";
import assert from "node:assert/strict";
import { decider, ESSAIS, TEXTES } from "../scripts/suivre-iphone.mjs";

const run = (conclusion, run_attempt = 1, status = "completed") => ({ status, conclusion, run_attempt });
// réponses réelles de GitHub : essai jamais démarré (27/12/2026), puis essai démarré et raté
const sansMachine = [{ conclusion: "cancelled", runner_id: 0, runner_name: "", steps: [] }];
const demarre = [{ conclusion: "failure", runner_id: 1000000575, steps: [{ name: "Run npm run test:iphone", conclusion: "failure" }] }];

test("essai iPhone : relancé seulement si aucune machine n'a démarré", () => {
  assert.equal(decider(run("failure"), sansMachine, false), "relancer");
  assert.equal(decider(run("failure"), demarre, false), "echec");
  assert.equal(decider(run("failure"), [], false), "echec");
});
test("essai iPhone : jamais de relance qui annulerait un essai plus récent ou voulu", () => {
  assert.equal(decider(run("failure"), sansMachine, true), "remplace");
  assert.equal(decider(run("cancelled"), sansMachine, false), "annule");
  assert.equal(decider(run("success"), demarre, false), "reussi");
  assert.equal(decider(run(null, 2, "queued"), sansMachine, false), "attendre");
});
test("essai iPhone : nombre de passages limité", () => {
  assert.equal(decider(run("failure", ESSAIS - 1), sansMachine, false), "relancer");
  assert.equal(decider(run("failure", ESSAIS), sansMachine, false), "abandon");
  for (const q of ["remplace", "annule", "echec", "reussi", "abandon"]) assert.ok(TEXTES[q]);
});
