# Volley AJT Le Taillan — qui vient ?

Page web où chaque joueur indique **Oui / Non** pour chaque séance (lundi et jeudi 17h30–19h30, Collège du Taillan-Médoc).
Un mois tient sur un écran de téléphone. Pas de compte : chaque joueur tape son prénom une fois et son appareil (téléphone ou PC) s'en souvient.
Pas de séance pendant les vacances scolaires (zone A), les jours fériés et les ponts (lundi avant un mardi férié) : tout est calculé automatiquement.

## Architecture

```mermaid
flowchart LR
  J[Téléphone du joueur] -->|page| P[GitHub Pages<br>app.js]
  P --> C[js/calendrier.js<br>règles des séances]
  P --> A[js/api.js<br>accès aux données]
  A -->|fonctions protégées par clé| S[(Supabase)]
  G[GitHub Actions<br>tous les quarts d'heure] --> R[scripts/relance.mjs]
  R --> C
  R --> S
  R --> T[Telegram] & M[E-mail] & N[Notifications]
  K[Sauvegarde hebdo chiffrée] --> S
```

| Fichier | Rôle |
|---|---|
| `index.html`, `app.css`, `app.js` | La page, sa mise en forme, son comportement |
| `js/calendrier.js` | Règles des séances (fériés, ponts, vacances, anniversaires), communes à la page et aux rappels |
| `js/api.js`, `js/supabase-2.119.2.js` | Accès aux données ; bibliothèque Supabase (licence MIT) |
| `config.js` | Vos réglages (clés Supabase, créneaux, lieu, vacances) |
| `sw.js`, `manifest.webmanifest`, `*.png`, `ballon.svg` | Notifications, secours sans réseau, icônes, aperçu WhatsApp (`og.png`) |
| `supabase.sql` | Base de données : tables, droits, fonctions |
| `scripts/` | Rappels automatiques, sauvegarde |
| `tests/`, `package.json` | Contrôles automatiques |
| `.github/workflows/` | Tâches automatiques (contrôles, base, rappels, sauvegarde) |

Choix faits, et pourquoi : pas de serveur à entretenir (GitHub Pages + Supabase, gratuits) ; pas d'étape de compilation (les fichiers du dépôt sont ceux du site) ; toute écriture passe par une fonction de la base qui vérifie la clé du joueur ou le code admin ; un rappel est noté dans la base avant d'être envoyé, donc jamais envoyé deux fois.

