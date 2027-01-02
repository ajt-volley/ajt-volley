// La page dans un vrai navigateur, à une date fixe : démonstration puis faux serveur Supabase.
// Chromium par défaut ; NAVIGATEUR=webkit = moteur de Safari réglé comme un iPhone (le vrai Safari d'iPhone : tests/iphone.test.mjs).
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import playwright from "playwright";

const RACINE = process.env.RACINE || path.resolve(import.meta.dirname, ".."), JOUR = "2027-01-07";   // jeudi, séance à 17h30
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const CONFIG = fs.readFileSync(path.join(RACINE, "config.js"), "utf8");
const MOTEUR = process.env.NAVIGATEUR || "chromium", WEBKIT = MOTEUR === "webkit";
// réglages d'un iPhone, sans la taille d'écran (chaque test a la sienne)
const { viewport: _v, screen: _s, defaultBrowserType: _d, ...TEL } = WEBKIT ? playwright.devices["iPhone 15"] : {};
let nav, serveur, url, demo = true;

before(async () => {
  serveur = http.createServer((q, r) => {
    const f = q.url.split("?")[0].replace(/\/$/, "/index.html"), p = path.join(RACINE, path.normalize(f));
    if (!fs.existsSync(p)) { r.writeHead(404).end(); return; }
    r.writeHead(200, { "Content-Type": MIME[path.extname(p)] || "text/plain", "Cache-Control": "no-store" });
    r.end(f === "/config.js" ? CONFIG.replace(/supabaseUrl: ".*?"/, `supabaseUrl: "${demo ? "" : "https://test.supabase.co"}"`) : f === "/index.html" ? fs.readFileSync(p, "utf8").replace(/[a-z]+\.supabase\.co/g, "test.supabase.co") : fs.readFileSync(p));
  });
  await new Promise(ok => serveur.listen(0, ok));
  url = `http://localhost:${serveur.address().port}/`;
  nav = await playwright[MOTEUR].launch();
});
after(async () => { await nav?.close(); serveur?.close(); });

async function ouvrir({ sw = "block", suite = "", init } = {}) {
  const ctx = await nav.newContext({ ...TEL, viewport: { width: 375, height: 740 }, locale: "fr-FR", timezoneId: "Europe/Paris", serviceWorkers: sw }), page = await ctx.newPage(), erreurs = [];
  page.setDefaultTimeout(8000);
  page.on("pageerror", e => erreurs.push(e.message));
  page.on("console", m => { if (m.type() === "error" && !/WebSocket|ERR_/.test(m.text())) erreurs.push(m.text()); });
  await page.clock.install({ time: new Date(JOUR + "T10:00:00+01:00") });
  await page.routeWebSocket(/supabase\.co/, () => {});   // direct : jamais de vraie connexion
  if (init) await init(page, ctx);
  await page.goto(url + suite);
  return { page, ctx, erreurs };
}
const oui = (p, s = JOUR) => p.locator(`#list [data-k="${s}"][data-v="y"]`), presse = l => l.getAttribute("aria-pressed");
async function inscrire(page, nom) { await page.fill("#nnom", nom); await page.click("#fnom .btn"); await page.waitForSelector("#dlg:not([open])", { state: "attached" }); }

test("démonstration : s'inscrire, répondre, changer d'avis, effacer, tout oui", async () => {
  demo = true;
  const { page, erreurs, ctx } = await ouvrir();
  await oui(page).click(); await inscrire(page, "Ana");                // la réponse touchée avant l'inscription est gardée
  assert.equal(await presse(oui(page)), "true");
  assert.equal(await page.getAttribute(".row.next", "data-s"), JOUR); assert.equal(await page.textContent(".row.next .l1 b"), "1");
  await page.locator(`#list [data-k="${JOUR}"][data-v="n"]`).click(); assert.equal(await presse(oui(page)), "false");
  await page.locator(`#list [data-k="${JOUR}"][data-v="n"]`).click(); assert.equal(await page.locator(".row.s-n").count(), 0);
  await page.click("[data-allv=y]"); assert.equal(await page.locator(".row.s-y").count(), 7);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  await page.reload(); await page.waitForSelector(".row.s-y"); assert.equal(await page.textContent("#me"), "Ana ▾");
  assert.deepEqual(erreurs, []); await ctx.close();
});

