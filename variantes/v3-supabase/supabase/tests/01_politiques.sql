-- Tests de la migration du socle (V3) sur un PostgreSQL 16 ordinaire : npm run supabase:tester
-- (base jetable ; voir docs/socle/STOCKAGE_SECURITE.md). Chaque vérification qui échoue arrête le script.
\set ON_ERROR_STOP on
set client_min_messages = warning;

create function pg_temp.verifier(condition boolean, libelle text) returns void language plpgsql as $$
begin
  if condition is not true then raise exception 'ÉCHEC : %', libelle; end if;
  raise notice 'OK %', libelle;
end $$;

-- Exécute une instruction qui doit échouer avec le code attendu.
create function pg_temp.refuse(instruction text, code text, libelle text) returns void language plpgsql as $$
begin
  execute instruction;
  raise exception 'ÉCHEC : % (aucune erreur)', libelle;
exception when others then
  if sqlstate <> code then raise exception 'ÉCHEC : % (code % au lieu de %, %)', libelle, sqlstate, code, sqlerrm; end if;
  raise notice 'OK %', libelle;
end $$;

grant execute on function pg_temp.verifier(boolean, text), pg_temp.refuse(text, text, text) to anon, authenticated;

create function pg_temp.connecter(email text) returns void language sql as $$
  select set_config('request.jwt.claims', case when email is null then '' else json_build_object('email', email)::text end, false)
$$;
grant execute on function pg_temp.connecter(text) to anon, authenticated;

create function pg_temp.b64(t text) returns text language sql immutable as $$ select encode(convert_to(t, 'UTF8'), 'base64') $$;
grant execute on function pg_temp.b64(text) to anon, authenticated;

create function pg_temp.compte(login text, roles jsonb, actif boolean default true) returns jsonb language sql immutable as $$
  select jsonb_build_object('login', login, 'personneId', null, 'nom', login, 'actif', actif, 'hash', 'vrai-hash',
    'sel', 'vrai-sel', 'iterations', 600000, 'doitChangerMotDePasse', false, 'roles', roles, 'derniereConnexion', null)
$$;
grant execute on function pg_temp.compte(text, jsonb, boolean) to anon, authenticated;

create function pg_temp.users(records jsonb) returns jsonb language sql immutable as $$
  select jsonb_build_object('collection', 'users', 'schemaVersion', 1, 'version', 1, 'records', records)
$$;
grant execute on function pg_temp.users(jsonb) to anon, authenticated;

-- ───── 1. Installation (aucun compte) ─────
set role anon;
select pg_temp.connecter(null);
select pg_temp.verifier(public.en_installation(), 'base neuve : installation');
select public.ecrire_collection('projets.json', '{"collection":"projets","version":1,"records":[{"code":"ALPHA","nom":"Alpha"},{"code":"BETA","nom":"Bêta"}]}', 'code');
select public.ecrire_collection('_admin/users.json', pg_temp.users('[]'), 'login');
select public.ecrire_fichier('projets/ALPHA/projet.json', pg_temp.b64('{"code":"ALPHA"}'));
select public.ecrire_fichier('projets/BETA/projet.json', pg_temp.b64('{"code":"BETA"}'));
select pg_temp.refuse($$select public.ecrire_collection('_admin/users.json', pg_temp.users(jsonb_build_array(pg_temp.compte('marie', '{"*":"admin"}'))), 'login')$$,
  '28000', 'premier administrateur sans session refusé');

select pg_temp.connecter('marie@exemple.fr');
select pg_temp.refuse($$select public.ecrire_collection('_admin/users.json', pg_temp.users(jsonb_build_array(pg_temp.compte('paul', '{"*":"admin"}'))), 'login')$$,
  '42501', 'premier administrateur différent du compte connecté refusé');
select public.ecrire_collection('_admin/users.json',
  pg_temp.users(jsonb_build_array(pg_temp.compte('marie', '{"*":"admin"}'), pg_temp.compte('admin.reel', '{"*":"admin"}'))), 'login');
select pg_temp.verifier(not public.en_installation(), 'installation terminée');
select pg_temp.verifier(public.est_admin(), 'marie est administratrice');
reset role;
select pg_temp.verifier((select bool_and(data ->> 'hash' = 'masque') from public.enregistrements where chemin = '_admin/users.json'),
  'aucune empreinte conservée');
set role anon;

