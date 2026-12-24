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
            poser(r, d, 180, 165); poser(r, d, 235, 165);   // pas encore relié
            java.util.List<Donnees.Seance> S = d.prochaines(java.time.ZonedDateTime.now(Donnees.PARIS));
            String j = S.get(0).jour.toString();
            JSONObject v = new JSONObject().put("oui", new JSONObject().put(j, new JSONArray("[\"Bastien\",\"Camille\",\"Nadia\",\"Olivier\"]")).put(S.get(2).jour.toString(), new JSONArray("[\"Nadia\"]"))).put("moi", new JSONObject());
            p.edit().putString("cle", "x").putString("nom", "Paul").putLong("le", 1).putString("donnees", v.toString()).commit();
            if (getIntent().getBooleanExtra("grand", false)) {   // widget agrandi, dimensions relevées sur un vrai téléphone
                v.getJSONObject("moi").put(j, "y").put(S.get(1).jour.toString(), "n"); p.edit().putString("donnees", v.toString()).commit();
                l.removeAllViews();
                LinearLayout a = new LinearLayout(this); l.addView(a); poser(a, d, 149, 320); poser(a, d, 235, 320);
                p.edit().putInt("derniere", 99).commit();   // avec une mise à jour à signaler
                LinearLayout b2 = new LinearLayout(this); l.addView(b2); poser(b2, d, 405, 440);
                LinearLayout c = new LinearLayout(this); l.addView(c); poser(c, d, 180, 190); poser(c, d, 215, 140);
                p.edit().clear().commit(); return;
            }
            LinearLayout r3 = new LinearLayout(this); l.addView(r3);
            poser(r3, d, 229, 90); poser(r3, d, 62, 90); poser(r3, d, 62, 150);   // tailles relevées sur un vrai téléphone
            LinearLayout r4 = new LinearLayout(this); l.addView(r4);
            poser(r4, d, 130, 78); poser(r4, d, 110, 56);
            v.getJSONObject("moi").put(j, "y"); p.edit().putString("donnees", v.toString()).commit();
            poser(r4, d, 50, 110); poser(r4, d, 50, 74);
            LinearLayout r5 = new LinearLayout(this); l.addView(r5); poser(r5, d, 183, 78); poser(r5, d, 170, 56);
            LinearLayout r6 = new LinearLayout(this); l.addView(r6); p.edit().putInt("derniere", 99).commit(); poser(r6, d, 187, 107); poser(r6, d, 183, 78); p.edit().remove("derniere").commit(); poser(r6, d, 130, 100);
            d.choisir(j, "n"); poser(l, d, 187, 107); p.edit().remove("attente").commit();
        } catch (Exception e) { throw new IllegalStateException(e); }
        p.edit().clear().commit();
    }
    private void poser(LinearLayout l, Donnees d, int w, int h) {
        android.widget.RemoteViews v = WidgetVolley.vue(this, d, w, h);
        FrameLayout f = new FrameLayout(this); float k = getResources().getDisplayMetrics().density;
        LinearLayout.LayoutParams q = new LinearLayout.LayoutParams((int) (w * k), (int) (h * k)); q.setMargins(8, 8, 8, 8);
        l.addView(f, q); f.addView(v.apply(this, f));
    }
}
