-- Socle précodé · variante V3 (Supabase).
--
-- Le socle range ses données comme dans un dossier partagé (collections JSON, verrous, copies, journal). Ici :
--   · chaque collection (`projets.json`, `_admin/users.json`, `projets/<CODE>/<collection>.json`) est éclatée en lignes
--     (`collections` pour l'en-tête du fichier, `enregistrements` pour chaque objet) ; chaque modification d'objet est
--     tracée par un déclencheur dans `journal` ;
--   · les autres fichiers (verrous, copies, journal du socle, instantanés, projet.json) vont dans `fichiers`.
-- Les droits reprennent les rôles du socle lus dans `_admin/users.json` (admin, gestionnaire, contributeur, lecteur ;
-- rôle par projet, sinon rôle global « * »). Lecture : sécurité par ligne (RLS). Écriture : uniquement par les
-- fonctions ci-dessous, qui vérifient les droits.
-- Les mots de passe sont vérifiés par Supabase Auth : aucune empreinte n'est conservée dans `users.json`.

-- ───────────── Paramètres ─────────────
create table public.socle_parametres (cle text primary key, valeur text not null);
-- Domaine des comptes : l'identifiant « marie » se connecte avec l'adresse « marie@<domaine> » dans Supabase Auth
-- (même valeur que VITE_DOMAINE_COMPTES). À adapter avant la mise en service.
insert into public.socle_parametres values ('domaine_comptes', 'exemple.fr');

-- ───────────── Tables ─────────────
create table public.collections (
  chemin text primary key,
  meta jsonb not null,
  modifie bigint not null
);

create table public.enregistrements (
  chemin text not null references public.collections (chemin) on delete cascade,
  id text not null,
  ordre integer not null,
  data jsonb not null,
  primary key (chemin, id)
);

create table public.fichiers (
  chemin text primary key,
  contenu bytea not null,
  modifie bigint not null
);

create table public.journal (
  num bigint generated always as identity primary key,
  chemin text not null,
  id text not null,
  action text not null check (action in ('create', 'update', 'delete')),
  avant jsonb,
  apres jsonb,
  le timestamptz not null default now(),
  par text
);
create index journal_objet on public.journal (chemin, id);

-- ───────────── Identité et droits ─────────────
create or replace function public.maintenant_ms() returns bigint
language sql volatile as $$ select (extract(epoch from clock_timestamp()) * 1000)::bigint $$;

-- Identifiant du socle du compte connecté : adresse Supabase Auth sans le domaine des comptes.
create or replace function public.login_courant() returns text
language sql stable security definer set search_path = public as $$
  select case
    when e is null or e = '' then null
    when d is not null and right(e, length(d) + 1) = '@' || d then left(e, length(e) - length(d) - 1)
    else e
  end
  from (
    select lower(auth.jwt() ->> 'email') as e,
           (select lower(valeur) from public.socle_parametres where cle = 'domaine_comptes') as d
  ) x
$$;

create or replace function public.en_installation() returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.enregistrements where chemin = '_admin/users.json')
$$;

-- Fiche active du compte connecté dans `_admin/users.json` (null sinon).
create or replace function public.compte_courant() returns jsonb
language sql stable security definer set search_path = public as $$
  select data from public.enregistrements
   where chemin = '_admin/users.json' and id = public.login_courant() and (data ->> 'actif')::boolean
$$;

create or replace function public.est_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.compte_courant() -> 'roles' ->> '*' = 'admin', false)
$$;

create or replace function public.projet_du_chemin(p_chemin text) returns text
language sql immutable as $$ select substring(p_chemin from '^projets/([^/]+)/') $$;

