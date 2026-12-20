# Carte du code — Volley AJT (présences)

But : éviter de relire tout le dépôt. Lire ce fichier d'abord, puis seulement les sections utiles.
**À tenir à jour dans le même commit que toute modification** (fichier, fonction clé, flux ou règle de déploiement).

## Fichiers
| Fichier | Rôle |
|---|---|
| `index.html` | Structure + toutes les fenêtres `<dialog>` (CSP stricte : pas de script/style inline). Classe `.info` : réservée au texte gris de `.who` ; le bouton « i » du profil est `.profh .info`. Aide joueur `details.aide` dans le footer (« Comment ça marche ? ») : à mettre à jour à chaque nouvelle fonction visible. |
| `app.js` | Toute la logique (IIFE unique, sections `// ---------- nom ----------`). |
| `app.css` | Styles ; sections `/* ---- nom ---- */`, thème clair/sombre via variables `:root`. |
| `config.js` | Réglages du club (URL + clé publique Supabase, créneaux, lieu, vacances). **Ne jamais écraser** : modifier une ligne précise. |
| `supabase.sql` | Schéma + fonctions RPC, idempotent (relançable entier). |
| `.github/workflows/supabase.yml` | Relance `supabase.sql` sur la base à chaque push sur `main` touchant ce fichier (secret `SUPABASE_DB_URL`). |
| `.github/workflows/relances.yml` + `scripts/relance.mjs` | Relances WhatsApp des sans-réponse (soir de la séance précédente 20h30, veille 18h30, J 12h15, J 16h15 Paris ; crons doublés été/hiver, le script garde le bon via `github.event.schedule`). Calendrier recopié d'`app.js` (à garder aligné). Envoi Telegram (API officielle) au bot privé de l'admin avec bouton `wa.me/?text=` « Envoyer au groupe WhatsApp » (secrets `TELEGRAM_TOKEN`, `TELEGRAM_CHAT_ID` facultatif : sinon pris via `getUpdates` et affiché dans le résumé), sinon résumé du run. Lancement manuel `test` = message d'essai. CallMeBot abandonné (« bot full »). Habitués = réponse dans les 60 j. Textes dans `scripts/textes-relances.json`. Anniversaires via RPC `anniversaires` (fonction `annivDe`, alignée sur `app.js`). Pas de relance si ≥ `ASSEZ` (8) oui. Absents récurrents (RPC `absences`) jamais relancés, comptés « non ». Rappels e-mail perso (`rappelsMail`, `composerMail`, textes `mail`) aux sans-réponse abonnés, créneaux `apres`/`veille` planifiés seulement : adresses lues par `psql` + `SUPABASE_DB_URL`, envoi Gmail SMTP (`nodemailer@7.0.13` installé par le workflow, secrets `SMTP_USER`/`SMTP_PASS`), lien `?stop=<jeton>` + en-tête List-Unsubscribe, boutons Oui/Non `?rep=<jeton>&j=<jour>&r=y|n` (textes `mail.oui`/`mail.non`) ; manuel `mail` = e-mail d'essai. |
| `.github/workflows/keepalive.yml` | Le 1er de chaque mois, réactive via l'API (`PUT actions/workflows/{id}/enable`, `GITHUB_TOKEN`, `actions: write`) tous les workflows du dépôt sauf ceux désactivés à la main : évite la pause GitHub après 60 j sans activité, sans commit. |
| `README.md` | Guide utilisateur/admin en français, à tenir à jour. |
| `ballon.svg`, `icon-*.png`, `og.png`, `manifest.webmanifest` | Icônes, partage, PWA. |

