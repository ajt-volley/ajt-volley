package fr.ajtvolley.app;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** Ouvre le site dans le navigateur du téléphone : le joueur y garde son prénom, ses réponses et ses rappels.
 *  Plein écran seulement si le domaine reconnaît l'appli (assetlinks.json), sinon barre d'adresse fine. */
public final class SiteActivity extends LauncherActivity {
    static final String SITE = "https://ajt-volley.github.io/ajt-volley/?appli=1";

    static Intent autoriser(Context c, String code) { return new Intent(c, SiteActivity.class).putExtra("code", code); }

    @Override protected Uri getLaunchingUrl() {
        String code = getIntent().getStringExtra("code");
        return Uri.parse(code == null ? SITE : SITE + "#widget=" + code);
    }
}