test("démonstration : admin annule une séance, change une réponse, ajoute des vacances", async () => {
  demo = true;
  const { page, erreurs, ctx } = await ouvrir();
  await page.click("#me"); await inscrire(page, "Ana");
  assert.ok(!await page.isVisible("#admbtn") && !await page.isVisible("#admgo"));   // rien de l'administration sur la page d'accueil
  await page.click(".aide>summary"); await page.click("#admbtn"); await page.fill("#acode", "9999"); await page.click("#aform .btn"); await page.waitForSelector("#aerr:text('incorrect')");
  await page.fill("#acode", "0000"); await page.click("#aform .btn"); await page.waitForSelector("#admgo"); assert.ok(!await page.isVisible("#admbtn"));   // aide refermée
  await page.click(`[data-edit="${JOUR}"]`); await page.click('[data-rcle="ana"][data-v="y"]'); assert.equal(await presse(oui(page)), "true");
  await page.click("#etog"); await page.click("text=Annulée"); await page.fill("#enote", "gymnase fermé"); await page.click("#esave");
  await page.waitForSelector("#estate:text('gymnase fermé')");
  await page.click("#enext"); assert.match(await page.textContent("#edt"), /Lun\. 11/);
  await page.click("#edlg [data-close]"); assert.match(await page.textContent("#list"), /Annulée · gymnase fermé/);
  await page.click("#admgo"); await page.click("#admvac");
  await page.click("#vfer summary"); assert.match(await page.textContent("#vferl"), /Lundi de Pâques/); assert.match(await page.textContent("#vfin"), /Vacances connues jusqu'au/);
  await page.click("#vadd");
  const l = page.locator(".vrow").last(); await l.locator(".vn").fill("Tournoi"); await l.locator(".vb").fill("2027-01-18"); await l.locator(".vf").fill("2027-01-25");
  await page.click("#vsave"); await page.waitForSelector("#list :text('Vacances de Tournoi')");
  assert.deepEqual(erreurs, []); await ctx.close();
});

test("démonstration : vérifier les dates officielles n'efface rien", async () => {
  demo = true; let panne = false;
  const V = [{ nom: "Noël 2026", debut: "2026-12-19", fin: "2027-01-04" }, { nom: "Hiver 2027", debut: "2027-02-15", fin: "2027-03-01" }, { nom: "Stage du club", debut: "2027-03-15", fin: "2027-03-22", officiel: false }];
  const { page, erreurs, ctx } = await ouvrir({ init: async p => {
    await p.addInitScript(v => { if (!localStorage.vb_demo_vac) localStorage.vb_demo_vac = v; }, JSON.stringify(V));
    const cors = { "access-control-allow-origin": "*" }, l = (description, a, b) => ({ description, start_date: a + "T23:00:00+00:00", end_date: b + "T23:00:00+00:00" });
    await p.route("https://data.education.gouv.fr/**", r => panne || !/group_by=/.test(r.request().url()) ? r.abort() : r.fulfill({ headers: cors, json: { results: [l("Vacances de Noël", "2026-12-18", "2027-01-03"), l("Vacances d'Hiver", "2027-02-12", "2027-02-28"), l("Vacances de Printemps", "2027-04-09", "2027-04-25")] } }));
    await p.route("https://calendrier.api.gouv.fr/**", r => panne ? r.abort() : r.fulfill({ headers: cors, json: Object.fromEntries(["2027-03-29", "2027-05-01", "2027-05-06", "2027-05-08", "2027-05-17", "2027-07-14", "2027-08-15", "2027-11-01", "2027-11-11", "2027-12-25", "2028-01-01", "2028-04-17"].map(s => [s, "x"])) }));
  } });
  const admin = async () => { await page.click("#admgo"); await page.click("#admvac"); }, lus = () => page.evaluate(() => JSON.parse(localStorage.vb_demo_vac));
  await page.click(".aide>summary"); await page.click("#admbtn"); await page.fill("#acode", "0000"); await page.click("#aform .btn"); await page.waitForSelector("#admgo");
  await admin(); await page.click("#vofficiel"); await page.waitForSelector("#vfres:text('conformes')");
  assert.deepEqual(await page.locator("#vlist .vn").evaluateAll(l => l.map(e => e.value)), ["Noël 2026", "Hiver 2027", "Stage du club", "Printemps 2027"]);
  const m = await page.locator("#vlist .vm").allTextContents();
  assert.match(m[0], /✅/); assert.match(m[1], /⚠️ Dates différentes.*Sam\. 13/i); assert.match(m[2], /✋/); assert.match(m[3], /➕/);
  assert.match(await page.textContent("#vres"), /1 conforme · ⚠️ 1 à vérifier · ➕ 1 nouvelle · ✋ 1 à la main/);
  assert.equal(await page.evaluate(() => vdlg.scrollWidth - vdlg.clientWidth), 0);
  for (const b of await page.locator(".vc .btn").all()) assert.ok((await b.boundingBox()).height >= 44);
  if (process.env.CAPTURE) for (const sombre of [false, true]) { await page.emulateMedia({ colorScheme: sombre ? "dark" : "light" }); await page.setViewportSize({ width: 375, height: 1300 }); await page.screenshot({ path: `${process.env.CAPTURE}-${MOTEUR}-${sombre ? "sombre" : "clair"}.png` }); }
  assert.deepEqual(await lus(), V);   // rien d'enregistré sans « Enregistrer »
  await page.click("[data-vfix]"); assert.equal(await page.inputValue("#vlist .vrow:nth-child(2) .vb"), "2027-02-13");
  await page.click("#vsave"); await page.waitForSelector("#vdlg:not([open])", { state: "attached" });
  assert.deepEqual((await lus()).map(r => [r.nom, r.debut, r.officiel]), [["Noël 2026", "2026-12-19", true], ["Hiver 2027", "2027-02-13", true], ["Stage du club", "2027-03-15", false], ["Printemps 2027", "2027-04-10", true]]);
  await admin(); await page.locator(".vb").nth(3).fill("2027-04-12"); await page.locator(".vn").nth(3).focus();   // date officielle changée à la main
  assert.match(await page.locator(".vm").nth(3).textContent(), /✋/);
  panne = true; await page.click("#vofficiel"); await page.waitForSelector("#vres:text('Impossible')"); await page.waitForSelector("#vfres:text('non vérifiés')");
  assert.equal(await page.locator(".vrow").count(), 4);
  assert.deepEqual(erreurs.filter(e => !/Failed to load|access control|due to/i.test(e)), []); await ctx.close();
});

test("page cachée dans un autre site : rien à toucher", async () => {
  demo = true;
  const { page, ctx } = await ouvrir();
  await page.route("**/autre.html", r => r.fulfill({ contentType: "text/html", body: `<iframe src="${url}"></iframe>` })); await page.goto(url + "autre.html");
  const f = page.frameLocator("iframe"); await f.locator("text=Ouvrir le site du volley").waitFor();
  assert.equal(await f.locator("button").count(), 0); await ctx.close();
});

// ---------- faux serveur Supabase (API REST), pour tester js/api.js comme en vrai ----------
const CLE = "11111111-1111-4111-8111-111111111111", CODE = "22222222-2222-4222-8222-222222222222";
function faux() {
  const b = { joueurs: [{ cle: "bob", nom: "Bob", cree: "2026-12-01" }], reponses: [{ cle: "bob", nom: "Bob", jour: JOUR, statut: "y" }], seances: [], vacances: [], appels: [], club: "33333333-3333-4333-8333-333333333333", cles: [CLE], panne: false, retard: 0, envois: [], profil: { email: null, anniv: null, absent: null, rappel: false } };
  b.init = async page => { if (b.lien !== false) await page.addInitScript(k => { if (!localStorage.vb_club) localStorage.vb_club = k; }, b.club); return page.route("https://test.supabase.co/**", async route => {
    const q = route.request(), u = new URL(q.url()), t = u.pathname.replace("/rest/v1/", ""), a = q.method() === "POST" ? q.postDataJSON() : null;
    if (b.panne) return route.abort();
    b.appels.push(t);
    const json = JSON.stringify(b[t] || (t === "rpc/anniversaires" || t === "rpc/absences" ? [] : null)), rep = body => route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body });
    if (q.method() === "OPTIONS") return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    if (t.startsWith("rpc/club_") && ![...b.cles, b.club].includes(a.p_acces)) return rep('{"erreur":"ACCES"}');
    if (t === "rpc/club_mois") return rep(JSON.stringify({ ok: true, canal: "c", reponses: b.reponses.filter(r => r.jour >= a.p_debut && r.jour < a.p_fin), seances: b.seances.filter(r => r.jour >= a.p_debut && r.jour < a.p_fin) }));
    if (t === "rpc/club_fiches") return rep(JSON.stringify({ ok: true, joueurs: b.joueurs, anniversaires: b.annivs || [], absences: [] }));
    if (t === "rpc/admin_club") { if (a.p_nouveau) b.club = CODE; return rep(JSON.stringify({ ok: true, code: b.club })); }
    if (t === "rpc/inscrire") { if (![...b.cles, b.club].includes(a.p_acces)) return rep('{"erreur":"ACCES"}'); const cle = a.p_nom.toLowerCase(); if (b.joueurs.some(j => j.cle === cle)) return rep('{"erreur":"PRIS"}'); b.joueurs.push({ cle, nom: a.p_nom, cree: JOUR }); return rep(JSON.stringify({ ok: true, cle, nom: a.p_nom, jeton: CLE })); }
    if (t === "rpc/mon_profil") { if (b.profilPanne) return route.abort(); await b.profilAttente; return rep(JSON.stringify(a.p_jeton === CLE ? { ok: true, ...b.profil } : { erreur: "JETON" })); }
    if (t === "rpc/joueur_profil") { b.envois.push(a); b.profil = { email: a.p_email, anniv: a.p_anniv, absent: a.p_absent, rappel: a.p_rappel ?? b.profil.rappel }; return rep('{"ok":true}'); }
    if (t === "rpc/lien_perso") return rep(a.p_jeton === CLE ? '{"ok":true,"cle":"bob","nom":"Bob"}' : '{"erreur":"JETON"}');
    if (t === "rpc/widget_lier") return rep(a.p_jeton === CLE && a.p_code === CODE ? '{"ok":true,"nom":"Bob"}' : '{"erreur":"PERIME"}');
    if (t === "rpc/admin_connexion") return rep('{"ok":true}');
    if (t === "rpc/admin_reponse") return rep('{"erreur":"INCONNU"}');
    if (t === "rpc/reponse_mail") return rep(JSON.stringify({ ok: true, cle: "bob", nom: "Bob", statut: a.p_statut }));
    if (t === "rpc/repondre") { assert.equal(a.p_jeton, CLE); await b.attente; for (const x of a.p_liste) { b.reponses = b.reponses.filter(r => r.cle !== "ana" || r.jour !== x.jour); if (x.statut) b.reponses.push({ cle: "ana", nom: "Ana", ...x }); } return rep('{"ok":true}'); }
    if (["reponses", "seances", "joueurs"].includes(t)) return route.fulfill({ status: 401, headers: { "access-control-allow-origin": "*" }, json: { code: "42501", message: "permission denied" } });
    return rep(json);
  }); };
  return b;
}

