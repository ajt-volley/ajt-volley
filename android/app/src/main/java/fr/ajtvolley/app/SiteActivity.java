package fr.ajtvolley.app;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** Ouvre le site dans le navigateur du téléphone : le joueur y garde son prénom, ses réponses et ses rappels.
 *  Plein écran seulement si le domaine reconnaît l'appli (assetlinks.json), sinon barre d'adresse fine. */
public final class SiteActivity extends LauncherActivity {
    static Intent autoriser(Context c, String code) { return new Intent(c, SiteActivity.class).putExtra("code", code); }

    @Override protected Uri getLaunchingUrl() {
        String code = getIntent().getStringExtra("code");
        String site = new Donnees(this).site() + "?appli=1";
        return Uri.parse(code == null ? site : site + "#widget=" + code);
    }
}
