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
    private static final String BALLON = "🏐 ";
    static final String REPONDRE = "fr.ajtvolley.app.REPONDRE";
    private static final int[] LIGNES = { R.id.ligne1, R.id.ligne2, R.id.ligne3 }, JOURS = { R.id.jour1, R.id.jour2, R.id.jour3 }, NOMBRES = { R.id.nombre1, R.id.nombre2, R.id.nombre3 };

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { dessiner(c); Actualisation.lancer(c); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { dessiner(c); }

    @Override public void onReceive(Context c, Intent i) {
        if (!REPONDRE.equals(i.getAction())) { super.onReceive(c, i); return; }
        String jour = i.getStringExtra("jour"), statut = i.getStringExtra("statut");
        if (jour == null || statut == null) return;
        new Donnees(c).choisir(jour, statut);
        dessiner(c);   // le choix s'affiche tout de suite
        PendingResult fin = goAsync();
        new Thread(() -> {
            try {
                Donnees d = new Donnees(c);
                try { d.envoyer(); } catch (Exception e) { d.erreur("Envoi dès le réseau"); }
                dessiner(c);
                Actualisation.lancer(c);
            } finally { fin.finish(); }
        }).start();
    }

    /** Tailles minimales, en dp, de chaque présentation, de la plus petite à la plus grande.
     *  Largeur x hauteur en cases : MINI 1x1, COLONNE et HAUTE 1x2, LIGNE et LONGUE 2x1 très bas (une ligne de texte), DEUX et LARGE 2x1 (deux lignes), BAS et AISE 2x1 haut (trois lignes : les boutons ne grossissent pas). */
    enum Taille {
        MINI(40, 40), COLONNE(40, 105), HAUTE(40, 145), LIGNE(100, 40), LONGUE(150, 40), DEUX(100, 76), LARGE(150, 76), BAS(110, 100), AISE(150, 98), PETIT(110, 150), GRAND(230, 270);
        final int largeur, hauteur;
        Taille(int l, int h) { largeur = l; hauteur = h; }
    }

    static boolean pose(Context c) { return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, WidgetVolley.class)).length > 0; }

    static void dessiner(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        Donnees d = new Donnees(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, WidgetVolley.class))) {
            RemoteViews v;
            if (Build.VERSION.SDK_INT >= 31) {
                Map<SizeF, RemoteViews> t = new HashMap<>();
                for (Taille x : Taille.values()) t.put(new SizeF(x.largeur, x.hauteur), vue(c, d, x));
                v = new RemoteViews(t);
            } else {
                Bundle o = m.getAppWidgetOptions(id);   // téléphone droit : largeur minimale, hauteur maximale
                int w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
                Taille x = Taille.MINI;
                for (Taille y : Taille.values()) if (w >= y.largeur && h >= y.hauteur) x = y;
                v = vue(c, d, x);
            }
            m.updateAppWidget(id, v);
        }
    }

    static RemoteViews vue(Context c, Donnees d, Taille taille) {
        boolean grand = taille == Taille.GRAND, colonne = taille == Taille.MINI || taille == Taille.COLONNE || taille == Taille.HAUTE;
        boolean deux = taille == Taille.DEUX || taille == Taille.LARGE, large = taille == Taille.LONGUE || taille == Taille.LARGE, ligne = deux || large || taille == Taille.LIGNE;
        String message = d.erreur() != null ? d.erreur() : d.attente() != null ? "Envoi…" : null;   // à la place de l'heure
        RemoteViews v = new RemoteViews(c.getPackageName(), grand ? R.layout.widget_grand : ligne ? R.layout.widget_ligne : colonne ? R.layout.widget_colonne : taille == Taille.BAS || taille == Taille.AISE ? R.layout.widget_bas : R.layout.widget_petit);
        ZonedDateTime la = ZonedDateTime.now(Donnees.PARIS);
        List<Donnees.Seance> L = d.prochaines(la);
        Donnees.Seance s = L.isEmpty() ? null : L.get(0);
        boolean connu = d.le() > 0;
        // toujours dire de quoi il s'agit : « Volley » en toutes lettres, ou le ballon quand la place manque
        String jour = s == null ? "Pause" : date(s.jour), court = jour.replaceAll(" \\S+$", ""), presents = s != null && connu ? presents(s.presents) : "";
        String quand = s == null ? "Pas de séance" : (grand ? heure(s.debut) + " à " + heure(s.fin) : heure(s.debut)) + (connu ? " · " + presents : "");
        if (ligne) {
            String t = BALLON + (large ? "Volley · " + (deux ? jour : court).toLowerCase(Locale.FRENCH) : deux ? jour : court);
            v.setTextViewText(R.id.date, deux ? t : message != null ? message : s == null ? t : t + " · " + heure(s.debut));
            v.setViewVisibility(R.id.horaires, deux ? View.VISIBLE : View.GONE);
            if (deux) v.setTextViewText(R.id.horaires, message != null ? message : quand);
        } else if (colonne) {
            boolean mini = taille == Taille.MINI, haute = taille == Taille.HAUTE && s != null;
            int bord = Math.round((mini ? 6 : 4) * c.getResources().getDisplayMetrics().density);
            v.setViewPadding(R.id.date, bord, 0, bord, 0);   // le ballon ne touche pas l'arrondi
            v.setViewVisibility(R.id.titre, mini ? View.GONE : View.VISIBLE);
            v.setTextViewText(R.id.date, message != null && !haute ? message : mini ? BALLON + court : court);
            v.setViewVisibility(R.id.horaires, haute ? View.VISIBLE : View.GONE);
            v.setViewVisibility(R.id.presents, haute && connu ? View.VISIBLE : View.GONE);
            if (haute) { v.setTextViewText(R.id.horaires, message != null ? message : heure(s.debut)); v.setTextViewText(R.id.presents, presents); }
        } else {
            v.setTextViewText(R.id.date, jour);
            v.setTextViewText(R.id.horaires, message != null ? message : quand);
        }
        v.setOnClickPendingIntent(R.id.fond, ecran(c, SiteActivity.class));

        boolean reponse = d.relie() && s != null && s.ouverte;
        v.setViewVisibility(R.id.reponses, reponse ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.action, reponse ? View.GONE : View.VISIBLE);
        if (reponse) { bouton(c, v, R.id.oui, s, "y", "Oui"); bouton(c, v, R.id.non, s, "n", "Non"); }
        else {
            v.setTextViewText(R.id.action, d.relie() ? (colonne ? "Site" : "Voir le site") : "Relier");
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
                v.setTextViewText(NOMBRES[i], presents(x.presents) + ("y".equals(x.moi) ? "  ✓" : "n".equals(x.moi) ? "  ✕" : ""));
                v.setContentDescription(NOMBRES[i], presents(x.presents) + ("y".equals(x.moi) ? ", tu viens" : "n".equals(x.moi) ? ", tu ne viens pas" : ""));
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
        PendingIntent p = PendingIntent.getBroadcast(c, statut.equals("y") ? 1 : 2, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(id, p);
        v.setOnClickPendingIntent(statut.equals("y") ? R.id.zone_oui : R.id.zone_non, p);   // sans effet dans les présentations qui n'ont pas cette zone
    }

    private static PendingIntent ecran(Context c, Class<?> k) {
        return PendingIntent.getActivity(c, 0, new Intent(c, k).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static String presents(int n) { return n + (n > 1 ? " présents" : " présent"); }
    static String date(LocalDate j) {
        String t = j.format(DateTimeFormatter.ofPattern("EEE d MMM", Locale.FRENCH));
        return t.substring(0, 1).toUpperCase(Locale.FRENCH) + t.substring(1);
    }
    static String heure(double h) { int m = (int) Math.round(h * 60); return m / 60 + "h" + (m % 60 == 0 ? "" : String.format(Locale.ROOT, "%02d", m % 60)); }
}