-- ───── 2. Sans session ─────
select pg_temp.connecter(null);
select pg_temp.verifier((public.lire('_admin/users.json') ->> 'texte')::jsonb -> 'records' -> 0 ->> 'login' = 'compte-protege'
  and jsonb_array_length((public.lire('_admin/users.json') ->> 'texte')::jsonb -> 'records') = 1, 'sans session : liste des comptes jamais exposée');
select pg_temp.verifier(jsonb_array_length((public.lire('projets.json') ->> 'texte')::jsonb -> 'records') = 0, 'sans session : aucun projet visible');
select pg_temp.verifier(public.nature('projets.json') = 'file', 'sans session : projets.json existe');
select pg_temp.refuse($$select public.lire('projets/ALPHA/projet.json')$$, '28000', 'sans session : projet illisible');
select pg_temp.refuse($$select public.ecrire_fichier('projets/ALPHA/x.json', 'e30=')$$, '28000', 'sans session : écriture refusée');
select pg_temp.refuse($$select * from public.lister('')$$, '28000', 'sans session : liste refusée');

-- ───── 3. L'administratrice ajoute des comptes ─────
select pg_temp.connecter('marie@exemple.fr');
select public.ecrire_collection('_admin/users.json', pg_temp.users(jsonb_build_array(
  pg_temp.compte('marie', '{"*":"admin"}'), pg_temp.compte('admin.reel', '{"*":"admin"}'),
  pg_temp.compte('paul', '{"*":"contributeur","BETA":"lecteur"}'), pg_temp.compte('luc', '{"*":"lecteur"}'),
  pg_temp.compte('zoe', '{"GAMMA":"contributeur"}'))), 'login');
reset role;
select pg_temp.verifier((select count(*) from public.enregistrements where chemin = '_admin/users.json') = 5, 'cinq comptes');
set role anon;
select pg_temp.verifier(array(select name from public.lister('')) = array['_admin', 'projets', 'projets.json'], 'liste de la racine triée');
reset role;

-- ───── 4. Compte non administrateur ─────
set role authenticated;
select pg_temp.connecter('paul@exemple.fr');
select pg_temp.verifier(public.login_courant() = 'paul', 'identifiant tiré de l’adresse');
select pg_temp.verifier(public.role_sur('ALPHA') = 'contributeur' and public.role_sur('BETA') = 'lecteur', 'rôles par projet');
select pg_temp.refuse($$select public.ecrire_collection('_admin/users.json', pg_temp.users(jsonb_build_array(
  pg_temp.compte('marie', '{"*":"lecteur"}', false), pg_temp.compte('paul', '{"*":"contributeur","BETA":"lecteur"}') || '{"derniereConnexion":"2026-11-06T08:00:00.000Z"}')), 'login')$$,
  '42501', 'autres fiches modifiées ou retirées par un non-administrateur : refus explicite');
select public.ecrire_collection('_admin/users.json', ((public.lire('_admin/users.json') ->> 'texte')::jsonb) || jsonb_build_object('records',
  (select jsonb_agg(case when r ->> 'login' = 'paul' then r || '{"derniereConnexion":"2026-11-06T08:00:00.000Z"}' else r end)
     from jsonb_array_elements(((public.lire('_admin/users.json') ->> 'texte')::jsonb) -> 'records') r)), 'login');
select pg_temp.verifier((select data ->> 'derniereConnexion' from public.enregistrements where chemin = '_admin/users.json' and id = 'paul') is not null,
  'propre fiche modifiée');
select pg_temp.verifier((select data -> 'roles' ->> '*' = 'admin' and (data ->> 'actif')::boolean from public.enregistrements
  where chemin = '_admin/users.json' and id = 'marie'), 'les autres fiches restent intactes');
select pg_temp.verifier((select count(*) from public.enregistrements where chemin = '_admin/users.json') = 5, 'aucun compte supprimé');
select pg_temp.refuse($$select public.ecrire_collection('_admin/users.json', pg_temp.users(jsonb_build_array(pg_temp.compte('paul', '{"*":"admin"}'))), 'login')$$,
  '42501', 'élévation de droits refusée');
