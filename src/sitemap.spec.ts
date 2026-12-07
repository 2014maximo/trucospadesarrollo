import { construirSitemap, SitemapPost } from './sitemap';

describe('construirSitemap', () => {
  const posts: SitemapPost[] = [
    { uri: '/subir-proyecto-angular-a-githubpages/', modified: '2026-10-07T10:00:00', categoria: 'Angular' },
    { uri: '/jerga-y-los-terminos-que-se-usan-sobre-ia-actualmente/', modified: '2026-12-01T08:30:00', categoria: 'IA' },
    { uri: '/otra-de-angular/', modified: '2026-11-15T12:00:00', categoria: 'Angular' },
  ];

  it('incluye las páginas fijas, las categorías y las entradas con la ruta de la app', () => {
    const xml = construirSitemap('https://www.trucospadesarrollo.com', posts);
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);

    expect(locs).toEqual([
      'https://www.trucospadesarrollo.com/',
      'https://www.trucospadesarrollo.com/about',
      'https://www.trucospadesarrollo.com/contact',
      'https://www.trucospadesarrollo.com/blog/angular',
      'https://www.trucospadesarrollo.com/blog/ia',
      'https://www.trucospadesarrollo.com/blog/angular/otra-de-angular',
      'https://www.trucospadesarrollo.com/blog/angular/subir-proyecto-angular-a-githubpages',
      'https://www.trucospadesarrollo.com/blog/ia/jerga-y-los-terminos-que-se-usan-sobre-ia-actualmente',
    ]);
  });

  it('usa la fecha de modificación más reciente para la portada y cada categoría', () => {
    const xml = construirSitemap('https://www.trucospadesarrollo.com/', posts);

    expect(xml).toContain('<loc>https://www.trucospadesarrollo.com/</loc>\n    <lastmod>2026-12-01</lastmod>');
    expect(xml).toContain('<loc>https://www.trucospadesarrollo.com/blog/angular</loc>\n    <lastmod>2026-11-15</lastmod>');
    expect(xml).toContain('<loc>https://www.trucospadesarrollo.com/blog/angular/subir-proyecto-angular-a-githubpages</loc>\n    <lastmod>2026-10-07</lastmod>');
    expect(xml).not.toContain('<loc>https://www.trucospadesarrollo.com/about</loc>\n    <lastmod>');
  });

  it('escapa los caracteres especiales de XML', () => {
    const xml = construirSitemap('https://www.trucospadesarrollo.com', [
      { uri: "/a&b'c/", modified: '2026-01-01', categoria: 'Web' },
    ]);

    expect(xml).toContain('<loc>https://www.trucospadesarrollo.com/blog/web/a&amp;b&apos;c</loc>');
  });

  it('sin entradas devuelve solo las páginas fijas', () => {
    const xml = construirSitemap('https://www.trucospadesarrollo.com', []);

    expect(xml.match(/<url>/g)?.length).toBe(3);
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
  });
});