Sans clés Supabase, la page fonctionne en **mode démonstration** (données sur l'appareil, code admin `0000`).

## 1. Base de données Supabase (gratuit, ~5 min)

1. https://supabase.com → **Start your project** → créez le compte → **New project** : nom `volley-ajt`, région **Europe (Paris)** ou **Frankfurt**, mot de passe de base généré (gardez-le dans votre gestionnaire). → **Create new project**.
2. Menu de gauche **SQL Editor** → **New query** → collez tout `supabase.sql` → **Run**.
   Vérification : le bas de l'écran affiche `Success. No rows returned`.
3. **New query** à nouveau, tapez (remplacez `mon-code` par votre code admin, 6 caractères minimum, sans espace) :
   `select public.definir_code_admin('mon-code');`
   Vérification : la réponse est `Code administrateur enregistré`.
4. **Project Settings** (roue crantée) → **API Keys** : copiez la clé **Publishable** (ou `anon public`).
   **Project Settings → Data API** : copiez la **Project URL**. N'utilisez jamais la clé `secret` / `service_role`.
5. Dans `config.js`, remplacez seulement ces deux lignes :
   ```js
   supabaseUrl: "https://VOTRE-ID.supabase.co",   // et la même adresse dans index.html, ligne Content-Security-Policy (2 fois)
   supabaseKey: "sb_publishable_...",
   ```

Vérification depuis un terminal (remplacez l'URL et la clé) :
```bash
curl -s "https://VOTRE-ID.supabase.co/rest/v1/vacances?select=nom&limit=1" -H "apikey: sb_publishable_..."
```
Résultat attendu : `[]`

## 2. Mise en ligne GitHub Pages (gratuit, ~5 min)

1. https://github.com → **+** (en haut à droite) → **New repository** : nom `volley-ajt`, **Public** → **Create repository**.
2. Lien **uploading an existing file** → glissez tous les fichiers et dossiers du dépôt → **Commit changes**.
3. **Settings** → **Pages** → *Source* : **Deploy from a branch** ; *Branch* : `main` / `/ (root)` → **Save**.
4. Après 1 à 2 minutes, l'adresse s'affiche en haut de la page **Settings → Pages** : `https://VOTRE-COMPTE.github.io/volley-ajt/`.
5. Autre adresse que `ajt-volley.github.io/ajt-volley` ? Dans `index.html`, corrigez les lignes `og:url` et `og:image`.

Vérification :
```bash
curl -sI https://VOTRE-COMPTE.github.io/volley-ajt/ | head -1
curl -s https://VOTRE-COMPTE.github.io/volley-ajt/config.js | grep supabaseUrl
```
Résultats attendus : `HTTP/2 200`, puis la ligne avec votre URL Supabase.
Ouvrez la page : le bandeau jaune « Mode démonstration » ne doit **pas** apparaître.

## 3. Partager

Postez le **lien du club** (Administration → **Lien du club** → **Envoyer au groupe**) dans le groupe WhatsApp « Volley-ball Taillan », puis épinglez-le : sans lui, un appareil inconnu ne voit ni prénom ni présence. Sur téléphone, chacun peut faire
**Partager → Sur l'écran d'accueil** (iPhone, Safari) ou **⋮ → Ajouter à l'écran d'accueil** (Android, Chrome).

## Utilisation

- **Joueur** : « Mon prénom » → prénom → puis **Oui / Non** sur chaque séance. Toucher à nouveau le même bouton retire la réponse.
  « Tout oui / Tout non », sous la liste, répond pour toutes les séances du mois encore sans réponse. Toucher le nombre de présents affiche les noms. Les séances déjà passées du mois sont regroupées sur une ligne « ▸ N séances passées » (la toucher pour les revoir).
  Plusieurs personnes sur un téléphone : toucher son prénom → **👥 Autre personne** ; ensuite, toucher le prénom en haut puis celui de l'autre (« Répondre pour »). ✎ → « Retirer de cet appareil » enlève la personne affichée. Un prénom déjà pris est refusé (ajouter l'initiale : « Isabelle M. ») : personne ne peut répondre à la place d'un autre. Autre appareil (PC, tablette) : toucher son prénom → **🔗 Autre appareil** : son lien perso, à envoyer à soi-même et à ouvrir sur l'autre appareil. L'aide « Comment ça marche ? » en bas de page reprend tout cela pour les joueurs.
- **Lien du club** : Administration → **Lien du club** → **Envoyer au groupe**, puis épingler le message dans WhatsApp. Il donne accès à la lecture du site (jamais le droit de répondre pour quelqu'un) ; les messages au groupe et les rappels le contiennent déjà. Après le départ d'un membre : **Joueurs inscrits** → **Retirer**, puis **Lien du club** → **Changer le lien** et reposter le nouveau ; les joueurs inscrits n'ont rien à faire.
- **Partager** (icône en haut, à côté de « Y aller ») : envoie dans WhatsApp le nombre de présents, d'absents et de sans-réponse de la prochaine séance, **sans leurs prénoms** (seul celui d'un anniversaire à fêter apparaît), avec l'adresse simple du site (sans le code du club) : le message ne dit pas qui vient, même transféré.
- **Y aller** : itinéraire Google Maps, Waze ou Plans (iPhone) vers le collège.
- **Administrateur** : bas de page → « Comment ça marche ? » → tout en bas, « Accès administrateur » → code. Une fois connecté, un bouton « ⚙️ Administration » reste sous la liste des séances. Un bouton ✎ apparaît sur chaque ligne et ouvre **une seule fenêtre** par séance :
  en haut l'état (« ✅ Séance 17h30 – 19h30 ») ; **Oui / Non en face de chaque joueur** (toucher à nouveau efface la réponse, enregistré tout de suite,
  filtres Tous / Oui / Non / Sans réponse, recherche) ; « Modifier » déplie l'annulation, l'horaire et le motif. Les flèches ‹ › passent à la séance
  précédente ou suivante (même le mois d'après) sans fermer la fenêtre. « + Ajouter une séance » sous la liste. Fonctionne aussi pour une séance passée.
  Menu « Administration » : **Joueurs inscrits** (🔗 lien perso à renvoyer en privé à un joueur qui change d'appareil, avec « Changer le lien » si l'ancien a fuité ; ✎ renommer ; « Retirer » un nom) et **Calendrier** (vacances : « Vérifier avec les dates officielles » → « Enregistrer ». La vérification n'efface rien : ✅ conforme, ⚠️ dates différentes (« Garder » ou « Corriger »), ➕ période officielle manquante, ✋ ajoutée à la main (jamais modifiée). Seule la croix × retire une période. Les jours fériés sont comparés au service public ; un pont « règle du club » n'est pas officiel ; jours fériés et ponts à venir en lecture seule ; ⚠️ quand il reste moins de 4 mois de dates). Les joueurs voient ces jours directement dans la liste des séances.
  Après 5 codes faux, l'accès est bloqué 15 minutes.

## Mise à jour de la base (après une nouvelle version)

Quand une version ajoute une fonction administrateur (ex. « Modifier les réponses »), relancez `supabase.sql` :
**SQL Editor** → **New query** → collez tout `supabase.sql` → **Run**. Les données et le code admin sont conservés.
Vérification (nouvelle requête) :
```sql
select proname from pg_proc where proname = 'admin_reponse';
```
Résultat attendu : une ligne `admin_reponse`.

## Entretien

- **Chaque été** : Administration → Calendrier → Vérifier avec les dates officielles → Enregistrer.
- **Lieu exact** : si l'itinéraire tombe à côté de l'entrée du gymnase, mettez les coordonnées GPS dans `config.js` (`lat:` et `lon:`).
- **Changer de créneaux** : ligne `creneaux` de `config.js` (ex. `{ 1: [18, 20], 4: [17.5, 19.5] }`).
- **Supabase gratuit** : mis en pause après 7 jours sans aucune visite (pas le cas en saison). Sinon : bouton **Restore project**.

## Mise à jour automatique de la base (GitHub Actions)

Chaque modification de `supabase.sql` sur `main` relance automatiquement le fichier sur Supabase (workflow `.github/workflows/supabase.yml`). Plus besoin du SQL Editor pour les mises à jour.

Réglage unique :
1. Supabase → bouton **Connect** (en haut) → onglet **Connection String** → **Session pooler** → copiez l'URI (`postgresql://postgres.zjxvkcmtbixtcqepxxhu:[YOUR-PASSWORD]@aws-…pooler.supabase.com:5432/postgres`) et remplacez `[YOUR-PASSWORD]` par le mot de passe de la base (oublié : **Project Settings → Database → Reset database password**).
2. GitHub → dépôt → **Settings → Secrets and variables → Actions → New repository secret** : Name `SUPABASE_DB_URL`, Secret = l'URI complète → **Add secret**.
3. Test : **Actions → Mise à jour Supabase → Run workflow → Run workflow**. Vérification : coche verte en ~30 s.

## Anniversaire, e-mail et absence régulière (facultatif)

Chaque joueur peut, s'il le souhaite : bouton de son prénom (en haut à droite) → **🏐 Mes jours** (Les deux / Lundi / Jeudi), **🎂 Anniversaire** (jour + mois), **E-mail**. Tout s'enregistre tout seul (« ✓ Enregistré » sous le prénom). Tout vider efface ses infos. Le petit « i » affiche l'explication.
- Ces infos suivent le joueur : ouvert avec son lien perso, un autre téléphone les retrouve, avec ses réponses. Seul « Rappel sur ce téléphone » se règle sur chaque appareil. Modifier un champ ne touche pas aux autres. Sans réseau, rien n'est enregistré et c'est écrit sous le prénom.
- L'anniversaire (jour et mois, sans l'année) s'affiche 🎂 sur la séance la plus proche, dans le bouton Partager et dans les rappels WhatsApp.
- « Jeudi » (ou « Lundi ») dans **Mes jours** : le joueur est compté absent ces jours-là sans avoir à répondre, n'apparaît pas dans les « sans réponse » et n'est pas relancé. Il peut quand même répondre Oui une fois s'il vient exceptionnellement.
- Les e-mails ne sont lisibles que par l'administrateur, et chacun lit le sien avec son lien perso : **Administration → Joueurs → 🎂 Anniversaires et e-mails** (bouton « Copier les e-mails »).
- « Retirer » un joueur (confirmation détaillée) libère son prénom et efface son anniversaire, son e-mail et ses rappels ; ses réponses restent, sauf case « Supprimer aussi ses réponses » cochée.
- ✎ Renommer (admin dans Joueurs inscrits, ou le joueur via ✎ à côté de son prénom) : ex. « Carlos » → « Carlos L. » ; réponses, anniversaire, e-mail et rappels gardés, nom déjà pris refusé. Les téléphones restés sur l'ancien nom passent seuls au nouveau.
- Interrupteur **Rappel par e-mail** : visible dès qu'un e-mail est saisi, **activé par défaut** pour un nouvel e-mail : rappel de service aux membres de l'association (intérêt légitime), décochable à tout moment et lien d'arrêt dans chaque e-mail ; un refus déjà enregistré est respecté. Voir « Rappels e-mail » ci-dessous.