test("Supabase : prénom pris refusé, inscription, réponse enregistrée", async () => {
  demo = false; const b = faux(), { page, erreurs, ctx } = await ouvrir({ init: b.init });
  await page.waitForSelector(".row.next .l1 b:text('1')");
  await page.click("#me"); await page.fill("#nnom", "Bob");
  // dès la saisie, puis après « Continuer » : comment retrouver son prénom sur un autre appareil ; le bouton cité existe vraiment
  const explique = async css => { const t = (await page.textContent(css)).replaceAll("\u00a0", " "), bouton = (await page.textContent("#plien")).trim(); assert.ok(t.includes("« Bob » est déjà pris") && t.includes("C'est toi ?") && t.includes(`« ${bouton} »`) && t.includes("« Bob M. »"), t); };
  await page.waitForSelector("#nhint.pristxt"); await explique("#nhint");
  await page.click("#fnom .btn"); await page.waitForSelector("#pris:not([hidden])"); await explique("#prist"); await page.click("#autre");
  await inscrire(page, "Ana"); await oui(page).click();
  await page.waitForSelector(".row.next .l1 b:text('2')");
  await assert.doesNotReject(async () => { while (!b.reponses.some(r => r.cle === "ana")) await page.waitForTimeout(20); });
  assert.deepEqual(erreurs, []); await ctx.close();
});

test("Supabase : une relecture pendant l'enregistrement n'efface pas la réponse à l'écran", async () => {
  demo = false; const b = faux(); let finir; const { page, ctx } = await ouvrir({ init: b.init });
  await page.click("#me"); await inscrire(page, "Ana");
  b.attente = new Promise(ok => { finir = ok; });
  await oui(page).click(); assert.equal(await presse(oui(page)), "true");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await page.waitForTimeout(400);
  assert.equal(await presse(oui(page)), "true");
  finir(); await page.waitForTimeout(400); assert.equal(await presse(oui(page)), "true"); await ctx.close();
});

test("Supabase : l'erreur d'une réponse changée par l'admin est visible", async () => {
  demo = false; const b = faux(), { page, ctx } = await ouvrir({ init: b.init });
  await page.click(".aide>summary"); await page.click("#admbtn"); await page.fill("#acode", "secret"); await page.click("#aform .btn");
  await page.click(`[data-edit="${JOUR}"]`); await page.click('[data-rcle="bob"][data-v="n"]');
  await page.locator("#edlg .err:text('plus inscrit')").waitFor({ state: "visible" });
  assert.equal(await page.locator('[data-rcle="bob"][data-v="y"]').getAttribute("aria-pressed"), "true"); await ctx.close();
});

test("Supabase : lien perso (nouveau et ancien format), clé retirée de l'adresse", async () => {
  demo = false;
  for (const s of ["#moi=", "?moi="]) { const b = faux(), { page, ctx } = await ouvrir({ init: b.init, suite: s + CLE }); await page.waitForSelector("#me:text('Bob')"); assert.ok(!page.url().includes(CLE)); await ctx.close(); }
  const b = faux(), { page, ctx } = await ouvrir({ init: b.init }); await page.waitForSelector(".row.next");
  await page.goto(url + "#moi=" + CLE); await page.waitForSelector("#me:text('Bob')"); await ctx.close();   // page déjà ouverte
});

