// Public browser configuration. Never put service_role / secret keys here.
window.RABITI_CONFIG = {
  supabaseUrl: 'https://wyltsyykfidipnbcdsfx.supabase.co',
  supabasePublishableKey: 'sb_publishable_LicmHlt8bZ0Gp6o1xCND8w_G66vps4F',
  // The main address of the app. Old copies (GitHub Pages, Netlify) send their
  // visitors here, keeping the page they asked for. Empty turns forwarding off.
  primaryOrigin: 'https://elkandoussi.pages.dev'
};

// Forward visitors from old addresses to primaryOrigin:
//   …/public.html?store=ahmed  →  <primaryOrigin>/ahmed
//   …/index.html or …/         →  <primaryOrigin>/
(function () {
  var main = window.RABITI_CONFIG.primaryOrigin;
  if (!main || location.origin === main || !/(\.github\.io|\.netlify\.app)$/i.test(location.hostname)) return;
  var q = new URLSearchParams(location.search);
  var file = location.pathname.split('/').pop() || 'index.html';
  var slug = q.get('store') || '';
  var path = '/' + file;
  if (/^public(\.html)?$/.test(file) && /^[a-z0-9][a-z0-9-]{2,39}$/.test(slug) && !q.has('preview')) {
    q.delete('store');
    path = '/' + slug;
  } else if (file === 'index.html') {
    path = '/';
  }
  var rest = q.toString();
  location.replace(main + path + (rest ? '?' + rest : '') + location.hash);
})();