## Notifications sur le téléphone (gratuit, rien à configurer)

Chaque joueur peut activer, dans « Mon prénom », **🔔 Rappel sur ce téléphone**. Si ni lui (ni les autres personnes de ce téléphone) n'a répondu, une notification arrive **le soir de la séance précédente (20h30), la veille (18h30) et le midi du jour J (12h15)** :
- **Android** : boutons **✅ Oui, je viens / ❌ Non** directement dans la notification, réponse enregistrée sans ouvrir la page.
- **iPhone (iOS 16.4 ou plus)** : seulement si le site est installé sur l'écran d'accueil (Safari → Partager → Sur l'écran d'accueil) ; toucher la notification ouvre la page.

Notifications bloquées ? Il y a 3 autorisations : le téléphone autorise le navigateur, le navigateur autorise le site, puis l'interrupteur du site. Toucher l'interrupteur affiche le chemin exact selon le navigateur détecté (Chrome, Brave, Samsung Internet, Firefox, Safari…) ; au retour sur la page, le rappel s'active tout seul. Sur Android, Chrome est conseillé, sans être imposé.

**Installer l'appli** : un seul lien « 📲 Installer l'appli », sous la liste des séances pour un joueur connecté (× = masqué 30 jours) et en bas de « Mon prénom ». Sur Android 8 ou plus, il ouvre l'appli avec widget (la simple icône sans widget reste proposée dans la même fenêtre) ; sur iPhone et ordinateur, le site sur l'écran d'accueil : installation native quand le navigateur le permet, sinon les 2-3 gestes pour ce navigateur. Le lien disparaît quand le navigateur sait que l'appli Android est installée (Chrome ; ailleurs, il peut rester affiché).
- Pastille sur l'icône de l'appli tant que la prochaine séance attend ta réponse (Android, iPhone, ordinateur).
- **Appui long sur l'icône** (Android) : « Oui, je viens » / « Non, pas cette fois » pour la prochaine séance ; ces deux raccourcis peuvent être glissés sur l'écran d'accueil comme des boutons.

