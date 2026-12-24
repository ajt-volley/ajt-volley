package fr.ajtvolley.app;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.widget.Button;
import android.widget.TextView;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Met l'appli à jour sans passer par le navigateur. Android vérifie lui-même que le nouveau fichier a la même signature. */
public final class MajActivity extends Activity {
    static MajActivity ouverte;   // écran visible, pour y afficher un échec (MajRecue)
    private Donnees d; private TextView texte; private Button bouton; private boolean occupe, veut;   // veut : partie dans les réglages, à reprendre au retour

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        setContentView(R.layout.lier);
        d = new Donnees(this); texte = findViewById(R.id.texte); bouton = findViewById(R.id.bouton);
        findViewById(R.id.autre).setVisibility(View.GONE);
        findViewById(R.id.fermer).setOnClickListener(v -> finish());
        veut = b != null && b.getBoolean("veut");   // Android peut arrêter l'appli quand on change l'autorisation
        if (!veut) chercher();
    }
    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); b.putBoolean("veut", veut); }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); if (!occupe) chercher(); }
    @Override protected void onResume() {
        super.onResume(); ouverte = this;
        if (veut && getPackageManager().canRequestPackageInstalls()) installer();
        else if (!occupe) montrer();
    }
    @Override protected void onDestroy() { if (ouverte == this) ouverte = null; super.onDestroy(); }

    private void montrer() {
        bouton.setVisibility(View.VISIBLE); bouton.setEnabled(true);
        if (!d.maj()) {
            texte.setText(getString(R.string.maj_a_jour, d.version())); bouton.setText(R.string.maj_site);
            bouton.setOnClickListener(v -> { startActivity(new Intent(this, SiteActivity.class)); finish(); });
        } else if (veut) {
            texte.setText(R.string.maj_autoriser); bouton.setText(R.string.maj_reglages);
            bouton.setOnClickListener(v -> reglages());
        } else {
            texte.setText(getString(R.string.maj_prete, d.derniere())); bouton.setText(R.string.maj_bouton);
            bouton.setOnClickListener(v -> { if (getPackageManager().canRequestPackageInstalls()) installer(); else { veut = true; montrer(); } });
        }
    }
    private void reglages() {
        try { startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); }
        catch (ActivityNotFoundException e) { startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS)); }
    }

    private void chercher() { fond(R.string.maj_cherche, () -> d.chercherMaj(true), R.string.reseau); }
    private void installer() { veut = false; fond(R.string.maj_telecharge, this::telecharger, R.string.reseau); }

    /** Télécharge dans l'installateur d'Android, qui demande ensuite confirmation (MajRecue). */
    private void telecharger() throws IOException {
        PackageInstaller pi = getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams q = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        q.setAppPackageName(getPackageName());
        int id = pi.createSession(q);
        try (PackageInstaller.Session s = pi.openSession(id)) {
            HttpURLConnection h = (HttpURLConnection) new URL(d.apk()).openConnection();
            try {
                h.setConnectTimeout(8000); h.setReadTimeout(15000);
                if (h.getResponseCode() != 200) throw new IOException("http " + h.getResponseCode());
                long attendu = h.getContentLengthLong(), lu = 0;
                try (InputStream in = h.getInputStream(); OutputStream out = s.openWrite("volley", 0, attendu)) {
                    byte[] b = new byte[16384];
                    for (int n; (n = in.read(b)) > 0; lu += n) out.write(b, 0, n);
                    s.fsync(out);
                }
                if (attendu >= 0 && lu != attendu) throw new IOException("incomplet");
            } finally { h.disconnect(); }
            Intent i = new Intent(this, MajRecue.class);
            s.commit(PendingIntent.getBroadcast(this, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)).getIntentSender());
        } catch (IOException | RuntimeException e) { try { pi.abandonSession(id); } catch (RuntimeException x) { } throw e; }
    }

    void echec() { if (!isDestroyed()) { montrer(); texte.setText(R.string.maj_echec); } }

    private interface Travail { void faire() throws Exception; }
    private void fond(int attente, Travail t, int erreur) {
        if (occupe) return;
        occupe = true; texte.setText(attente); bouton.setVisibility(View.VISIBLE); bouton.setEnabled(false); bouton.setText(R.string.patience);
        new Thread(() -> {
            boolean ok = true;
            try { t.faire(); } catch (Exception e) { ok = false; }
            WidgetVolley.dessiner(this);
            boolean fait = ok;
            runOnUiThread(() -> { occupe = false; if (isDestroyed()) return; montrer(); if (!fait) { texte.setText(erreur); if (!d.maj()) { bouton.setText(R.string.maj_bouton); bouton.setOnClickListener(v -> chercher()); } } });
        }).start();
    }
}