test("Supabase : appareil d'un joueur ou lien du club : lecture par les fonctions protégées", async () => {
  demo = false; const publiques = ["reponses", "seances", "joueurs", "rpc/anniversaires", "rpc/absences"];
  for (const suite of ["#moi=" + CLE, "#club="]) {
    const b = faux(); b.lien = false; const { page, erreurs, ctx } = await ouvrir({ init: b.init, suite: suite + (suite === "#club=" ? b.club : "") });
    await page.waitForSelector(".row.next .l1 b:text('1')"); await page.waitForTimeout(300); assert.ok(!page.url().includes("#"));
    b.appels.length = 0; await page.reload(); await page.waitForSelector(".row.next .l1 b:text('1')"); await page.waitForTimeout(300);
    assert.ok(b.appels.includes("rpc/club_mois") && b.appels.includes("rpc/club_fiches")); assert.deepEqual(b.appels.filter(x => publiques.includes(x)), []);
    assert.deepEqual(erreurs, []); await ctx.close();
  }
});

test("sans lien du club : rien n'est montré ; le lien du club ou le lien perso, ouvert ou collé, ouvre le site", async () => {
  demo = false; const b = faux(); b.lien = false; const { page, erreurs, ctx } = await ouvrir({ init: b.init });
  await page.waitForSelector("#porte:visible"); assert.ok(await page.locator("#list").isHidden()); assert.ok(!(await page.textContent("main")).includes("Bob")); assert.ok(!b.appels.some(x => x.includes("club_")));
  for (const width of [320, 375, 1280]) { await page.setViewportSize({ width, height: 700 }); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); }
  await page.click("#me"); assert.ok(await page.locator("#dlg").isHidden());
  const coller = async t => { await page.fill("#ptcle", t); await page.click("#ptform .btn"); };
  await coller("bonjour"); await page.waitForSelector("#pterr:text('incomplet')");
  await coller(url + "#club=" + CODE); await page.waitForSelector("#pterr:text('plus valable')");
  await coller("Voici 👉 " + url + "#club=" + b.club); await page.waitForSelector(".row.next .l1 b:text('1')"); assert.ok(await page.locator("#porte").isHidden());
  // lien changé par l'admin : l'appareil sans joueur est coupé et ne garde aucun prénom
  b.club = CODE; await page.reload(); await page.waitForSelector("#porte:visible"); assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage))).includes("Bob"));
  await coller(url + "#moi=" + CLE); await page.waitForSelector("#me:text('Bob')"); await page.waitForSelector(".row.next .l1 b:text('1')");
  assert.deepEqual(erreurs, []); await ctx.close();
});

test("sans lien du club : l'admin entre avec son code", async () => {
  demo = false; const b = faux(); b.lien = false; const { page, ctx } = await ouvrir({ init: b.init }); await page.waitForSelector("#porte:visible");
  await page.click(".aide>summary"); await page.click("#admbtn"); await page.fill("#acode", "secret"); await page.click("#aform .btn"); await page.waitForSelector(".row.next .l1 b:text('1')"); await ctx.close();
});

test("Supabase : direct, le signal du canal secret fait relire la page", async () => {
  demo = false; const b = faux(); let ws, sujet;
  const { page, ctx } = await ouvrir({ suite: "#moi=" + CLE, init: async p => { await b.init(p); await p.routeWebSocket(/supabase\.co/, s => { ws = s; s.onMessage(m => { const x = JSON.parse(m), [j, ref, topic, ev] = Array.isArray(x) ? x : [x.join_ref, x.ref, x.topic, x.event];
    if (ev === "phx_join") sujet = topic; const rep = { status: "ok", response: { postgres_changes: [] } }; s.send(JSON.stringify(Array.isArray(x) ? [j, ref, topic, "phx_reply", rep] : { topic, event: "phx_reply", ref, payload: rep })); }); }); } });
  await page.waitForSelector(".row.next .l1 b:text('1')"); while (!sujet) await page.waitForTimeout(50); assert.equal(sujet, "realtime:c"); await page.waitForTimeout(300);
  b.reponses.push({ cle: "zoe", nom: "Zoé", jour: JOUR, statut: "y" }); const corps = { type: "broadcast", event: "maj", payload: { t: "reponses" } };
  ws.send(JSON.stringify(await page.evaluate(() => supabase.createClient("https://x.co", "k").realtime.vsn) === "2.0.0" ? [null, null, sujet, "broadcast", corps] : { topic: sujet, event: "broadcast", ref: null, payload: corps }));
  await page.waitForTimeout(100); await page.clock.runFor(500); await page.waitForSelector(".row.next .l1 b:text('2')"); await ctx.close();
});

test("Supabase : joueur retiré ou lien perso changé : l'appareil ne le reconnaît plus", async () => {
  demo = false; const b = faux(), { page, ctx } = await ouvrir({ init: b.init, suite: "#moi=" + CLE }); await page.waitForSelector("#me:text('Bob')");
  await page.evaluate(k => { const c = JSON.parse(localStorage.vb_comptes); c[0].j = k; localStorage.vb_comptes = JSON.stringify(c); }, CODE);
  await page.reload(); await page.waitForSelector(".toast:text(\"n'est plus reconnu pour Bob\")"); assert.equal(await page.textContent("#me"), "Mon prénom"); await ctx.close();
});

test("admin : lien du club affiché, changé après confirmation, repris dans les messages au groupe", async () => {
  demo = false; const b = faux(), { page, erreurs, ctx } = await ouvrir({ init: b.init }), lien = () => page.inputValue("#curl");
  await page.click(".aide>summary"); await page.click("#admbtn"); await page.fill("#acode", "secret"); await page.click("#aform .btn"); await page.waitForSelector("#adlg:not([open])", { state: "attached" });
  await page.click("#admgo"); await page.click("#admclub"); await page.waitForSelector("#cwa:not([disabled])"); assert.equal(await lien(), url + "#club=" + b.club);
  await page.click("#cnew"); assert.ok(!(await lien()).includes(CODE)); await page.click("#cnew:text('Confirmer')"); await page.waitForSelector("#cwa:not([disabled])"); assert.equal(await lien(), url + "#club=" + CODE);
  await page.setViewportSize({ width: 320, height: 640 }); assert.equal(await page.evaluate(() => { const d = document.getElementById("cdlg"); return d.scrollWidth - d.clientWidth; }), 0);
  await page.click("#cdlg [data-back]"); await page.click("#admwa"); assert.ok((await page.inputValue("#wtxt")).endsWith("#club=" + CODE)); assert.deepEqual(erreurs, []); await ctx.close();
});

