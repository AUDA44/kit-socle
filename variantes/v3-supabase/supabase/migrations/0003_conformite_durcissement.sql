-- Durcissement de la conformité (v8, après audit) : ne modifie pas 0002, déjà livrée (une base qui l'a appliquée
-- reçoit ces changements par « supabase db push »).
--  · droit d'accès : journal_personne(login, identifiants) remplace journal_personne(login) ;
--  · fichiers de journal du socle : suppression réservée à un administrateur, ajout seul pour les autres sessions ;
--  · copies de sécurité et collections techniques : contenu imposé par la base.
drop function if exists public.journal_personne(text);

-- Supprime les lignes du journal antérieures à `p_avant` ; renvoie le nombre de lignes supprimées.
create or replace function public.purger_journal(p_avant timestamptz) returns integer
language plpgsql volatile security definer set search_path = public as $$
declare n integer;
begin
  if not public.est_admin() then perform public.refuser('journal'); end if;
  delete from public.journal where le < p_avant;
  get diagnostics n = row_count;
  return n;
end $$;

-- Droit d'accès : lignes portant sur l'un des identifiants de la personne (`p_ids` : compte, fiche, absences),
-- complètes ; lignes qu'elle a écrites sur d'autres objets, sans l'état avant / après (données d'autres personnes).
create or replace function public.journal_personne(p_login text, p_ids text[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.est_admin() then perform public.refuser('journal'); end if;
  return coalesce(
    (select jsonb_agg(
              case when id = any (p_ids)
                then jsonb_build_object('le', le, 'par', par, 'chemin', chemin, 'id', id, 'action', action, 'avant', avant, 'apres', apres)
                else jsonb_build_object('le', le, 'par', par, 'chemin', chemin, 'id', id, 'action', action)
              end order by num)
       from public.journal where id = any (p_ids) or par = p_login),
    '[]'::jsonb);
end $$;

-- Suppression : comme 0001, plus le journal du socle (`…/_journal/…`) réservé à un administrateur
-- (les autres sessions y ajoutent des lignes, elles ne suppriment pas de fichier de journal).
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
    if cible ~ '(^|/)_journal/' and not public.est_admin() and not public.en_installation() then perform public.refuser(cible); end if;
    -- Copies du fichier des comptes : seul un administrateur les supprime (rotation comprise).
    if cible ~ '^_admin/_backups/' and not public.est_admin() and not public.en_installation() then perform public.refuser(cible); end if;
  end loop;
  delete from public.collections where chemin = p_chemin or left(chemin, length(p_chemin) + 1) = p_chemin || '/';
  delete from public.fichiers where chemin = p_chemin or left(chemin, length(p_chemin) + 1) = p_chemin || '/';
end $$;

-- Écriture d'un fichier : comme 0001, plus le journal du socle en ajout seul pour une session non administratrice
-- (le nouveau contenu doit commencer par l'ancien : ni réécriture, ni vidage).
create or replace function public.ecrire_fichier(p_chemin text, p_base64 text) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare date_modif bigint; nouveau bytea := decode(p_base64, 'base64'); ancien bytea;
begin
  perform public.chemin_valide(p_chemin);
  if not public.peut_ecrire(p_chemin) then perform public.refuser(p_chemin); end if;
  perform public.verifier_nature_ecriture(p_chemin);
  -- Copie de sécurité du fichier des comptes écrite par un non-administrateur : contenu imposé par la base
  -- (le fichier des comptes actuel), comme le serveur V2 ; une copie piégée ne pourra pas être restaurée.
  if p_chemin ~ '^_admin/_backups/' and not public.est_admin() and not public.en_installation() then
    -- Une copie existante n'est jamais réécrite par un non-administrateur.
    if exists (select 1 from public.fichiers where chemin = p_chemin) then perform public.refuser(p_chemin); end if;
    nouveau := convert_to(coalesce(public.lire('_admin/users.json') ->> 'texte', ''), 'UTF8');
  end if;
  if p_chemin ~ '(^|/)_journal/' and not public.est_admin() and not public.en_installation() then
    select contenu into ancien from public.fichiers where chemin = p_chemin;
    if ancien is not null and substring(nouveau from 1 for length(ancien)) is distinct from ancien then
      perform public.refuser(p_chemin);
    end if;
    -- Lignes ajoutées : écrites au nom de la session elle-même.
    if exists (
      select 1 from regexp_split_to_table(convert_from(substring(nouveau from coalesce(length(ancien), 0) + 1), 'UTF8'), E'\n') l
       where btrim(l) <> '' and (l::jsonb ->> 'user') is distinct from public.login_courant()
    ) then
      perform public.refuser(p_chemin);
    end if;
  end if;
  delete from public.collections where chemin = p_chemin;
  select public.prochaine_date(modifie) into date_modif from public.fichiers where chemin = p_chemin;
  date_modif := coalesce(date_modif, public.maintenant_ms());
  insert into public.fichiers (chemin, contenu, modifie) values (p_chemin, nouveau, date_modif)
    on conflict (chemin) do update set contenu = excluded.contenu, modifie = excluded.modifie;
  return date_modif;
end $$;

-- Écriture d'une collection : la clé du fichier des comptes est imposée (« login ») ; une autre clé effacerait toutes
-- les fiches (plus aucune connexion possible). Les dossiers techniques (journal, copies, verrous) ne sont jamais des collections.
alter function public.ecrire_collection(text, jsonb, text) rename to ecrire_collection_0001;
create or replace function public.ecrire_collection(p_chemin text, p_contenu jsonb, p_cle text) returns bigint
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_chemin = '_admin/users.json' and p_cle is distinct from 'login' then
    raise exception 'cle_invalide' using errcode = '22023', detail = p_chemin;
  end if;
  if p_chemin = 'projets.json' and p_cle is distinct from 'code' then
    raise exception 'cle_invalide' using errcode = '22023', detail = p_chemin;
  end if;
  if p_chemin ~ '(^|/)_(journal|backups|locks)/' then perform public.refuser(p_chemin); end if;
  -- Fichier des comptes écrit par un non-administrateur : seule sa propre fiche peut changer. Toute autre différence
  -- (fiche d'un autre compte, compte ajouté ou retiré) est refusée explicitement au lieu d'être ignorée en silence.
  if p_chemin = '_admin/users.json' and not public.est_admin() and not public.en_installation() then
    if (select count(*) from jsonb_array_elements(p_contenu -> 'records'))
         <> (select count(*) from public.enregistrements where chemin = p_chemin)
       or exists (
         select 1 from jsonb_array_elements(p_contenu -> 'records') r
          where r ->> 'login' is distinct from public.login_courant()
            and not exists (select 1 from public.enregistrements e
                             where e.chemin = p_chemin and e.id = r ->> 'login'
                               and (e.data - 'hash' - 'sel' - 'iterations') = (r - 'hash' - 'sel' - 'iterations'))) then
      perform public.refuser(p_chemin);
    end if;
  end if;
  return public.ecrire_collection_0001(p_chemin, p_contenu, p_cle);
end $$;

-- Création si absent : même règle que ecrire_fichier pour les copies du fichier des comptes.
alter function public.creer_fichier_si_absent(text, text) rename to creer_fichier_si_absent_0001;
create or replace function public.creer_fichier_si_absent(p_chemin text, p_base64 text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare contenu text := p_base64;
begin
  if p_chemin ~ '^_admin/_backups/' and not public.est_admin() and not public.en_installation() then
    contenu := encode(convert_to(coalesce(public.lire('_admin/users.json') ->> 'texte', ''), 'UTF8'), 'base64');
  end if;
  return public.creer_fichier_si_absent_0001(p_chemin, contenu);
end $$;

-- Privilèges : Supabase accorde par défaut l'exécution de toute fonction à anon et authenticated. Tout est retiré,
-- puis seules les fonctions appelées par le client ou par les politiques de sécurité sont accordées.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.lire(text), public.nature(text), public.lister(text) to anon, authenticated;
grant execute on function public.ecrire_collection(text, jsonb, text), public.ecrire_fichier(text, text),
  public.creer_fichier_si_absent(text, text), public.supprimer(text) to anon, authenticated;
grant execute on function public.peut_lire(text), public.peut_ecrire(text), public.login_courant(), public.compte_courant(),
  public.est_admin(), public.role_sur(text), public.en_installation(), public.projet_du_chemin(text) to anon, authenticated;
revoke execute on function public.purger_journal(timestamptz), public.journal_personne(text, text[]) from public, anon;
grant execute on function public.purger_journal(timestamptz), public.journal_personne(text, text[]) to authenticated;