select pg_temp.refuse($$select public.ecrire_collection('projets.json', '{"records":[]}', 'code')$$, '42501', 'liste des projets réservée à l’administrateur');
select public.ecrire_fichier('projets/ALPHA/notes.json', pg_temp.b64('{"ok":true}'));
select pg_temp.refuse($$select public.ecrire_fichier('projets/BETA/notes.json', 'e30=')$$, '42501', 'lecteur sur BETA : écriture refusée');
select pg_temp.verifier(public.creer_fichier_si_absent('_admin/_locks/users.lock', pg_temp.b64('paul')), 'verrou créé');
select pg_temp.verifier(not public.creer_fichier_si_absent('_admin/_locks/users.lock', pg_temp.b64('autre')), 'verrou déjà pris');
select public.ecrire_fichier('_admin/_backups/fichiers/users/20261106-080000.json', pg_temp.b64('{}'));
select pg_temp.refuse($$select public.lire('_admin/_backups/fichiers/users/20261106-080000.json')$$, '42501', 'copies des comptes réservées à l’administrateur');
select pg_temp.refuse($$select public.ecrire_fichier('projets/ALPHA/notes.json/x', 'e30=')$$, 'SC409', 'fichier à la place d’un dossier');
select public.ecrire_fichier('projets/ALPHA/d/x.json', 'e30=');
select pg_temp.refuse($$select public.ecrire_fichier('projets/ALPHA/d', 'e30=')$$, 'SC409', 'dossier à la place d’un fichier');
select pg_temp.refuse($$select public.ecrire_fichier('../hors.json', 'e30=')$$, '22023', 'chemin dangereux refusé');
select pg_temp.refuse($$insert into public.fichiers values ('projets/ALPHA/y.json', '\x00', 0)$$, '42501', 'aucune écriture directe dans les tables');
select pg_temp.verifier((select count(*) from public.journal where chemin = '_admin/users.json' and par = 'paul' and action = 'update') = 1,
  'journal par objet, auteur tracé');

select pg_temp.connecter('luc@exemple.fr');
select pg_temp.verifier(convert_from(decode(public.lire('projets/ALPHA/notes.json') ->> 'base64', 'base64'), 'UTF8') = '{"ok":true}', 'lecteur : lecture');
select pg_temp.refuse($$select public.ecrire_fichier('projets/ALPHA/notes.json', 'e30=')$$, '42501', 'lecteur : écriture refusée');
select pg_temp.refuse($$select public.supprimer('projets/ALPHA')$$, '42501', 'lecteur : suppression refusée');

select pg_temp.connecter('zoe@exemple.fr');
select pg_temp.verifier((select count(*) from public.fichiers where chemin like 'projets/ALPHA/%') = 0, 'RLS : projet d’un autre invisible');
select pg_temp.verifier(array(select name from public.lister('projets')) = '{}'::text[], 'liste : projets non accessibles masqués');
select pg_temp.refuse($$select public.lire('projets/ALPHA/projet.json')$$, '42501', 'projet sans rôle illisible');

select pg_temp.connecter('intrus@ailleurs.fr');
select pg_temp.refuse($$select public.lire('projets/ALPHA/projet.json')$$, '42501', 'compte Supabase sans fiche : aucun accès');
select pg_temp.verifier((select count(*) from public.enregistrements) = 0, 'RLS : compte sans fiche ne voit rien');

-- ───── 5. Désactivation ─────
select pg_temp.connecter('marie@exemple.fr');
select public.ecrire_collection('_admin/users.json', pg_temp.users(jsonb_build_array(
  pg_temp.compte('marie', '{"*":"admin"}'), pg_temp.compte('admin.reel', '{"*":"admin"}'),
  pg_temp.compte('paul', '{"*":"contributeur","BETA":"lecteur"}', false), pg_temp.compte('luc', '{"*":"lecteur"}'),
  pg_temp.compte('zoe', '{"GAMMA":"contributeur"}'))), 'login');
select pg_temp.verifier((select count(*) from public.journal where chemin = '_admin/users.json' and id = 'paul' and action = 'update') = 2,
  'journal : désactivation tracée');
select pg_temp.connecter('paul@exemple.fr');
select pg_temp.refuse($$select public.lire('projets/ALPHA/projet.json')$$, '42501', 'compte désactivé : plus aucun accès');

