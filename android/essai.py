"""Essai de bout en bout sur un téléphone virtuel (apk.yml, propositions) : base de test, prénoms inventés.
Installe l'appli, relie un joueur, pose le widget sur l'écran d'accueil, répond, coupe le réseau, retire l'autorisation."""
import base64, json, os, re, subprocess, sys, time, urllib.request
import xml.etree.ElementTree as ET

BASE, PAQUET = "postgresql://postgres:postgres@localhost:5432/postgres", "fr.ajtvolley.app"
os.makedirs("captures", exist_ok=True)

def sh(*a, ok=True): return subprocess.run(a, check=ok, capture_output=True, text=True, timeout=120).stdout.strip()
def adb(*a, ok=True): return sh("adb", *a, ok=ok)
def sql(q): return sh("psql", BASE, "-qAtX", "-v", "ON_ERROR_STOP=1", "-c", q)
def photo(nom):
    with open(f"captures/{nom}.png", "wb") as f: subprocess.run(["adb", "exec-out", "screencap", "-p"], stdout=f, check=True)
def noeuds():
    for _ in range(5):
        x = adb("exec-out", "uiautomator", "dump", "/dev/tty", ok=False); i, j = x.find("<?xml"), x.rfind("</hierarchy>")
        if i >= 0 and j > 0: return list(ET.fromstring(x[i:j + 12]).iter("node"))
        time.sleep(1)
    return []
