import type { FastifyInstance } from 'fastify';

/**
 * `fetch` branché sur le serveur en mémoire (`app.inject`) : les tests exercent le vrai client (`HttpAdapter`,
 * `SessionServeur`) contre le vrai serveur, sans port réseau.
 */
export function fetchVers(serveur: FastifyInstance | Promise<FastifyInstance>): typeof fetch {
  return async (entree, init = {}) => {
    const app = await serveur;
    const url = new URL(typeof entree === 'string' ? entree : entree instanceof URL ? entree.href : entree.url, 'http://local');
    const corps = init.body;
    const payload =
      corps === undefined || corps === null
        ? undefined
        : typeof corps === 'string'
          ? corps
          : corps instanceof Uint8Array
            ? Buffer.from(corps)
            : Buffer.from(await new Response(corps).arrayBuffer());
    const rep = await app.inject({
      method: (init.method ?? 'GET') as 'GET',
      url: url.pathname + url.search,
      headers: (init.headers ?? {}) as Record<string, string>,
      ...(payload === undefined ? {} : { payload }),
    });
    const entetes = new Headers();
    for (const [cle, valeur] of Object.entries(rep.headers)) if (valeur !== undefined) entetes.set(cle, String(valeur));
    return new Response(rep.statusCode === 204 ? null : new Uint8Array(rep.rawPayload), { status: rep.statusCode, headers: entetes });
  };
}