test("Supabase : autoriser le widget Android demande une confirmation", async () => {
  demo = false; const b = faux(), { page, erreurs, ctx } = await ouvrir({ init: b.init, suite: "#widget=" + CODE });
  await page.waitForSelector("#wgst:text('lien perso')"); assert.equal(await page.locator("#wgb button").count(), 0);   // joueur inconnu ici
  await page.goto(url + "#moi=" + CLE); await page.waitForSelector("#me:text('Bob')"); await page.click("#wgdlg [data-close]");
  await page.goto(url + "#widget=" + CODE); const oui = page.locator("#wgb button:text('Autoriser pour Bob')"); await oui.waitFor();
  assert.ok(!b.appels.includes("rpc/widget_lier")); assert.ok(!page.url().includes(CODE));
  await oui.click(); await page.waitForSelector("#wgtxt:text('le widget répond pour Bob')");
  await page.click("#wgdlg [data-close]"); await page.goto(url + "#widget=" + CLE); await oui.click(); await page.waitForSelector("#wgerr:text('trop ancienne')");
  assert.deepEqual(erreurs, []); await ctx.close();
});

test("Supabase : peu de requêtes quand rien ne change", async () => {
  demo = false; const b = faux(), { page, ctx } = await ouvrir({ init: b.init }); await page.waitForSelector(".row.next .l1 b:text('1')"); await page.waitForTimeout(300);
  b.appels.length = 0; await page.clock.runFor(61000); await page.waitForTimeout(300);
  assert.deepEqual([...new Set(b.appels)].sort(), ["rpc/club_mois"]); assert.equal(b.appels.length, 1); await ctx.close();
});

test("dernière séance du mois annulée : le mois suivant s'affiche", async () => {
  demo = false; const b = faux(); b.seances = [{ jour: "2027-01-28", annulee: true, debut: null, fin: null, note: null }];
  const { page, ctx } = await ouvrir({ init: async p => { await b.init(p); await p.clock.setFixedTime(new Date("2027-01-26T10:00:00+01:00")); } });
  await page.waitForSelector("#mt:text('Février 2027')"); assert.equal(await page.getAttribute(".row.next", "data-s"), "2027-02-01"); await ctx.close();
});

const partages = p => p.addInitScript(() => { window.partages = []; Object.defineProperty(navigator, "share", { configurable: true, value: async d => { window.partages.push(d.text); } }); });
test("partager : toujours la prochaine séance, même depuis un autre mois", async () => {
  demo = true; const { page, erreurs, ctx } = await ouvrir({ init: partages }); await oui(page).click(); await inscrire(page, "Ana");
  await page.click("#share"); await page.waitForFunction(() => partages.length === 1);
  await page.click("#next"); await page.click("#next"); await page.waitForSelector("#mt:text('Mars 2027')"); await page.click("#share"); await page.waitForFunction(() => partages.length === 2);
  assert.equal(await page.textContent("#mt"), "Janvier 2027");
  for (const t of await page.evaluate(() => partages)) assert.match(t, /Jeudi 7 janvier.*\n✅ 1 présent\n/);
  assert.deepEqual(erreurs, []); await ctx.close();
});

