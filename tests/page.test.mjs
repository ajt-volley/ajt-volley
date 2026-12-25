// Contrôles des fichiers du site, sans navigateur.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const lire = f => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
const html = lire("index.html"), app = lire("app.js"), ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);

test("aucun identifiant en double", () => assert.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), []));
test('chaque $("id") d\'app.js existe dans la page', () => {
  const crees = new Set([...app.matchAll(/id="([a-z]+)"/g)].map(m => m[1]).concat("todo"));   // créés par app.js
  const manque = [...new Set([...app.matchAll(/\$\("([^"]+)"\)/g)].map(m => m[1]))].filter(i => !ids.includes(i) && !crees.has(i));
  assert.deepEqual(manque, []);
});
test("même numéro de version partout (cache des navigateurs)", () => {
  const v = [...(html + app).matchAll(/(?:app\.css|app\.js|calendrier\.js|api\.js)\?v=(\d+)/g)].map(m => m[1]);
  assert.equal(v.length, 4); assert.equal(new Set(v).size, 1, v.join(", "));
});
test("politique de sécurité : rien en ligne, rien d'un autre site", () => {
  assert.ok(!/<script(?![^>]*\ssrc=)/.test(html), "script en ligne");
  assert.ok(!/<style|\sstyle="|\son[a-z]+="/.test(html), "style ou événement en ligne");
  for (const m of html.matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"]+)"/g)) assert.ok(!/^https?:/.test(m[1]), m[1]);
  assert.ok(!html.includes("ADRESSE-DU-SITE"));
  // la page ne peut parler qu'à NOTRE projet Supabase : même adresse que config.js
  const hote = /supabaseUrl: "https:\/\/([^"]+)"/.exec(lire("config.js"))[1];
  assert.deepEqual([...html.matchAll(/(?:https|wss):\/\/([\w.*-]*supabase\.co)/g)].map(m => m[1]), [hote, hote]);
});
test("tous les fichiers cités existent", () => {
  const f = [...html.matchAll(/(?:src|href)="(?!https?:)([^"#?:]+)/g)].map(m => m[1]), man = JSON.parse(lire("manifest.webmanifest"));
  f.push(...man.icons.map(i => i.src), ...man.shortcuts.flatMap(s => s.icons.map(i => i.src)), ...[...app.matchAll(/from "\.\/([^"?]+)/g)].map(m => m[1]));
  for (const x of f) assert.ok(fs.existsSync(new URL("../" + x, import.meta.url)), x);
});
test("démonstration et Supabase offrent les mêmes fonctions", () => {
  const a = lire("js/api.js"), noms = d => [...a.slice(a.indexOf(`const ${d}={`), a.indexOf("\n};", a.indexOf(`const ${d}={`))).matchAll(/(?:^ |[},])async (\w+)\(/gm)].map(m => m[1]).filter(n => n[0] !== "_").sort();
  assert.ok(noms("local").length > 20);
  assert.deepEqual(noms("local"), noms("distant"));
});
test("actions GitHub épinglées par empreinte, base jointe seulement si elle est authentifiée", () => {
  for (const f of fs.readdirSync(new URL("../.github/workflows/", import.meta.url))) {
    const y = lire(".github/workflows/" + f);
    for (const [, u] of y.matchAll(/uses: (\S+)/g)) assert.match(u, /^\.\/|@[0-9a-f]{40}$/, f + " : " + u);
    if (/run: .*(psql|node scripts\/(vapid|cle-apk|relance|sauvegarde|controle))/.test(y)) assert.match(y, /PGSSLMODE: verify-full/, f);
  }
});
test("aucun secret dans le dépôt", () => {
  for (const f of ["config.js", "app.js", "js/api.js", "sw.js", "supabase.sql"]) assert.doesNotMatch(lire(f), /sb_secret_|postgres(ql)?:\/\/\S+:\S+@|BEGIN (RSA |EC )?PRIVATE/);
});
