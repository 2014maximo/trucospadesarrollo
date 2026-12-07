/**
 * Sitemap dinámico: las entradas salen de WordPress (GraphQL), así que cada
 * publicación nueva aparece sin tocar el proyecto.
 *
 * La URL de una entrada se arma igual que en la app (galería, slider, header):
 * `/blog/{categoría en minúsculas}/{slug}`.
 */

/** Páginas fijas de la app (`app.routes.ts`). */
const PAGINAS_FIJAS = ['/', '/about', '/contact'];

const POSTS_POR_PAGINA = 100;

export interface SitemapPost {
  uri: string;
  modified?: string;
  categoria: string;
}

interface WpSitemapResponse {
  data?: {
    posts?: {
      pageInfo?: { hasNextPage?: boolean; endCursor?: string | null };
      nodes?: {
        uri?: string;
        modified?: string;
        categories?: { edges?: { node?: { name?: string } }[] };
      }[];
    };
  };
  errors?: unknown[];
}

const QUERY = `
  query SitemapPosts($first: Int!, $after: String) {
    posts(first: $first, after: $after, where: { status: PUBLISH }) {
      pageInfo { hasNextPage endCursor }
      nodes {
        uri
        modified
        categories { edges { node { name } } }
      }
    }
  }
`;

/** Pide a WordPress todas las entradas publicadas, página a página. */
export async function obtenerPostsSitemap(graphqlUrl: string): Promise<SitemapPost[]> {
  const posts: SitemapPost[] = [];
  let after: string | null = null;

  do {
    const respuesta = await fetch(graphqlUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { first: POSTS_POR_PAGINA, after } }),
    });
    if (!respuesta.ok) {
      throw new Error(`WordPress respondió ${respuesta.status}`);
    }
    const json = (await respuesta.json()) as WpSitemapResponse;
    if (json.errors?.length || !json.data?.posts) {
      throw new Error('WordPress devolvió errores en la consulta del sitemap');
    }

    for (const nodo of json.data.posts.nodes ?? []) {
      const categoria = nodo.categories?.edges?.[0]?.node?.name ?? '';
      if (nodo.uri && categoria) {
        posts.push({ uri: nodo.uri, modified: nodo.modified, categoria });
      }
    }

    const info = json.data.posts.pageInfo;
    after = info?.hasNextPage && info.endCursor ? info.endCursor : null;
  } while (after);

  return posts;
}

/** Construye el XML del sitemap: páginas fijas, categorías con entradas y entradas. */
export function construirSitemap(siteUrl: string, posts: SitemapPost[]): string {
  const base = siteUrl.replace(/\/+$/, '');
  const urls = new Map<string, string | undefined>();
  const fecha = (valor?: string) => (valor ? valor.substring(0, 10) : undefined);
  const masReciente = (a?: string, b?: string) => (!a ? b : !b ? a : a > b ? a : b);

  let ultimaGeneral: string | undefined;
  const categorias = new Map<string, string | undefined>();
  const entradas: [string, string | undefined][] = [];

  for (const post of posts) {
    const categoria = post.categoria.toLowerCase();
    const slug = post.uri.replace(/^\/|\/$/g, '').split('/').pop() ?? '';
    if (!slug) {
      continue;
    }
    const modificado = fecha(post.modified);
    entradas.push([`/blog/${categoria}/${slug}`, modificado]);
    categorias.set(`/blog/${categoria}`, masReciente(categorias.get(`/blog/${categoria}`), modificado));
    ultimaGeneral = masReciente(ultimaGeneral, modificado);
  }

  for (const pagina of PAGINAS_FIJAS) {
    urls.set(pagina, pagina === '/' ? ultimaGeneral : undefined);
  }
  [...categorias.entries()].sort(([a], [b]) => a.localeCompare(b)).forEach(([ruta, mod]) => urls.set(ruta, mod));
  entradas.sort(([a], [b]) => a.localeCompare(b)).forEach(([ruta, mod]) => urls.set(ruta, mod));

  const cuerpo = [...urls.entries()]
    .map(([ruta, mod]) => {
      const loc = `    <loc>${escaparXml(base + ruta)}</loc>`;
      const lastmod = mod ? `\n    <lastmod>${mod}</lastmod>` : '';
      return `  <url>\n${loc}${lastmod}\n  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${cuerpo}\n</urlset>\n`;
}

function escaparXml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
