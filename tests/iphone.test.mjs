// Le site dans le VRAI Safari d'un iPhone simulé par Apple (iphone.yml, machine macOS), avec la vraie base (supabase.sql sur un PostgreSQL vide).
// Scénario : un joueur a tout rempli sur son premier téléphone, puis ouvre son lien perso sur l'iPhone. Prénoms inventés.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { spawn, execFileSync } from "node:child_process";
import { creerCalendrier, addD } from "../js/calendrier.js";

const BASE = process.env.BASE_TEST || "";
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(BASE)) throw new Error("BASE_TEST doit être une base locale et vide : ces tests effacent tout");
const RACINE = path.resolve(import.meta.dirname, ".."), CAPTURES = path.join(RACINE, "captures");
const lire = f => fs.readFileSync(path.join(RACINE, f), "utf8"), attendre = ms => new Promise(ok => setTimeout(ok, ms));
const psql = (...a) => execFileSync("psql", [BASE, "-qXAt", "-v", "ON_ERROR_STOP=1", ...a], { encoding: "utf8" }).trim();
const lit = v => v == null ? "null" : typeof v === "object" ? `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb` : typeof v === "string" ? `'${v.replace(/'/g, "''")}'` : typeof v === "number" ? `'${v}'` : String(v);
/** Fonction de la base appelée comme par la page : rôle anon, paramètres nommés. */
const rpc = (f, a = {}) => { if (!/^\w+$/.test(f) || Object.keys(a).some(k => !/^\w+$/.test(k))) throw new Error("nom"); return psql("-c", "set role anon", "-c", `select to_json(public.${f}(${Object.entries(a).map(([k, v]) => `${k} => ${lit(v)}`).join(", ")}))`); };

// ---------- serveur : fichiers du site + fonctions de la base, aux mêmes adresses que Supabase ----------
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
let coupe = false, url, pilote;
const TEMOIN = `<!doctype html><meta name="viewport" content="width=device-width"><button id="b" style="margin:200px 100px;width:150px;height:60px">Témoin</button><script>window.vus=[];for(const e of ["touchstart","touchend","touchcancel","contextmenu","selectstart","click"])addEventListener(e,()=>vus.push(e+" "+Math.round(performance.now())),true)</script>`;
const serveur = http.createServer(async (q, r) => {
  if (coupe) return q.socket.destroy();
  if (q.url === "/temoin") return r.writeHead(200, { "Content-Type": "text/html" }).end(TEMOIN);
  const f = q.url.split("?")[0].replace(/\/$/, "/index.html");
  if (f === "/rest/v1/vacances") return r.writeHead(200, { "Content-Type": "application/json" }).end("[]");
  if (f.startsWith("/rest/v1/rpc/")) {
    let corps = ""; for await (const x of q) corps += x;
    try { const j = rpc(f.slice(13), JSON.parse(corps || "{}")); return r.writeHead(200, { "Content-Type": "application/json" }).end(j || "null"); }
    catch (e) { console.log("échec", f, String(e.stderr || e.message).slice(0, 300)); return r.writeHead(400, { "Content-Type": "application/json" }).end('{"code":"ESSAI","message":"essai"}'); }
  }
  const p = path.join(RACINE, path.normalize(f)); if (!fs.existsSync(p)) return r.writeHead(404).end();
  r.writeHead(200, { "Content-Type": MIME[path.extname(p)] || "text/plain", "Cache-Control": "no-store" });
  r.end(f === "/config.js" ? lire("config.js").replace(/supabaseUrl: ".*?"/, `supabaseUrl: "${url.slice(0, -1)}"`) : fs.readFileSync(p));
});

// ---------- Safari, par le protocole WebDriver (safaridriver, fourni par Apple) ----------
const PORT = 4723; let session = "";
async function wd(methode, chemin, corps) {
  const r = await fetch(`http://localhost:${PORT}${chemin}`, { method: methode, body: corps ? JSON.stringify(corps) : methode === "POST" ? "{}" : undefined, headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(240000) });
  const x = await r.json(); if (!r.ok) throw new Error(`${chemin} : ${x.value?.error} ${x.value?.message}`); return x.value;
}
const js = (script, ...args) => wd("POST", `${session}/execute/sync`, { script, args });
const aller = u => wd("POST", `${session}/url`, { url: u });
const el = async css => Object.values(await wd("POST", `${session}/element`, { using: "css selector", value: css }))[0];
/**
 * Active un bouton ou un champ comme le ferait un doigt : il doit être visible, actif et au premier plan (rien par-dessus), puis reçoit un clic.
 * Le geste lui-même n'est pas simulé : sur les machines de GitHub, trop lentes, safaridriver garde le doigt posé 2 à 3 s, donc aucun clic, même sur une page nue (voir « témoin ») ; son clavier n'écrit rien non plus.
 */
