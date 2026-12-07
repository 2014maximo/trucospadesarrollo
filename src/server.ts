import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { environment } from './environments/environment';
import { construirSitemap, obtenerPostsSitemap } from './sitemap';

const serverDistFolder = dirname(fileURLToPath(import.meta.url));
const browserDistFolder = resolve(serverDistFolder, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

/**
 * Example Express Rest API endpoints can be defined here.
 * Uncomment and define endpoints as necessary.
 *
 * Example:
 * ```ts
 * app.get('/api/**', (req, res) => {
 *   // Handle API request
 * });
 * ```
 */

/**
 * Sitemap generado con las entradas de WordPress. Se guarda una hora en memoria
 * y en la CDN de Vercel para no consultar WordPress en cada visita de un buscador.
 * Si WordPress falla responde 503: así Google reintenta en lugar de ver un sitemap incompleto.
 */
const SITEMAP_TTL_MS = 60 * 60 * 1000;
let sitemapCache: { xml: string; hasta: number } | null = null;

app.get('/sitemap.xml', async (req, res) => {
  try {
    if (!sitemapCache || sitemapCache.hasta < Date.now()) {
      // En desarrollo la URL de GraphQL es relativa (la resuelve el proxy de Angular CLI)
      const graphqlUrl = new URL(environment.graphql, `${req.protocol}://${req.get('host')}`).toString();
      const posts = await obtenerPostsSitemap(graphqlUrl);
      sitemapCache = { xml: construirSitemap(environment.siteUrl, posts), hasta: Date.now() + SITEMAP_TTL_MS };
    }
    res
      .type('application/xml')
      .set('Cache-Control', 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400')
      .send(sitemapCache.xml);
  } catch (error) {
    console.error('[sitemap] No se pudo generar:', error);
    res.status(503).set('Retry-After', '3600').type('text/plain').send('Sitemap no disponible temporalmente');
  }
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use('/**', (req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

/**
 * Start the server if this module is the main entry point.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url)) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, () => {
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * The request handler used by the Angular CLI (dev-server and during build).
 */
export const reqHandler = createNodeRequestHandler(app);
