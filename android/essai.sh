#!/usr/bin/env bash
# Essai rapide sur un téléphone virtuel (apk.yml) : l'appli s'installe, le widget se dessine dans ses états, rien ne plante.
set -euo pipefail
mkdir -p captures
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb logcat -c
adb shell "echo '_ --disable-fre --no-default-browser-check --no-first-run' > /data/local/tmp/chrome-command-line"   # pas d'accueil de Chrome
adb shell am set-debug-app --persistent com.android.chrome
photo() { sleep 4; adb exec-out screencap -p > "captures/$1.png"; }
D=$(adb shell wm density | grep -oE "[0-9]+" | tail -1)
adb shell wm density $((D * 6 / 10))   # tout l'aperçu tient à l'écran
adb shell am start -W -n fr.ajtvolley.app/.ApercuActivity; photo apercu
adb shell wm density reset
adb shell am start -W -n fr.ajtvolley.app/.LierActivity; photo lier
adb shell am start -W -n fr.ajtvolley.app/.SiteActivity; sleep 8   # pas de capture : le vrai site montre des prénoms, et ces journaux sont publics
if adb logcat -d | grep -A25 'FATAL EXCEPTION' | grep -B2 -A25 'fr.ajtvolley.app'; then echo "::error::L'appli a planté."; exit 1; fi
echo "Aucun plantage."
pip install -q --break-system-packages pillow
for f in apercu; do python3 -c "from PIL import Image as I;i=I.open(\"captures/$f.png\").convert(\"RGB\");i.resize((420,420*i.height//i.width)).quantize(64).save(\"captures/$f-petit.png\")" && { echo "IMAGE $f"; base64 -w 0 "captures/$f-petit.png"; echo; }; done || true
