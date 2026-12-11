/** Schémas Zod du socle : `projets.json` et `_admin/users.json` (lus au démarrage et par la connexion). */
import { definirCollection } from './collections';
import { projetSchema, utilisateurSchema } from './schemas';

export const COLLECTIONS_RACINE = [
  definirCollection({ nom: 'projets', fichier: 'projets.json', niveau: 'racine', cle: 'code', ordre: 0, schema: projetSchema }),
  definirCollection({ nom: 'users', fichier: '_admin/users.json', niveau: 'racine', cle: 'login', ordre: 1, schema: utilisateurSchema }),
];
