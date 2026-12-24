package fr.ajtvolley.app;

import android.app.Activity;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import org.json.JSONArray;
import org.json.JSONObject;

/** Version d'essai seulement : dessine le widget avec des réponses inventées (non relié, relié, a répondu, grand). */
public final class ApercuActivity extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        SharedPreferences p = getSharedPreferences("volley", MODE_PRIVATE);
        p.edit().clear().commit();
        Donnees d = new Donnees(this);
        LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setPadding(8, 60, 8, 8); l.setBackgroundColor(0xFF888888); setContentView(l);
        LinearLayout r = new LinearLayout(this); l.addView(r);
        try {
            poser(r, WidgetVolley.vue(this, d, WidgetVolley.Taille.PETIT), 165, 165);
            String j = d.prochaines(java.time.ZonedDateTime.now(Donnees.PARIS)).get(0).jour.toString();
            JSONObject v = new JSONObject().put("oui", new JSONObject().put(j, new JSONArray("[\"Bastien\",\"Camille\",\"Nadia\",\"Olivier\"]"))).put("moi", new JSONObject());
            p.edit().putString("cle", "x").putString("nom", "Paul").putLong("le", 1).putString("donnees", v.toString()).commit();
            poser(r, WidgetVolley.vue(this, d, WidgetVolley.Taille.PETIT), 165, 165);
            LinearLayout r3 = new LinearLayout(this); l.addView(r3);
            poser(r3, WidgetVolley.vue(this, d, WidgetVolley.Taille.LARGE), 229, 90);   // tailles relevées sur un vrai téléphone
            poser(r3, WidgetVolley.vue(this, d, WidgetVolley.Taille.MINI), 62, 90);
            poser(r3, WidgetVolley.vue(this, d, WidgetVolley.Taille.HAUTE), 62, 150);
            LinearLayout r4 = new LinearLayout(this); l.addView(r4);
            poser(r4, WidgetVolley.vue(this, d, WidgetVolley.Taille.DEUX), 130, 78);
            poser(r4, WidgetVolley.vue(this, d, WidgetVolley.Taille.LIGNE), 110, 56);
            v.getJSONObject("moi").put(j, "y"); p.edit().putString("donnees", v.toString()).commit();
            poser(r4, WidgetVolley.vue(this, d, WidgetVolley.Taille.COLONNE), 50, 110);
            poser(r4, WidgetVolley.vue(this, d, WidgetVolley.Taille.MINI), 50, 74);
            LinearLayout r5 = new LinearLayout(this); l.addView(r5);
            poser(r5, WidgetVolley.vue(this, d, WidgetVolley.Taille.LARGE), 183, 78);
            poser(r5, WidgetVolley.vue(this, d, WidgetVolley.Taille.LONGUE), 170, 56);
            LinearLayout r6 = new LinearLayout(this); l.addView(r6);
            poser(r6, WidgetVolley.vue(this, d, WidgetVolley.Taille.AISE), 187, 107);
            LinearLayout r2 = new LinearLayout(this); l.addView(r2);
            poser(r2, WidgetVolley.vue(this, d, WidgetVolley.Taille.BAS), 130, 100);
            d.choisir(j, "n"); poser(r2, WidgetVolley.vue(this, d, WidgetVolley.Taille.PETIT), 200, 150); p.edit().remove("attente").commit();
            poser(l, WidgetVolley.vue(this, d, WidgetVolley.Taille.GRAND), 300, 270);
        } catch (Exception e) { throw new IllegalStateException(e); }
        p.edit().clear().commit();
    }
    private void poser(LinearLayout l, android.widget.RemoteViews v, int w, int h) {
        FrameLayout f = new FrameLayout(this); float k = getResources().getDisplayMetrics().density;
        LinearLayout.LayoutParams q = new LinearLayout.LayoutParams((int) (w * k), (int) (h * k)); q.setMargins(8, 8, 8, 8);
        l.addView(f, q); f.addView(v.apply(this, f));
    }
}
