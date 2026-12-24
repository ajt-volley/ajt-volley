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
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Widget d'écran d'accueil : prochaine séance, présents, Oui / Non sans ouvrir l'appli.
 *  4 formats proposés par Android, même widget : seuls la taille de départ et l'aperçu changent (res/xml/widget*.xml).
 *  WidgetVolley = le mini ; ne pas le renommer, les widgets déjà posés disparaîtraient. */
public class WidgetVolley extends AppWidgetProvider {
    public static final class Colonne extends WidgetVolley { }
    public static final class Liste extends WidgetVolley { }
    public static final class Grand extends WidgetVolley { }
    private static final Class<?>[] FORMATS = { WidgetVolley.class, Colonne.class, Liste.class, Grand.class };

    private static final String BALLON = "🏐 ";
    private static final String MAJ = " · MAJ ⬇";
    static final String REPONDRE = "fr.ajtvolley.app.REPONDRE";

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
     *  Largeur x hauteur en cases : MINI 1x1, COLONNE et HAUTE 1x2, LIGNE et LONGUE 2x1 très bas (une ligne de texte), DEUX et LARGE 2x1 (deux lignes), BAS et AISE 2x1 haut (trois lignes : les boutons ne grossissent pas).
     *  ETROITE et LISTE : une ligne par séance avec ses Oui / Non, autant que la hauteur le permet (lignes). */
    enum Taille {
        MINI(40, 40), COLONNE(40, 105), HAUTE(40, 145), LIGNE(100, 40), LONGUE(150, 40), DEUX(100, 76), LARGE(150, 76), BAS(110, 100), AISE(150, 98), ETROITE(110, 150), LISTE(215, 138);
        final int largeur, hauteur;
        Taille(int l, int h) { largeur = l; hauteur = h; }
        static Taille pour(float w, float h) { Taille x = MINI; for (Taille y : values()) if (w >= y.largeur && h >= y.hauteur) x = y; return x; }
        /** Nombre de séances affichées à cette hauteur (34 dp : titre et marges). */
        int lignes(float h) { return this == LISTE || this == ETROITE ? Math.max(2, Math.min(9, (int) ((h - 34) / (this == LISTE ? 52 : 56)))) : 1; }
    }

    /** Tous les widgets posés, quel que soit leur format de départ. */
    private static int[] poses(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        return Arrays.stream(FORMATS).flatMapToInt(k -> Arrays.stream(m.getAppWidgetIds(new ComponentName(c, k)))).toArray();
    }
    static boolean pose(Context c) { return poses(c).length > 0; }

