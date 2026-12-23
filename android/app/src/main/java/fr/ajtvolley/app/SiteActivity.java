package fr.ajtvolley.app;

import android.net.Uri;
import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** Ouvre le site dans le navigateur du téléphone : le joueur y garde son prénom, ses réponses et ses rappels.
 *  Plein écran seulement si le domaine reconnaît l'appli (assetlinks.json), sinon barre d'adresse fine. */
public final class SiteActivity extends LauncherActivity {
    @Override protected Uri getLaunchingUrl() { return Uri.parse(new Donnees(this).site() + "?appli=1"); }
}
