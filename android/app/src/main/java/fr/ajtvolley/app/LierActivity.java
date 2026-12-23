package fr.ajtvolley.app;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.TextView;

/** Relie le widget au joueur : autorisation sur le site, puis pose du widget. */
public final class LierActivity extends Activity {
    private Donnees d; private TextView texte; private Button bouton; private boolean occupe;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        setContentView(R.layout.lier);
        d = new Donnees(this); texte = findViewById(R.id.texte); bouton = findViewById(R.id.bouton);
        findViewById(R.id.fermer).setOnClickListener(v -> finish());
        montrer();
    }

    @Override protected void onResume() {   // retour du site : l'autorisation est-elle donnée ?
        super.onResume();
        if (d.code() != null) fond(() -> { if (d.verifier()) { try { d.actualiser(); } catch (Exception e) { Actualisation.lancer(this); } } });
    }

    private void montrer() {
        bouton.setVisibility(View.VISIBLE); bouton.setEnabled(!occupe);
        if (!d.relie()) {
            texte.setText(d.code() == null ? R.string.lier_explication : R.string.lier_attente);
            bouton.setText(R.string.autoriser);
            bouton.setOnClickListener(v -> fond(() -> { String c = d.demander(); runOnUiThread(() -> startActivity(SiteActivity.autoriser(this, c))); }));
            return;
        }
        AppWidgetManager m = getSystemService(AppWidgetManager.class);
        boolean pose = WidgetVolley.pose(this), possible = m.isRequestPinAppWidgetSupported();
        texte.setText(getString(pose ? R.string.lier_fini : possible ? R.string.lier_poser : R.string.lier_poser_main, d.nom()));
        bouton.setText(R.string.poser);
        bouton.setVisibility(!pose && possible ? View.VISIBLE : View.GONE);
        bouton.setOnClickListener(v -> m.requestPinAppWidget(new ComponentName(this, WidgetVolley.class), null, null));
    }

    private interface Travail { void faire() throws Exception; }
    private void fond(Travail t) {
        if (occupe) return;
        occupe = true; bouton.setEnabled(false);
        new Thread(() -> {
            boolean ok = true;
            try { t.faire(); } catch (Exception e) { ok = false; }
            WidgetVolley.dessiner(this, null);
            boolean fait = ok;
            runOnUiThread(() -> { occupe = false; if (isDestroyed()) return; montrer(); if (!fait) texte.setText(R.string.reseau); });
        }).start();
    }
}