-- ───── 6. Collections : objets, ordre, journal ─────
select pg_temp.connecter('marie@exemple.fr');
select public.ecrire_collection('projets/ALPHA/contrats.json', '{"collection":"contrats","version":1,"records":[{"id":"CTR-001","titre":"A"},{"id":"CTR-002","titre":"B"}]}', 'id');
select public.ecrire_collection('projets/ALPHA/contrats.json', '{"collection":"contrats","version":2,"records":[{"id":"CTR-002","titre":"B2"},{"id":"CTR-003","titre":"C"}]}', 'id');
select pg_temp.verifier((public.lire('projets/ALPHA/contrats.json') ->> 'texte')::jsonb =
  '{"collection":"contrats","version":2,"records":[{"id":"CTR-002","titre":"B2"},{"id":"CTR-003","titre":"C"}]}'::jsonb, 'collection relue à l’identique');
select pg_temp.verifier((select string_agg(action || ':' || id, ',' order by num) from public.journal where chemin = 'projets/ALPHA/contrats.json')
  = 'create:CTR-001,create:CTR-002,delete:CTR-001,update:CTR-002,create:CTR-003', 'journal : création, suppression, modification');
select public.supprimer('projets/ALPHA');
select pg_temp.verifier(public.nature('projets/ALPHA') is null, 'dossier supprimé avec son contenu');

-- ───── 7. Conformité (0002, 0003) : droit d'accès, durée de conservation, suppression du journal ─────
select pg_temp.connecter('marie@exemple.fr');
select public.ecrire_fichier('_admin/_journal/2020-01.ndjson', pg_temp.b64('{"user":"marie"}'));
select pg_temp.connecter('luc@exemple.fr');
select pg_temp.refuse($$select public.journal_personne('marie', array['marie'])$$, '42501', 'journal_personne : réservé à un administrateur');
select pg_temp.refuse($$select public.purger_journal(now())$$, '42501', 'purger_journal : réservé à un administrateur');
select pg_temp.refuse($$select public.supprimer('_admin/_journal/2020-01.ndjson')$$, '42501', 'journal du socle : suppression réservée à un administrateur');
select public.ecrire_fichier('_admin/_journal/2020-01.ndjson', pg_temp.b64('{"user":"marie"}' || chr(10) || '{"user":"luc"}'));
select pg_temp.refuse($$select public.ecrire_fichier('_admin/_journal/2020-01.ndjson', pg_temp.b64(''))$$, '42501', 'journal du socle : vidage refusé');
select pg_temp.refuse($$select public.ecrire_fichier('_admin/_journal/2020-01.ndjson', pg_temp.b64('{"user":"faux"}'))$$, '42501', 'journal du socle : réécriture refusée');
select pg_temp.refuse($$select public.ecrire_collection('_admin/users.json', '{"records":[{"login":"luc","nom":"x"}]}', 'nom')$$, '22023', 'comptes : clé autre que login refusée');
select pg_temp.refuse($$select public.ecrire_collection('_admin/_journal/x.ndjson', '{"records":[]}', 'id')$$, '42501', 'dossier technique : jamais une collection');
select public.ecrire_fichier('_admin/_backups/users.json.piege', pg_temp.b64('{"records":[{"login":"luc","roles":{"*":"admin"}}]}'));
select pg_temp.verifier(public.creer_fichier_si_absent('_admin/_backups/users.json.piege2', pg_temp.b64('piege')), 'copie des comptes créée');
select pg_temp.refuse($$select public.ecrire_fichier('_admin/_backups/users.json.piege', pg_temp.b64('x'))$$, '42501', 'copie des comptes existante : réécriture refusée');
select pg_temp.refuse($$select public.supprimer('_admin/_backups')$$, '42501', 'copies des comptes : suppression réservée à un administrateur');
select pg_temp.refuse($$select public.ecrire_fichier('_admin/_journal/2020-01.ndjson', pg_temp.b64('{"user":"marie"}' || chr(10) || '{"user":"luc"}' || chr(10) || '{"user":"marie"}'))$$, '42501', 'journal du socle : ligne au nom d’un autre compte refusée');
select pg_temp.refuse($$select public.ecrire_collection('_admin/users.json', jsonb_build_object('records',
  (select jsonb_agg(case when r ->> 'login' = 'paul' then r || '{"nom":"Pirate"}' else r end)
     from jsonb_array_elements(((public.lire('_admin/users.json') ->> 'texte')::jsonb) -> 'records') r)), 'login')$$,
  '42501', 'comptes : fiche d’un autre compte modifiée par un non-administrateur, refus explicite');
