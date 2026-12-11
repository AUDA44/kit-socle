-- Conformité RGPD (D6) : durée de conservation et droit d'accès pour le journal tenu par la base (table `journal`).
-- Réservé à un administrateur actif ; appelé depuis Administration › Données personnelles.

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

-- Lignes du journal écrites par `p_login` ou portant sur l'objet `p_login` (son compte), dans l'ordre.
create or replace function public.journal_personne(p_login text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.est_admin() then perform public.refuser('journal'); end if;
  return coalesce(
    (select jsonb_agg(jsonb_build_object('le', le, 'par', par, 'chemin', chemin, 'id', id, 'action', action,
                                         'avant', avant, 'apres', apres) order by num)
       from public.journal where par = p_login or id = p_login),
    '[]'::jsonb);
end $$;

revoke execute on function public.purger_journal(timestamptz), public.journal_personne(text) from public;
grant execute on function public.purger_journal(timestamptz), public.journal_personne(text) to authenticated;