async function toucher(css) {
  await voir(`document.querySelector(${JSON.stringify(css)})`);
  const r = await js(`const e=document.querySelector(arguments[0]);e.scrollIntoView({block:"center",behavior:"instant"});const b=e.getBoundingClientRect(),v=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
    if(!b.width||!b.height)return "invisible";if(e.disabled)return "inactif";if(!v||!(e===v||e.contains(v)||v.closest("label")?.contains(e)))return "caché par "+(v?v.id||v.className||v.tagName:"le bord de l'écran");e.click();return "ok"`, css);
  if (r !== "ok") { await photo("echec"); throw new Error(`${css} : ${r}`); }
}
const photo = async nom => fs.writeFileSync(path.join(CAPTURES, nom + ".png"), Buffer.from(await wd("GET", `${session}/screenshot`), "base64"));
/** Attend qu'une expression soit vraie dans la page. */
async function voir(expr, quoi = expr) { for (let i = 0; i < 80; i++) { if (await js(`return !!(${expr})`).catch(() => false)) return; await attendre(250); } await photo("echec").catch(() => {}); throw new Error("jamais vu : " + quoi); }

let cle, s1, s2;
before(async () => {
  fs.mkdirSync(CAPTURES, { recursive: true });
  for (const f of ["tests/preparer-base.sql", "supabase.sql"]) psql("--single-transaction", "-f", path.join(RACINE, f));
  await new Promise(ok => serveur.listen(0, ok)); url = `http://localhost:${serveur.address().port}/`;
  // premier téléphone : inscription, réponses et infos
  const ctx = { window: {} }; vm.runInNewContext(lire("config.js"), ctx);
  const cal = creerCalendrier(ctx.window.VOLLEY_CONFIG), jours = []; let d = addD(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }), 1);
  for (let i = 0; i < 200 && jours.length < 2; i++, d = addD(d, 1)) if (cal.prevu(d).on) jours.push(d);
  [s1, s2] = jours; const club = psql("-c", "select code from club");
  cle = JSON.parse(rpc("inscrire", { p_nom: "Zoé", p_acces: club })).jeton;
  assert.ok(JSON.parse(rpc("repondre", { p_jeton: cle, p_liste: [{ jour: s1, statut: "y" }, { jour: s2, statut: "n" }] })).ok);
  assert.ok(JSON.parse(rpc("joueur_profil", { p_jeton: cle, p_email: "zoe@exemple.fr", p_anniv: "03-13", p_absent: 4, p_rappel: true })).ok);
  pilote = spawn("safaridriver", ["-p", String(PORT)], { stdio: "inherit" }); await attendre(3000);
  let v; for (let i = 0; ; i++) try { v = await wd("POST", "/session", { capabilities: { alwaysMatch: { browserName: "Safari", platformName: "iOS", "safari:useSimulator": true, "safari:deviceType": "iPhone", ...(process.env.IPHONE_UDID ? { "safari:deviceUDID": process.env.IPHONE_UDID } : {}) } } }); break; } catch (e) { console.log(e.message); if (i > 5) throw e; await attendre(10000); }
  session = "/session/" + v.sessionId; console.log("Safari", v.capabilities.browserVersion, "iOS", v.capabilities["safari:platformVersion"], v.capabilities["safari:deviceName"] || "");
}, { timeout: 900000 });
after(async () => { if (session) await wd("DELETE", session).catch(() => {}); pilote?.kill(); serveur.closeAllConnections(); serveur.close(); });

const bouton = (s, v) => `#list [data-k="${s}"][data-v="${v}"]`, presse = (s, v) => `document.querySelector('${bouton(s, v)}')?.getAttribute("aria-pressed")==="true"`;
const mois = async s => { for (let i = 0; i < 3 && !await js("return !!document.querySelector(arguments[0])", bouton(s, "y")); i++) { await toucher("#next"); await attendre(800); } };
const champs = () => js('return ["pjour","pmois","pmail","pabs"].map(i=>document.getElementById(i).value).concat(document.getElementById("prap").checked)');
const reponse = s => psql("-c", `select statut from reponses where cle = 'zoé' and jour = '${s}'`);
const depasse = () => js("return document.documentElement.scrollWidth-innerWidth"), zoom = () => js("return visualViewport.scale");

