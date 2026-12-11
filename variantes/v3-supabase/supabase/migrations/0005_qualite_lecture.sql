-- Moindre privilège du rôle Qualité (v22.2) : ne modifie pas 0001 à 0004, déjà livrées (une base qui les a appliquées
-- reçoit ce changement par « supabase db push »).
--  · un compte dont le rôle sur un projet est « qualite » (rôle global « * » ou propre au projet) ne lit plus les données
--    de ce projet : il ne voit que les fichiers communs (dont `_qualite/` et la liste des projets) ;
--  · un rôle propre à un projet (ex. contributeur) l'emporte sur le rôle global, comme partout dans le socle.
create or replace function public.peut_lire(p_chemin text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare projet text := public.projet_du_chemin(p_chemin); role text;
begin
  if public.en_installation() then return true; end if;
  if public.compte_courant() is null then return false; end if;
  if public.est_admin() then return true; end if;
  if p_chemin like '\_admin/\_backups/%' then return false; end if;
  if projet is not null then
    role := public.role_sur(projet);
    return role is not null and role <> 'qualite';
  end if;
  return true;
end $$;

grant execute on function public.peut_lire(text) to anon, authenticated;
