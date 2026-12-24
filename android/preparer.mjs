// Prépare les fichiers générés de l'appli Android : réglages repris de config.js (source unique), icône du site et aperçus du widget.
// Usage : node android/preparer.mjs
import fs from "node:fs";
import vm from "node:vm";
import { lireCreneaux } from "../js/calendrier.js";
import { apercus } from "./apercus.mjs";

const ici = f => new URL(f, import.meta.url), w = {};
vm.runInNewContext(fs.readFileSync(ici("../config.js"), "utf8"), { window: w });
const c = w.VOLLEY_CONFIG, essai = process.env.ESSAI_URL;   // apk.yml, propositions : serveur d'essai au lieu du vrai
if (!c.supabaseUrl || !c.supabaseKey) throw new Error("config.js : supabaseUrl / supabaseKey vides.");
fs.mkdirSync(ici("app/genere/assets/"), { recursive: true });
fs.mkdirSync(ici("app/genere/res/drawable-nodpi/"), { recursive: true });
fs.writeFileSync(ici("app/genere/assets/config.json"), JSON.stringify({
  url: essai || c.supabaseUrl, site: essai ? essai + "/site/" : "https://ajt-volley.github.io/ajt-volley/", maj: essai ? essai + "/maj/latest" : "https://github.com/ajt-volley/ajt-volley/releases/latest", cle: c.supabaseKey, ponts: c.ponts !== false, creneaux: lireCreneaux(c),
  vacances: (c.vacances || []).map(v => [v.debut, v.fin]) }));
fs.copyFileSync(ici("../icon-maskable.png"), ici("app/genere/res/drawable-nodpi/icone.png"));
fs.mkdirSync(ici("app/genere/res/layout/"), { recursive: true });
for (const [nom, xml] of Object.entries(apercus(n => fs.readFileSync(ici(`app/src/main/res/layout/${n}.xml`), "utf8")))) fs.writeFileSync(ici(`app/genere/res/layout/${nom}.xml`), xml);
console.log("Réglages, icône et aperçus prêts.");