## app.js — repères (chercher par nom)
- Calendrier : `feries`, `pont`, `vacOf`, `calendrier(s)` (état prévu sans modif admin), `mois()` (séances du mois affiché avec `mods`), `moisProchain` ({y,m,s} de la vraie prochaine séance : `.row.next` et « Prochaine » seulement si le mois affiché ne la dépasse pas).
- État global : `view`, `rows` (réponses du mois), `mods` (modifs admin par jour), `admin` (code en localStorage `vb_admin`), `comptes`/`actif` (joueurs du téléphone).
- Serveur : objet `api` (deux implémentations : démo localStorage si `config.js` vide, code admin `0000` ; sinon Supabase via `rpc()`).
- Affichage : `render()` (liste), `renderSum()` (bandeau prochaine séance, « Tout oui/non »), séances passées repliées (`showPast`, `#pastbtn`, remis à false par `go`), `toNext()` (fait défiler jusqu'à la prochaine séance au 1er chargement), `toast(t,'err')` (erreurs visibles même en bas de page), `load()` (charge le mois), `go(y,m)` (change de mois, renvoie la promesse de `load`).
- Joueur : `apply(jours,v,toggle)` (Oui/Non), `openDlg` (prénom ; si des joueurs existent, liste « Qui répond sur cet appareil ? » (✓ = en cours, × = retirer), bouton `#addrow` « + Une autre personne » qui déplie le formulaire, état `adding`), `share` (partage WhatsApp : présents, absents, sans-réponse via `jAll` chargé dans `load()`), `mapsLinks` (itinéraire).
- Profil facultatif : `renderProf`, `saveProf` (bouton actif seulement si modifié ; enregistrement auto à la fermeture de `#dlg`), aide repliable `#pinfo`/`#phint`, formulaire `#pform` dans `#dlg` (anniversaire MM-JJ + e-mail + absence récurrente `#pabs` + case rappels e-mail `#prap`/`#praplbl` (discrète) visible si e-mail saisi, cochée d'office pour un nouvel e-mail (`rapSaved` : refus enregistré respecté), envoyée seulement si modifiée (`rapInit`, sinon null = inchangé), copie locale `vb_prof_<cle>`). Désinscription : `?stop=<jeton>` au chargement → `api.rappelStop`. Réponse depuis l'e-mail : `?rep=…&j=…&r=…` → fenêtre `#rdlg` (`api.repMail`, enregistrement par la page seulement si visible et `!navigator.webdriver`, anti-préchargement), puis `go` vers le mois. `annivs` + `annivDe(s)`/`seanceOn` (🎂 sur la séance la plus proche, ±3 j). Absence récurrente : `absR` (RPC `absences`), `absJ(cle,s)`, `absDe(s,list)` → compté « non » sans ligne en base (liste, `renderSum`, « Tout oui/non », `share`, `rStatut`), une vraie réponse l'emporte.
- Renommage : `renLocal(old,cle,nom)` (comptes, `vb_prof_`, actif) ; joueur : ✎ `#pren` → `#rnform` (`renShow`) ; au démarrage `nomDe` puis `api.renomme` (RPC `nouveau_nom`) sinon `logout`.
- Admin : `quitAdmin`, `AERR` (messages d'erreur RPC).
  - Fenêtre unique de séance `#edlg` : `openEdit(s)` (s=null → ajout), `eShow(s)`, `eStep(±1)` (‹ › même entre mois), `eSave`, formulaire repliable `#eform` (`eForm`), réponses `renderResp`/`rAll`/`loadPlayers`, filtres `rFilt`.
  - `#pdlg` joueurs inscrits (`renderPlayers`, panneau sous la ligne `pAct` {cle,m:"ren"|"del"} : ✎ renommer / « Retirer » avec confirmation et case `.prep`, `#pprof` anniversaires/e-mails), `#vdlg` vacances (`renderVac`, `loadVac`), `#xdlg` menu Administration (entrées `.mitem` neutres icône + sous-titre + ›, « Quitter » `.btn.quit`). Sous-fenêtres : bouton « ‹ » `[data-back]` = retour au menu (ou à `#edlg` si `#wdlg` ouvert via `#ewa`, `wFrom`).

## Flux
- Joueur : « Mon prénom » → Oui/Non par séance (re-toucher = effacer) → table `reponses`.
- Admin : bas de page → code → ✎ sur une séance (ou « ✎ Modifier les réponses » dans le détail) → même fenêtre `#edlg`.
- RPC admin (`supabase.sql`) : `admin_connexion`, `admin_seance`, `admin_retablir`, `admin_vacances`, `admin_supprimer_joueur`, `admin_reponse`, `admin_profils`, `admin_renommer_joueur` ; publiques : `joueur_profil` (écrit le profil ; `p_rappel` null = inchangé, colonnes `rappel`, `rappel_le` (preuve d'accord), `jeton`), `rappel_stop(jeton)` (désinscription), `reponse_mail(jeton, jour, statut)` (statut null = lecture ; séance hier → +45 j), `anniversaires` (prénom + MM-JJ, jamais l'e-mail), `absences` (cle, prénom, jour 0-6 ; colonne `profils.absent`), `renommer_joueur` (cle = lower(nom) : déplace joueurs/réponses/profil avec jeton, refuse `PRIS` ; interne `renommer`), `nouveau_nom(cle)` (table `renoms` ancien→nouveau). Table `profils` sans aucune lecture directe ; blocage 15 min après 5 codes faux.

## Déploiement
- Push direct sur `main` (GitHub Pages publie le site, ~1 min). Après modif de `app.css`/`app.js`, incrémenter `?v=` dans `index.html` (cache navigateur). Vérifier : `gh api "repos/ajt-volley/ajt-volley/actions/runs?per_page=3"`.
- Toute nouvelle fonction SQL va dans `supabase.sql` (idempotent) : le workflow la crée automatiquement.
- Plusieurs fils peuvent travailler en parallèle : `git pull --rebase origin main` avant chaque push.
- Tester en local en mode démo : copier le dépôt, vider `supabaseUrl` dans la copie de `config.js`, `python3 -m http.server`.
