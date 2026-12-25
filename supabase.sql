-- Volley AJT — base de données Supabase
-- À exécuter UNE fois : Supabase > SQL Editor > New query > coller tout le fichier > Run
-- Peut être relancé sans risque (mise à jour). Ne contient aucun code administrateur.

create extension if not exists pgcrypto with schema extensions;

-- ---------- Joueurs (cle = nom en minuscules : « paul » = « Paul ») ----------
create table if not exists public.joueurs (
  cle   text primary key check (char_length(cle) between 1 and 40),
  nom   text not null check (char_length(nom) between 1 and 40),
  cree  timestamptz not null default now()
);

-- ---------- Réponses : une par joueur et par jour de séance ----------
create table if not exists public.reponses (
  cle     text not null check (char_length(cle) between 1 and 40),
  nom     text not null check (char_length(nom) between 1 and 40),
  jour    text not null check (jour ~ '^\d{4}-\d{2}-\d{2}$'),
  statut  text not null check (statut in ('y','n')),
  maj     timestamptz not null default now(),
  primary key (cle, jour)
);
create index if not exists reponses_jour on public.reponses(jour);

-- ---------- Modifications de séances par l'administrateur (une ligne par jour) ----------
-- annulee = true : séance annulée ; false : séance maintenue/ajoutée (même en vacances ou férié)
-- debut/fin : horaires en heures décimales (17.5 = 17h30), vides = horaires habituels
create table if not exists public.seances (
  jour     text primary key check (jour ~ '^\d{4}-\d{2}-\d{2}$'),
  annulee  boolean not null default false,
  debut    numeric(4,2),
  fin      numeric(4,2),
  note     text check (note is null or char_length(note) <= 60),
  maj      timestamptz not null default now(),
  check ((debut is null and fin is null) or
         (debut >= 6 and fin <= 24 and debut < fin and debut * 2 = trunc(debut * 2) and fin * 2 = trunc(fin * 2)))
);

-- ---------- Vacances scolaires zone A (remplace la liste de config.js dès qu'elle n'est pas vide) ----------
create table if not exists public.vacances (
  debut  text primary key check (debut ~ '^\d{4}-\d{2}-\d{2}$'),
  fin    text not null check (fin ~ '^\d{4}-\d{2}-\d{2}$'),
  nom    text not null check (char_length(nom) between 1 and 60),
  check (debut < fin)
);

-- ---------- Code administrateur (haché, illisible depuis la page) ----------
create table if not exists public.admin (
  id            int primary key default 1 check (id = 1),
  code_hash     text not null,
  echecs        int not null default 0,
  bloque_jusqua timestamptz
);