def images(noms):   # captures réduites dans le journal (données inventées seulement)
    from PIL import Image
    for n in noms:
        i = Image.open(f"captures/{n}.png").convert("RGB"); i.resize((420, 420 * i.height // i.width)).quantize(48).save("captures/petit.png")
        print("IMAGE", n); print(base64.b64encode(open("captures/petit.png", "rb").read()).decode(), flush=True)
    os.remove("captures/petit.png")
def trouver(motif, delai=30):
    fin = time.time() + delai
    while True:
        L = noeuds()
        for n in L:
            if n.get("text") and re.search(motif, n.get("text")) or n.get("content-desc") and re.search(motif, n.get("content-desc")): return n
        if time.time() > fin:
            photo("echec"); images(("echec",)); print("À l'écran :", [n.get("text") or n.get("content-desc") for n in L if n.get("text") or n.get("content-desc")]); print(adb("logcat", "-d", "-b", "crash", ok=False)[-3000:]); raise SystemExit(f"::error::Introuvable à l'écran : {motif}")
        time.sleep(1)
def bornes(n): return list(map(int, re.findall(r"\d+", n.get("bounds"))))
def toucher(motif, delai=30):
    a, b, c, d = bornes(trouver(motif, delai)); adb("shell", "input", "tap", str((a + c) // 2), str((b + d) // 2))
def attendre(q, voulu, delai=30):
    fin = time.time() + delai
    while (r := sql(q)) != voulu:
        if time.time() > fin: photo("echec"); raise SystemExit(f"::error::Base : {q} = {r!r}, attendu {voulu!r}")
        time.sleep(1)
def ouvrir(ecran): adb("shell", "am", "start", "-W", "-n", f"{PAQUET}/.{ecran}")
def accueil(): adb("shell", "input", "keyevent", "HOME"); time.sleep(4)   # l'écran d'accueil virtuel est lent
def relier():   # Android peut rouvrir le site par-dessus cet écran : on le ferme alors avec ×, comme le ferait le joueur
    ouvrir("LierActivity")
    if any(n.get("content-desc") == "Close tab" for n in noeuds()): print("  site resté ouvert : fermé"); toucher("^Close tab$")
    trouver("Pas encore autorisé")
def coupure(x): urllib.request.urlopen(f"http://localhost:3000/coupure?{x}").read()
def ouvertures(code, n, delai=45):   # le navigateur a-t-il vraiment ouvert le lien d'autorisation, n fois ?
    fin = time.time() + delai
    while (k := json.load(urllib.request.urlopen("http://localhost:3000/vus")).count(f"#widget={code}")) < n:
        if time.time() > fin: photo("echec"); print("À l'écran :", [x.get("text") for x in noeuds() if x.get("text")]); raise SystemExit(f"::error::« Autoriser sur le site » n'a pas ouvert le site ({k} fois sur {n})")
        time.sleep(1)
def etape(t): print("✓", t, flush=True)

api = int(adb("shell", "getprop", "ro.build.version.sdk")); print("Android API", api)
for _ in range(5):   # le démarrage du téléphone virtuel n'est pas toujours fini
    if subprocess.run(["adb", "root"], capture_output=True).returncode == 0: break
    time.sleep(5)
time.sleep(4); adb("wait-for-device")
adb("shell", "settings", "put", "global", "window_animation_scale", "0", ok=False)

adb("shell", "settings", "put", "global", "hide_error_dialogs", "1", ok=False)   # lanceur lent du téléphone virtuel

# 1. Aperçu de toutes les tailles (version d'essai), clair et sombre
adb("install", "-r", "android/app/build/outputs/apk/debug/app-debug.apk")
d = int(re.findall(r"\d+", adb("shell", "wm", "density"))[-1]); adb("shell", "wm", "density", str(d * 7 // 10))
for mode, nom in (("no", "clair"), ("yes", "sombre")):
    if api >= 29: adb("shell", "cmd", "uimode", "night", mode, ok=False)
    adb("shell", "am", "force-stop", PAQUET); ouvrir("ApercuActivity"); time.sleep(3); photo("apercu-" + nom)
    adb("shell", "am", "force-stop", PAQUET); adb("shell", "am", "start", "-W", "-n", f"{PAQUET}/.ApercuActivity", "--ez", "grand", "true"); time.sleep(3); photo("grand-" + nom)
if api >= 29: adb("shell", "cmd", "uimode", "night", "no", ok=False)
adb("shell", "wm", "density", "reset"); etape("aperçu dessiné")

# 1 bis. Les 4 formats proposés par Android : aperçus de la liste, puis pose des trois grands
adb("shell", "am", "force-stop", PAQUET); adb("shell", "am", "start", "-W", "-n", f"{PAQUET}/.ApercuActivity", "--ez", "formats", "true"); time.sleep(3)
for n in ("mini", "colonne", "liste", "grand"):
    with open(f"captures/apercu_{n}.png", "wb") as f: subprocess.run(["adb", "exec-out", "cat", f"/data/data/{PAQUET}/files/apercu_{n}.png"], stdout=f, check=True)
    assert os.path.getsize(f"captures/apercu_{n}.png") > 2000, n
def poses(): return set(re.findall(re.escape(PAQUET) + r"\.WidgetVolley(\$\w+)?\}?", adb("shell", "dumpsys", "appwidget").split("Widgets:")[-1].split("Hosts:")[0]))
for n in ("Colonne", "Liste", "Grand"):
    adb("shell", "am", "force-stop", PAQUET); adb("shell", f"am start -W -n {PAQUET}/.ApercuActivity --es poser '{PAQUET}.WidgetVolley${n}'")
    toucher("(?i)^add to home screen$" if api >= 31 else "(?i)^add automatically$"); time.sleep(4); photo("pose-" + n)
    assert "$" + n in poses(), f"{n} non posé : {poses()}"
accueil(); photo("formats-accueil"); adb("uninstall", PAQUET); etape("4 formats : aperçus dessinés, grands formats posés")

def brutes(noms):   # aperçus en pleine taille, à enregistrer dans res/drawable-nodpi
    for n in noms: print("APERCU", n); print(base64.b64encode(open(f"captures/apercu_{n}.png", "rb").read()).decode(), flush=True)

# 2. Version finale (code réduit), serveur d'essai
adb("shell", "echo 'chrome --disable-fre --no-first-run --no-default-browser-check' > /data/local/tmp/chrome-command-line"); adb("shell", "am", "set-debug-app", "--persistent", "com.android.chrome", ok=False)   # sans l'accueil de Chrome
adb("logcat", "-c"); adb("install", "android/app/build/outputs/apk/release/app-release.apk")
ouvrir("SiteActivity"); time.sleep(5); accueil(); etape("site ouvert")
ouvrir("LierActivity"); trouver("^Autoriser sur le site$"); photo("lier"); toucher("^Autoriser sur le site$")
attendre("select count(*) from widgets where cle is null", "1"); etape("demande créée")
code = sql("select code from widgets where cle is null"); ouvertures(code, 1); photo("site-autoriser"); etape("site ouvert sur la demande")
accueil(); relier(); trouver("^Autre navigateur$"); photo("attente"); toucher("^Autoriser sur le site$"); ouvertures(code, 2); etape("site ouvert une 2e fois")
accueil(); relier()
S = "select secret from joueurs where cle = 'zoé b.'"
sql(f"select widget_lier(({S}), (select code from widgets where cle is null))")
accueil(); ouvrir("LierActivity"); trouver("répond pour Zoé B\\."); etape("joueur relié")

# 3. Pose sur l'écran d'accueil, puis réponses depuis le widget
toucher("^Poser le widget$"); toucher("(?i)^add to home screen$" if api >= 31 else "(?i)^add automatically$"); trouver("(?i)^Le widget|répond pour"); time.sleep(3)
accueil(); trouver("^Oui, répondre"); photo("accueil")
k = int(re.findall(r"\d+", adb("shell", "wm", "density"))[-1]) / 160
for m in ("^Oui, ", "^Non, "):
    a, b, c, e = bornes(trouver(m)); print(f"  bouton {m} : {(c - a) / k:.0f} x {(e - b) / k:.0f} dp")
    assert (e - b) / k >= 24 and (c - a) / k >= 40, "bouton trop petit"
R = "select coalesce(string_agg(statut, ',' order by jour), '') from reponses where cle = 'zoé b.'"
toucher("^Oui, répondre"); attendre(R, "y"); trouver("^Oui, c'est ta réponse"); photo("oui"); etape("Oui enregistré")
toucher("^Non, répondre"); attendre(R, "n"); trouver("^Non, c'est ta réponse"); etape("Non enregistré")

# 4. Sans réseau : le choix est gardé, puis envoyé tout seul
coupure(1); toucher("^Oui, répondre"); trouver("^Oui, c'est ta réponse"); trouver("Envoi dès le réseau"); photo("sans-reseau"); assert sql(R) == "n"
coupure(0); adb("shell", "cmd", "jobscheduler", "run", "-f", PAQUET, "1", ok=False); attendre(R, "y", 90); etape("réponse envoyée au retour du réseau")

# 4 bis. Widget agrandi : réponses à plusieurs séances sans réseau, aucune ne remplace l'autre
jours = [sql(f"select to_char(current_date + {k}, 'YYYY-MM-DD')") for k in (20, 27, 34)]; coupure(1)
for j, s in zip(jours, "yny"): adb("shell", "am", "broadcast", "-a", f"{PAQUET}.REPONDRE", "-n", f"{PAQUET}/.WidgetVolley", "--es", "jour", j, "--es", "statut", s); time.sleep(1)
M = f"select coalesce(string_agg(statut, '' order by jour), '') from reponses where cle = 'zoé b.' and jour in ({', '.join(repr(j) for j in jours)})"; assert sql(M) == ""
coupure(0); adb("shell", "cmd", "jobscheduler", "run", "-f", PAQUET, "1", ok=False); attendre(M, "yny", 90); sql(f"delete from reponses where jour in ({', '.join(repr(j) for j in jours)})"); etape("plusieurs réponses envoyées au retour du réseau")

# 5. Autorisation retirée par l'admin
sql("delete from widgets"); n = trouver("^Non, répondre|^Relier$")   # la relecture automatique a pu le voir avant nous
if n.get("text") != "Relier": toucher("^Non, répondre|^Relier$")
trouver("^Relier$"); assert sql(R) == "y"; etape("widget coupé : Relier")
photo("coupe")

# 6. Mise à jour depuis l'appli, ouverte comme par le bouton du site : autorisation, téléchargement, confirmation d'Android
def version(): return re.search(r"versionCode=(\d+)", adb("shell", "dumpsys", "package", PAQUET))[1]
assert version() == "1"
accueil(); adb("shell", "am", "start", "-W", "-a", "android.intent.action.VIEW", "-d", "volleyajt://maj"); trouver("La version 1.99 est disponible"); photo("maj")
toucher("(?i)^mettre à jour$"); trouver("Android demande une autorisation"); photo("maj-autoriser")
toucher("^Ouvrir les réglages$"); toucher("(?i)^allow from this source$"); time.sleep(2); photo("maj-reglages")
if adb("shell", "pidof", PAQUET, ok=False) == "" or not any(re.search("Téléchargement|(?i:^update$|^install$)", n.get("text") or "") for n in noeuds()): adb("shell", "input", "keyevent", "BACK")
trouver("(?i)^(update|install)$"); photo("maj-android"); toucher("(?i)^(update|install)$")
fin = time.time() + 60
while version() != "99":
    if time.time() > fin: photo("echec"); print("À l'écran :", [n.get("text") for n in noeuds() if n.get("text")]); sys.exit("::error::Mise à jour non installée")
    time.sleep(2)
etape("mise à jour installée")
accueil()   # HOME depuis l'écran d'accueil ramène à la 1re page ; le widget est posé sur la suivante
if not any(re.search("^Relier$|^Oui", n.get("text") or "") for n in noeuds()):
    l, h = map(int, re.findall(r"(\d+)x(\d+)", adb("shell", "wm", "size"))[-1]); adb("shell", "input", "swipe", str(l * 9 // 10), str(h // 2), str(l // 10), str(h // 2), "200"); time.sleep(3)
trouver("^Relier$|^Oui"); photo("apres-maj"); etape("widget toujours en place")

J = adb("logcat", "-d")
if m := re.search(r"FATAL EXCEPTION(?:.*\n){0,3}.*" + re.escape(PAQUET) + r"(?:.*\n){0,25}", J): print(m[0]); sys.exit("::error::L'appli a planté.")
if "ANR in " + PAQUET in J: sys.exit("::error::L'appli a bloqué.")
etape("aucun plantage")

images(("formats-accueil", "pose-Colonne", "pose-Liste", "pose-Grand", "apercu-clair", "grand-clair", "grand-sombre", "lier", "attente", "site-autoriser", "accueil", "sans-reseau", "maj", "maj-autoriser", "maj-android", "apres-maj"))
if api == 34: brutes(("mini", "colonne", "liste", "grand"))