reset role;
set role anon;
select pg_temp.refuse($$select public.nature_brute('_admin/users.json')$$, '42501', 'fonctions internes : non exécutables par anon');
reset role;
set role authenticated;

select pg_temp.connecter('marie@exemple.fr');
select pg_temp.verifier((select bool_and(convert_from(contenu, 'UTF8') = public.lire('_admin/users.json') ->> 'texte') from public.fichiers
  where chemin like '_admin/_backups/users.json.piege%'), 'copies des comptes écrites par un non-administrateur : contenu imposé');
select pg_temp.verifier(convert_from((select contenu from public.fichiers where chemin = '_admin/_journal/2020-01.ndjson'), 'UTF8') like '%"luc"%', 'journal du socle : ajout permis à toute session');
select pg_temp.verifier(jsonb_array_length(public.journal_personne('paul', array['paul'])) >= 2, 'journal_personne : lignes portant sur le compte de paul');
select pg_temp.verifier((select bool_and(l ? 'apres') from jsonb_array_elements(public.journal_personne('paul', array['paul'])) l where l ->> 'id' = 'paul'),
  'journal_personne : lignes sur la personne complètes');
select pg_temp.verifier((select bool_and(not (l ? 'avant') and not (l ? 'apres')) from jsonb_array_elements(public.journal_personne('marie', array['marie'])) l where l ->> 'id' <> 'marie'),
  'journal_personne : actions sur d’autres objets sans leur contenu');
select pg_temp.verifier((select count(*) from jsonb_array_elements(public.journal_personne('marie', array['marie'])) l where l ->> 'id' <> 'marie') > 0,
  'journal_personne : actions de marie sur d’autres objets présentes');
select public.supprimer('_admin/_journal/2020-01.ndjson');
select pg_temp.verifier(public.nature('_admin/_journal/2020-01.ndjson') is null, 'journal du socle : supprimé par un administrateur');
select pg_temp.verifier(public.purger_journal(now() - interval '1 day') = 0, 'purger_journal : rien avant la durée de conservation');
select pg_temp.verifier(public.purger_journal(now() + interval '1 day') > 0, 'purger_journal : lignes anciennes supprimées');
select pg_temp.verifier((select count(*) from public.journal) = 0, 'purger_journal : journal vidé avant la date donnée');

-- ───── Validations qualité (v21) : dossier _qualite/ réservé à l'administrateur et au rôle global « qualite » ─────
select public.ecrire_collection('_admin/users.json', ((public.lire('_admin/users.json') ->> 'texte')::jsonb) || jsonb_build_object('records',
  (((public.lire('_admin/users.json') ->> 'texte')::jsonb) -> 'records')
    || jsonb_build_array(pg_temp.compte('qual', '{"*":"qualite"}'), pg_temp.compte('qa', '{"ALPHA":"qualite"}'), pg_temp.compte('qmix', '{"*":"qualite","ALPHA":"contributeur"}'))), 'login');