-- Rôle sur un projet : rôle propre au projet, sinon rôle global « * ».
create or replace function public.role_sur(p_code text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(c -> 'roles' ->> p_code, c -> 'roles' ->> '*') from (select public.compte_courant() as c) x
$$;

create or replace function public.peut_lire(p_chemin text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare projet text := public.projet_du_chemin(p_chemin);
begin
  if public.en_installation() then return true; end if;
  if public.compte_courant() is null then return false; end if;
  if public.est_admin() then return true; end if;
  if p_chemin like '\_admin/\_backups/%' then return false; end if;
  if projet is not null then return public.role_sur(projet) is not null; end if;
  return true;
end $$;

-- Écriture d'un fichier autre que `_admin/users.json` (traité par `ecrire_collection`).
create or replace function public.peut_ecrire(p_chemin text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare projet text := public.projet_du_chemin(p_chemin); role text;
begin
  if p_chemin = '_admin/users.json' then return public.est_admin(); end if;
  if public.en_installation() then return true; end if;
  if public.compte_courant() is null then return false; end if;
  if public.est_admin() then return true; end if;
  if p_chemin ~ '^_admin/(_locks|_backups|_journal)/' then return true; end if;
  if projet is null then return false; end if;
  role := public.role_sur(projet);
  return role is not null and role <> 'lecteur';
end $$;

create or replace function public.refuser(p_chemin text) returns void
language plpgsql as $$
begin
  if public.login_courant() is null and not public.en_installation() then
    raise exception 'session_requise' using errcode = '28000', detail = p_chemin;
  end if;
  raise exception 'acces_refuse' using errcode = '42501', detail = p_chemin;
end $$;

-- ───────────── Nature des entrées (fichier / dossier) ─────────────
create or replace function public.nature_brute(p_chemin text) returns text
language sql stable security definer set search_path = public as $$
  select case
    when p_chemin = '' then 'dir'
    when exists (select 1 from public.collections where chemin = p_chemin)
      or exists (select 1 from public.fichiers where chemin = p_chemin) then 'file'
    when exists (select 1 from public.collections where left(chemin, length(p_chemin) + 1) = p_chemin || '/')
      or exists (select 1 from public.fichiers where left(chemin, length(p_chemin) + 1) = p_chemin || '/') then 'dir'
    else null
  end
$$;

-- Erreur « fichier à la place d'un dossier » (et inversement) : code SC409, détail JSON {chemin, attendu}.
create or replace function public.verifier_nature_ecriture(p_chemin text) returns void
language plpgsql stable as $$
declare segments text[] := string_to_array(p_chemin, '/'); parent text;
begin
  if public.nature_brute(p_chemin) = 'dir' then
    raise exception 'nature' using errcode = 'SC409', detail = json_build_object('chemin', p_chemin, 'attendu', 'file')::text;
  end if;
  for i in 1 .. coalesce(array_length(segments, 1), 0) - 1 loop
    parent := array_to_string(segments[1:i], '/');
    if public.nature_brute(parent) = 'file' then
      raise exception 'nature' using errcode = 'SC409', detail = json_build_object('chemin', parent, 'attendu', 'dir')::text;
    end if;
  end loop;
end $$;

create or replace function public.chemin_valide(p_chemin text) returns void
language plpgsql immutable as $$
begin
  if p_chemin is null or p_chemin = '' or p_chemin ~ '(^|/)\.\.(/|$)' or p_chemin ~ '[\\:*?"<>|]' then
    raise exception 'chemin_invalide' using errcode = '22023', detail = coalesce(p_chemin, '');
  end if;
end $$;

-- ───────────── Lecture ─────────────
-- Lecture d'un fichier : {nature, texte} pour une collection, {nature, base64} pour un autre fichier, {nature: 'dir'},
-- ou {nature: null} si absent. Sans session, seuls `_admin/users.json` (une fiche inactive de remplacement : la liste
-- des comptes n'est jamais exposée) et `projets.json` (sans projets) sont lisibles.
create or replace function public.lire(p_chemin text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  c public.collections;
  f public.fichiers;
  nat text := public.nature_brute(p_chemin);
  anonyme boolean := public.login_courant() is null and not public.en_installation();
  records jsonb;
begin
  perform public.chemin_valide(p_chemin);
  if nat is distinct from 'file' then return jsonb_build_object('nature', nat); end if;
  select * into c from public.collections where chemin = p_chemin;
  if anonyme and p_chemin in ('_admin/users.json', 'projets.json') and c.chemin is not null then
    records := case when p_chemin = 'projets.json' then '[]'::jsonb else jsonb_build_array(jsonb_build_object(
      'login', 'compte-protege', 'personneId', null, 'nom', 'Compte protégé', 'actif', false, 'hash', 'masque',
      'sel', 'masque', 'iterations', 1, 'doitChangerMotDePasse', false, 'roles', '{}'::jsonb, 'derniereConnexion', null)) end;
    return jsonb_build_object('nature', 'file', 'modifie', c.modifie, 'texte', (c.meta || jsonb_build_object('records', records))::text);
  end if;
  if not public.peut_lire(p_chemin) then perform public.refuser(p_chemin); end if;
  if c.chemin is not null then
    select coalesce(jsonb_agg(e.data order by e.ordre), '[]'::jsonb) into records from public.enregistrements e where e.chemin = p_chemin;
    return jsonb_build_object('nature', 'file', 'modifie', c.modifie, 'texte', (c.meta || jsonb_build_object('records', records))::text);
  end if;
  select * into f from public.fichiers where chemin = p_chemin;
  return jsonb_build_object('nature', 'file', 'modifie', f.modifie, 'base64', translate(encode(f.contenu, 'base64'), E'\n', ''));
end $$;

-- Nature d'une entrée (existence) : mêmes règles que la lecture.
create or replace function public.nature(p_chemin text) returns text
language plpgsql stable security definer set search_path = public as $$
declare nat text := public.nature_brute(p_chemin);
begin
  if p_chemin = '' or p_chemin in ('_admin/users.json', 'projets.json') then return nat; end if;
  if nat = 'file' and not public.peut_lire(p_chemin) then perform public.refuser(p_chemin); end if;
  if nat = 'dir' and public.login_courant() is null and not public.en_installation() then perform public.refuser(p_chemin); end if;
  return nat;
end $$;

-- Contenu direct d'un dossier ('' = racine) : uniquement les entrées lisibles.
create or replace function public.lister(p_dossier text)
returns table (name text, kind text, "lastModified" bigint)
language plpgsql stable security definer set search_path = public as $$
declare prefixe text := case when p_dossier = '' then '' else p_dossier || '/' end;
begin
  if public.nature_brute(p_dossier) = 'file' then
    raise exception 'nature' using errcode = 'SC409', detail = json_build_object('chemin', p_dossier, 'attendu', 'dir')::text;
  end if;
  if public.login_courant() is null and not public.en_installation() then perform public.refuser(p_dossier); end if;
  return query
    with entrees as (
      select t.chemin, t.modifie from (
        select chemin, modifie from public.collections union all select chemin, modifie from public.fichiers
      ) t where left(t.chemin, length(prefixe)) = prefixe and public.peut_lire(t.chemin)
    ), decoupees as (
      select split_part(substr(chemin, length(prefixe) + 1), '/', 1) as nom,
             position('/' in substr(chemin, length(prefixe) + 1)) > 0 as est_dossier, modifie
        from entrees
    )
    select d.nom, case when bool_or(d.est_dossier) then 'dir' else 'file' end,
           case when bool_or(d.est_dossier) then null else max(d.modifie) end
      from decoupees d where d.nom <> '' group by d.nom order by d.nom collate "C";
end $$;

-- ───────────── Écriture ─────────────
create or replace function public.prochaine_date(p_ancienne bigint) returns bigint
language sql volatile as $$ select greatest(public.maintenant_ms(), coalesce(p_ancienne, 0) + 1) $$;

-- Écrit une collection : en-tête dans `collections`, un objet par ligne dans `enregistrements` (clé `p_cle`).
-- Pour `_admin/users.json` : le premier administrateur doit être le compte connecté ; ensuite, un compte non
-- administrateur ne modifie que sa propre fiche, jamais ses rôles ni son statut. Les empreintes ne sont jamais gardées.
create or replace function public.ecrire_collection(p_chemin text, p_contenu jsonb, p_cle text) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare
  moi text := public.login_courant();
  recs jsonb := p_contenu -> 'records';
  propre jsonb;
  avant jsonb;
  date_modif bigint;
begin
  perform public.chemin_valide(p_chemin);
  if jsonb_typeof(recs) is distinct from 'array' then
    raise exception 'collection_invalide' using errcode = '22023', detail = p_chemin;
  end if;
  if p_chemin = '_admin/users.json' then
    if public.en_installation() then
      -- Fichier vide créé par l'assistant d'installation : permis ; le premier compte exige une session.
      if jsonb_array_length(recs) = 0 then
        null;
      elsif moi is null then
        raise exception 'premier_administrateur' using errcode = '28000',
          detail = 'Connectez-vous avec le compte créé dans Supabase Auth avant de créer le premier administrateur.';
      elsif not exists (select 1 from jsonb_array_elements(recs) r
                      where r ->> 'login' = moi and (r ->> 'actif')::boolean and r -> 'roles' ->> '*' = 'admin') then
        raise exception 'premier_administrateur' using errcode = '42501',
          detail = 'Le premier administrateur doit être le compte connecté dans Supabase Auth.';
      end if;
    elsif not public.est_admin() then
      if public.compte_courant() is null then perform public.refuser(p_chemin); end if;
      select r into propre from jsonb_array_elements(recs) r where r ->> 'login' = moi;
      avant := public.compte_courant();
      if propre is null or propre -> 'roles' is distinct from avant -> 'roles' or propre -> 'actif' is distinct from avant -> 'actif' then
        perform public.refuser(p_chemin);
      end if;
      -- Les autres fiches sont reprises telles qu'enregistrées.
      select jsonb_agg(case when e.id = moi then propre else e.data end order by e.ordre) into recs
        from public.enregistrements e where e.chemin = p_chemin;
    end if;
    select jsonb_agg(r || '{"hash": "masque", "sel": "masque", "iterations": 1}'::jsonb) into recs from jsonb_array_elements(recs) r;
    recs := coalesce(recs, '[]'::jsonb);
  elsif not public.peut_ecrire(p_chemin) then
    perform public.refuser(p_chemin);
  end if;
  perform public.verifier_nature_ecriture(p_chemin);

  delete from public.fichiers where chemin = p_chemin;
  select public.prochaine_date(modifie) into date_modif from public.collections where chemin = p_chemin;
  date_modif := coalesce(date_modif, public.maintenant_ms());
  insert into public.collections (chemin, meta, modifie) values (p_chemin, p_contenu - 'records', date_modif)
    on conflict (chemin) do update set meta = excluded.meta, modifie = excluded.modifie;
  delete from public.enregistrements e
   where e.chemin = p_chemin and e.id not in (select r ->> p_cle from jsonb_array_elements(recs) r);
  insert into public.enregistrements (chemin, id, ordre, data)
    select p_chemin, r ->> p_cle, (n - 1)::integer, r from jsonb_array_elements(recs) with ordinality as t(r, n)
    on conflict (chemin, id) do update set data = excluded.data, ordre = excluded.ordre
      where public.enregistrements.data is distinct from excluded.data or public.enregistrements.ordre <> excluded.ordre;
  return date_modif;
end $$;

-- Écrit un autre fichier (contenu en base64).
create or replace function public.ecrire_fichier(p_chemin text, p_base64 text) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare date_modif bigint;
begin
  perform public.chemin_valide(p_chemin);
  if not public.peut_ecrire(p_chemin) then perform public.refuser(p_chemin); end if;
  perform public.verifier_nature_ecriture(p_chemin);
  delete from public.collections where chemin = p_chemin;
  select public.prochaine_date(modifie) into date_modif from public.fichiers where chemin = p_chemin;
  date_modif := coalesce(date_modif, public.maintenant_ms());
  insert into public.fichiers (chemin, contenu, modifie) values (p_chemin, decode(p_base64, 'base64'), date_modif)
    on conflict (chemin) do update set contenu = excluded.contenu, modifie = excluded.modifie;
  return date_modif;
end $$;

-- Crée le fichier s'il n'existe pas (verrous du socle) ; `false` s'il existait déjà.
create or replace function public.creer_fichier_si_absent(p_chemin text, p_base64 text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare n integer;
begin
  perform public.chemin_valide(p_chemin);
  if not public.peut_ecrire(p_chemin) then perform public.refuser(p_chemin); end if;
  perform public.verifier_nature_ecriture(p_chemin);
  if exists (select 1 from public.collections where chemin = p_chemin) then return false; end if;
  insert into public.fichiers (chemin, contenu, modifie) values (p_chemin, decode(p_base64, 'base64'), public.maintenant_ms())
    on conflict (chemin) do nothing;
  get diagnostics n = row_count;
  return n = 1;
end $$;

-- Supprime un fichier ou un dossier entier ; refuse si une des entrées n'est pas modifiable.
create or replace function public.supprimer(p_chemin text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare cible text;
begin
  perform public.chemin_valide(p_chemin);
  for cible in
    select chemin from public.collections where chemin = p_chemin or left(chemin, length(p_chemin) + 1) = p_chemin || '/'
    union all
    select chemin from public.fichiers where chemin = p_chemin or left(chemin, length(p_chemin) + 1) = p_chemin || '/'
  loop
    if not public.peut_ecrire(cible) then perform public.refuser(cible); end if;
  end loop;
  delete from public.collections where chemin = p_chemin or left(chemin, length(p_chemin) + 1) = p_chemin || '/';
  delete from public.fichiers where chemin = p_chemin or left(chemin, length(p_chemin) + 1) = p_chemin || '/';
end $$;

-- ───────────── Journal par objet ─────────────
create or replace function public.journaliser() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.journal (chemin, id, action, apres, par) values (new.chemin, new.id, 'create', new.data, public.login_courant());
    return new;
  elsif tg_op = 'UPDATE' then
    if new.data is distinct from old.data then
      insert into public.journal (chemin, id, action, avant, apres, par) values (new.chemin, new.id, 'update', old.data, new.data, public.login_courant());
    end if;
    return new;
  else
    insert into public.journal (chemin, id, action, avant, par) values (old.chemin, old.id, 'delete', old.data, public.login_courant());
    return old;
  end if;
end $$;
create trigger enregistrements_journal after insert or update or delete on public.enregistrements
  for each row execute function public.journaliser();

-- ───────────── Sécurité par ligne et privilèges ─────────────
alter table public.socle_parametres enable row level security;
alter table public.collections enable row level security;
alter table public.enregistrements enable row level security;
alter table public.fichiers enable row level security;
alter table public.journal enable row level security;

create policy collections_lecture on public.collections for select to authenticated using (public.peut_lire(chemin));
create policy enregistrements_lecture on public.enregistrements for select to authenticated using (public.peut_lire(chemin));
create policy fichiers_lecture on public.fichiers for select to authenticated using (public.peut_lire(chemin));
create policy journal_lecture on public.journal for select to authenticated using (public.peut_lire(chemin));
create policy parametres_lecture on public.socle_parametres for select to authenticated using (true);

-- Aucune écriture directe dans les tables : uniquement par les fonctions (security definer) ci-dessus.
revoke all on public.socle_parametres, public.collections, public.enregistrements, public.fichiers, public.journal from anon, authenticated;
grant select on public.socle_parametres, public.collections, public.enregistrements, public.fichiers, public.journal to authenticated;
revoke execute on all functions in schema public from public;
grant execute on function public.lire(text), public.nature(text), public.lister(text) to anon, authenticated;
grant execute on function public.ecrire_collection(text, jsonb, text), public.ecrire_fichier(text, text),
  public.creer_fichier_si_absent(text, text), public.supprimer(text) to anon, authenticated;
grant execute on function public.peut_lire(text), public.peut_ecrire(text), public.login_courant(), public.compte_courant(),
  public.est_admin(), public.role_sur(text), public.en_installation(), public.projet_du_chemin(text) to anon, authenticated;
