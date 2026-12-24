package fr.ajtvolley.app;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.locks.ReentrantLock;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Données du widget : lecture de la base, copie gardée sur le téléphone, réponse du joueur.
 *  Le téléphone ne garde que le secret du widget (il ne permet que de répondre Oui/Non), jamais la clé du joueur. */
final class Donnees {
    static final ZoneId PARIS = ZoneId.of("Europe/Paris");
    private static final Pattern UUID = Pattern.compile("[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}");
    private static final int JOURS = 120, LIMITE = 45, MAX = 14;   // la base accepte une réponse jusqu'à +45 jours
    private static final Object VERROU = new Object();
    private static final ReentrantLock ENVOI = new ReentrantLock();

    /** Le serveur refuse la demande (4xx) : inutile de réessayer. */
    private static final class Refus extends IOException { Refus(int n) { super("http " + n); } }

    /** Adresse du site (config.json). */
    String site() { return cfg.optString("site"); }
    /** Site ouvert par l'appli : il masque l'installation et compare la version (v) à la dernière publiée. */
    String siteAppli() { return site() + "?appli=1&v=" + version(); }

    // ---------- Mise à jour de l'appli ----------
    int version() {
        try { return ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0).versionCode; }
        catch (android.content.pm.PackageManager.NameNotFoundException e) { return 0; }
    }
    int derniere() { return p.getInt("derniere", 0); }
    boolean maj() { return derniere() > version(); }
    /** Dernière version publiée, lue dans la redirection de GitHub (« …/tag/apk-21 ») ; au plus toutes les 12 h sauf demande du joueur. */
    void chercherMaj(boolean demande) throws IOException {
        if (!demande && Math.abs(System.currentTimeMillis() - p.getLong("derniereLe", 0)) < 12 * 3600_000L) return;
        HttpURLConnection h = (HttpURLConnection) new URL(cfg.optString("maj")).openConnection();
        try {
            h.setConnectTimeout(5000); h.setReadTimeout(8000); h.setInstanceFollowRedirects(false); h.setRequestMethod("HEAD");
            String l = h.getHeaderField("Location");
            java.util.regex.Matcher m = Pattern.compile("/apk-(\\d{1,8})$").matcher(l == null ? "" : l);
            if (!m.find()) throw new IOException("version");
            p.edit().putInt("derniere", Integer.parseInt(m.group(1))).putLong("derniereLe", System.currentTimeMillis()).commit();
        } finally { h.disconnect(); }
    }
    String apk() { return cfg.optString("maj") + "/download/volley-ajt.apk"; }

    static final class Seance {
        LocalDate jour; double debut, fin; int presents; List<String> noms = new ArrayList<>();
        String moi;          // y, n ou null
        boolean ouverte;     // on peut répondre
    }

    private final Context ctx; private final SharedPreferences p; private final JSONObject cfg;

    Donnees(Context c) {
        ctx = c.getApplicationContext(); p = ctx.getSharedPreferences("volley", Context.MODE_PRIVATE);
        try (InputStream in = ctx.getAssets().open("config.json")) { cfg = new JSONObject(texte(in)); }
        catch (IOException | JSONException e) { throw new IllegalStateException(e); }
    }

    // ---------- Lien avec le joueur ----------
    boolean relie() { return p.getString("cle", null) != null; }
    String nom() { return p.getString("nom", ""); }
    String code() { return p.getString("code", null); }
    /** Message à la place de l'heure, 10 min au plus. */
    String erreur() { return System.currentTimeMillis() - p.getLong("erreurLe", 0) < 600000 ? p.getString("erreur", null) : null; }
    void erreur(String t) { p.edit().putString("erreur", t).putLong("erreurLe", System.currentTimeMillis()).commit(); }
    void oublier() { synchronized (VERROU) { p.edit().remove("cle").remove("nom").remove("code").remove("secret").remove("codeLe").remove("attente").remove("erreur").commit(); } }

    /** Code à autoriser sur le site : le même pendant 10 min (il en vaut 15), sinon un nouveau. */
    String demander() throws IOException, JSONException {
        String c = code();
        if (c != null && System.currentTimeMillis() - p.getLong("codeLe", 0) < 600000) return c;
        JSONObject r = new JSONObject(appel("rpc/widget_creer", "{}"));
        String code = r.optString("code"), secret = r.optString("secret");
        if (!UUID.matcher(code).matches() || !UUID.matcher(secret).matches()) throw new IOException("reponse");
        p.edit().putString("code", code).putString("secret", secret).putLong("codeLe", System.currentTimeMillis()).commit();
        return code;
    }

    /** Le joueur a-t-il autorisé ? Met à jour son prénom ; oublie un lien coupé par l'admin. */
    boolean verifier() throws IOException, JSONException {
        String c = code();
        if (c == null) return false;
        JSONObject r = new JSONObject(appel("rpc/widget_etat?p_code=" + c, null));
        synchronized (VERROU) {
            if (!c.equals(code())) return relie();
            if (r.has("erreur")) { oublier(); return false; }
            if (r.isNull("cle")) return false;
            p.edit().putString("cle", r.getString("cle")).putString("nom", r.optString("nom")).commit();
            return true;
        }
    }

    // ---------- Séances ----------
    void actualiser() throws IOException, JSONException {
        verifier();
        for (int essai = 0; essai < 2; essai++) {
            int avant = p.getInt("reponses", 0);
            LocalDate a = LocalDate.now(PARIS);
            String q = "jour=gte." + a + "&jour=lt." + a.plusDays(JOURS);
            JSONArray mods = new JSONArray(appel("seances?select=jour,annulee,debut,fin&" + q, null)),
                vac = new JSONArray(appel("vacances?select=debut,fin&order=debut", null)),
                rep = new JSONArray(appel("reponses?select=cle,nom,jour,statut&statut=eq.y&order=jour,cle&" + q, null)),
                abs = new JSONArray(appel("rpc/absences", null));
            String cle = p.getString("cle", null);
            JSONArray moi = cle == null ? new JSONArray()
                : new JSONArray(appel("reponses?select=jour,statut&cle=eq." + java.net.URLEncoder.encode(cle, "UTF-8") + "&" + q, null));
            JSONObject d = new JSONObject().put("mods", mods).put("vac", vac).put("moi", new JSONObject()).put("oui", new JSONObject()).put("jamais", -1);
            for (int i = 0; i < moi.length(); i++) d.getJSONObject("moi").put(moi.getJSONObject(i).getString("jour"), moi.getJSONObject(i).getString("statut"));
            for (int i = 0; i < rep.length(); i++) {   // les autres présents ; ma réponse est à part
                JSONObject r = rep.getJSONObject(i);
                if (r.getString("cle").equals(cle)) continue;
                String j = r.getString("jour");
                if (!d.getJSONObject("oui").has(j)) d.getJSONObject("oui").put(j, new JSONArray());
                d.getJSONObject("oui").getJSONArray(j).put(r.getString("nom"));
            }
            for (int i = 0; i < abs.length(); i++) if (abs.getJSONObject(i).getString("cle").equals(cle)) d.put("jamais", abs.getJSONObject(i).optInt("jour", -1));
            synchronized (VERROU) {
                if (avant != p.getInt("reponses", 0) || !java.util.Objects.equals(cle, p.getString("cle", null))) continue;   // réponse donnée pendant la lecture : on relit
                p.edit().putString("donnees", d.toString()).putLong("le", System.currentTimeMillis()).commit();
                return;
            }
        }
    }

    /** Dernière lecture réussie, 0 si aucune. */
    long le() { return p.getLong("le", 0); }

    // ---------- Réponse ----------
    /** Garde le choix du joueur : affiché aussitôt, envoyé par envoyer() maintenant ou dès que le réseau revient. */
    void choisir(String jour, String statut) {
        synchronized (VERROU) { Map<String, String> a = attente(); a.put(jour, statut); p.edit().putString("attente", ecrire(a)).remove("erreur").commit(); }
    }

    /** Réponses pas encore envoyées, jour → statut (gardées « jour statut;jour statut »). Une séance passée n'est plus envoyée. */
    Map<String, String> attente() {
        Map<String, String> r = new LinkedHashMap<>();
        if (relie()) for (String x : p.getString("attente", "").split(";")) {
            String[] a = x.split(" ");
            if (a.length == 2 && a[0].compareTo(LocalDate.now(PARIS).toString()) >= 0) r.put(a[0], a[1]);
        }
        return r;
    }
    private static String ecrire(Map<String, String> a) {
        StringBuilder t = new StringBuilder();
        for (Map.Entry<String, String> x : a.entrySet()) t.append(t.length() == 0 ? "" : ";").append(x.getKey()).append(' ').append(x.getValue());
        return t.toString();
    }

    /** Envoie les choix en attente, un par un (le dernier si le joueur a changé d'avis). Exception = pas de réseau ou trop long : le reste attend Actualisation. */
    void envoyer() throws IOException, JSONException {
        if (!ENVOI.tryLock()) return;   // déjà en cours : la boucle prendra le dernier choix
        try {
            long debut = System.nanoTime();
            for (Map<String, String> tous; !(tous = attente()).isEmpty();) {
                if (System.nanoTime() - debut > 4_000_000_000L) throw new IOException("long");   // Android n'accorde que 10 s à un toucher
                String jour = tous.keySet().iterator().next(), statut = tous.get(jour), err;
                try {
                    err = new JSONObject(appel("rpc/widget_repondre", new JSONObject().put("p_secret", p.getString("secret", null))
                        .put("p_jour", jour).put("p_statut", statut).toString())).optString("erreur");
                } catch (Refus e) { err = "REFUS"; }
                synchronized (VERROU) {
                    if (err.equals("INCONNU")) { oublier(); return; }   // widget coupé : on repropose « Relier »
                    SharedPreferences.Editor e = p.edit();
                    Map<String, String> reste = attente();
                    if (statut.equals(reste.get(jour))) { reste.remove(jour); e.putString("attente", ecrire(reste)); }
                    if (err.isEmpty()) {
                        JSONObject d = lues(), moi = d.optJSONObject("moi");
                        if (moi == null) d.put("moi", moi = new JSONObject());
                        moi.put(jour, statut);
                        e.putString("donnees", d.toString()).putInt("reponses", p.getInt("reponses", 0) + 1).remove("erreur");
                    }
                    e.commit();
                    if (!err.isEmpty()) erreur("Réponse refusée");
                }
            }
        } finally { ENVOI.unlock(); }
    }

    private JSONObject lues() throws JSONException { return new JSONObject(p.getString("donnees", "{}")); }

    /** Les séances pas encore finies, 120 jours et 14 séances au plus. */
    List<Seance> prochaines(ZonedDateTime maintenant) {
        try {
            JSONObject d = lues();
            Map<Integer, double[]> cr = new HashMap<>();
            JSONObject jc = cfg.getJSONObject("creneaux");
            for (Iterator<String> i = jc.keys(); i.hasNext();) { String k = i.next(); JSONArray v = jc.getJSONArray(k); cr.put(Integer.parseInt(k), new double[] { v.getDouble(0), v.getDouble(1) }); }
            List<String[]> vac = new ArrayList<>();
            JSONArray vb = d.optJSONArray("vac"), vc = cfg.getJSONArray("vacances");   // la base d'abord, sinon config.js
            if (vb != null && vb.length() > 0) for (int i = 0; i < vb.length(); i++) vac.add(new String[] { vb.getJSONObject(i).getString("debut"), vb.getJSONObject(i).getString("fin") });
            else for (int i = 0; i < vc.length(); i++) vac.add(new String[] { vc.getJSONArray(i).getString(0), vc.getJSONArray(i).getString(1) });
            Map<String, Calendrier.Modif> mods = new HashMap<>();
            JSONArray m = d.optJSONArray("mods");
            for (int i = 0; m != null && i < m.length(); i++) {
                JSONObject x = m.getJSONObject(i);
                mods.put(x.getString("jour"), new Calendrier.Modif(x.optBoolean("annulee"), x.isNull("debut") ? null : x.getDouble("debut"), x.isNull("fin") ? null : x.getDouble("fin")));
            }
            Calendrier cal = new Calendrier(cr, cfg.getBoolean("ponts"), vac);
            JSONObject oui = d.optJSONObject("oui"), moi = d.optJSONObject("moi");
            Map<String, String> att = attente();
            LocalDate a = maintenant.toLocalDate(); double h = maintenant.getHour() + maintenant.getMinute() / 60.0;
            List<Seance> out = new ArrayList<>();
            for (LocalDate j = a; j.isBefore(a.plusDays(JOURS)) && out.size() < MAX; j = j.plusDays(1)) {
                double[] r = cal.seance(j, mods.get(j.toString()));
                if (r == null || (j.equals(a) && r[1] <= h)) continue;
                Seance s = new Seance();
                s.jour = j; s.debut = r[0]; s.fin = r[1]; s.ouverte = !j.isAfter(a.plusDays(LIMITE));
                if (relie()) {
                    if (att.containsKey(j.toString())) s.moi = att.get(j.toString());
                    else if (moi != null && moi.has(j.toString())) s.moi = moi.getString(j.toString());
                    else if (d.optInt("jamais", -1) == Calendrier.jour(j)) s.moi = "n";
                }
                if ("y".equals(s.moi)) s.noms.add("Toi");
                JSONArray n = oui == null ? null : oui.optJSONArray(j.toString());
                for (int i = 0; n != null && i < n.length(); i++) s.noms.add(n.getString(i));
                s.presents = s.noms.size();
                out.add(s);
            }
            return out;
        } catch (JSONException e) { p.edit().remove("donnees").commit(); return new ArrayList<>(); }   // copie illisible : la prochaine lecture la refait
    }

    // ---------- Réseau ----------
    /** corps null = lecture. Délais courts : Android arrête un widget qui met plus de 10 s à répondre. */
    private String appel(String chemin, String corps) throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(cfg.optString("url") + "/rest/v1/" + chemin).openConnection();
        try {
            h.setConnectTimeout(3500); h.setReadTimeout(5000);
            h.setRequestProperty("apikey", cfg.optString("cle")); h.setRequestProperty("Content-Type", "application/json");
            if (corps != null) { h.setRequestMethod("POST"); h.setDoOutput(true); h.getOutputStream().write(corps.getBytes(StandardCharsets.UTF_8)); }
            int n = h.getResponseCode();
            if (n / 100 == 4 && n != 408 && n != 429) throw new Refus(n);
            if (n / 100 != 2) throw new IOException("http " + n);
            try (InputStream in = h.getInputStream()) { return texte(in); }
        } finally { h.disconnect(); }
    }

    private static String texte(InputStream in) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[8192];
        for (int n; (n = in.read(b)) > 0;) o.write(b, 0, n);
        return o.toString("UTF-8");
    }
}
