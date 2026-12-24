// Appli Android : Calendrier.java doit donner exactement les mêmes séances que js/calendrier.js.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync, execFileSync } from "node:child_process";
import { creerCalendrier, addD } from "../js/calendrier.js";
import { apercus } from "../android/apercus.mjs";

const java = spawnSync("javac", ["-version"]).status === 0;
if (!java && process.env.CI) throw new Error("javac absent");
const ESSAI = `package fr.ajtvolley.app;
import java.time.LocalDate; import java.util.*;
class Essai { public static void main(String[] a) {
  Map<Integer, double[]> c = new HashMap<>(); for (int j = 0; j < 7; j++) if (a[0].contains("" + j)) c.put(j, new double[] { 17.5, 19.5 });
  List<String[]> v = new ArrayList<>(); for (int i = 2; i < a.length; i++) v.add(a[i].split("/"));
  Calendrier k = new Calendrier(c, a[1].equals("true"), v);
  Calendrier.Modif[] m = { null, new Calendrier.Modif(true, null, null), new Calendrier.Modif(false, 18.0, 20.25), new Calendrier.Modif(false, null, null) };
  for (LocalDate d = LocalDate.of(2026, 1, 1); d.getYear() < 2031; d = d.plusDays(1)) for (Calendrier.Modif x : m) {
    double[] r = k.seance(d, x); System.out.println(d + " " + (r == null ? "-" : r[0] + "/" + r[1])); } } }`;

test("Calendrier.java = js/calendrier.js, jour par jour de 2026 à 2030", { skip: !java && "Java absent" }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "volley-")), f = path.join(tmp, "Essai.java"), n = x => Number.isInteger(x) ? x + ".0" : String(x);
  try {
    fs.writeFileSync(f, ESSAI);
    execFileSync("javac", ["-d", tmp, f, path.resolve(import.meta.dirname, "../android/app/src/main/java/fr/ajtvolley/app/Calendrier.java")], { stdio: "pipe" });
    const w = {}; new Function("window", fs.readFileSync(new URL("../config.js", import.meta.url), "utf8"))(w);
    const vac = w.VOLLEY_CONFIG.vacances;
    for (const [jours, ponts] of [["14", true], ["1245", true], ["0123456", false]]) {
      const cal = creerCalendrier({ creneaux: Object.fromEntries([...jours].map(j => [j, [17.5, 19.5]])), ponts, vacances: vac });
      const mods = [null, { annulee: true }, { annulee: false, debut: 18, fin: 20.25 }, { annulee: false, debut: null, fin: null }], js = [];
      for (let d = "2026-01-01"; d < "2031"; d = addD(d, 1)) for (const m of mods) { const r = cal.seance(d, m); js.push(d + " " + (r ? n(r[0]) + "/" + n(r[1]) : "-")); }
      const jv = execFileSync("java", ["-cp", tmp, "fr.ajtvolley.app.Essai", jours, String(ponts), ...vac.map(v => v.debut + "/" + v.fin)], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim().split("\n");
      assert.deepEqual(jv, js);
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test("le site et l'appli se reconnaissent (lien d'installation masqué une fois l'appli installée)", () => {
  const lire = f => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
  const id = /applicationId "([^"]+)"/.exec(lire("android/app/build.gradle"))[1], man = JSON.parse(lire("manifest.webmanifest"));
  assert.deepEqual(man.related_applications, [{ platform: "play", id }]); assert.equal(man.prefer_related_applications, false);
  assert.match(lire("android/app/src/main/res/values/strings.xml"), /name="asset_statements".*https:\/\/ajt-volley\.github\.io\\"/);
});

test("4 formats du widget : chacun son nom, sa taille et son aperçu ; celui déjà posé ne bouge pas", () => {
  const lire = f => fs.readFileSync(new URL("../android/app/src/main/" + f, import.meta.url), "utf8");
  const R = [...lire("AndroidManifest.xml").matchAll(/<receiver android:name="(\.WidgetVolley[^"]*)"[^>]*label="@string\/(\w+)">.*?@xml\/(\w+)"/gs)].map(m => m.slice(1));
  assert.deepEqual(R.map(r => r[0]), [".WidgetVolley", ".WidgetVolley$Colonne", ".WidgetVolley$Liste", ".WidgetVolley$Grand"]);
  const A = apercus(n => lire(`res/layout/${n}.xml`)), textes = lire("res/values/strings.xml"), java = lire("java/fr/ajtvolley/app/WidgetVolley.java");
  const tailles = R.map(([classe, nom, xml]) => {
    const x = lire(`res/xml/${xml}.xml`), v = a => new RegExp(`android:${a}="([^"]+)"`).exec(x)[1];
    if (classe.includes("$")) assert.match(java, new RegExp(`class ${classe.split("$")[1]} extends WidgetVolley`));
    for (const t of [nom, v("description").split("/")[1]]) assert.match(textes, new RegExp(`name="${t}"`));
    assert.ok(A[v("previewLayout").split("/")[1]], xml); assert.equal(v("resizeMode"), "horizontal|vertical");
    assert.ok(fs.existsSync(new URL(`../android/app/src/main/res/drawable-nodpi/${v("previewImage").split("/")[1]}.webp`, import.meta.url)));
    return v("targetCellWidth") + "x" + v("targetCellHeight");
  });
  assert.deepEqual(tailles, ["2x1", "2x3", "3x3", "4x4"]);
  const n = x => x.match(/android:text="(✓ )?Oui"/g).length;
  assert.deepEqual(Object.values(A).map(n), [1, 4, 4, 7]);
  for (const x of Object.values(A)) assert.doesNotMatch(x, /android:id|undefined/);
});