test("partager : des nombres, seul prénom celui de l'anniversaire, pas de code du club ; le message de l'administration garde les prénoms", async () => {
  demo = false; const b = faux(); b.joueurs.push({ cle: "zoe", nom: "Zoé", cree: "2026-12-01" }, { cle: "luc", nom: "Luc", cree: "2026-12-01" }); b.annivs = [{ nom: "Zoé", anniv: "01-07" }];
  b.reponses.push({ cle: "luc", nom: "Luc", jour: JOUR, statut: "n" });
  const { page, erreurs, ctx } = await ouvrir({ init: async p => { await partages(p); await b.init(p); } });
  await page.waitForSelector(".row.next .l1 b:text('1')"); await page.click("#share"); await page.waitForFunction(() => partages.length === 1);
  const t = (await page.evaluate(() => partages))[0];
  assert.deepEqual(t.split("\n").slice(1), ["✅ 1 présent · ❌ 1 absent", "⏳ 1 sans réponse", "🎂 On fête l'anniversaire de Zoé !", "Réponds ici 👉 " + url]);
  assert.doesNotMatch(t, /Bob|Luc|#club/);
  await page.click(".aide>summary"); await page.click("#admbtn"); await page.fill("#acode", "0000"); await page.click("#aform .btn"); await page.click("#admgo"); await page.click("#admwa"); await page.click('[data-w="point"]');
  assert.match(await page.inputValue("#wtxt"), /1 présent : Bob · ❌ 1 absent\n⏳ 1 sans réponse : Zoé\n🎂 On fête l'anniversaire de Zoé !/); assert.deepEqual(erreurs, []); await ctx.close();
});

test("partager : prochaine séance annulée en fin de mois, celle du mois suivant est envoyée", async () => {
  demo = false; const b = faux(); b.seances = [{ jour: "2027-01-28", annulee: true, debut: null, fin: null, note: null }];
  const { page, ctx } = await ouvrir({ init: async p => { await partages(p); await b.init(p); await p.clock.setFixedTime(new Date("2027-01-26T10:00:00+01:00")); } });
  await page.waitForSelector("#mt:text('Février 2027')"); await page.click("#prev"); await page.waitForSelector("#mt:text('Janvier 2027')"); await page.click("#share"); await page.waitForFunction(() => partages.length === 1);
  assert.match((await page.evaluate(() => partages))[0], /Lundi 1 février/); await ctx.close();
});

test("haut de page : répondre ne décale pas la liste, bandeau entier de 320 à 561 px", async () => {
  demo = true; const { page, erreurs, ctx } = await ouvrir();
  const coupe = () => page.evaluate(() => { const h = document.querySelector("h1"), b = [...document.querySelectorAll(".top>*")].map(e => e.getBoundingClientRect()); return { titre: h.scrollWidth - h.clientWidth, page: document.documentElement.scrollWidth - innerWidth, chevauche: b.some((r, i) => i && r.left < b[i - 1].right) }; });
  const largeurs = async quoi => { for (const width of [320, 355, 356, 360, 375, 379, 380, 393, 415, 430, 440, 441, 560, 561]) { await page.setViewportSize({ width, height: 740 }); assert.deepEqual(await coupe(), { titre: 0, page: 0, chevauche: false }, quoi + " à " + width + " px"); if (quoi === "sans prénom") assert.equal(await page.evaluate(() => { const m = document.getElementById("me"); return m.scrollWidth - m.clientWidth; }), 0, "« Mon prénom » coupé à " + width + " px"); } };
  await largeurs("sans prénom");
  await oui(page).click(); await inscrire(page, "Marie-Christine L."); await largeurs("prénom long"); await page.setViewportSize({ width: 375, height: 740 });
  const haut = () => page.evaluate(() => document.getElementById("list").getBoundingClientRect().top), avant = await haut();
  assert.ok(await page.isVisible("#todo")); await page.click("[data-allv=y]"); await page.waitForSelector("#todo", { state: "hidden" }); assert.equal(await haut(), avant);
  assert.deepEqual(erreurs, []); await ctx.close();
});

// WebKit de Playwright ne sait pas ouvrir une page hors réseau (« internal error ») : vérifié dans le vrai Safari par tests/iphone.test.mjs
test("sans réseau : la page s'ouvre avec les dernières réponses, en lecture seule", { skip: WEBKIT }, async () => {
  demo = false; const b = faux(), { page, ctx } = await ouvrir({ sw: "allow", init: (p, c) => b.init(c) });
  await page.waitForSelector(".row.next .l1 b:text('1')");
  await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(300); await page.goto(url + "?rep=x"); await page.waitForTimeout(500);
  assert.ok(!(await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async k => (await (await caches.open(k)).keys()).map(r => r.url)))).flat())).some(u => u.includes("rep=")));
  b.panne = true; await ctx.setOffline(true); await page.goto(url);
  await page.waitForSelector("#msg:text('Hors connexion')"); assert.match(await page.textContent(".row.next .l1"), /1 présent/); assert.ok(await oui(page).isDisabled());
  b.panne = false; await ctx.setOffline(false); await page.waitForSelector(`#list [data-k="${JOUR}"][data-v="y"]:not([disabled])`); await ctx.close();
});

const ANDROID = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36", IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
test("installation sur Android : un seul lien, l'appli avec widget, plus rien une fois dans l'appli", async () => {
  demo = true; const ctx = await nav.newContext({ userAgent: ANDROID, serviceWorkers: "block" }), page = await ctx.newPage(); let apk = 0;
  await ctx.route("https://api.github.com/**", r => r.fulfill({ status: 404 }));
  await ctx.route("https://github.com/**", r => { apk++; return r.fulfill({ status: 204 }); });
  await page.goto(url); await page.click("#me"); assert.equal(await page.locator("#dlg .instl:visible").count(), 1);
  await page.click("#instrow:text('widget')"); await page.click("#hok:text('Télécharger')");
  await page.waitForSelector("#hnote:text('étape 2')"); assert.ok(await page.locator("#hdlg").isVisible()); assert.equal(apk, 1);
  await page.click("#halt"); await page.waitForSelector("#hok:text(\"J'ai compris\")"); assert.ok(await page.locator("#halt").isHidden());
  await page.goto(url + "?appli=1"); await page.click("#me"); await page.waitForSelector("#dlg[open]");
  assert.ok(await page.locator("#instrow").isHidden()); assert.ok(!page.url().includes("appli"));
  await page.reload(); await page.click("#me"); assert.ok(await page.locator("#instrow").isHidden());
  // appli désinstallée : le navigateur la propose de nouveau, même après l'ancienne version du site
  const p2 = await ctx.newPage(); await p2.goto(url); await p2.evaluate(() => { localStorage.setItem("vb_apk", "1"); localStorage.setItem("vb_inst", "fait"); }); await p2.reload();
  await p2.click("#me"); await p2.waitForSelector("#dlg[open]"); assert.ok(await p2.locator("#instrow").isVisible());
  await ctx.close();
});

test("installation : lien masqué quand l'appli Android est détectée, revient après désinstallation", async () => {
  demo = true; const ctx = await nav.newContext({ userAgent: ANDROID, serviceWorkers: "block" }), page = await ctx.newPage();
  await page.addInitScript(() => { window.la = [{ platform: "play", id: "fr.ajtvolley.app" }]; navigator.getInstalledRelatedApps = async () => window.la; });
  await page.goto(url); await page.click("#me"); await page.waitForSelector("#instrow", { state: "hidden" }); await page.waitForSelector("#dlg[open]"); assert.ok(await page.locator("#instrow").isHidden());
  await page.evaluate(() => { window.la = []; document.dispatchEvent(new Event("visibilitychange")); }); await page.waitForSelector("#instrow:visible"); await ctx.close();
});

