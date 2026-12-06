/* Cloudflare Pages Function for short links: https://<site>/<slug> shows that
   person's public page (public.html) while the address bar keeps the short link.
   _routes.json, written by scripts/build-site.mjs, keeps real files away from
   this function, so it only runs for page links and unknown paths. */
const SLUG = /^[a-z0-9][a-z0-9-]{2,39}$/;
const PAGES = new Set(['index', 'public', 'preview']);

export async function onRequest({ request, params, env, next }) {
  const raw = String(params.slug || '');
  const slug = raw.toLowerCase();
  if (!SLUG.test(slug) || PAGES.has(slug) || (request.method !== 'GET' && request.method !== 'HEAD')) return next();

  const url = new URL(request.url);
  // One canonical form: lower case, no trailing slash.
  if (raw !== slug || url.pathname !== '/' + slug) {
    url.pathname = '/' + slug;
    return Response.redirect(url.toString(), 301);
  }

  // Pages serves public.html at /public.
  const page = new URL('/public', url);
  const res = await env.ASSETS.fetch(new Request(page.toString(), { method: request.method, headers: request.headers }));
  return new Response(res.body, res);
}