// Page nue, sans rien du site : dit si cette machine sait simuler un vrai toucher. Information seulement.
test("témoin : geste du doigt simulé par safaridriver", { timeout: 120000 }, async t => {
  await aller(url + "temoin"); for (let i = 0; i < 2; i++) { await wd("POST", `${session}/element/${await el("#b")}/click`).catch(e => t.diagnostic(e.message)); await attendre(2500); }
  t.diagnostic("page nue, 2 touchers : " + JSON.stringify(await js("return vus")));
});
test("lien perso ouvert sur l'iPhone : prénom, Oui et Non repris", { timeout: 300000 }, async () => {
  await aller(url + "#moi=" + cle); await voir('document.getElementById("me").textContent.includes("Zoé")'); assert.ok(!(await wd("GET", `${session}/url`)).includes(cle));
  await mois(s1); await voir(presse(s1, "y"), "Oui repris"); await photo("1-reponses");
  await mois(s2); await voir(presse(s2, "n"), "Non repris"); assert.equal(await depasse(), 0);
});
test("fenêtre du joueur : infos reprises, sans cadre jaune ni zoom", { timeout: 300000 }, async () => {
  await toucher("#me"); await voir('document.getElementById("pmail").value'); assert.deepEqual(await champs(), ["13", "03", "zoe@exemple.fr", "4", true]);
  assert.equal(await js('const s=getComputedStyle(document.activeElement);return document.activeElement.id==="pren"||s.outlineStyle!=="none"'), false); await photo("2-infos");
  assert.equal(await js('return getComputedStyle(document.getElementById("pmail")).fontSize'), "16px");
});
test("changer « Mes jours » sur l'iPhone garde l'anniversaire et l'e-mail", { timeout: 300000 }, async () => {
  await toucher('#pjs button[data-v=""]'); await voir('/✓ Enregistré/.test(document.getElementById("perr2").textContent)');
  assert.equal(psql("-c", "select concat_ws('|', email, anniv, coalesce(absent::text, 'aucun'), rappel) from profils where cle = 'zoé'"), "zoe@exemple.fr|03-13|aucun|t");
  await toucher("#dlg [data-close]"); await voir('!document.getElementById("dlg").open');
});
test("répondre depuis l'iPhone : enregistré dans la base, gardé après rechargement", { timeout: 300000 }, async () => {
  await mois(s2); await toucher(bouton(s2, "y")); await voir(presse(s2, "y")); for (let i = 0; i < 40 && reponse(s2) !== "y"; i++) await attendre(250);
  assert.equal(reponse(s2), "y"); assert.equal(reponse(s1), "y");
  await aller(url); await voir('document.getElementById("me").textContent.includes("Zoé")'); await mois(s2); await voir(presse(s2, "y"));
});
test("sans réseau : la page s'ouvre avec les dernières réponses, puis se débloque", { timeout: 300000 }, async () => {
  await aller(url); await voir("navigator.serviceWorker.controller", "service worker actif"); await aller(url); await mois(s1); await voir(presse(s1, "y")); await attendre(1500);
  coupe = true; serveur.closeAllConnections(); await aller(url); await voir('/Hors connexion/.test(document.getElementById("msg").textContent)'); await photo("4-hors-reseau");
  coupe = false; await js("document.dispatchEvent(new Event('visibilitychange'))"); await voir(`${presse(s1, "y")}&&!document.querySelector('${bouton(s1, "y")}').disabled`);
});
test("chaque aide et fenêtre tient dans l'écran de l'iPhone", { timeout: 300000 }, async () => {
  await toucher("#me"); await voir('document.getElementById("dlg").open'); await toucher("#instrow"); await voir('document.getElementById("hdlg").open');
  assert.match(await js('return document.getElementById("hsteps").textContent'), /Partager.*Sur l'écran d'accueil/s); assert.equal(await js('const d=document.getElementById("hdlg");return d.scrollWidth-d.clientWidth'), 0); await photo("5-installer");
  await toucher("#hdlg [data-close]"); await js('document.querySelector("details.aide").open=true'); assert.equal(await depasse(), 0);
  // administration : calendrier avec ses champs de date, propres à Safari
  psql("-c", "select definir_code_admin('code-admin')"); await toucher("#admbtn"); await voir('document.getElementById("adlg").open');
  await js('const e=document.getElementById("acode");e.focus();e.value="code-admin";e.dispatchEvent(new Event("input",{bubbles:true}))'); assert.equal(await zoom(), 1); await photo("3-saisie"); await toucher("#aform .btn"); await voir('!document.getElementById("adlg").open');
  await toucher("#admbtn"); await toucher("#admvac"); await voir('document.getElementById("vdlg").open'); await toucher("#vadd"); await attendre(800);
  assert.equal(await js('const d=document.getElementById("vdlg");return d.scrollWidth-d.clientWidth'), 0);
  assert.deepEqual(await js('return [...document.querySelectorAll("#vdlg .vd")].map(l=>[...l.querySelectorAll("input")].map(i=>i.getBoundingClientRect())).filter(([a,b])=>a.right>b.left||b.right>document.querySelector("#vdlg .vrow").getBoundingClientRect().right).length'), 0, "dates qui se chevauchent"); assert.equal(await zoom(), 1); await photo("6-calendrier");
});
