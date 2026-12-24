// Aperçus des 4 formats du widget dans la liste d'Android : tirés des vraies présentations (res/layout), remplies avec des réponses inventées.
// Appelé par preparer.mjs → app/genere/res/layout/apercu_*.xml. Images pour Android 8 à 11 : res/drawable-nodpi/apercu_*.webp (dessinées par essai.py).
const SEANCES = [   // jour, présents, prénoms, réponse
  ["Lun. 12 oct.", 6, "Camille, Hugo, Léa, Nadia, Olivier, Bastien", "y"],
  ["Jeu. 15 oct.", 4, "Camille, Hugo, Nadia, Olivier", "n"],
  ["Lun. 19 oct.", 5, "Léa, Hugo, Nadia, Bastien, Camille", "y"],
  ["Jeu. 22 oct.", 3, "Olivier, Léa, Bastien", ""],
  ["Lun. 26 oct.", 2, "Nadia, Hugo", ""],
  ["Jeu. 29 oct.", 2, "Camille, Léa", ""],
  ["Lun. 2 nov.", 1, "Nadia", ""],
];
const HEURE = "17h30", presents = n => n + (n > 1 ? " présents" : " présent");

/** Change des attributs de l'élément `id` ; erreur si la présentation ne l'a plus. */
function regler(xml, id, attributs) {
  let vu = 0;
  const r = xml.replace(new RegExp(`<\\w+ [^>]*android:id="@\\+id/${id}"[^>]*>`, "g"), b => {
    vu++;
    for (const [a, v] of Object.entries(attributs)) {
      b = b.replace(new RegExp(` android:${a}="[^"]*"`), "");
      b = b.replace(/\s*(\/?)>$/, (_, f) => ` android:${a}="${v}"${f && " /"}>`);
    }
    return b;
  });
  if (vu !== 1) throw new Error(`Aperçu du widget : « ${id} » trouvé ${vu} fois.`);
  return r;
}
function boutons(xml, moi) {   // mêmes couleurs que bouton() dans WidgetVolley.java
  xml = regler(xml, "reponses", { visibility: "visible" });
  for (const [id, s, mot] of [["oui", "y", "✓ Oui"], ["non", "n", "✕ Non"]]) {
    const choisi = moi === s;
    xml = regler(xml, id, { text: choisi ? mot : mot.slice(2), background: "@drawable/bouton_" + (choisi ? "plein" : moi ? "calme" : "blanc"), textColor: "@color/" + (choisi || !moi ? "sur_clair" : "encre") });
  }
  return xml;
}
function mini(lire) {
  const [jour, n, , moi] = SEANCES[0];
  let x = regler(lire("widget_ligne"), "date", { text: "🏐 " + jour });
  x = regler(x, "horaires", { text: `${HEURE} · ${presents(n)}`, visibility: "visible" });
  return regler(boutons(x, moi), "action", { visibility: "gone" });
}
function liste(lire, etroite, lignes) {
  let x = regler(lire("widget_liste"), "titre", { text: etroite ? `🏐 Volley · ${HEURE}` : "🏐 Volley AJT" });
  x = regler(regler(x, "dans", { text: etroite ? "" : "Demain" }), "action", { visibility: "gone" });
  const seances = SEANCES.slice(0, lignes).map(([jour, n, noms, moi], i) => {
    let r = lire(etroite ? "widget_seance_etroite" : "widget_seance").replace(/<!--.*?-->\s*/gs, "").replace(/ xmlns:android="[^"]*"/, "");
    if (etroite) r = regler(regler(r, "date", { text: jour.replace(/ \S+$/, "") }), "presents", { text: presents(n) });
    else {
      r = regler(regler(regler(r, "date", { text: jour }), "horaires", { text: `${HEURE} · ${presents(n)}` }), "noms", { text: noms });
      if (!i) r = regler(r, "trait", { visibility: "invisible" });
    }
    return boutons(r, moi);
  });
  return x.replace(/(<LinearLayout [^>]*@\+id\/seances"[^>]*?) \/>/, (_, b) => b + ">\n" + seances.join("") + "</LinearLayout>");
}

/** lire(nom) → texte de res/layout/<nom>.xml. Nombre de séances = Taille.lignes à la hauteur habituelle du format. */
export function apercus(lire) {
  const sansId = x => x.replace(/ android:id="[^"]*"/g, "");   // inutiles dans un aperçu ; répétés à chaque séance, Android les refuse
  return { apercu_mini: sansId(mini(lire)), apercu_colonne: sansId(liste(lire, true, 4)), apercu_liste: sansId(liste(lire, false, 4)), apercu_grand: sansId(liste(lire, false, 7)) };
}
