# Volley AJT Le Taillan — qui vient ?

Page web où chaque joueur indique **Oui / Non** pour chaque séance (lundi et jeudi 17h30–19h30, Collège du Taillan-Médoc).
Un mois tient sur un écran de téléphone. Pas de compte : chaque joueur tape son prénom une fois et son appareil (téléphone ou PC) s'en souvient.
Pas de séance pendant les vacances scolaires (zone A), les jours fériés et les ponts (lundi avant un mardi férié) : tout est calculé automatiquement.

## Fichiers à envoyer (tous, à la racine du dépôt)

| Fichier | Rôle |
|---|---|
| `index.html` | La page |
| `app.js` | Le fonctionnement |
| `app.css` | La mise en forme |
| `config.js` | Vos réglages (clés Supabase, créneaux, lieu, vacances) |
| `manifest.webmanifest` | Icône « Ajouter à l'écran d'accueil » (Android et iPhone) + raccourcis Oui / Non (appui long sur l'icône, Android) |
| `sw.js` | Notifications de rappel avec boutons Oui / Non, pastille sur l'icône |
| `badge.png`, `raccourci-oui.png`, `raccourci-non.png` | Petite icône des notifications, icônes des raccourcis |
| `ballon.svg` | Ballon de volley de l'en-tête et icône d'onglet |
| `icon-192.png`, `icon-512.png`, `icon-maskable.png`, `apple-touch-icon.png` | Icônes (écran d'accueil) |
| `og.png` | Image d'aperçu du lien dans WhatsApp |
| `supabase.sql` | À exécuter dans Supabase (ne sert pas sur le site, peut rester dans le dépôt) |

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
   supabaseUrl: "https://VOTRE-ID.supabase.co",
   supabaseKey: "sb_publishable_...",
   ```

Vérification depuis un terminal (remplacez l'URL et la clé) :
```bash
curl -s "https://VOTRE-ID.supabase.co/rest/v1/joueurs?select=cle&limit=1" -H "apikey: sb_publishable_..."
```
Résultat attendu : `[]`

## 2. Mise en ligne GitHub Pages (gratuit, ~5 min)

1. https://github.com → **+** (en haut à droite) → **New repository** : nom `volley-ajt`, **Public** → **Create repository**.
2. Lien **uploading an existing file** → glissez tous les fichiers du tableau ci-dessus → **Commit changes**.
3. **Settings** → **Pages** → *Source* : **Deploy from a branch** ; *Branch* : `main` / `/ (root)` → **Save**.
4. Après 1 à 2 minutes, l'adresse s'affiche en haut de la page **Settings → Pages** : `https://VOTRE-COMPTE.github.io/volley-ajt/`.
5. Dans `index.html`, remplacez `ADRESSE-DU-SITE` dans la ligne `og:image` par cette adresse sans la barre finale, ex. :
   `<meta property="og:image" content="https://VOTRE-COMPTE.github.io/volley-ajt/og.png">`
   (sur GitHub : ouvrir `index.html` → crayon ✎ → modifier → **Commit changes**).

Vérification :
```bash
curl -sI https://VOTRE-COMPTE.github.io/volley-ajt/ | head -1
curl -s https://VOTRE-COMPTE.github.io/volley-ajt/config.js | grep supabaseUrl
```
Résultats attendus : `HTTP/2 200`, puis la ligne avec votre URL Supabase.
Ouvrez la page : le bandeau jaune « Mode démonstration » ne doit **pas** apparaître.

## 3. Partager

Postez le lien dans le groupe WhatsApp « Volley-ball Taillan ». Sur téléphone, chacun peut faire
**Partager → Sur l'écran d'accueil** (iPhone, Safari) ou **⋮ → Ajouter à l'écran d'accueil** (Android, Chrome).

## Utilisation

- **Joueur** : « Mon prénom » → prénom → puis **Oui / Non** sur chaque séance. Toucher à nouveau le même bouton retire la réponse.
  « Tout oui / Tout non » répond pour toutes les séances du mois encore sans réponse. Toucher le nombre de présents affiche les noms. Les séances déjà passées du mois sont regroupées sur une ligne « ▸ N séances passées » (la toucher pour les revoir).
  Plusieurs personnes sur un téléphone : toucher son prénom → « + Une autre personne ». Un prénom déjà pris est refusé (ajouter l'initiale : « Isabelle M. ») : personne ne peut répondre à la place d'un autre. Autre appareil (PC, tablette) : toucher son prénom → **🔗 Mon lien perso**, l'envoyer à soi-même et l'ouvrir sur l'autre appareil. L'aide « Comment ça marche ? » en bas de page reprend tout cela pour les joueurs.
- **Partager** : envoie dans WhatsApp le nombre et les noms des présents de la prochaine séance, avec le lien.
- **Y aller** : itinéraire Google Maps, Waze ou Plans (iPhone) vers le collège.
- **Administrateur** : bas de page → « Accès administrateur » → code. Un bouton ✎ apparaît sur chaque ligne et ouvre **une seule fenêtre** par séance :
  en haut l'état (« ✅ Séance 17h30 – 19h30 ») ; **Oui / Non en face de chaque joueur** (toucher à nouveau efface la réponse, enregistré tout de suite,
  filtres Tous / Oui / Non / Sans réponse, recherche) ; « Modifier » déplie l'annulation, l'horaire et le motif. Les flèches ‹ › passent à la séance
  précédente ou suivante (même le mois d'après) sans fermer la fenêtre. « + Ajouter une séance exceptionnelle » sous la liste. Fonctionne aussi pour une séance passée.
  Menu « Administration » : **Joueurs inscrits** (🔗 lien perso à renvoyer en privé à un joueur qui change d'appareil, avec « Changer le lien » si l'ancien a fuité ; ✎ renommer ; « Retirer » un nom) et **Vacances scolaires** (« Récupérer les dates officielles » → vérifier → « Enregistrer »).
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

- **Chaque été** : Administration → Vacances scolaires → Récupérer les dates officielles → Enregistrer.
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

Chaque joueur peut, s'il le souhaite : bouton de son prénom (en haut à droite) → **Infos** → en haut, **🏐 Mes jours de volley** (Lundi et jeudi / Lundi seulement / Jeudi seulement, enregistré dès le toucher), puis jour + mois, e-mail → **Enregistrer** (enregistré aussi automatiquement en fermant la fenêtre). Tout vider efface ses infos. Le petit « i » affiche l'explication.
- L'anniversaire (jour et mois, sans l'année) s'affiche 🎂 sur la séance la plus proche, dans le bouton Partager et dans les rappels WhatsApp.
- « Jeudi seulement » (ou « Lundi seulement ») : le joueur est compté absent ces jours-là sans avoir à répondre, n'apparaît pas dans les « sans réponse » et n'est pas relancé. Il peut quand même répondre Oui une fois s'il vient exceptionnellement.
- Les e-mails ne sont lisibles que par l'administrateur : **Administration → Joueurs → 🎂 Anniversaires et e-mails** (bouton « Copier les e-mails »).
- « Retirer » un joueur (confirmation détaillée) libère son prénom et efface son anniversaire, son e-mail et ses rappels ; ses réponses restent, sauf case « Supprimer aussi ses réponses » cochée.
- ✎ Renommer (admin dans Joueurs inscrits, ou le joueur via ✎ à côté de son prénom dans « Infos ») : ex. « Carlos » → « Carlos L. » ; réponses, anniversaire, e-mail et rappels gardés, nom déjà pris refusé. Les téléphones restés sur l'ancien nom passent seuls au nouveau.
- Case **M'envoyer un rappel par e-mail si je n'ai pas répondu** : visible (en petit) dès qu'un e-mail est saisi, **cochée par défaut** pour un nouvel e-mail : rappel de service aux membres de l'association (intérêt légitime), décochable à tout moment et lien d'arrêt dans chaque e-mail ; un refus déjà enregistré est respecté. Voir « Rappels e-mail » ci-dessous.

## Notifications sur le téléphone (gratuit, rien à configurer)

Chaque joueur peut activer, dans « Mon prénom », **🔔 Rappel sur ce téléphone**. Si ni lui (ni les autres personnes de ce téléphone) n'a répondu, une notification arrive **le soir de la séance précédente (20h30), la veille (18h30) et le midi du jour J (12h15)** :
- **Android** : boutons **✅ Oui, je viens / ❌ Non** directement dans la notification, réponse enregistrée sans ouvrir la page.
- **iPhone (iOS 16.4 ou plus)** : seulement si le site est installé sur l'écran d'accueil (Safari → Partager → Sur l'écran d'accueil) ; toucher la notification ouvre la page.

Notifications bloquées ? Il y a 3 autorisations : le téléphone autorise le navigateur, le navigateur autorise le site, puis l'interrupteur du site. Toucher l'interrupteur affiche le chemin exact selon le navigateur détecté (Chrome, Brave, Samsung Internet, Firefox, Safari…) ; au retour sur la page, le rappel s'active tout seul. Sur Android, Chrome est conseillé, sans être imposé.

**Installer l'appli** : petit lien « 📲 Installer l'appli » sous la liste des séances pour un joueur connecté (× = masqué 30 jours), et en bas de « Mon prénom ». Installation native quand le navigateur le permet, sinon les 2-3 gestes pour ce navigateur.
- Pastille sur l'icône de l'appli tant que la prochaine séance attend ta réponse (Android, iPhone, ordinateur).
- **Appui long sur l'icône** (Android) : « Oui, je viens » / « Non, pas cette fois » pour la prochaine séance ; ces deux raccourcis peuvent être glissés sur l'écran d'accueil comme des boutons.

Mêmes règles que les relances : rien dès 8 oui, rien pour un « Jamais le lundi/jeudi », ni pendant vacances / férié / annulation. Les clés d'envoi (VAPID) sont créées automatiquement dans la base par le workflow « Mise à jour Supabase » : aucun secret à ajouter. Essai : **Actions → Relances WhatsApp → Run workflow → `push`** (envoie une notification d'essai aux téléphones activés depuis moins de 2 h). Textes : bloc `"push"` de `scripts/textes-relances.json`. Un vrai widget d'écran d'accueil (comme la météo) n'est pas possible pour un site installé sur Android ou iPhone : il faudrait une appli publiée sur les stores.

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

- Heures (Paris, hiver comme été) : **le soir de la séance précédente 20h30** (pour la suivante), **la veille 18h30**, **le jour J 12h15** et **16h15** (dernier appel). GitHub peut décaler de 5 à 30 min.
- Rien n'est envoyé s'il n'y a pas de séance (vacances, férié, pont, annulation admin) ou si tout le monde a répondu. Une séance ajoutée par l'admin est relancée aussi.
- Ne sont cités que les joueurs ayant répondu au moins une fois en 60 jours (ou inscrits depuis moins de 60 jours).
- Pas de relance dès que **8 joueurs ou plus** ont dit oui (réglage `ASSEZ` dans `scripts/relance.mjs`).
- Ton amical et léger (3 tournures par rappel, qui changent d'une séance à l'autre) ; tous les textes se modifient dans **`scripts/textes-relances.json`** (GitHub : ouvrir le fichier → crayon ✎ → modifier entre les guillemets → **Commit changes**).
- 🎂 Anniversaires : souhaités dans le rappel de la séance la plus proche (3 jours max). La veille, un message d'anniversaire part même s'il n'y a pas besoin de relance.
- Transfert au groupe : bouton **📲 Envoyer au groupe WhatsApp** sous le message → WhatsApp s'ouvre avec le texte pré-rempli → choisir le groupe → **Envoyer**.
- Le bouton **Partager** du site ajoute aussi le nombre et les noms des sans-réponse (relance manuelle à tout moment).

Réglage unique (~3 min) :
1. Installe **Telegram** sur ton téléphone (gratuit). Ouvre la conversation **@BotFather** (badge bleu ✔) → **Démarrer** → envoie `/newbot` → un nom (`Rappels Volley AJT`) → un identifiant finissant par `bot` (`ajt_volley_rappels_bot`). BotFather répond avec un **jeton** (`123456789:AA…`) : ne le colle nulle part ailleurs qu'à l'étape 2.
2. Ouvre ton nouveau bot (lien `t.me/…` donné par BotFather) → **Démarrer** (envoie `/start`).
3. GitHub → dépôt → **Settings → Secrets and variables → Actions → New repository secret** : Name `TELEGRAM_TOKEN`, Secret = le jeton → **Add secret**.
4. Test (dans les 24 h qui suivent l'étape 2) : **Actions → Relances WhatsApp → Run workflow** → `test` → **Run workflow**. Vérification : coche verte et message « ✅ Test des relances volley » sur Telegram. Le résumé du run (run → **Summary**) affiche un numéro : crée le secret `TELEGRAM_CHAT_ID` avec ce numéro (même menu qu'à l'étape 3), sinon les envois s'arrêtent si tu n'écris pas au bot pendant 24 h.

GitHub met en pause les tâches planifiées d'un dépôt public après 60 jours sans activité : le workflow `.github/workflows/keepalive.yml` (« Maintien des tâches planifiées ») les réactive automatiquement le 1er de chaque mois, sans rien modifier dans le dépôt. Rien à faire.

Sans le secret, le workflow tourne quand même et affiche le message dans le résumé du run (Actions → run → Summary). Les anciens secrets `CALLMEBOT_*` ne servent plus (Settings → Secrets → 🗑 si tu les avais créés).

## Problèmes fréquents

| Message / symptôme | Cause | Correction |
|---|---|---|
| Bandeau jaune « Mode démonstration » en ligne | `config.js` sans URL/clé ou pas envoyé | Remplir les 2 lignes, renvoyer `config.js` |
| « Le service de réponses n'a pas pu se charger » | CDN jsdelivr bloqué (réseau filtrant) ou fichier modifié | Recharger sur une autre connexion (4G) ; ne pas modifier la ligne `<script … supabase.js … integrity>` |
| « Impossible de charger les réponses » | URL/clé fausse, SQL non exécuté, projet en pause | Refaire le test `curl` (étape 1) ; relancer `supabase.sql` (Actions → Mise à jour Supabase → Run workflow) ; **Restore project** |
| `relation "public.joueurs" does not exist` (curl) | `supabase.sql` pas exécuté | SQL Editor → coller → Run |
| « Aucun code administrateur n'est encore défini » | Étape 1.3 oubliée | `select public.definir_code_admin('mon-code');` |
| « Code administrateur incorrect » / « Trop d'essais » | Mauvais code / 5 erreurs | Réessayer ou attendre 15 min ; redéfinir le code avec la même commande |
| Page 404 sur github.io | Pages pas activé ou fichiers dans un sous-dossier | Settings → Pages ; `index.html` doit être à la racine |
| Aperçu WhatsApp sans image | `og:image` non remplacé, ou cache WhatsApp | Remplacer `ADRESSE-DU-SITE` ; repartager le lien avec `?v=2` à la fin |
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
| « … répond déjà depuis un autre appareil » | Joueur connecté sur 2 appareils avant la mise à jour : seul le 1er a gardé l'accès | Ouvrir son lien perso (🔗 sur le 1er appareil) ou admin → Joueurs → 🔗 |
| « Cet appareil n'est plus reconnu » | Lien changé par l'admin, ou joueur retiré | Admin → Joueurs → 🔗 → envoyer le lien en privé |

## Limites connues

- Pas de mot de passe joueur : chaque appareil garde une clé secrète du joueur (122 bits aléatoires), exigée par la base pour répondre, modifier ses infos ou se renommer. Un prénom déjà pris est refusé. Le lien perso contient cette clé : à ne jamais poster dans le groupe. Appareils connectés avant cette protection : le 1er à se manifester récupère la clé automatiquement (jusqu'au 1er février 2027), les autres passent par le lien perso.
- Le code admin est mémorisé sur le téléphone de l'administrateur jusqu'à « Quitter le mode administrateur ».
