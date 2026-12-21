// Service worker — Volley AJT : notifications « Tu viens ? » avec réponse Oui / Non directe, pastille sur l'icône.
// Réseau d'abord : la page reste toujours à jour ; la copie gardée ne sert que sans réseau.
self.window = self;
try { importScripts("config.js"); } catch (e) {}
const CFG = self.VOLLEY_CONFIG || {};
const ICONE = "icon-192.png", BADGE = "badge.png";

// Copie de secours des fichiers du site. L'adresse de la page est rangée sans ses paramètres (?rep=, ?stop=… : jetons).
const COPIE = "volley-secours";
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== self.location.origin || !u.href.startsWith(self.registration.scope)) return;
  const cle = r.mode === "navigate" ? self.registration.scope : r.url;
  e.respondWith(fetch(r).then(x => {
    if (x.ok && x.type === "basic") {
      const y = x.clone();
      e.waitUntil(caches.open(COPIE).then(async c => { await c.delete(cle, { ignoreSearch: true }); await c.put(cle, y); }).catch(() => {}));
    }
    return x;
  }).catch(async err => {
    const y = await caches.match(cle, { cacheName: COPIE });
    if (y) return y;
    throw err;
  }));
});

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

// Pastille sur l'icône de l'appli (Android, iPhone 16.4+, ordinateur) : 1 = une séance attend ta réponse
const pastille = n => { try { const N = self.navigator; return (n ? N.setAppBadge(n) : N.clearAppBadge()).catch(() => {}); } catch (e) { return Promise.resolve(); } };

self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { corps: e.data ? e.data.text() : "" }; }
  const rep = !!(d.k && d.jour);
  const opts = {
    body: d.corps || "", icon: ICONE, badge: BADGE, lang: "fr", data: d,
    tag: rep ? "s-" + d.jour + "-" + d.k : "volley", renotify: true,
    actions: rep ? [{ action: "y", title: d.oui || "✅ Oui" }, { action: "n", title: d.non || "❌ Non" }] : []
  };
  e.waitUntil(Promise.all([self.registration.showNotification(d.titre || CFG.club || "Volley", opts), rep ? pastille(1) : null]));
});

self.addEventListener("notificationclick", e => {
  const n = e.notification, d = n.data || {}, a = e.action;
  n.close();
  if ((a === "y" || a === "n") && d.k && d.jour) e.waitUntil(repondre(d, a));
  else e.waitUntil(ouvrir());
});

async function repondre(d, a) {
  try {
    const r = await fetch(CFG.supabaseUrl + "/rest/v1/rpc/reponse_push", {
      method: "POST", headers: { apikey: CFG.supabaseKey, "Content-Type": "application/json" },
      body: JSON.stringify({ p_jeton: d.k, p_jour: d.jour, p_statut: a })
    });
    const x = await r.json();
    if (!r.ok || !x || !x.ok) throw new Error((x && x.erreur) || r.status);
    await Promise.all([pastille(0), self.registration.showNotification(a === "y" ? (d.fy || "✅ C'est noté !") : (d.fn || "👌 C'est noté !"),
      { body: x.nom ? "Réponse de " + x.nom + " enregistrée." : "", icon: ICONE, badge: BADGE, tag: "s-" + d.jour + "-" + d.k, silent: true, data: {} })]);
    (await self.clients.matchAll({ type: "window" })).forEach(c => c.postMessage({ type: "maj" }));
    // la confirmation s'efface seule au bout de quelques secondes
    setTimeout(async () => { (await self.registration.getNotifications({ tag: "s-" + d.jour + "-" + d.k })).forEach(x => x.close()); }, 8000);
  } catch (err) {
    // hors connexion ou lien périmé : on ouvre la page pour répondre
    return ouvrir();
  }
}

async function ouvrir() {
  const url = new URL("./", self.registration.scope).href;
  const L = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const c = L.find(x => x.url.startsWith(url));
  if (c) { await c.focus().catch(() => {}); c.postMessage({ type: "maj" }); return; }
  return self.clients.openWindow(url);
}
