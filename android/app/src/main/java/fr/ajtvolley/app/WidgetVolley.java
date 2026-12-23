package fr.ajtvolley.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Widget d'écran d'accueil : prochaine séance, présents, Oui / Non sans ouvrir l'appli. */
public final class WidgetVolley extends AppWidgetProvider {
    static final String REPONDRE = "fr.ajtvolley.app.REPONDRE";
    private static final int[] LIGNES = { R.id.ligne1, R.id.ligne2, R.id.ligne3 }, JOURS = { R.id.jour1, R.id.jour2, R.id.jour3 }, NOMBRES = { R.id.nombre1, R.id.nombre2, R.id.nombre3 };

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { dessiner(c, null); Actualisation.lancer(c); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { dessiner(c, null); }

    @Override public void onReceive(Context c, Intent i) {
        if (!REPONDRE.equals(i.getAction())) { super.onReceive(c, i); return; }
        String jour = i.getStringExtra("jour"), statut = i.getStringExtra("statut");
        if (jour == null || statut == null) return;
        dessiner(c, "Envoi…");
        PendingResult fin = goAsync();
        new Thread(() -> {
            try {
                Donnees d = new Donnees(c);
                try { d.repondre(jour, statut); }
                catch (Exception e) { d.erreur("Pas envoyé, réessaie"); }
                dessiner(c, null);
                Actualisation.lancer(c);
            } finally { fin.finish(); }
        }).start();
    }

    /** Tailles minimales, en dp, de chaque présentation, de la plus petite à la plus grande. LIGNE : 2 cases de large sur 1 ; COLONNE : 1 sur 2. */
    enum Taille {
        COLONNE(40, 100), LIGNE(100, 40), BAS(110, 100), PETIT(110, 150), GRAND(230, 270);
        final int largeur, hauteur;
        Taille(int l, int h) { largeur = l; hauteur = h; }
    }

    static boolean pose(Context c) { return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, WidgetVolley.class)).length > 0; }

    /** message : remplace la ligne d'horaires (envoi en cours). */
    static void dessiner(Context c, String message) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        Donnees d = new Donnees(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, WidgetVolley.class))) {
            RemoteViews v;
            if (Build.VERSION.SDK_INT >= 31) {
                Map<SizeF, RemoteViews> t = new HashMap<>();
                for (Taille x : Taille.values()) t.put(new SizeF(x.largeur, x.hauteur), vue(c, d, message, x));
                v = new RemoteViews(t);
            } else {
                Bundle o = m.getAppWidgetOptions(id);   // téléphone droit : largeur minimale, hauteur maximale
                int w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
                Taille x = w >= h ? Taille.LIGNE : Taille.COLONNE;
                for (Taille y : Taille.values()) if (w >= y.largeur && h >= y.hauteur) x = y;
                v = vue(c, d, message, x);
            }
            m.updateAppWidget(id, v);
        }
    }

    static RemoteViews vue(Context c, Donnees d, String message, Taille taille) {
        boolean grand = taille == Taille.GRAND, bas = taille == Taille.BAS, mini = taille == Taille.LIGNE || taille == Taille.COLONNE;
        RemoteViews v = new RemoteViews(c.getPackageName(), grand ? R.layout.widget_grand : taille == Taille.LIGNE ? R.layout.widget_ligne : taille == Taille.COLONNE ? R.layout.widget_colonne : R.layout.widget_petit);
        ZonedDateTime la = ZonedDateTime.now(Donnees.PARIS);
        List<Donnees.Seance> L = d.prochaines(la);
        Donnees.Seance s = L.isEmpty() ? null : L.get(0);
        boolean connu = d.le() > 0;
        if (!mini) v.setTextViewText(R.id.presents, !connu || s == null ? "Volley AJT" : s.presents + (s.presents > 1 ? " présents" : " présent"));
        v.setTextViewText(R.id.date, s == null ? "Pause" : date(s.jour));
        String quand = s == null ? "Pas de séance prévue" : heure(s.debut) + " à " + heure(s.fin);
        if (!mini) v.setTextViewText(R.id.horaires, message != null ? message : d.erreur() != null ? d.erreur() : quand);
        if (bas || mini) {   // pas la place pour 4 lignes : la date (ou le message) et les boutons
            if (bas) { v.setViewVisibility(R.id.presents, View.GONE); v.setViewVisibility(R.id.horaires, View.GONE); }
            String court = s == null ? "Pause" : mini ? date(s.jour).replaceAll(" \\S+$", "") : date(s.jour);
            v.setTextViewText(R.id.date, message != null ? message : d.erreur() != null ? d.erreur() : taille == Taille.LIGNE && s != null ? court + " · " + heure(s.debut) : court);
        }
        v.setOnClickPendingIntent(R.id.fond, ecran(c, SiteActivity.class));

        boolean reponse = d.relie() && s != null && s.ouverte;
        v.setViewVisibility(R.id.reponses, reponse ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.action, reponse ? View.GONE : View.VISIBLE);
        if (reponse) { bouton(c, v, R.id.oui, s, "y", "Oui"); bouton(c, v, R.id.non, s, "n", "Non"); }
        else {
            v.setTextViewText(R.id.action, d.relie() ? (mini ? "Site" : "Voir le site") : "Relier");
            v.setOnClickPendingIntent(R.id.action, ecran(c, d.relie() ? SiteActivity.class : LierActivity.class));
        }
        if (grand) {
            long n = s == null ? 0 : ChronoUnit.DAYS.between(la.toLocalDate(), s.jour);
            v.setTextViewText(R.id.dans, s == null ? "" : n == 0 ? "Aujourd'hui" : n == 1 ? "Demain" : "Dans " + n + " jours");
            v.setTextViewText(R.id.noms, s == null ? "" : !connu ? "Pas encore de réponses lues" : s.noms.isEmpty() ? "Personne pour l'instant" : String.join(", ", s.noms));
            for (int i = 0; i < 3; i++) {
                Donnees.Seance x = i + 1 < L.size() ? L.get(i + 1) : null;
                v.setViewVisibility(LIGNES[i], x == null ? View.INVISIBLE : View.VISIBLE);
                if (x == null) continue;
                v.setTextViewText(JOURS[i], date(x.jour));
                v.setTextViewText(NOMBRES[i], x.presents + " oui" + ("y".equals(x.moi) ? "  ✓" : "n".equals(x.moi) ? "  ✕" : ""));
                v.setContentDescription(NOMBRES[i], x.presents + " oui" + ("y".equals(x.moi) ? ", tu viens" : "n".equals(x.moi) ? ", tu ne viens pas" : ""));
            }
        }
        return v;
    }

    private static void bouton(Context c, RemoteViews v, int id, Donnees.Seance s, String statut, String mot) {
        boolean choisi = statut.equals(s.moi);
        v.setTextViewText(id, choisi ? (statut.equals("y") ? "✓ " : "✕ ") + mot : mot);
        v.setContentDescription(id, choisi ? mot + ", c'est ta réponse" : mot + ", répondre pour le " + date(s.jour));
        v.setInt(id, "setBackgroundResource", choisi ? R.drawable.bouton_plein : s.moi == null ? R.drawable.bouton_blanc : R.drawable.bouton_calme);
        v.setTextColor(id, c.getColor(choisi || s.moi == null ? R.color.sur_clair : R.color.encre));
        Intent i = new Intent(c, WidgetVolley.class).setAction(REPONDRE).putExtra("jour", s.jour.toString()).putExtra("statut", statut).addFlags(Intent.FLAG_RECEIVER_FOREGROUND);
        v.setOnClickPendingIntent(id, PendingIntent.getBroadcast(c, statut.equals("y") ? 1 : 2, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
    }

    private static PendingIntent ecran(Context c, Class<?> k) {
        return PendingIntent.getActivity(c, 0, new Intent(c, k).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static String date(LocalDate j) {
        String t = j.format(DateTimeFormatter.ofPattern("EEE d MMM", Locale.FRENCH));
        return t.substring(0, 1).toUpperCase(Locale.FRENCH) + t.substring(1);
    }
    static String heure(double h) { int m = (int) Math.round(h * 60); return m / 60 + "h" + (m % 60 == 0 ? "" : String.format(Locale.ROOT, "%02d", m % 60)); }
}