test("nouvelle version de l'appli : bandeau, masquage jusqu'à la suivante, rien si à jour", async () => {
  demo = true; const ctx = await nav.newContext({ userAgent: ANDROID, serviceWorkers: "block" }); let n = 30, appels = 0;
  await ctx.route("https://api.github.com/**", r => { appels++; return r.fulfill({ headers: { "access-control-allow-origin": "*" }, json: { tag_name: "apk-" + n } }); });
  const page = await ctx.newPage(), erreurs = []; page.on("console", m => m.type() === "error" && erreurs.push(m.text()));
  await page.goto(url); await page.waitForSelector(".row.next"); assert.equal(appels, 0); assert.ok(await page.locator("#maj").isHidden());   // appli inconnue : aucune demande
  await page.goto(url + "?appli=1&v=30"); await page.waitForFunction(() => localStorage.getItem("vb_apkv")); assert.ok(await page.locator("#maj").isHidden());
  await page.goto(url + "?appli=1"); await page.waitForSelector("#maj:visible"); assert.equal(appels, 1);   // ancienne version, sans numéro : gestes à la main
  await page.click("#majgo"); await page.waitForSelector("#hdt:text('Mettre à jour')"); assert.equal(await page.locator("#hsteps li").count(), 3); await page.click("#hdlg [data-close]");
  await page.click("#majno"); assert.ok(await page.locator("#maj").isHidden()); await page.reload(); await page.waitForSelector(".row.next"); assert.ok(await page.locator("#maj").isHidden());
  await page.click("#me"); await page.waitForSelector("#instrow:text('Mettre à jour'):visible");   // reste accessible dans « Mon prénom »
  n = 31; await page.evaluate(() => localStorage.removeItem("vb_apkv")); await page.goto(url + "?appli=1&v=30"); await page.waitForSelector("#maj:visible");
  // vérification à la demande : à jour, puis nouvelle version, puis panne ; la mise en mémoire (6 h) ne compte pas
  await page.goto(url + "?appli=1&v=31"); await page.click("#me"); await page.click("#majv:text('appli 1.31')"); await page.waitForSelector("#majv:text('à jour (version 1.31)')");
  await ctx.route("https://api.github.com/**", r => r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*" }, json: {} })); await page.click("#majv"); await page.waitForSelector("#majv:text('impossible')");
  await ctx.unroute("https://api.github.com/**"); await ctx.route("https://api.github.com/**", r => r.fulfill({ headers: { "access-control-allow-origin": "*" }, json: { tag_name: "apk-32" } }));
  await page.goto(url + "?appli=1&v=12"); await page.evaluate(() => localStorage.setItem("vb_apkv", "12 " + Date.now())); await page.reload(); await page.click("#me"); await page.click("#majv:text('appli 1.12')");
  await page.waitForSelector("#hdt:text('Mettre à jour')");
  assert.deepEqual(erreurs, []); await ctx.close();
});

test("fenêtre du joueur : enregistrement automatique, plusieurs personnes, retrait, tient dans l'écran", async () => {
  demo = true; const { page, ctx, erreurs } = await ouvrir(), prof = k => page.evaluate(k => JSON.parse(localStorage.getItem("vb_prof_" + k)), k);
  await page.click("#me"); await inscrire(page, "Ana"); await page.click("#me");
  assert.equal(await page.textContent("#dlgt"), "Ana"); assert.ok(await page.locator("#fnom").isHidden());
  await page.click("#pjs button:text-is('Lundi')"); await page.waitForSelector("#perr2:text('✓ Enregistré')"); assert.equal((await prof("ana")).absent, 4);   // lundi seulement = absent le jeudi
  await page.selectOption("#pjour", "13"); await page.waitForSelector("#perr2:text('Choisis aussi le mois')");
  await page.selectOption("#pmois", "03"); await page.waitForSelector("#perr2:text('✓ Enregistré')"); assert.equal((await prof("ana")).anniv, "03-13");
  await page.fill("#pmail", "ana@"); await page.press("#pmail", "Enter"); await page.waitForSelector("#perr2.ko:text('E-mail invalide')");
  await page.fill("#pmail", "ana@exemple.fr"); await page.press("#pmail", "Enter"); await page.waitForSelector("#perr2:text('✓ Enregistré')"); assert.equal((await prof("ana")).rappel, true);
  await page.click("#praplbl"); await page.waitForFunction(() => JSON.parse(localStorage.vb_prof_ana).rappel === false);
  for (const width of [320, 375, 1280]) { await page.setViewportSize({ width, height: 640 }); assert.equal(await page.evaluate(() => { const d = document.getElementById("dlg"); return Math.max(d.scrollWidth - d.clientWidth, d.scrollHeight - d.clientHeight); }), 0, `largeur ${width}`); }
  await page.fill("#pmail", "ana@club.fr"); await page.keyboard.press("Escape"); await page.waitForFunction(() => JSON.parse(localStorage.vb_prof_ana).email === "ana@club.fr");   // fermée sans quitter le champ
  await page.click("#me"); await page.click("#plien"); assert.ok(await page.locator("#lienurl").isVisible());
  await page.click("#addrow"); assert.ok(await page.locator("#lienurl").isHidden()); await inscrire(page, "Tom");
  await page.click("#me"); assert.equal(await page.textContent("#dlgt"), "Tom"); assert.equal(await page.inputValue("#pmail"), "");
  await page.click("#acclist [data-pick=ana]"); assert.equal(await page.textContent("#me"), "Ana ▾");
  await page.click("#me"); await page.click("#pren"); await page.click("#rnout"); assert.equal(await page.textContent("#dlgt"), "Tom"); assert.ok(await page.locator("#accbox").isHidden());
  await page.click("#pren"); await page.click("#rnout"); assert.equal(await page.textContent("#dlgt"), "Qui joue ?"); assert.ok(await page.locator("#fnom").isVisible()); assert.ok(await page.locator("#pren").isHidden());
  assert.deepEqual(erreurs, []); await ctx.close();
});

test("installation sur iPhone et Android 7 : l'icône simple, sans parler de l'appli Android", async () => {
  for (const userAgent of [IPHONE, ANDROID.replace("Android 14", "Android 7.1")]) {
    demo = true; const ctx = await nav.newContext({ userAgent, serviceWorkers: "block" }), page = await ctx.newPage();
    await page.goto(url); await page.click("#me"); assert.equal(await page.locator("#dlg .instl:visible").count(), 1);
    assert.equal(await page.textContent("#instrow"), "📲 Installer l'appli"); await page.click("#instrow");
    await page.waitForSelector("#hsteps:has-text(\"écran d'accueil\")"); assert.ok(await page.locator("#halt").isHidden()); await ctx.close();
  }
});

// ---------- même joueur sur un deuxième téléphone ----------
const REMPLI = () => ({ email: "bob@exemple.fr", anniv: "03-13", absent: 4, rappel: true });
const champs = p => p.evaluate(() => ["pjour", "pmois", "pmail", "pabs"].map(i => document.getElementById(i).value).concat(document.getElementById("prap").checked));
const pret = p => p.waitForFunction(() => document.getElementById("perr2").textContent === "Enregistrement automatique");

test("deuxième téléphone : le lien perso reprend les réponses et toutes les infos", async () => {
  demo = false; const b = faux(); b.lien = false; b.profil = REMPLI(); b.reponses.push({ cle: "bob", nom: "Bob", jour: "2027-01-11", statut: "n" });
  const { page, erreurs, ctx } = await ouvrir({ init: b.init, suite: "#moi=" + CLE }); await page.waitForSelector("#me:text('Bob')");
  await page.waitForSelector(`#list [data-k="${JOUR}"][data-v="y"][aria-pressed="true"]`); await page.waitForSelector('#list [data-k="2027-01-11"][data-v="n"][aria-pressed="true"]');
  await page.click("#me"); await pret(page); assert.deepEqual(await champs(page), ["13", "03", "bob@exemple.fr", "4", true]);
  assert.equal(await page.getAttribute("#pjs button:text-is('Lundi')", "aria-pressed"), "true"); assert.equal(b.envois.length, 0);   // lire n'écrit rien
  await page.click("#dlg [data-close]"); b.profil.anniv = "04-20"; await page.click("#me"); await page.waitForFunction(() => document.getElementById("pjour").value === "20");   // changé entre-temps sur l'autre téléphone
  assert.deepEqual(erreurs, []); await ctx.close();
});

test("deuxième téléphone : modifier un champ n'efface pas les autres, même avant la fin du chargement", async () => {
  demo = false; const b = faux(); b.profil = REMPLI(); let finir; b.profilAttente = new Promise(ok => { finir = ok; });
  const { page, erreurs, ctx } = await ouvrir({ init: b.init, suite: "#moi=" + CLE }); await page.waitForSelector("#me:text('Bob')"); await page.click("#me");
  await page.selectOption("#pjour", "20"); await page.selectOption("#pmois", "04"); await page.waitForTimeout(200); assert.equal(b.envois.length, 0);
  finir(); await page.waitForSelector("#perr2:text('✓ Enregistré')"); assert.deepEqual(await champs(page), ["20", "04", "bob@exemple.fr", "4", true]);
  assert.deepEqual(b.envois, [{ p_jeton: CLE, p_email: "bob@exemple.fr", p_anniv: "04-20", p_absent: 4, p_rappel: null }]);
  await page.fill("#pmail", ""); await page.press("#pmail", "Enter"); await page.waitForFunction(() => document.getElementById("praplbl").hidden && /✓/.test(document.getElementById("perr2").textContent));
  assert.equal(b.profil.email, null); assert.equal(b.profil.anniv, "04-20"); assert.equal(b.profil.absent, 4);   // vider un champ l'efface, lui seul
  assert.deepEqual(erreurs, []); await ctx.close();
});

test("infos illisibles (réseau) : c'est dit, et rien n'est envoyé à l'aveugle", async () => {
  demo = false; const b = faux(); b.profil = REMPLI(); b.profilPanne = true;
  const { page, ctx } = await ouvrir({ init: b.init, suite: "#moi=" + CLE }); await page.waitForSelector("#me:text('Bob')"); await page.click("#me"); await page.waitForSelector("#perr2.ko:text('Infos non chargées')");
  await page.click("#pjs button:text-is('Jeudi')"); await page.waitForSelector("#perr2.ko:text('connexion')"); assert.equal(b.envois.length, 0);
  b.profilPanne = false; await page.click("#dlg [data-close]"); await page.waitForFunction(() => !document.getElementById("dlg").open);
  await page.waitForFunction(() => [...document.querySelectorAll(".toast")].some(t => /✓ Enregistré/.test(t.textContent))); assert.deepEqual(b.profil, { email: "bob@exemple.fr", anniv: "03-13", absent: 1, rappel: true }); await ctx.close();   // renvoyé à la fermeture
});

test("fenêtres : pas de cadre jaune d'office, pas de zoom à la saisie, rien ne dépasse", async () => {
  demo = true; const { page, erreurs, ctx } = await ouvrir(); await page.click("#me"); await inscrire(page, "Ana");
  await page.click(".aide>summary"); await page.click("#admbtn"); await page.fill("#acode", "0000"); await page.click("#aform .btn"); await page.waitForSelector("#adlg:not([open])", { state: "attached" });
  // cadre réellement dessiné autour d'un bouton ou d'un champ
  const cadre = d => page.evaluate(d => { const a = document.activeElement; return d.includes(a.closest("dialog")?.id) && getComputedStyle(a).outlineStyle !== "none" ? a.id || a.className : null; }, [d]);
  const voir = async d => {
    await page.waitForSelector(`#${d}[open]`); assert.equal(await cadre(d), null, `cadre dans #${d}`);
    for (const width of [320, 375, 430]) { await page.setViewportSize({ width, height: 700 }); assert.equal(await page.evaluate(d => { const e = document.getElementById(d); return e.scrollWidth - e.clientWidth; }, d), 0, `#${d}, largeur ${width}`); }
    // iPhone : un champ de moins de 16 px fait zoomer toute la page
    assert.deepEqual(await page.evaluate(d => [...document.querySelectorAll(`#${d} input:not([type=checkbox]),#${d} select,#${d} textarea`)].filter(e => e.offsetParent && parseFloat(getComputedStyle(e).fontSize) < 16).map(e => e.id || e.outerHTML.slice(0, 60)), d), []);
    await page.click(`#${d} [data-close]`); await page.waitForSelector(`#${d}:not([open])`, { state: "attached" });
  };
  await page.click("#me"); await voir("dlg"); await page.click(`[data-edit="${JOUR}"]`); await voir("edlg");
  for (const [b, d] of [["admjou", "pdlg"], ["admvac", "vdlg"], ["admwa", "wdlg"], ["admclub", "cdlg"]]) { await page.click("#admgo"); await page.waitForSelector("#xdlg[open]"); assert.equal(await cadre("xdlg"), null); await page.click("#" + b); await page.waitForSelector(`#${d}[open]`); assert.equal(await cadre(d), null); if (d === "vdlg") { await page.click("#vadd"); await page.evaluate(() => document.activeElement.blur()); } await voir(d); }
  assert.deepEqual(erreurs, []); await ctx.close();
});