select public.ecrire_fichier('projets/ALPHA/lu-qualite.json', pg_temp.b64('{"x":1}'));
select public.ecrire_fichier('projets/BETA/lu-qualite.json', pg_temp.b64('{"x":1}'));
select pg_temp.connecter('qual@exemple.fr');
select public.ecrire_collection('_qualite/validations.json', '{"collection":"validationsQualite","schemaVersion":1,"version":1,"records":[{"id":"VQ-001","reponse":"non"}]}', 'id');
select public.ecrire_collection('_qualite/validations.json', '{"collection":"validationsQualite","schemaVersion":1,"version":2,"records":[{"id":"VQ-001","reponse":"non"},{"id":"VQ-002","reponse":"oui"}]}', 'id');
select pg_temp.verifier((select count(*) from public.enregistrements where chemin = '_qualite/validations.json') = 2, 'rôle qualité : ajout d’une validation');
select pg_temp.refuse($$select public.ecrire_collection('_qualite/validations.json', '{"records":[{"id":"VQ-002","reponse":"oui"}]}', 'id')$$, '42501', 'rôle qualité : retrait d’une validation refusé');
select pg_temp.refuse($$select public.ecrire_collection('_qualite/validations.json', '{"records":[{"id":"VQ-001","reponse":"oui"},{"id":"VQ-002","reponse":"oui"}]}', 'id')$$, '42501', 'rôle qualité : validation réécrite refusée');
select pg_temp.refuse($$select public.ecrire_fichier('_qualite/validations.json', 'e30=')$$, '42501', 'rôle qualité : validations écrites hors collection refusées');
select pg_temp.refuse($$select public.supprimer('_qualite/validations.json')$$, '42501', 'rôle qualité : suppression des validations refusée');
select pg_temp.refuse($$select public.supprimer('_qualite')$$, '42501', 'rôle qualité : suppression du dossier des validations refusée');
select pg_temp.refuse($$select public.ecrire_collection_0003('_qualite/validations.json', '{"records":[]}', 'id')$$, '42501', 'fonction interne de 0004 non exécutable');
select pg_temp.verifier(public.creer_fichier_si_absent('_qualite/_locks/validationsQualite.lock', pg_temp.b64('qual')), 'rôle qualité : verrou de ses validations');
select public.supprimer('_qualite/_locks/validationsQualite.lock');
select pg_temp.refuse($$select public.ecrire_fichier('projets/ALPHA/notes.json', 'e30=')$$, '42501', 'rôle qualité : données des projets refusées');
select pg_temp.refuse($$select public.ecrire_collection('projets.json', '{"records":[]}', 'code')$$, '42501', 'rôle qualité : liste des projets refusée');
select pg_temp.refuse($$select public.ecrire_fichier('_admin/parametres.json', 'e30=')$$, '42501', 'rôle qualité : administration refusée');
-- v22.2 : le rôle Qualité ne lit pas les données des projets (moindre privilège), seulement les fichiers communs.
select pg_temp.refuse($$select public.lire('projets/ALPHA/lu-qualite.json')$$, '42501', 'rôle qualité : lecture des données d’un projet refusée');
select pg_temp.verifier((select count(*) from public.fichiers where chemin like 'projets/%') = 0, 'rôle qualité : aucun fichier de projet visible');
select pg_temp.verifier((select count(*) from public.enregistrements where chemin like 'projets/%') = 0, 'rôle qualité : aucun enregistrement de projet visible');
select pg_temp.verifier(public.lire('_qualite/validations.json') ->> 'texte' is not null, 'rôle qualité : ses validations restent lisibles');
select pg_temp.verifier(public.lire('projets.json') ->> 'texte' is not null, 'rôle qualité : liste des projets lisible');
select pg_temp.connecter('qa@exemple.fr');
select pg_temp.refuse($$select public.ecrire_collection('_qualite/validations.json', '{"records":[]}', 'id')$$, '42501', 'rôle qualité sur un seul projet : validations refusées');
select pg_temp.refuse($$select public.ecrire_fichier('projets/ALPHA/notes.json', 'e30=')$$, '42501', 'rôle qualité sur ALPHA : données du projet refusées');
select pg_temp.refuse($$select public.lire('projets/ALPHA/lu-qualite.json')$$, '42501', 'rôle qualité sur ALPHA : lecture du projet refusée');
select pg_temp.connecter('qmix@exemple.fr');
select pg_temp.verifier(public.lire('projets/ALPHA/lu-qualite.json') ->> 'base64' is not null, 'qualité global + contributeur sur ALPHA : ALPHA lisible');
select pg_temp.verifier((select count(*) from public.fichiers where chemin like 'projets/BETA/%') = 0, 'qualité global + contributeur sur ALPHA : BETA invisible');
select pg_temp.connecter('zoe@exemple.fr');
select pg_temp.refuse($$select public.ecrire_collection('_qualite/validations.json', '{"records":[]}', 'id')$$, '42501', 'contributeur : validations refusées');
select pg_temp.verifier(public.lire('_qualite/validations.json') ->> 'texte' is not null, 'contributeur : validations lisibles');
select pg_temp.connecter('marie@exemple.fr');
select public.ecrire_collection('_qualite/validations.json', '{"collection":"validationsQualite","schemaVersion":1,"version":3,"records":[]}', 'id');
select pg_temp.verifier((select count(*) from public.enregistrements where chemin = '_qualite/validations.json') = 0, 'administrateur : validations réécrites');
reset role;
set role anon;
select pg_temp.connecter(null);
select pg_temp.refuse($$select public.ecrire_collection('_qualite/validations.json', '{"records":[]}', 'id')$$, '28000', 'sans session : validations refusées');
reset role;
set role authenticated;
reset role;
\echo 'Tous les tests du socle V3 sont passés.'
