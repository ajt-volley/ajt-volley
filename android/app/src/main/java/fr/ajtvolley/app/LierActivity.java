package fr.ajtvolley.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.TextView;
import com.google.androidbrowserhelper.trusted.TwaProviderPicker;

/** Relie le widget au joueur : autorisation sur le site, puis pose du widget. */
public final class LierActivity extends Activity {
    private Donnees d; private TextView texte; private Button bouton, autre; private boolean occupe;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        setContentView(R.layout.lier);
        d = new Donnees(this); texte = findViewById(R.id.texte); bouton = findViewById(R.id.bouton); autre = findViewById(R.id.autre);
        findViewById(R.id.fermer).setOnClickListener(v -> finish());
        montrer();
    }

    @Override protected void onResume() {   // retour du site : l'autorisation est-elle donnée ?
        super.onResume();
        if (d.code() != null) fond(() -> { if (d.verifier()) { try { d.actualiser(); } catch (Exception e) { Actualisation.lancer(this); } } }, null);
    }

    private void montrer() {
        bouton.setVisibility(View.VISIBLE); bouton.setEnabled(!occupe);
        autre.setVisibility(!d.relie() && d.code() != null ? View.VISIBLE : View.GONE); autre.setEnabled(!occupe);
        autre.setOnClickListener(v -> autoriser(true));
        if (!d.relie()) {
            if (d.code() == null) texte.setText(R.string.lier_explication); else texte.setText(getString(R.string.lier_attente, nomNavigateur()));
            bouton.setText(R.string.autoriser);
            bouton.setOnClickListener(v -> autoriser(false));
            return;
        }
        AppWidgetManager m = getSystemService(AppWidgetManager.class);
        boolean pose = WidgetVolley.pose(this), possible = m.isRequestPinAppWidgetSupported();
        texte.setText(getString(pose ? R.string.lier_fini : possible ? R.string.lier_poser : R.string.lier_poser_main, d.nom()));
        bouton.setText(R.string.poser);
        bouton.setVisibility(!pose && possible ? View.VISIBLE : View.GONE);
        bouton.setOnClickListener(v -> m.requestPinAppWidget(new ComponentName(this, WidgetVolley.class), null, null));
    }

    private void autoriser(boolean choisir) {
        String[] code = new String[1];
        fond(() -> code[0] = d.demander(), () -> { if (!ouvrir(Uri.parse(d.site() + "?appli=1#widget=" + code[0]), choisir)) texte.setText(getString(R.string.sans_navigateur, d.site())); });
    }

    /** Ouvre la demande directement dans le navigateur qui sert aussi à l'icône de l'appli : c'est là que le joueur a son prénom.
     *  Ne pas passer par SiteActivity : si le site est déjà ouvert (ou en train de s'ouvrir), elle se ferme sans rien afficher. */
    private boolean ouvrir(Uri adresse, boolean choisir) {
        Intent i = new Intent(Intent.ACTION_VIEW, adresse).addCategory(Intent.CATEGORY_BROWSABLE);
        if (choisir) return lancer(Intent.createChooser(i, getString(R.string.autre)));
        Bundle onglet = new Bundle(); onglet.putBinder("android.support.customtabs.extra.SESSION", null);   // fermer l'onglet ramène ici
        String n = navigateur();
        return n != null && lancer(new Intent(i).setPackage(n).putExtras(onglet)) || lancer(i);
    }
    private boolean lancer(Intent i) {
        try { startActivity(i); return true; } catch (ActivityNotFoundException | SecurityException e) { return false; }
    }
    private String navigateur() { return TwaProviderPicker.pickProvider(getPackageManager()).provider; }
    private String nomNavigateur() {
        try { PackageManager m = getPackageManager(); return m.getApplicationLabel(m.getApplicationInfo(navigateur(), 0)).toString(); }
        catch (Exception e) { return getString(R.string.navigateur); }
    }

    private interface Travail { void faire() throws Exception; }
    /** apres : sur l'écran, seulement si le travail a réussi. */
    private void fond(Travail t, Runnable apres) {
        if (occupe) return;
        occupe = true; bouton.setEnabled(false); bouton.setText(R.string.patience); autre.setEnabled(false);
        new Thread(() -> {
            boolean ok = true;
            try { t.faire(); } catch (Exception e) { ok = false; }
            WidgetVolley.dessiner(this);
            boolean fait = ok;
            runOnUiThread(() -> { occupe = false; if (isDestroyed()) return; montrer(); if (!fait) texte.setText(R.string.reseau); else if (apres != null) apres.run(); });
        }).start();
    }
}