-- ---------- Profil facultatif d'un joueur : e-mail et anniversaire (jour-mois, sans l'année) ----------
-- Illisible depuis la page : écriture via joueur_profil, anniversaires (prénom + jour-mois) via anniversaires(),
-- e-mails seulement pour l'administrateur via admin_profils.
create table if not exists public.profils (
  cle    text primary key check (char_length(cle) between 1 and 40),
  email  text check (email is null or (char_length(email) <= 120 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  anniv  text check (anniv is null or anniv ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'),
  maj    timestamptz not null default now()
);

alter table public.joueurs  enable row level security;
alter table public.reponses enable row level security;
alter table public.seances  enable row level security;
alter table public.vacances enable row level security;
alter table public.profils  enable row level security;   -- aucune règle : accès uniquement par les fonctions
alter table public.admin    enable row level security;   -- aucune règle : personne ne le lit depuis la page
-- Absence récurrente : jour de la semaine (1 = lundi … 4 = jeudi) où le joueur ne vient jamais.
alter table public.profils add column if not exists absent smallint check (absent between 0 and 6);
-- Rappels e-mail : accord explicite du joueur (décoché par défaut), date de l'accord (preuve RGPD),
-- jeton secret du lien de désinscription en un clic présent dans chaque e-mail.
alter table public.profils add column if not exists rappel    boolean not null default false;
alter table public.profils add column if not exists rappel_le timestamptz;
alter table public.profils add column if not exists jeton     uuid not null default gen_random_uuid();
create unique index if not exists profils_jeton on public.profils(jeton);
-- Renommages (ancienne clé → nouvelle) : un téléphone resté sur l'ancien prénom retrouve le nouveau.
create table if not exists public.renoms (
  ancien   text primary key,
  nouveau  text not null,
  le       timestamptz not null default now()
);
alter table public.renoms enable row level security;   -- aucune règle : accès uniquement par les fonctions
-- Clé secrète de chaque joueur (122 bits aléatoires), gardée par son téléphone : seule elle permet de répondre,
-- modifier ses infos ou se renommer. Jamais lisible depuis la page (droits par colonne plus bas).
-- remis = clé déjà donnée à un appareil (inscription, lien perso, admin) ; sert à la migration des anciens joueurs.
alter table public.joueurs add column if not exists secret uuid not null default gen_random_uuid();
alter table public.joueurs add column if not exists remis  boolean not null default false;
create unique index if not exists joueurs_secret on public.joueurs(secret);

-- ---------- Notifications sur le téléphone (rappel aux sans-réponse, boutons Oui / Non) ----------
-- Un abonnement par téléphone et par joueur ; jeton = clé de la notification, qui ne sert qu'à répondre.
-- Supprimé avec le joueur, suit un renommage (clé étrangère en cascade).
create table if not exists public.push_abos (
  endpoint text not null check (char_length(endpoint) between 20 and 800),
  cle      text not null references public.joueurs(cle) on update cascade on delete cascade,
  p256dh   text not null check (char_length(p256dh) between 20 and 200),
  auth     text not null check (char_length(auth) between 8 and 64),
  jeton    uuid not null default gen_random_uuid(),
  cree     timestamptz not null default now(),
  primary key (endpoint, cle)
);
create unique index if not exists push_abos_jeton on public.push_abos(jeton);
-- Widget d'écran d'accueil (appli Android ou appli Claude) : le widget ne reçoit jamais la clé du joueur, seulement son propre secret,
-- qui ne sert qu'à lire les séances et à répondre. code = numéro montré dans le lien d'autorisation ; cle vide = pas encore autorisé (15 min).
create table if not exists public.widgets (
  secret uuid primary key default gen_random_uuid(),
  code   uuid not null unique default gen_random_uuid(),
  cle    text references public.joueurs(cle) on update cascade on delete cascade,
  cree   timestamptz not null default now()
);
alter table public.widgets enable row level security;   -- aucune règle : accès uniquement par les fonctions
-- Dernière lecture par widget_seances (à un jour près) : montre quels téléphones ont une version à jour de l'appli.
alter table public.widgets add column if not exists vu timestamptz;
-- Lien du club : code = clé de lecture du lien #club=<code> posté dans le groupe WhatsApp, à changer si un ancien membre l'a gardé.
-- canal = nom secret du signal « ça a changé » : inconnu des visiteurs, qui ne peuvent ni l'écouter ni l'imiter.
create table if not exists public.club (
  id     int primary key default 1 check (id = 1),
  code   uuid not null default gen_random_uuid(),
  canal  uuid not null default gen_random_uuid(),
  le     timestamptz not null default now()
);
alter table public.club enable row level security;   -- aucune règle : accès uniquement par les fonctions
insert into public.club(id) values (1) on conflict do nothing;
-- Clés VAPID du site (créées une fois par le workflow « Mise à jour Supabase ») : seule la publique sort, via push_cle().
create table if not exists public.push_vapid (
  id    int primary key default 1 check (id = 1),
  pub   text not null,
  priv  text not null
);
-- Clé de signature de l'appli Android (créée une fois par scripts/cle-apk.mjs) : la perdre obligerait chacun à réinstaller l'appli.
create table if not exists public.apk_cle (
  id   int primary key default 1 check (id = 1),
  p12  text not null,
  mdp  text not null
);
alter table public.apk_cle enable row level security;   -- aucune règle : accès uniquement par le script
-- Journal des rappels envoyés (scripts/relance.mjs) : un même rappel ne part jamais deux fois, même si la tâche est relancée.
-- cle = joueur (e-mail), jeton de l'abonnement (notification) ou vide (message Telegram). Vidé après 60 jours.
create table if not exists public.envois (
  jour   text not null,
  ton    text not null,
  canal  text not null check (canal in ('telegram', 'mail', 'push')),
  cle    text not null default '',
  le     timestamptz not null default now(),
  primary key (jour, ton, canal, cle)
);
-- Mémoire de sécurité (15 min à 30 jours) : qui = empreinte de l'adresse Internet (jamais l'adresse elle-même), vide si inconnue.
-- admin_ok = connexion admin réussie, admin_ko = code faux, admin_bloque = blocage (alerte Telegram), inscrire / widget / cle = demandes.
create table if not exists public.securite (
  quoi  text not null,
  qui   text not null default '',
  le    timestamptz not null default now()
);
create index if not exists securite_qui on public.securite(quoi, qui, le);
alter table public.securite enable row level security;   -- aucune règle : accès uniquement par les fonctions
-- Sel secret des empreintes : sans lui, impossible de retrouver une adresse à partir de son empreinte.
alter table public.admin add column if not exists sel uuid default gen_random_uuid();
update public.admin set sel = gen_random_uuid() where sel is null;
alter table public.envois     enable row level security;   -- aucune règle : accès uniquement par le script de rappel
alter table public.push_abos  enable row level security;   -- aucune règle : accès uniquement par les fonctions
alter table public.push_vapid enable row level security;

-- ---------- Droits ----------
drop policy if exists "lecture" on public.joueurs;
drop policy if exists "ajout"   on public.joueurs;
create policy "lecture" on public.joueurs for select to anon, authenticated using (true);

-- Réponses : lecture par tous ; écriture uniquement par les fonctions (clé secrète du joueur)
drop policy if exists "lecture"     on public.reponses;
drop policy if exists "ajout"       on public.reponses;
drop policy if exists "modif"       on public.reponses;
drop policy if exists "suppression" on public.reponses;
create policy "lecture" on public.reponses for select to anon, authenticated using (true);

drop policy if exists "lecture" on public.seances;
create policy "lecture" on public.seances for select to anon, authenticated using (true);
drop policy if exists "lecture" on public.vacances;
create policy "lecture" on public.vacances for select to anon, authenticated using (true);

revoke all on public.joueurs, public.reponses, public.seances, public.vacances, public.admin, public.profils, public.renoms,
  public.push_abos, public.push_vapid, public.envois, public.widgets, public.apk_cle, public.securite, public.club from anon, authenticated;
grant select (cle, nom, cree) on public.joueurs to anon, authenticated;   -- jamais la clé secrète
grant select on public.reponses to anon, authenticated;   -- écriture via repondre()
grant select on public.seances, public.vacances to anon, authenticated;   -- écriture via les fonctions admin

-- ---------- Fonctions administrateur ----------
-- Empreinte de l'adresse Internet du visiteur (IPv6 : son réseau /64), ou null si elle est inconnue.
-- cf-connecting-ip est posé par le pare-feu de Supabase (Cloudflare) : le visiteur ne peut pas le falsifier.
create or replace function public.empreinte() returns text
language plpgsql stable security definer set search_path = public, extensions, pg_temp as $$
declare a inet; s uuid := (select sel from admin where id = 1);
begin
  a := nullif(nullif(current_setting('request.headers', true), '')::json->>'cf-connecting-ip', '')::inet;
  if a is null or s is null then return null; end if;
  return encode(digest(s::text || host(network(set_masklen(a, case family(a) when 6 then 64 else 32 end))), 'sha256'), 'hex');
exception when others then return null;   -- adresse illisible : seules les limites communes s'appliquent
end $$;

-- Vrai si cette adresse a déjà fait p_max demandes de ce type pendant p_duree ; sinon la demande est comptée.
create or replace function public.trop(p_quoi text, p_max int, p_duree interval) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare q text := empreinte();
begin
  if q is null then return false; end if;
  if (select count(*) from securite where quoi = p_quoi and qui = q and le > now() - p_duree) >= p_max then return true; end if;
  delete from securite where le < now() - interval '30 days';
  insert into securite(quoi, qui) values (p_quoi, q);
  return false;
end $$;

-- Vérifie le code (5 erreurs => blocage 15 min). Renvoie 'OK', 'CODE', 'BLOQUE' ou 'PAS_DE_CODE'.
-- Une adresse d'où l'admin s'est connecté depuis moins de 30 jours a son propre compteur : un inconnu qui tape
-- des codes au hasard ne peut plus bloquer l'admin. Toutes les adresses inconnues partagent le même compteur.
create or replace function public.admin_check(p_code text) returns text
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare r admin%rowtype; q text := empreinte(); connue boolean; n int;
begin
  select * into r from admin where id = 1 for update;
  if not found then return 'PAS_DE_CODE'; end if;
  connue := q is not null and exists (select 1 from securite where quoi = 'admin_ok' and qui = q and le > now() - interval '30 days');
  if connue then
    n := (select count(*) from securite where quoi = 'admin_ko' and qui = q and le > now() - interval '15 minutes');
    if n >= 5 then return 'BLOQUE'; end if;
  elsif r.bloque_jusqua is not null and r.bloque_jusqua > now() then return 'BLOQUE';
  else n := r.echecs; end if;
  if r.code_hash <> crypt(coalesce(p_code, ''), r.code_hash) then
    if connue then insert into securite(quoi, qui) values ('admin_ko', q);
    elsif n + 1 >= 5 then update admin set echecs = 0, bloque_jusqua = now() + interval '15 minutes' where id = 1;
    else update admin set echecs = n + 1 where id = 1; end if;
    if n + 1 < 5 then return 'CODE'; end if;
    insert into securite(quoi, qui) values ('admin_bloque', coalesce(q, ''));
    return 'BLOQUE';
  end if;
  if connue then delete from securite where quoi = 'admin_ko' and qui = q;
  else update admin set echecs = 0, bloque_jusqua = null where id = 1; end if;
  delete from securite where (quoi = 'admin_ok' and qui = q) or le < now() - interval '30 days';
  if q is not null then insert into securite(quoi, qui) values ('admin_ok', q); end if;
  -- ancien hachage trop rapide à casser si la base fuyait : renforcé à la première connexion réussie, même code
  if r.code_hash !~ '^\$2[aby]\$1[0-9]\$' then update admin set code_hash = crypt(p_code, gen_salt('bf', 10)) where id = 1; end if;
  return 'OK';
end $$;

create or replace function public.admin_connexion(p_code text) returns json
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v text := admin_check(p_code);
begin
  return case when v = 'OK' then json_build_object('ok', true) else json_build_object('erreur', v) end;
end $$;

drop function if exists public.admin_seance(text, text, boolean, numeric, numeric, text);
create function public.admin_seance(p_code text, p_jour text, p_annulee boolean,
  p_debut numeric, p_fin numeric, p_note text) returns json
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v text := admin_check(p_code);
begin
  if v <> 'OK' then return json_build_object('erreur', v); end if;
  insert into seances(jour, annulee, debut, fin, note, maj)
  values (p_jour, coalesce(p_annulee, false), p_debut, p_fin, nullif(btrim(p_note), ''), now())
  on conflict (jour) do update set annulee = excluded.annulee, debut = excluded.debut, fin = excluded.fin,
    note = excluded.note, maj = now();
  return json_build_object('ok', true);
exception when check_violation or invalid_text_representation then
  return json_build_object('erreur', 'INVALIDE');
end $$;

create or replace function public.admin_retablir(p_code text, p_jour text) returns json
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v text := admin_check(p_code);
begin
  if v <> 'OK' then return json_build_object('erreur', v); end if;
  delete from seances where jour = p_jour;
  return json_build_object('ok', true);
end $$;

create or replace function public.admin_vacances(p_code text, p_liste jsonb) returns json
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v text := admin_check(p_code); e jsonb;
begin
  if v <> 'OK' then return json_build_object('erreur', v); end if;
  if coalesce(jsonb_typeof(p_liste), '') <> 'array' or jsonb_array_length(p_liste) > 100 then
    return json_build_object('erreur', 'INVALIDE');
  end if;
  delete from vacances where true;
  for e in select * from jsonb_array_elements(p_liste) loop
    insert into vacances(debut, fin, nom) values (e->>'debut', e->>'fin', btrim(e->>'nom'));
  end loop;
  return json_build_object('ok', true);
exception when check_violation or not_null_violation or unique_violation then
  return json_build_object('erreur', 'INVALIDE');
end $$;

create or replace function public.admin_supprimer_joueur(p_code text, p_cle text, p_reponses boolean) returns json
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v text := admin_check(p_code);
begin
  if v <> 'OK' then return json_build_object('erreur', v); end if;
  delete from joueurs where cle = p_cle;
  delete from profils where cle = p_cle;
  delete from renoms where nouveau = p_cle or ancien = p_cle;
  if coalesce(p_reponses, false) then delete from reponses where cle = p_cle; end if;
  return json_build_object('ok', true);
end $$;

-- Prénom nettoyé : espaces en trop et caractères invisibles retirés (ils permettraient un faux « Paul » identique à l'œil).
-- Vide si c'est un lien Internet : les prénoms sont repris dans les messages envoyés au groupe WhatsApp.
create or replace function public.nettoyer_nom(p_nom text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case when n ~* '://|www\.|[[:alnum:]-]\.(com|fr|net|org|eu|io|co|me|ly|gg|info|biz|app|dev|site|online|shop|store|link|click|xyz|top|live|ru|cn|tk|gl|cc)([/:?#[:space:]]|$)' then '' else n end
  from (select btrim(regexp_replace(regexp_replace(regexp_replace(normalize(coalesce(p_nom, ''), NFC), '\s+', ' ', 'g'),
    '[\u0001-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B-\u200F\u2028-\u202E\u2060-\u206F\u2800\u3164\uFEFF\uFFA0]', '', 'g'), ' +', ' ', 'g')) as n) x $$;

-- ---------- Renommer un joueur (« Carlos » → « Carlos L. ») ----------
-- Garde réponses, profil (anniversaire, e-mail, rappels, jeton des e-mails) ; refuse un nom déjà pris.
-- Interne (non exposée) : appelée par renommer_joueur (le joueur) et admin_renommer_joueur.
create or replace function public.renommer(p_cle text, p_nom text) returns json
language plpgsql security definer set search_path = public, pg_temp as $$
declare n text := nettoyer_nom(p_nom); c text := lower(n);
begin
  if char_length(n) not between 1 and 40 then return json_build_object('erreur', 'INVALIDE'); end if;
  if not exists (select 1 from joueurs where cle = p_cle) then return json_build_object('erreur', 'INCONNU'); end if;
  if c = p_cle then
    update joueurs set nom = n where cle = p_cle;
    update reponses set nom = n where cle = p_cle;
    return json_build_object('ok', true, 'cle', c, 'nom', n);
  end if;
  if exists (select 1 from joueurs where cle = c) then return json_build_object('erreur', 'PRIS'); end if;
  -- anciennes réponses d'un joueur retiré qui portait ce nom : celles du joueur renommé l'emportent
  delete from reponses where cle = c and jour in (select jour from reponses where cle = p_cle);
  update reponses set cle = c, nom = n where cle = p_cle;
  delete from profils where cle = c;
  update profils set cle = c where cle = p_cle;
  update joueurs set cle = c, nom = n where cle = p_cle;   -- garde la clé secrète : ses appareils restent connectés
  delete from renoms where ancien = c;
  update renoms set nouveau = c where nouveau = p_cle;
  insert into renoms(ancien, nouveau) values (p_cle, c) on conflict (ancien) do update set nouveau = c, le = now();
  return json_build_object('ok', true, 'cle', c, 'nom', n);
exception when unique_violation then
  return json_build_object('erreur', 'PRIS');
end $$;

drop function if exists public.renommer_joueur(text, text);
create or replace function public.renommer_joueur(p_jeton uuid, p_nom text) returns json
language plpgsql security definer set search_path = public, pg_temp as $$
declare c text := (select cle from joueurs where secret = p_jeton);
begin
  if c is null then return json_build_object('erreur', 'JETON'); end if;
  return renommer(c, p_nom);
end $$;

create or replace function public.admin_renommer_joueur(p_code text, p_cle text, p_nom text) returns json
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v text := admin_check(p_code);
begin
  if v <> 'OK' then return json_build_object('erreur', v); end if;
  return renommer(p_cle, p_nom);
end $$;

-- Nouveau prénom d'un joueur renommé (null si inconnu) : met à jour les téléphones restés sur l'ancien.
create or replace function public.nouveau_nom(p_cle text) returns json
language sql stable security definer set search_path = public, pg_temp as $$
  select json_build_object('cle', j.cle, 'nom', j.nom) from renoms r join joueurs j on j.cle = r.nouveau where r.ancien = p_cle $$;

-- Modifie (ou efface si p_statut est vide) la réponse d'un joueur pour une séance, même passée.
create or replace function public.admin_reponse(p_code text, p_cle text, p_jour text, p_statut text) returns json
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v text := admin_check(p_code); n text;
begin
  if v <> 'OK' then return json_build_object('erreur', v); end if;
  if nullif(p_statut, '') is null then
    delete from reponses where cle = p_cle and jour = p_jour;
    return json_build_object('ok', true);
  end if;
  if p_statut not in ('y', 'n') then return json_build_object('erreur', 'INVALIDE'); end if;
  select nom into n from joueurs where cle = p_cle;
  if n is null then select nom into n from reponses where cle = p_cle order by maj desc limit 1; end if;
  if n is null then return json_build_object('erreur', 'INCONNU'); end if;
  insert into reponses(cle, nom, jour, statut, maj) values (p_cle, n, p_jour, p_statut, now())
  on conflict (cle, jour) do update set statut = excluded.statut, maj = now();
  return json_build_object('ok', true);
exception when check_violation then
  return json_build_object('erreur', 'INVALIDE');
end $$;

-- ---------- Profil joueur (e-mail, anniversaire) ----------
-- Enregistre ou remplace (vides = effacer) le profil d'un joueur inscrit.
drop function if exists public.joueur_profil(text, text, text);
drop function if exists public.joueur_profil(text, text, text, smallint);
drop function if exists public.joueur_profil(text, text, text, smallint, boolean);
-- p_rappel : true = accepte les rappels e-mail, false = refuse, null = inchangé (pas touché sur ce téléphone).
create or replace function public.joueur_profil(p_jeton uuid, p_email text, p_anniv text, p_absent smallint default null, p_rappel boolean default null) returns json
language plpgsql security definer set search_path = public, pg_temp as $$
declare e text := nullif(lower(btrim(coalesce(p_email, ''))), ''); a text := nullif(btrim(coalesce(p_anniv, '')), '');
  p_cle text := (select cle from joueurs where secret = p_jeton);
begin
  if p_cle is null then return json_build_object('erreur', 'JETON'); end if;
  -- 5 joueurs au plus pour une même adresse (famille) : personne ne peut faire inonder la boîte d'un tiers de rappels
  if (select count(*) from profils where email = e and cle <> p_cle) >= 5 then return json_build_object('erreur', 'INVALIDE'); end if;
  if e is null and a is null and p_absent is null then
    delete from profils where cle = p_cle;
  else
    insert into profils as p (cle, email, anniv, absent, rappel, rappel_le, maj)
    values (p_cle, e, a, p_absent, e is not null and coalesce(p_rappel, false), case when e is not null and p_rappel then now() end, now())
    on conflict (cle) do update set email = excluded.email, anniv = excluded.anniv, absent = excluded.absent, maj = now(),
      rappel = case when e is null then false when p_rappel is null then p.rappel else p_rappel end,
      rappel_le = case when e is null or p_rappel = false then null when p_rappel and not p.rappel then now() else p.rappel_le end;
  end if;
  return json_build_object('ok', true);
exception when check_violation then
  return json_build_object('erreur', 'INVALIDE');
end $$;

-- ---------- Noyau commun des réponses (interne, non exposé) ----------
-- Vrai si p_jour est une vraie date « AAAA-MM-JJ », entre hier et p_max jours (heure de Paris).
-- Renvoie null si tout va bien, sinon le code d'erreur INVALIDE ou DATE.
create or replace function public.jour_erreur(p_jour text, p_max int) returns text
language plpgsql stable set search_path = public, pg_temp as $$
declare d date; aj date := (now() at time zone 'Europe/Paris')::date;
begin
  if coalesce(p_jour, '') !~ '^\d{4}-\d{2}-\d{2}$' then return 'INVALIDE'; end if;
  begin d := p_jour::date; exception when others then return 'INVALIDE'; end;
  if d < aj - 1 or d > aj + p_max then return 'DATE'; end if;
  return null;
end $$;

-- Écrit la réponse d'un joueur déjà identifié (statut null = effacer).
create or replace function public.noter(p_cle text, p_nom text, p_jour text, p_statut text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_statut is null then delete from reponses where cle = p_cle and jour = p_jour; return; end if;
  insert into reponses(cle, nom, jour, statut, maj) values (p_cle, p_nom, p_jour, p_statut, now())
  on conflict (cle, jour) do update set statut = excluded.statut, nom = excluded.nom, maj = now();
end $$;

-- Désinscription en un clic (lien ?stop=<jeton> de chaque e-mail) : renvoie la clé pour mettre à jour le téléphone.
create or replace function public.rappel_stop(p_jeton uuid) returns json
language plpgsql security definer set search_path = public, pg_temp as $$
declare c text;
begin
  update profils set rappel = false, rappel_le = null where jeton = p_jeton returning cle into c;
  if c is null then return json_build_object('erreur', 'INCONNU'); end if;
  return json_build_object('ok', true, 'cle', c, 'nom', (select nom from joueurs where cle = c));
end $$;

-- Réponse Oui/Non depuis les boutons d'un e-mail de rappel (lien ?rep=<jeton>&j=<jour>&r=y|n).
-- Le jeton (secret, 122 bits aléatoires) désigne un seul joueur : impossible de répondre pour un autre.
-- p_statut null = simple lecture (prénom + réponse actuelle), sans rien écrire. Séance limitée à hier → +45 jours.
create or replace function public.reponse_mail(p_jeton uuid, p_jour text, p_statut text default null) returns json
language plpgsql security definer set search_path = public, pg_temp as $$
declare c text; n text; s text; err text := jour_erreur(p_jour, 45);
begin
  select p.cle, j.nom into c, n from profils p join joueurs j on j.cle = p.cle where p.jeton = p_jeton;
  if c is null then return json_build_object('erreur', 'INCONNU'); end if;
  if err is not null then return json_build_object('erreur', err); end if;
  if p_statut is not null then
    if p_statut not in ('y', 'n') then return json_build_object('erreur', 'INVALIDE'); end if;
    perform noter(c, n, p_jour, p_statut);
  end if;
  select statut into s from reponses where cle = c and jour = p_jour;
  return json_build_object('ok', true, 'cle', c, 'nom', n, 'statut', s);
end $$;

-- ---------- Identité d'un joueur : prénom unique + clé secrète gardée par son appareil ----------
-- Inscription : refuse un prénom déjà pris (« Isabelle » → « Isabelle M. »), renvoie la clé secrète.
-- p_acces (clé d'un joueur ou code du club) : pas encore exigé, il le sera à la fermeture de la lecture publique.
-- 60 inscriptions par heure au plus, dont 20 depuis une même adresse : un robot ne peut ni remplir la liste ni bloquer les autres.
drop function if exists public.inscrire(text);
create or replace function public.inscrire(p_nom text, p_acces uuid default null) returns json
language plpgsql security definer set search_path = public, pg_temp as $$
declare n text := nettoyer_nom(p_nom); s uuid;
begin
  if char_length(n) not between 1 and 40 then return json_build_object('erreur', 'INVALIDE'); end if;
  if exists (select 1 from joueurs where cle = lower(n)) then return json_build_object('erreur', 'PRIS'); end if;
  if (select count(*) from joueurs where cree > now() - interval '1 hour') >= 60 or trop('inscrire', 20, '1 hour') then return json_build_object('erreur', 'TROP'); end if;
  insert into joueurs(cle, nom, remis) values (lower(n), n, true) returning secret into s;
  return json_build_object('ok', true, 'cle', lower(n), 'nom', n, 'jeton', s);
exception when unique_violation then
  return json_build_object('erreur', 'PRIS');
end $$;

-- Lien perso (?moi=<clé>) ouvert sur un autre appareil : renvoie le joueur correspondant.
create or replace function public.lien_perso(p_jeton uuid) returns json
language plpgsql security definer set search_path = public, pg_temp as $$
declare c text; n text;
begin
  update joueurs set remis = true where secret = p_jeton returning cle, nom into c, n;
  if c is null then return json_build_object('erreur', 'JETON'); end if;
  return json_build_object('ok', true, 'cle', c, 'nom', n);
end $$;

-- Migration : un appareil déjà connecté avant les clés secrètes récupère celle de son joueur,
-- une seule fois par joueur (le 1er appareil) et seulement jusqu'au 1er février 2027. Ensuite : lien perso.
create or replace function public.cle_existante(p_cle text) returns json
language plpgsql security definer set search_path = public, pg_temp as $$
declare s uuid;
begin
  if now() >= timestamptz '2027-02-01 00:00 Europe/Paris' then return json_build_object('erreur', 'DEJA'); end if;
  if exists (select 1 from joueurs where cle = p_cle and not remis) and trop('cle', 5, '1 day') then return json_build_object('erreur', 'TROP'); end if;
  update joueurs set remis = true where cle = p_cle and not remis returning secret into s;
  if s is null then
    return json_build_object('erreur', case when exists (select 1 from joueurs where cle = p_cle) then 'DEJA' else 'INCONNU' end);
  end if;
  return json_build_object('ok', true, 'jeton', s);
end $$;

-- Réponses Oui/Non (statut vide = effacer) du joueur désigné par sa clé secrète : impossible pour un autre.
-- Tout est vérifié avant d'écrire : la liste passe en entier ou pas du tout. Séances d'hier à +400 jours.
create or replace function public.repondre(p_jeton uuid, p_liste jsonb) returns json
language plpgsql security definer set search_path = public, pg_temp as $$
declare c text; n text; e jsonb; err text;
begin
  select cle, nom into c, n from joueurs where secret = p_jeton;
  if c is null then return json_build_object('erreur', 'JETON'); end if;
  if coalesce(jsonb_typeof(p_liste), '') <> 'array' then return json_build_object('erreur', 'INVALIDE'); end if;
  if jsonb_array_length(p_liste) > 62 then return json_build_object('erreur', 'INVALIDE'); end if;
  for e in select * from jsonb_array_elements(p_liste) loop
    err := jour_erreur(e->>'jour', 400);
    if err is null and coalesce(e->>'statut', '') not in ('', 'y', 'n') then err := 'INVALIDE'; end if;
    if err is not null then return json_build_object('erreur', err); end if;
  end loop;
  for e in select * from jsonb_array_elements(p_liste) loop
    perform noter(c, n, e->>'jour', nullif(e->>'statut', ''));
  end loop;
  return json_build_object('ok', true);
end $$;

-- Lien perso d'un joueur pour l'administrateur (à lui renvoyer). p_nouveau = changer la clé :
-- l'ancien lien et les appareils déjà connectés de ce joueur ne marchent plus.
create or replace function public.admin_lien(p_code text, p_cle text, p_nouveau boolean default false) returns json
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v text := admin_check(p_code); s uuid;
begin
  if v <> 'OK' then return json_build_object('erreur', v); end if;
  update joueurs set secret = case when coalesce(p_nouveau, false) then gen_random_uuid() else secret end, remis = true
    where cle = p_cle returning secret into s;
  if s is null then return json_build_object('erreur', 'INCONNU'); end if;
  if coalesce(p_nouveau, false) then delete from push_abos where cle = p_cle; delete from widgets where cle = p_cle; end if;
  return json_build_object('ok', true, 'jeton', s);
end $$;

-- Joueurs jamais présents un jour donné de la semaine (pas de relance ni de « sans réponse » ce jour-là).
create or replace function public.absences() returns table(cle text, nom text, jour smallint)
language sql stable security definer set search_path = public, pg_temp as $$
  select j.cle, j.nom, p.absent from profils p join joueurs j on j.cle = p.cle where p.absent is not null;
$$;

-- Prénoms et jour-mois d'anniversaire (pour les souhaiter aux séances). Jamais l'e-mail.
create or replace function public.anniversaires() returns table(nom text, anniv text)
language sql stable security definer set search_path = public, pg_temp as $$
  select j.nom, p.anniv from profils p join joueurs j on j.cle = p.cle where p.anniv is not null order by p.anniv;
$$;

-- Liste complète (e-mails compris) pour l'administrateur.
create or replace function public.admin_profils(p_code text) returns json
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v text := admin_check(p_code);
begin
  if v <> 'OK' then return json_build_object('erreur', v); end if;
  return json_build_object('ok', true, 'liste', coalesce((select json_agg(json_build_object('nom', j.nom, 'email', p.email, 'anniv', p.anniv, 'rappel', p.rappel) order by j.nom)
    from profils p join joueurs j on j.cle = p.cle), '[]'::json));
end $$;

-- ---------- Lecture réservée au club ----------
-- Vrai pour la clé d'un joueur inscrit ou le code du lien du club. Un joueur retiré perd sa clé ; changer le lien coupe les autres.
create or replace function public.acces(p_acces uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from joueurs where secret = p_acces) or exists (select 1 from club where code = p_acces) $$;

-- Réponses et séances modifiées de p_debut (compris) à p_fin (exclu), et nom du canal du direct.
create or replace function public.club_mois(p_acces uuid, p_debut text, p_fin text) returns json
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not acces(p_acces) then return json_build_object('erreur', 'ACCES'); end if;
  return json_build_object('ok', true, 'canal', (select canal from club),
    'reponses', coalesce((select json_agg(json_build_object('cle', cle, 'nom', nom, 'jour', jour, 'statut', statut) order by jour, cle) from reponses where jour >= p_debut and jour < p_fin), '[]'::json),
    'seances', coalesce((select json_agg(json_build_object('jour', jour, 'annulee', annulee, 'debut', debut, 'fin', fin, 'note', note) order by jour) from seances where jour >= p_debut and jour < p_fin), '[]'::json));
end $$;

-- Joueurs, anniversaires (prénom + jour-mois) et absences régulières.
create or replace function public.club_fiches(p_acces uuid) returns json
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not acces(p_acces) then return json_build_object('erreur', 'ACCES'); end if;
  return json_build_object('ok', true,
    'joueurs', coalesce((select json_agg(json_build_object('cle', cle, 'nom', nom, 'cree', cree) order by nom, cle) from joueurs), '[]'::json),
    'anniversaires', coalesce((select json_agg(x) from anniversaires() x), '[]'::json),
    'absences', coalesce((select json_agg(x) from absences() x), '[]'::json));
end $$;

-- Lien du club pour l'administrateur. p_nouveau = le changer : les appareils qui n'ont que l'ancien ne lisent plus rien,
-- ceux d'un joueur inscrit continuent avec leur propre clé.
create or replace function public.admin_club(p_code text, p_nouveau boolean default false) returns json
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v text := admin_check(p_code); k uuid;
begin
  if v <> 'OK' then return json_build_object('erreur', v); end if;
  insert into club(id) values (1) on conflict do nothing;
  if coalesce(p_nouveau, false) then update club set code = gen_random_uuid(), canal = gen_random_uuid(), le = now() where id = 1; end if;
  select code into k from club where id = 1;
  return json_build_object('ok', true, 'code', k);
end $$;

-- Définit ou change le code administrateur : à lancer uniquement depuis le SQL Editor
create or replace function public.definir_code_admin(p_code text) returns text
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
begin
  if coalesce(p_code, '') !~ '^\S{6,40}$' then raise exception 'Le code doit faire 6 à 40 caractères, sans espace'; end if;
  insert into admin(id, code_hash) values (1, crypt(p_code, gen_salt('bf', 10)))
  on conflict (id) do update set code_hash = excluded.code_hash, echecs = 0, bloque_jusqua = null;
  return 'Code administrateur enregistré';
end $$;

-- ---------- Notifications push ----------
create or replace function public.push_cle() returns text
language sql stable security definer set search_path = public, pg_temp as $$ select pub from push_vapid where id = 1 $$;

-- Seuls les serveurs de notification des navigateurs sont acceptés : une adresse quelconque pourrait bloquer l'envoi à tout le monde.
-- Abonne ce téléphone (endpoint du navigateur) pour le joueur désigné par sa clé secrète.
create or replace function public.push_abonner(p_jeton uuid, p_endpoint text, p_p256dh text, p_auth text) returns json
language plpgsql security definer set search_path = public, pg_temp as $$
declare c text;
begin
  select cle into c from joueurs where secret = p_jeton;
  if c is null then return json_build_object('erreur', 'JETON'); end if;
  if coalesce(p_endpoint, '') !~ '^https://[A-Za-z0-9._~:/?#@!$&()*+,;=%-]+$' or char_length(p_endpoint) not between 20 and 800
     or p_endpoint !~* '^https://([a-z0-9-]+\.)*((fcm|android|updates)\.googleapis\.com|jmt[0-9]+\.google\.com|mozilla\.com|mozaws\.net|windows\.com|apple\.com|samsung\.com|opera\.com|brave\.com|vivaldi\.com|yandex\.(net|com|ru)|hicloud\.com|xiaomi\.com)(:443)?/'
     or coalesce(p_p256dh, '') !~ '^[A-Za-z0-9_=-]{20,200}$' or coalesce(p_auth, '') !~ '^[A-Za-z0-9_=-]{8,64}$' then
    return json_build_object('erreur', 'INVALIDE');
  end if;
  insert into push_abos(endpoint, cle, p256dh, auth) values (p_endpoint, c, p_p256dh, p_auth)
  on conflict (endpoint, cle) do update set p256dh = excluded.p256dh, auth = excluded.auth;
  -- 10 téléphones au plus par joueur : les plus anciens sautent
  delete from push_abos where cle = c and endpoint not in (select endpoint from push_abos where cle = c order by cree desc limit 10);
  return json_build_object('ok', true);
end $$;

create or replace function public.push_retirer(p_jeton uuid, p_endpoint text) returns json
language plpgsql security definer set search_path = public, pg_temp as $$
declare c text;
begin
  select cle into c from joueurs where secret = p_jeton;
  if c is null then return json_build_object('erreur', 'JETON'); end if;
  delete from push_abos where cle = c and endpoint = p_endpoint;
  return json_build_object('ok', true);
end $$;

-- Bouton Oui / Non d'une notification : jeton de l'abonnement + séance (hier à +45 j).
create or replace function public.reponse_push(p_jeton uuid, p_jour text, p_statut text) returns json
language plpgsql security definer set search_path = public, pg_temp as $$
declare c text; n text; err text := jour_erreur(p_jour, 45);
begin
  select a.cle, j.nom into c, n from push_abos a join joueurs j on j.cle = a.cle where a.jeton = p_jeton;
  if c is null then return json_build_object('erreur', 'INCONNU'); end if;
  if coalesce(p_statut, '') not in ('y', 'n') then return json_build_object('erreur', 'INVALIDE'); end if;
  if err is not null then return json_build_object('erreur', err); end if;
  perform noter(c, n, p_jour, p_statut);
  return json_build_object('ok', true, 'nom', n, 'statut', p_statut);
end $$;

-- ---------- Widget d'écran d'accueil ----------
-- 1. Le widget demande son secret et un code (60 demandes en attente au plus, 20 par heure et par adresse).
create or replace function public.widget_creer() returns json
language plpgsql security definer set search_path = public, pg_temp as $$
declare s uuid; k uuid;
begin
  delete from widgets where cle is null and cree < now() - interval '1 hour';
  if (select count(*) from widgets where cle is null) >= 60 or trop('widget', 20, '1 hour') then return json_build_object('erreur', 'TROP'); end if;
  insert into widgets default values returning secret, code into s, k;
  return json_build_object('ok', true, 'secret', s, 'code', k);
end $$;

-- 2. Le joueur l'autorise depuis la page (lien #widget=<code>, moins de 15 min) avec sa clé. 5 widgets au plus par joueur.
create or replace function public.widget_lier(p_jeton uuid, p_code uuid) returns json
language plpgsql security definer set search_path = public, pg_temp as $$
declare c text; n text;
begin
  select cle, nom into c, n from joueurs where secret = p_jeton;
  if c is null then return json_build_object('erreur', 'JETON'); end if;
  update widgets set cle = c, cree = now()
    where code = p_code and (cle = c or (cle is null and cree > now() - interval '15 minutes'));
  if not found then return json_build_object('erreur', 'PERIME'); end if;
  delete from widgets where cle = c and secret not in (select secret from widgets where cle = c order by cree desc, secret limit 5);
  return json_build_object('ok', true, 'nom', n);
end $$;

-- 3. Le widget regarde s'il est autorisé, et pour qui (cle vide = pas encore).
create or replace function public.widget_etat(p_code uuid) returns json
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select json_build_object('ok', true, 'cle', w.cle, 'nom', j.nom)
    from widgets w left join joueurs j on j.cle = w.cle where w.code = p_code), json_build_object('erreur', 'INCONNU'));
$$;

-- 4. Séances à venir (120 jours) vues par ce widget : tout ce qu'il affiche, rien de plus (les clés des autres joueurs ne sortent pas).
create or replace function public.widget_seances(p_secret uuid) returns json
language plpgsql security definer set search_path = public, pg_temp as $$
declare c text; n text; aj date := (now() at time zone 'Europe/Paris')::date; a text := aj::text; b text := (aj + 120)::text;
begin
  select w.cle, j.nom into c, n from widgets w join joueurs j on j.cle = w.cle where w.secret = p_secret;
  if c is null then return json_build_object('erreur', 'INCONNU'); end if;
  update widgets set vu = now() where secret = p_secret and (vu is null or vu < now() - interval '1 day');
  return json_build_object('cle', c, 'nom', n,
    'mods', coalesce((select json_agg(json_build_object('jour', jour, 'annulee', annulee, 'debut', debut, 'fin', fin)) from seances where jour >= a and jour < b), '[]'::json),
    'vac', coalesce((select json_agg(json_build_object('debut', debut, 'fin', fin) order by debut) from vacances), '[]'::json),
    'moi', coalesce((select json_object_agg(jour, statut) from reponses where cle = c and jour >= a and jour < b), '{}'::json),
    'oui', coalesce((select json_object_agg(jour, noms) from (select jour, json_agg(nom order by cle) as noms from reponses
      where statut = 'y' and cle <> c and jour >= a and jour < b group by jour) x), '{}'::json),
    'jamais', coalesce((select absent from profils where cle = c), -1));
end $$;

-- 5. Réponse Oui/Non. Séance d'hier à +45 jours.
create or replace function public.widget_repondre(p_secret uuid, p_jour text, p_statut text) returns json
language plpgsql security definer set search_path = public, pg_temp as $$
declare c text; n text; err text := jour_erreur(p_jour, 45);
begin
  select w.cle, j.nom into c, n from widgets w join joueurs j on j.cle = w.cle where w.secret = p_secret;
  if c is null then return json_build_object('erreur', 'INCONNU'); end if;
  if coalesce(p_statut, '') not in ('y', 'n') then return json_build_object('erreur', 'INVALIDE'); end if;
  if err is not null then return json_build_object('erreur', err); end if;
  perform noter(c, n, p_jour, p_statut);
  return json_build_object('ok', true, 'nom', n, 'statut', p_statut);
end $$;

-- ---------- Direct : signal « ça a changé », sans aucun contenu, sur le canal secret du club ----------
-- Un seul signal par table et par enregistrement. Une panne du direct n'empêche jamais une réponse d'être enregistrée.
create or replace function public.signaler() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if coalesce(current_setting('volley.signal', true), '') = tg_table_name then return null; end if;
  perform set_config('volley.signal', tg_table_name, true);
  perform realtime.send(jsonb_build_object('t', tg_table_name), 'maj', (select canal::text from club where id = 1), false);
  return null;
exception when others then return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['reponses', 'seances', 'vacances'] loop
    execute format('drop trigger if exists signal on public.%I', t);
    execute format('create trigger signal after insert or update or delete on public.%I for each statement execute function public.signaler()', t);
  end loop;
end $$;

revoke all on function public.admin_check(text), public.admin_connexion(text),
  public.admin_seance(text, text, boolean, numeric, numeric, text), public.admin_retablir(text, text),
  public.admin_vacances(text, jsonb), public.admin_supprimer_joueur(text, text, boolean),
  public.admin_reponse(text, text, text, text), public.admin_profils(text),
  public.admin_renommer_joueur(text, text, text), public.renommer_joueur(uuid, text), public.nouveau_nom(text),
  public.joueur_profil(uuid, text, text, smallint, boolean), public.rappel_stop(uuid), public.reponse_mail(uuid, text, text), public.anniversaires(), public.absences(),
  public.inscrire(text, uuid), public.lien_perso(uuid), public.cle_existante(text), public.repondre(uuid, jsonb), public.admin_lien(text, text, boolean),
  public.renommer(text, text), public.definir_code_admin(text), public.jour_erreur(text, int), public.noter(text, text, text, text),
  public.push_cle(), public.push_abonner(uuid, text, text, text), public.push_retirer(uuid, text), public.reponse_push(uuid, text, text),
  public.widget_creer(), public.widget_lier(uuid, uuid), public.widget_etat(uuid), public.widget_repondre(uuid, text, text),
  public.empreinte(), public.trop(text, int, interval), public.nettoyer_nom(text),
  public.acces(uuid), public.signaler(), public.club_mois(uuid, text, text), public.club_fiches(uuid), public.admin_club(text, boolean), public.widget_seances(uuid)
  from public, anon, authenticated;
grant execute on function public.admin_connexion(text),
  public.admin_seance(text, text, boolean, numeric, numeric, text), public.admin_retablir(text, text),
  public.admin_vacances(text, jsonb), public.admin_supprimer_joueur(text, text, boolean),
  public.admin_reponse(text, text, text, text), public.admin_profils(text),
  public.admin_renommer_joueur(text, text, text), public.renommer_joueur(uuid, text), public.nouveau_nom(text),
  public.joueur_profil(uuid, text, text, smallint, boolean), public.rappel_stop(uuid), public.reponse_mail(uuid, text, text), public.anniversaires(), public.absences(),
  public.inscrire(text, uuid), public.lien_perso(uuid), public.cle_existante(text), public.repondre(uuid, jsonb), public.admin_lien(text, text, boolean),
  public.push_cle(), public.push_abonner(uuid, text, text, text), public.push_retirer(uuid, text), public.reponse_push(uuid, text, text),
  public.widget_creer(), public.widget_lier(uuid, uuid), public.widget_etat(uuid), public.widget_repondre(uuid, text, text),
  public.club_mois(uuid, text, text), public.club_fiches(uuid), public.admin_club(text, boolean), public.widget_seances(uuid)
  to anon, authenticated;

-- ---------- Mises à jour en direct sur les écrans ouverts ----------
do $$ begin alter publication supabase_realtime add table public.reponses; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.seances;  exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.vacances; exception when duplicate_object then null; end $$;

-- ---------- Ensuite (NOUVELLE requête), en remplaçant mon-code : ----------
--   select public.definir_code_admin('mon-code');
-- ---------- Ménage annuel (facultatif) : réponses de plus d'un an ----------
--   delete from public.reponses where jour < to_char(now() - interval '1 year', 'YYYY-MM-DD');