    static void dessiner(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        Donnees d = new Donnees(c);
        for (int id : poses(c)) {
            Bundle o = m.getAppWidgetOptions(id);   // téléphone droit : largeur minimale, hauteur maximale ; couché : l'inverse
            int w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
            RemoteViews v;
            if (Build.VERSION.SDK_INT >= 31) {   // Android choisit la plus proche qui tient : toutes les présentations, plus les dimensions exactes du widget (16 au plus)
                Map<SizeF, RemoteViews> t = new HashMap<>();
                for (Taille x : Taille.values()) t.put(new SizeF(x.largeur, x.hauteur), vue(c, d, x.largeur, x.hauteur));
                for (int[] e : new int[][] { { w, h }, { o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH), o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT) } })
                    if (Taille.pour(e[0], e[1]).lignes(e[1]) > 2) t.put(new SizeF(e[0] - 4, e[1] - 4), vue(c, d, e[0], e[1]));
                v = new RemoteViews(t);
            } else v = vue(c, d, w, h);
            m.updateAppWidget(id, v);
        }
    }

    static RemoteViews vue(Context c, Donnees d, float w, float h) {
        Taille taille = Taille.pour(w, h);
        if (taille == Taille.LISTE || taille == Taille.ETROITE) return liste(c, d, taille == Taille.ETROITE, taille.lignes(h));
        boolean colonne = taille == Taille.MINI || taille == Taille.COLONNE || taille == Taille.HAUTE;
        boolean deux = taille == Taille.DEUX || taille == Taille.LARGE, large = taille == Taille.LONGUE || taille == Taille.LARGE, ligne = deux || large || taille == Taille.LIGNE;
        String message = d.erreur() != null ? d.erreur() : !d.attente().isEmpty() ? "Envoi…" : null;   // à la place de l'heure
        RemoteViews v = new RemoteViews(c.getPackageName(), ligne ? R.layout.widget_ligne : colonne ? R.layout.widget_colonne : R.layout.widget_bas);
        ZonedDateTime la = ZonedDateTime.now(Donnees.PARIS);
        List<Donnees.Seance> L = d.prochaines(la);
        Donnees.Seance s = L.isEmpty() ? null : L.get(0);
        boolean connu = d.le() > 0;
        // toujours dire de quoi il s'agit : « Volley » en toutes lettres, ou le ballon quand la place manque
        String jour = s == null ? "Pause" : date(s.jour), court = jour.replaceAll(" \\S+$", ""), presents = s != null && connu ? presents(s.presents) : "";
        String quand = s == null ? "Pas de séance" : heure(s.debut) + (connu ? " · " + presents : "");
        boolean maj = message == null && d.maj() && w >= 150 && (deux || !ligne && !colonne);
        if (maj) { quand += MAJ; v.setOnClickPendingIntent(R.id.horaires, ecran(c, MajActivity.class)); }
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
        return v;
    }

    /** Widget agrandi : une ligne par séance, chacune avec ses Oui / Non. */
    private static RemoteViews liste(Context c, Donnees d, boolean etroite, int lignes) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_liste);
        ZonedDateTime la = ZonedDateTime.now(Donnees.PARIS);
        List<Donnees.Seance> L = d.prochaines(la);
        Donnees.Seance s = L.isEmpty() ? null : L.get(0);
        boolean connu = d.le() > 0, repondre = d.relie() && s != null && s.ouverte;
        String message = d.erreur() != null ? d.erreur() : !d.attente().isEmpty() ? "Envoi…" : null;
        long n = s == null ? 0 : ChronoUnit.DAYS.between(la.toLocalDate(), s.jour);
        String dans = s == null ? "Pas de séance" : n == 0 ? "Aujourd'hui" : n == 1 ? "Demain" : "Dans " + n + " jours";
        // étroit : l'heure commune est dans le titre, une seule fois
        v.setTextViewText(R.id.titre, !etroite ? BALLON + "Volley AJT" : message != null ? message : BALLON + "Volley" + (s == null ? " AJT" : " · " + heure(s.debut)));
        boolean maj = message == null && d.maj();   // nouvelle version de l'appli
        v.setTextViewText(R.id.dans, maj ? etroite ? "MAJ ⬇" : "Mise à jour ⬇" : etroite ? "" : message != null ? message : dans);
        if (maj) { v.setTextColor(R.id.dans, c.getColor(R.color.accent)); v.setOnClickPendingIntent(R.id.dans, ecran(c, MajActivity.class)); }
        v.setOnClickPendingIntent(R.id.fond, ecran(c, SiteActivity.class));
        v.setViewVisibility(R.id.action, repondre ? View.GONE : View.VISIBLE);
        if (!repondre) {
            v.setTextViewText(R.id.action, d.relie() ? "Voir le site" : "Relier");
            v.setOnClickPendingIntent(R.id.action, ecran(c, d.relie() ? SiteActivity.class : LierActivity.class));
            lignes = Math.max(1, lignes - 1);   // la place du bouton
        }
        v.removeAllViews(R.id.seances);
        for (int i = 0; i < Math.min(lignes, L.size()); i++) {
            Donnees.Seance x = L.get(i);
            if (repondre && !x.ouverte) break;   // trop loin pour répondre
            RemoteViews r = new RemoteViews(c.getPackageName(), etroite ? R.layout.widget_seance_etroite : R.layout.widget_seance);
            if (etroite) {
                r.setTextViewText(R.id.date, date(x.jour).replaceAll(" \\S+$", "") + (x.debut == s.debut ? "" : " · " + heure(x.debut)));
                r.setTextViewText(R.id.presents, connu ? presents(x.presents) : "");
            } else {
                r.setViewVisibility(R.id.trait, i == 0 ? View.INVISIBLE : View.VISIBLE);
                r.setTextViewText(R.id.date, date(x.jour));
                r.setTextViewText(R.id.horaires, heure(x.debut) + (connu ? " · " + presents(x.presents) : ""));
                r.setTextViewText(R.id.noms, String.join(", ", x.noms));
                r.setViewVisibility(R.id.noms, x.noms.isEmpty() ? View.GONE : View.VISIBLE);
            }
            r.setViewVisibility(R.id.reponses, repondre ? View.VISIBLE : View.GONE);
            if (repondre) { bouton(c, r, R.id.oui, x, "y", "Oui"); bouton(c, r, R.id.non, x, "n", "Non"); }
            v.addView(R.id.seances, r);
        }
        return v;
    }

    private static void bouton(Context c, RemoteViews v, int id, Donnees.Seance s, String statut, String mot) {
        boolean choisi = statut.equals(s.moi);
        v.setTextViewText(id, choisi ? (statut.equals("y") ? "✓ " : "✕ ") + mot : mot);
        v.setContentDescription(id, choisi ? mot + ", c'est ta réponse pour le " + date(s.jour) : mot + ", répondre pour le " + date(s.jour));
        v.setInt(id, "setBackgroundResource", choisi ? R.drawable.bouton_plein : s.moi == null ? R.drawable.bouton_blanc : R.drawable.bouton_calme);
        v.setTextColor(id, c.getColor(choisi || s.moi == null ? R.color.sur_clair : R.color.encre));
        Intent i = new Intent(c, WidgetVolley.class).setAction(REPONDRE).putExtra("jour", s.jour.toString()).putExtra("statut", statut).addFlags(Intent.FLAG_RECEIVER_FOREGROUND);
        PendingIntent p = PendingIntent.getBroadcast(c, (int) s.jour.toEpochDay() * 2 + (statut.equals("y") ? 1 : 0), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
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