Mêmes règles que les relances : rien dès 8 oui, rien pour un « Jamais le lundi/jeudi », ni pendant vacances / férié / annulation. Les clés d'envoi (VAPID) sont créées automatiquement dans la base par le workflow « Mise à jour Supabase » : aucun secret à ajouter. Essai : **Actions → Relances WhatsApp → Run workflow → `push`** (envoie une notification d'essai aux téléphones activés depuis moins de 2 h). Textes : bloc `"push"` de `scripts/textes-relances.json`. Un site installé ne peut pas fournir lui-même de widget d'écran d'accueil (comme la météo).

## Appli Android et widget Oui / Non (tous les joueurs)

Dossier `android/`. L'appli ouvre le site dans le navigateur du téléphone (le joueur garde son prénom et ses rappels) et ajoute un vrai widget d'écran d'accueil : « Volley », jour, heure et nombre de présents de la prochaine séance, **Oui / Non** en un geste. Agrandi (2 cases sur 2 ou plus), il liste les prochaines séances, chacune avec ses **Oui / Non** : plus il est haut, plus il en montre (9 au plus). En 1 case sur 1, le ballon 🏐 remplace le mot « Volley ». Quatre formats au choix dans la liste des widgets d'Android (appui long sur l'écran d'accueil → Widgets → Volley AJT), chacun avec un aperçu aux prénoms inventés : **Mini** (2 cases de large sur 1 de haut, prochaine séance), **Colonne** (2 sur 3, plusieurs séances), **Liste** (3 sur 3, avec les prénoms), **Grand** (4 sur 4, un maximum de séances). Tous se redimensionnent ensuite par appui long, jusqu'à 1 case sur 1. « Poser le widget » dans l'appli pose le Mini. Android 8 ou plus ; sur iPhone, le site installé reste la solution.

