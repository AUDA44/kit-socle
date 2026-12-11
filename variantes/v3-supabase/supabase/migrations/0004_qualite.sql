-- Validations qualité (v21, module Qualité) : ne modifie pas 0001 à 0003, déjà livrées (une base qui les a appliquées
-- reçoit ces changements par « supabase db push »).
--  · le dossier `_qualite/` (validations, verrous, copies, journal) est écrit par l'administrateur et par le rôle global
--    « qualite » ;
--  · le rôle « qualite » n'écrit jamais dans les données d'un projet (comme « lecteur »).
create or replace function public.peut_ecrire(p_chemin text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare projet text := public.projet_du_chemin(p_chemin); role text;
begin
  if p_chemin = '_admin/users.json' then return public.est_admin(); end if;
  if public.en_installation() then return true; end if;
  if public.compte_courant() is null then return false; end if;
  if public.est_admin() then return true; end if;
  if p_chemin ~ '^_admin/(_locks|_backups|_journal)/' then return true; end if;
  if p_chemin like '\_qualite/%' then
    return coalesce(public.compte_courant() -> 'roles' ->> '*' = 'qualite', false);
  end if;
  if projet is null then return false; end if;
  role := public.role_sur(projet);
  return role is not null and role not in ('lecteur', 'qualite');
end $$;

grant execute on function public.peut_ecrire(text) to anon, authenticated;

-- Validations qualité en ajout seul pour un non-administrateur : chaque enregistrement déjà présent doit être réécrit à
-- l'identique (une réponse se corrige par une nouvelle réponse, jamais en effaçant l'ancienne) ; le fichier ne se supprime
-- pas et ne s'écrit que comme collection.
alter function public.ecrire_collection(text, jsonb, text) rename to ecrire_collection_0003;
create or replace function public.ecrire_collection(p_chemin text, p_contenu jsonb, p_cle text) returns bigint
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_chemin = '_qualite/validations.json' and not public.est_admin() and not public.en_installation() then
    if p_cle is distinct from 'id' or jsonb_typeof(p_contenu -> 'records') is distinct from 'array' or exists (
         select 1 from public.enregistrements e
          where e.chemin = p_chemin
            and not exists (select 1 from jsonb_array_elements(p_contenu -> 'records') r where r ->> 'id' = e.id and r = e.data)) then
      perform public.refuser(p_chemin);
    end if;
  end if;
  return public.ecrire_collection_0003(p_chemin, p_contenu, p_cle);
end $$;

alter function public.ecrire_fichier(text, text) rename to ecrire_fichier_0003;
create or replace function public.ecrire_fichier(p_chemin text, p_base64 text) returns bigint
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_chemin = '_qualite/validations.json' and not public.est_admin() and not public.en_installation() then
    perform public.refuser(p_chemin);
  end if;
  return public.ecrire_fichier_0003(p_chemin, p_base64);
end $$;

alter function public.supprimer(text) rename to supprimer_0003;
create or replace function public.supprimer(p_chemin text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.chemin_valide(p_chemin);
  if not public.est_admin() and not public.en_installation()
     and ('_qualite/validations.json' = p_chemin or left('_qualite/validations.json', length(p_chemin) + 1) = p_chemin || '/') then
    perform public.refuser(p_chemin);
  end if;
  perform public.supprimer_0003(p_chemin);
end $$;

revoke execute on function public.ecrire_collection_0003(text, jsonb, text), public.ecrire_fichier_0003(text, text),
  public.supprimer_0003(text) from public, anon, authenticated;
grant execute on function public.ecrire_collection(text, jsonb, text), public.ecrire_fichier(text, text), public.supprimer(text)
  to anon, authenticated;