- **Télécharger** : « Mon prénom » → « 📲 Installer l'appli avec widget Oui / Non », ou le lien direct `https://github.com/ajt-volley/ajt-volley/releases/latest/download/volley-ajt.apk`.
- **Sans réseau** : la réponse est gardée et part toute seule au retour du réseau.
- **Relier** : bouton « Relier » du widget (ou appui long sur l'icône → « Oui / Non ») → le site demande confirmation. Un joueur par téléphone. Pour couper : comme ci-dessous, changer le lien du joueur.
- **Nouvelle version** : automatique à chaque fusion dans `main` qui touche `android/`, `config.js` ou `js/calendrier.js` (workflow **Appli Android**, page **Releases**). Le site, lui, se met à jour sans réinstaller. Pour l'appli, un bandeau « 🔄 Nouvelle version de l'appli » apparaît sur le site et « MAJ ⬇ » dans le widget (vérifié au plus toutes les 12 h, 6 h sur le site ; ou tout de suite : « Mon prénom » → « 🔄 Vérifier les mises à jour », visible quand l'appli est installée) : à partir de la version 1.22, **Mettre à jour** la télécharge et l'installe depuis l'appli (Android demande une autorisation la première fois) ; avant, il faut ouvrir le nouveau fichier à la main.
- **Clé de signature** : créée une seule fois dans la base (table `apk_cle`), comprise dans la sauvegarde chiffrée. Ne pas l'effacer : chacun devrait désinstaller puis réinstaller.

## Widget Android (appli Claude)

Widget de l'organisateur, posé depuis l'appli Claude sur Android : prochaine séance, nombre de présents, boutons **Oui / Non** sans ouvrir la page. Il ne contient aucune clé : au premier usage, **Relier** puis **Autoriser** ouvre le site, qui demande confirmation au joueur (lien valable 15 min). Le widget reçoit alors un secret à lui, qui ne permet que de lire les séances et de répondre Oui/Non pour ce joueur. Pour le couper : Administration → Joueurs inscrits → 🔗 → changer le lien.

## Rappels e-mail personnels (Gmail, gratuit)

Les joueurs qui ont coché la case reçoivent, **seulement s'ils n'ont pas répondu**, un e-mail à leur prénom : **le soir de la séance précédente (20h30)** et **la veille (18h30)**, avec deux gros boutons **✅ Oui, je viens / ❌ Non** : un clic ouvre le site, enregistre la réponse pour la séance de l'e-mail et permet de changer d'avis. Le lien est personnel (jeton secret du joueur) : il ne peut répondre que pour lui, et seulement pour une séance entre hier et +45 jours. Rien n'est enregistré par la simple ouverture du lien par un robot de messagerie (l'enregistrement est fait par la page, page visible). Mêmes règles que les relances WhatsApp : rien pendant vacances / férié / pont / annulation, rien dès 8 oui, rien pour un « Jamais le lundi/jeudi », rien pour les joueurs sans réponse depuis 60 jours. Chaque e-mail contient **Ne plus recevoir ces rappels** (arrêt en un clic, sans connexion) ; décocher la case fait pareil. Textes : bloc `"mail"` de `scripts/textes-relances.json`.

Envoi par le compte Gmail de l'association (mot de passe d'application, ~500 e-mails/jour gratuits). Réglage unique (~5 min) :
1. Avec le compte Gmail qui enverra (idéalement un compte de l'asso) : **myaccount.google.com → Sécurité → Validation en deux étapes** → l'activer.
2. **myaccount.google.com/apppasswords** → Nom de l'application `Volley rappels` → **Créer** → copier le code de 16 lettres (affiché une seule fois).
3. GitHub → dépôt → **Settings → Secrets and variables → Actions → New repository secret** : `SMTP_USER` = l'adresse Gmail → **Add secret** ; puis `SMTP_PASS` = le code de 16 lettres (espaces acceptés) → **Add secret**. `SUPABASE_DB_URL` existe déjà.
4. Test : **Actions → Relances WhatsApp → Run workflow** → `mail` → **Run workflow**. Vérification : coche verte, e-mail « 🏐 Volley demain… » reçu sur l'adresse Gmail, et le résumé indique le nombre de joueurs abonnés.

Les lancements manuels `auto`/`apres`/`veille` n'envoient jamais d'e-mail aux joueurs (Telegram seulement) : seuls les passages planifiés le font. Le résumé de chaque run indique « E-mails de rappel : X envoyé(s) ».

## Relances WhatsApp automatiques (GitHub Actions + Telegram, gratuit)

Le workflow `.github/workflows/relances.yml` (script `scripts/relance.mjs`) compte les joueurs qui n'ont pas répondu et t'envoie sur **Telegram** (bot privé, API officielle, aucun risque de blocage) un message avec un bouton **📲 Envoyer au groupe WhatsApp** :

```
⏰ Volley ce soir 17h30–19h30, on y est presque !
✅ 9 oui · ❌ 2 non · ⏳ 4 en attente
Dernier petit rappel, promis après on vous laisse tranquilles 😇 : Marie, Paul, Théo, Zoé
👉 https://ajt-volley.github.io/ajt-volley/
```

- Heures (Paris, hiver comme été) : **le soir de la séance précédente 20h30** (pour la suivante), **la veille 18h30**, **le jour J 12h15** et **16h15** (dernier appel). GitHub lance souvent ces tâches en retard : le workflow passe tous les quarts d'heure et envoie dès que possible dans la plage (midi jusqu'à 15h, dernier appel jusqu'à 17h, veille jusqu'à 21h30, après séance jusqu'à 22h15). Trop tard : rien n'est envoyé plutôt qu'un rappel en pleine nuit. Un même rappel ne part jamais deux fois.
- Rien n'est envoyé s'il n'y a pas de séance (vacances, férié, pont, annulation admin) ou si tout le monde a répondu. Une séance ajoutée par l'admin est relancée aussi.
- Ne sont cités que les joueurs ayant répondu au moins une fois en 60 jours (ou inscrits depuis moins de 60 jours).
- Pas de relance dès que **8 joueurs ou plus** ont dit oui (réglage `ASSEZ` dans `scripts/relance.mjs`).
- Ton amical et léger (3 tournures par rappel, qui changent d'une séance à l'autre) ; tous les textes se modifient dans **`scripts/textes-relances.json`** (GitHub : ouvrir le fichier → crayon ✎ → modifier entre les guillemets → **Commit changes**).
- 🎂 Anniversaires : souhaités dans le rappel de la séance la plus proche (3 jours max). La veille, un message d'anniversaire part même s'il n'y a pas besoin de relance.
- Transfert au groupe : bouton **📲 Envoyer au groupe WhatsApp** sous le message → WhatsApp s'ouvre avec le texte pré-rempli → choisir le groupe → **Envoyer**.
- Le bouton **Partager** du site donne aussi le nombre de sans-réponse, sans les prénoms. Pour relancer avec les prénoms : **Administration → Message au groupe WhatsApp**.

Réglage unique (~3 min) :
1. Installe **Telegram** sur ton téléphone (gratuit). Ouvre la conversation **@BotFather** (badge bleu ✔) → **Démarrer** → envoie `/newbot` → un nom (`Rappels Volley AJT`) → un identifiant finissant par `bot` (`ajt_volley_rappels_bot`). BotFather répond avec un **jeton** (`123456789:AA…`) : ne le colle nulle part ailleurs qu'à l'étape 2.
2. Ouvre ton nouveau bot (lien `t.me/…` donné par BotFather) → **Démarrer** (envoie `/start`).
3. GitHub → dépôt → **Settings → Secrets and variables → Actions → New repository secret** : Name `TELEGRAM_TOKEN`, Secret = le jeton → **Add secret**.
4. Test (dans les 24 h qui suivent l'étape 2) : **Actions → Relances WhatsApp → Run workflow** → `test` → **Run workflow**. Vérification : coche verte et message « ✅ Test des relances volley » sur Telegram. Le résumé du run (run → **Summary**) affiche un numéro : crée le secret `TELEGRAM_CHAT_ID` avec ce numéro (même menu qu'à l'étape 3), sinon les envois s'arrêtent si tu n'écris pas au bot pendant 24 h.

GitHub met en pause les tâches planifiées d'un dépôt public après 60 jours sans activité : le workflow `.github/workflows/keepalive.yml` (« Maintien des tâches planifiées ») les réactive automatiquement le 1er et le 15 de chaque mois, sans rien modifier dans le dépôt. Rien à faire.

Le résumé du run (Actions → run → Summary) ne contient que des nombres : le dépôt est public. Les anciens secrets `CALLMEBOT_*` ne servent plus (Settings → Secrets → 🗑 si tu les avais créés).

## Sauvegarde (à activer, ~2 min)

L'offre gratuite de Supabase ne sauvegarde pas la base. Le workflow **Sauvegarde de la base** le fait chaque dimanche, chiffré, et garde 90 jours d'historique.

1. Dans ton gestionnaire de mots de passe, **génère** un mot de passe aléatoire de 32 caractères et enregistre-le (sans lui, les sauvegardes sont illisibles). Pas de phrase inventée : le dépôt est public, le fichier chiffré est donc téléchargeable par d'autres.
2. GitHub → dépôt → **Settings → Secrets and variables → Actions → New repository secret** : Name `SAUVEGARDE_CLE`, Secret = ce mot de passe → **Add secret**.
3. **Actions → Sauvegarde de la base → Run workflow → Run workflow** (case vide). Vérification : coche verte et un fichier `base` en bas du run.

Restaurer : ouvrir le run de la sauvegarde voulue, copier le numéro à la fin de son adresse (`…/actions/runs/NUMÉRO`), puis **Run workflow** avec ce numéro. **Toute la base est remplacée** par cette sauvegarde ; l'état actuel est sauvegardé juste avant.

## Sécurité

- **Lecture réservée au club** : prénoms, réponses, anniversaires et absences ne sortent de la base qu'avec la clé d'un joueur inscrit, le lien du club ou un widget autorisé. Le lien peut être retransmis : il écarte les inconnus, pas un membre indiscret. S'il a circulé : Administration → **Lien du club** → **Changer le lien**.
- **Changer le code administrateur** (12 caractères ou plus conseillés, sans espace) : Supabase → **SQL Editor** → **New query** → `select public.definir_code_admin('nouveau-code');` → **Run**. Résultat attendu : `Code administrateur enregistré`. Efface ensuite la requête de l'historique du SQL Editor. Chaque téléphone admin redemandera le code.
- 5 codes faux = 15 min de blocage. Les adresses Internet d'où l'admin s'est connecté depuis moins de 30 jours ont leur propre compteur : un inconnu ne peut pas bloquer l'admin. Message 🔐 sur Telegram en cas de blocage. Seule une empreinte de l'adresse est gardée, 30 jours au plus.
- Limites par adresse Internet et par heure : 20 inscriptions, 20 demandes de widget. Un prénom contenant un lien est refusé, les caractères invisibles sont retirés.
- **Contrôle du site et de la base en service** : workflow **Contrôle de sécurité**, chaque lundi et après chaque mise à jour de la base. À la main : **Actions → Contrôle de sécurité → Run workflow**. Résultat attendu : coche verte et « Tout est bon » dans le résumé. Un ❌ nomme la protection qui manque.
- Connexion des tâches GitHub à la base : chiffrée, et refusée si le serveur n'est pas celui de Supabase ; certificat de Supabase dans `certs/` (valable jusqu'en avril 2031).

## Données personnelles

- Information des joueurs : bas de page → « Comment ça marche ? » → **🔒 Mes données** (`index.html`). À corriger si un service, une durée ou la visibilité change.
- Réponses de plus d'un an : effacées automatiquement par les rappels ; les mois plus anciens s'affichent vides.
- Un joueur demande l'effacement : **Administration → Joueurs → Retirer**, case « Supprimer aussi ses réponses » cochée.

## Contrôles automatiques

À chaque modification, le workflow **Contrôles** vérifie le calendrier, les rappels, la base (sur une base vide) et la page dans deux navigateurs : Chromium (Android, ordinateur) et WebKit, le moteur de Safari, réglé comme un iPhone.

Le workflow **Essai iPhone** ouvre en plus le site dans le vrai Safari d'un iPhone simulé par Apple, avec une vraie base vide : lien perso ouvert sur un deuxième téléphone, réponses et infos reprises, réponse donnée, coupure de réseau, fenêtres. Il se lance à chaque modification de la page ou de la base, et chaque mois. À la main : **Actions → Essai iPhone → Run workflow**. Résultat attendu : coche verte, et des captures d'écran à télécharger en bas de la page (`captures-iphone`). Passage « annulé » après 15 minutes sans avoir démarré : GitHub n'avait aucune machine Apple libre, ce n'est pas un défaut du site ; le workflow **Relance de l'essai iPhone** le relance tout seul (5 passages au plus, 15 minutes entre deux). Un vrai échec n'est jamais relancé. Les boutons sont activés directement, le geste du doigt n'est pas simulé.

Pas couvert, à vérifier sur un vrai iPhone : l'appli ajoutée à l'écran d'accueil et la réception des notifications.

En local : `npm ci`, puis `npm test` (règles) et `npm run test:navigateur` (page ; `NAVIGATEUR=webkit npm run test:navigateur` pour l'iPhone, après `npx playwright install webkit`). Résultat attendu : `fail 0`.

## Problèmes fréquents

| Message / symptôme | Cause | Correction |
|---|---|---|
| Bandeau jaune « Mode démonstration » en ligne | `config.js` sans URL/clé ou pas envoyé | Remplir les 2 lignes, renvoyer `config.js` |
| « Le service de réponses n'a pas pu se charger » | Fichier `js/supabase-2.119.2.js` mal chargé ou absent | Recharger ; vérifier que le fichier est dans le dépôt |
| « Hors connexion : réponses du … » | Pas de réseau | Normal : les réponses affichées sont les dernières connues, tout revient avec le réseau |
| « 🔒 Réservé aux joueurs du club » | Appareil jamais relié, ou lien du club changé | Ouvrir (ou coller) le dernier lien du club épinglé dans le groupe, ou son lien perso |
| « Trop d'inscriptions en peu de temps » | Plus de 60 inscriptions en une heure (protection contre les robots) | Attendre une heure |
| Telegram : « ⚠️ Rappels volley… échec(s) » | E-mails ou notifications refusés | Lire le détail, voir les lignes `534`, `535`, `550` plus bas ; nouvel essai automatique au passage suivant |
| Sauvegarde : `clé SAUVEGARDE_CLE différente` | Secret changé depuis cette sauvegarde | Remettre l'ancienne phrase, restaurer, puis remettre la nouvelle |
| « Impossible de charger les réponses » | URL/clé fausse, SQL non exécuté, projet en pause | Refaire le test `curl` (étape 1) ; relancer `supabase.sql` (Actions → Mise à jour Supabase → Run workflow) ; **Restore project** |
| `relation "public.vacances" does not exist` (curl) | `supabase.sql` pas exécuté | SQL Editor → coller → Run |
| « Aucun code administrateur n'est encore défini » | Étape 1.3 oubliée | `select public.definir_code_admin('mon-code');` |
| « Code administrateur incorrect » / « Trop d'essais » | Mauvais code / 5 erreurs | Réessayer ou attendre 15 min ; redéfinir le code avec la même commande |
| Page 404 sur github.io | Pages pas activé ou fichiers dans un sous-dossier | Settings → Pages ; `index.html` doit être à la racine |
| Aperçu WhatsApp sans image | Cache WhatsApp | Repartager le lien avec `?v=2` à la fin |
| Action « Mise à jour Supabase » rouge : `Secret SUPABASE_DB_URL absent` | Secret pas créé | Settings → Secrets and variables → Actions → New repository secret |
| `password authentication failed` (Action) | Mot de passe faux dans l'URI | Refaire l'URI ; au besoin Reset database password puis mettre à jour le secret |
| `Network is unreachable` / `could not translate host name` (Action) | URI « Direct connection » (IPv6) au lieu de « Session pooler » | Reprendre l'URI **Session pooler** |
| « Fonction absente de la base : exécute la mise à jour SQL » | `supabase.sql` pas relancé après la mise à jour | Actions → Mise à jour Supabase → Run workflow (ou SQL Editor → coller `supabase.sql` → Run) |
| Action « Relances WhatsApp » rouge : `Telegram refuse le jeton : Unauthorized` | Jeton faux ou régénéré | @BotFather → `/mybots` → ton bot → **API Token** → mettre à jour le secret `TELEGRAM_TOKEN` |
| Rouge : `envoie /start à ton bot…` | Pas de `TELEGRAM_CHAT_ID` et aucun message au bot depuis 24 h | Envoyer `/start` au bot, relancer le test, créer `TELEGRAM_CHAT_ID` avec le numéro du résumé |
| Rouge : `Telegram refuse : 403 Forbidden: bot was blocked by the user` | Bot bloqué/supprimé dans Telegram | Rouvrir le bot → **Redémarrer** |
| Rouge : `Telegram refuse : 400 Bad Request: chat not found` | `TELEGRAM_CHAT_ID` faux | Supprimer le secret, `/start` au bot, relancer le test, recréer le secret |
| Résumé : `secrets SMTP_USER / SMTP_PASS … absents` | Secrets e-mail pas créés | Étape 3 des rappels e-mail |
| Rouge : `534-5.7.9 Application-specific password required` | Mot de passe Gmail normal au lieu du mot de passe d'application | Étape 2, puis mettre à jour `SMTP_PASS` |
| Rouge : `535-5.7.8 Username and Password not accepted` | Code d'application faux/révoqué, ou `SMTP_USER` ≠ compte du code | Recréer le code (étape 2), mettre à jour `SMTP_PASS` ; vérifier `SMTP_USER` |
| Page apppasswords « paramètre non disponible » | Validation en deux étapes inactive (ou compte pro géré) | Étape 1 ; sinon utiliser un Gmail personnel |
| `lecture des e-mails impossible : …` | `SUPABASE_DB_URL` faux | Même correction que l'Action « Mise à jour Supabase » |
| `550 5.4.5 Daily user sending limit exceeded` | Plus de 500 e-mails/jour | Attendre 24 h |
| Page « Ce lien de réponse n'est plus valable » | Joueur retiré, ou e-mail d'essai (jeton factice) | Normal ; répondre sur la page |
| E-mail reçu dans Spam / Promotions | Premier envoi d'une nouvelle adresse | « Non spam » + ajouter l'adresse aux contacts |
| Joueur : « Lien de désinscription inconnu » | Lien déjà utilisé, ou profil effacé | Rien à faire : il ne reçoit plus d'e-mail |
| Le bouton ouvre WhatsApp sans le groupe | Normal : WhatsApp ne permet pas de cibler un groupe par lien | Choisir le groupe dans la liste |
| Relance non reçue, run vert « Pas de séance » / « tout le monde a répondu » | Comportement normal | Rien à faire |
| Plus aucune relance après plusieurs semaines | GitHub a désactivé la tâche planifiée (normalement évité par le workflow « Maintien des tâches planifiées », qui les réactive chaque mois) | Actions → Relances WhatsApp → **Enable workflow**, puis Actions → Maintien des tâches planifiées → **Run workflow** |
| « … est déjà pris » | Même prénom déjà pris | Autre personne : ajouter l'initiale. Même personne sur un autre appareil : ouvrir son lien perso (🔗) ou le demander à l'admin (Joueurs → 🔗) |
| « Infos non chargées : vérifie ta connexion » | Infos du joueur illisibles pour l'instant | Rien n'est perdu : rouvrir la fenêtre avec du réseau. Si ça dure : Actions → Mise à jour Supabase → Run workflow |
| iPhone : le site a oublié mon prénom | Safari efface la mémoire d'un site resté 7 jours d'utilisation de Safari sans être ouvert (règle d'Apple) | Rouvrir son lien perso : réponses et infos reviennent. Pour l'éviter : ajouter le site à l'écran d'accueil et y coller son lien perso |
| « Pour répondre ici en tant que … » | Appareil connecté avant les clés secrètes | Ouvrir son lien perso (🔗 sur l'appareil où il répond) ou admin → Joueurs → 🔗 |
| « Cet appareil n'est plus reconnu » | Lien changé par l'admin, ou joueur retiré | Admin → Joueurs → 🔗 → envoyer le lien en privé |

## Limites connues

- Pas de mot de passe joueur : chaque appareil garde une clé secrète du joueur (122 bits aléatoires), exigée par la base pour répondre, modifier ses infos ou se renommer. Un prénom déjà pris est refusé. Le lien perso contient cette clé : à ne jamais poster dans le groupe. Appareils connectés avant cette protection : lien perso à demander à l'admin (Joueurs → 🔗) ; la récupération automatique est fermée depuis le 25/12/2026, un inconnu pouvait en profiter.
- Le code admin est mémorisé sur le téléphone de l'administrateur jusqu'à « Quitter le mode administrateur ».
