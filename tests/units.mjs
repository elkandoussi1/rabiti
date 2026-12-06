/*
 * Unit tests for the shared browser modules. Node treats the browser .js files
 * as ES modules because package.json declares "type": "module".
 */
import assert from 'node:assert/strict';

globalThis.window = {
  RABITI_CONFIG: {
    supabaseUrl: 'https://example.supabase.co',
    supabasePublishableKey: 'sb_publishable_test'
  }
};
globalThis.location = {
  href: 'https://example.com/rabiti/index.html',
  search: ''
};

const ui = await import('../ui.js');
const LP = await import('../linkpage.js');
const QR = await import('../qr.js');
const T = await import('../templates.js');
const api = await import('../api.js');
const views = await import('../views.js');

/* ---------------- defaults and normalization ---------------- */
const defaults = api.defaultDraft();
assert.equal(defaults.v, 4);
assert.equal(defaults.lang, 'ar');
assert.equal(defaults.checkout.mode, 'manual');
assert.equal(defaults.checkout.youcanpay.enabled, false);
assert.deepEqual(defaults.products, []);
assert.deepEqual(defaults.links, []);
assert.deepEqual(defaults.pay, []);
assert.equal(defaults.shop.currency, 'MAD');

const empty = api.normalizeDraft(null);
assert.equal(empty.design.theme, 'sand');
assert.equal(empty.lang, 'ar');
assert.equal(empty.profile.name, '');
assert.equal(empty.checkout.youcanpay.publicKey, '');

const repaired = api.normalizeDraft({
  lang: 'de',
  design: { theme: 'unknown-theme', accent: '#123456' },
  profile: { name: 'Ahmed' },
  pay: [
    { id: 'bank', t: 'Bank', on: 0 },
    { t: 'Cash', on: '0' },
    { t: 'PayPal' }
  ],
  links: [{ id: 'site', t: 'Site', u: 'https://example.com', on: 1 }],
  products: [{ id: 'book', t: 'Book', mode: 'paid', src: { type: 'url', url: 'https://example.com/book.pdf' } }]
});
assert.equal(repaired.lang, 'ar');
assert.equal(repaired.design.theme, 'sand');
assert.equal(repaired.design.accent, '#123456');
assert.equal(repaired.profile.name, 'Ahmed');
assert.equal(repaired.pay[0].on, 0);
assert.equal(repaired.pay[1].on, 0);
assert.equal(repaired.pay[2].on, 1);
assert.match(repaired.pay[1].id, /^pay_/);
/* v5: the old link list moves into link-page blocks once */
assert.equal(repaired.links.length, 0);
assert.equal(repaired.design.blocks[0].type, 'link');
assert.equal(repaired.design.blocks[0].u, 'https://example.com');
assert.equal(repaired.design.blocks.at(-1).type, 'products');
assert.equal(repaired.__migrated, true);
assert.equal(Object.keys(repaired).includes('__migrated'), false);
assert.equal(JSON.stringify(repaired).includes('__migrated'), false);
assert.equal(repaired.products[0].mode, 'paid');
assert.equal(repaired.products[0].src.url, 'https://example.com/book.pdf');

/* ---------------- product modes ---------------- */
const checkoutLink = api.normalizeProduct({ mode: 'checkout', link: 'https://example.com/pay' });
assert.equal(checkoutLink.mode, 'link');
assert.equal(checkoutLink.link, 'https://example.com/pay');

assert.equal(api.normalizeProduct({ mode: 'checkout', link: 'javascript:alert(1)' }).mode, 'none');
assert.equal(api.normalizeProduct({ mode: 'checkout', link: 'http://example.com/pay' }).mode, 'none');
assert.equal(api.normalizeProduct({ mode: 'paid', lm: { codes: [{ c: 'OLD' }] } }).mode, 'none');
assert.equal(JSON.stringify(api.normalizeProduct({ mode: 'paid', lm: { codes: [] } })).includes('lm'), false);

const paid = api.normalizeProduct({
  mode: 'paid',
  pr: '49',
  src: { type: 'url', url: 'https://example.com/private.pdf', fn: 'book.pdf' },
  imgs: ['a', 'b', 'c', 'd', 'e', 'f', 'g']
});
assert.equal(paid.mode, 'paid');
assert.equal(paid.src.type, 'url');
assert.equal(paid.src.url, 'https://example.com/private.pdf');
assert.equal(paid.imgs.length, 6);
assert.equal(paid.link, '');

const file = api.normalizeProduct({
  mode: 'file',
  fn: 'sample.txt',
  data: 'data:text/plain;base64,SGk=',
  link: 'https://example.com/ignored'
});
assert.equal(file.mode, 'file');
assert.equal(file.data, 'data:text/plain;base64,SGk=');
assert.equal(file.link, '');
assert.equal(file.src, null);

const hidden = api.normalizeProduct({ mode: 'none', on: '0' });
assert.equal(hidden.on, 0);
assert.equal(hidden.src, null);

const createdPaid = api.newProduct('paid');
assert.equal(createdPaid.mode, 'paid');
assert.equal(createdPaid.src.type, 'url');
assert.equal(createdPaid.on, 1);
assert.equal(api.newProduct('link').src, null);
assert.match(api.newLink().id, /^lnk_/);
assert.match(api.newPayMethod().id, /^pay_/);
assert.equal(api.newPayMethod().on, 1);

/* ---------------- friendly errors ---------------- */
assert.match(api.errorText(new Error('REVISION_CONFLICT')), /أحدث/);
assert.match(api.errorText({ code: '42501' }), /صلاحية/);
assert.match(api.errorText(new Error('duplicate key value violates unique constraint')), /مستخدمة/);
assert.equal(api.errorText(new Error('Something specific')), 'Something specific');
assert.equal(api.errorText(null), 'حدث خطأ غير متوقع');

/* ---------------- URL and text helpers ---------------- */
assert.equal(ui.slugify('  Hello World!!  '), 'hello-world');
assert.equal(ui.slugify('---'), '');
assert.equal(ui.slugify('رابطي'), '');
assert.equal(ui.safeUrl(' https://example.com/a '), 'https://example.com/a');
assert.equal(ui.safeUrl('http://example.com'), '');
assert.equal(ui.safeUrl('javascript:alert(1)'), '');
assert.equal(ui.safeUrl('ftp://example.com'), '');
assert.equal(ui.isEmail('buyer@example.com'), true);
assert.equal(ui.isEmail('buyer@example'), false);
assert.equal(ui.isEmail(''), false);
assert.equal(ui.initials('Ahmed El Kandoussi'), 'AE');
assert.equal(ui.hostLabel('https://www.example.com/path'), 'example.com/path');
assert.equal(ui.hostLabel('not a url'), 'not a url');
assert.equal(ui.platformFromUrl('https://wa.me/212600000000'), 'whatsapp');
assert.equal(ui.platformFromUrl('https://t.me/teacher'), 'telegram');
assert.equal(ui.platformFromUrl('mailto:teacher@example.com'), 'email');
assert.equal(ui.platformFromUrl('tel:+212600000000'), 'phone');
assert.equal(ui.platformFromUrl('https://example.com'), 'website');
assert.equal(ui.currencySymbol('MAD'), 'DH');
assert.equal(ui.currencySymbol('USD'), '$');
assert.equal(ui.currencySymbol('XYZ'), 'XYZ');
assert.equal(ui.priceToMinor('49,50'), 4950);
assert.equal(ui.priceToMinor('49'), 4900);
assert.equal(ui.priceToMinor(''), 0);
assert.equal(ui.priceToMinor('abc'), 0);
assert.equal(ui.pct(25, 100), 25);
assert.equal(ui.pct(1, 0), 0);
assert.equal(ui.clamp(12, 0, 10), 10);
assert.equal(ui.clamp(-2, 0, 10), 0);

assert.equal(
  ui.csv([['a', 'b"c'], ['d,e', 'f\n']]),
  'a,"b""c"\r\n"d,e","f\n"'
);

/* ---------------- order status and charts ---------------- */
assert.match(ui.statusChip('paid', 'ar'), /مدفوع/);
assert.match(ui.statusChip('paid', 'ar'), /chip teal/);
assert.equal(ui.statusLabel('delivered', 'en'), 'Delivered');
assert.equal(ui.statusLabel('unknown', 'ar'), 'بانتظار الدفع');
const chart = ui.lineChart([{ label: 'a', value: 1 }, { label: 'b', value: 2 }]);
assert.match(chart, /<svg/);
assert.match(chart, /<path class="line"/);
assert.match(ui.lineChart([]), /empty/);

/* ---------------- dashboard view helpers ---------------- */
const shop = { shop: { currency: 'MAD' } };
assert.match(views.price({ pr: '' }, shop), /مجاني/);
assert.match(views.price({ pr: '49', cur: 'MAD' }, shop), /49/);
assert.match(views.modeChip({ mode: 'paid' }), /مدفوع/);
assert.match(views.modeChip({ mode: 'link' }), /رابط مجاني/);
assert.match(views.modeChip({ mode: 'file' }), /ملف مجاني/);
assert.match(views.modeChip({ mode: 'none' }), /عرض فقط/);
assert.equal(Object.keys(views.VIEWS).length, 13);
for (const v of ['editor', 'appearance', 'audience']) assert.equal(typeof views.VIEWS[v], 'function');
assert.equal(views.VIEW_META.orders.title, 'الطلبات');
assert.equal(api.DESIGN_THEMES.length, 7);
assert.equal(api.DESIGN_THEMES.some((theme) => theme.id === 'sand'), true);

/* ---------------- Cloudflare Pages short-link function ---------------- */
{
  const fn = await import('../functions/[slug].js');
  const served = [];
  const env = { ASSETS: { fetch: async (req) => { served.push(new URL(req.url).pathname); return new Response('<html>public</html>', { status: 200, headers: { 'content-type': 'text/html' } }); } } };
  const nextRes = new Response('next', { status: 200 });
  const call = (url, slug, method = 'GET') => fn.onRequest({ request: new Request(url, { method }), params: { slug }, env, next: async () => nextRes });
  let r = await call('https://rabiti.pages.dev/ahmed', 'ahmed');
  assert.equal(r.status, 200); assert.equal(await r.text(), '<html>public</html>'); assert.deepEqual(served, ['/public']);
  r = await call('https://rabiti.pages.dev/ahmed/?x=1', 'ahmed');
  assert.equal(r.status, 301); assert.equal(r.headers.get('location'), 'https://rabiti.pages.dev/ahmed?x=1', 'trailing slash is dropped, query kept');
  r = await call('https://rabiti.pages.dev/Ahmed', 'Ahmed');
  assert.equal(r.status, 301); assert.equal(r.headers.get('location'), 'https://rabiti.pages.dev/ahmed');
  for (const [u, sl] of [['https://rabiti.pages.dev/app.js', 'app.js'], ['https://rabiti.pages.dev/preview', 'preview'], ['https://rabiti.pages.dev/public', 'public'], ['https://rabiti.pages.dev/ab', 'ab']]) {
    assert.equal(await call(u, sl), nextRes, `${sl} must pass through`);
  }
  assert.equal(await call('https://rabiti.pages.dev/ahmed', 'ahmed', 'POST'), nextRes);
}

/* ---------------- forwarding from old addresses (config.js) ---------------- */
{
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../config.js', import.meta.url), 'utf8');
  const run = (href, primary = 'https://rabiti.pages.dev') => {
    const u = new URL(href); let to = null;
    const win = {};
    const loc = { origin: u.origin, hostname: u.hostname, pathname: u.pathname, search: u.search, hash: u.hash, replace: (x) => { to = x; } };
    new Function('window', 'location', 'URLSearchParams', src.replace(/primaryOrigin: '[^']*'/, `primaryOrigin: '${primary}'`))(win, loc, URLSearchParams);
    return to;
  };
  assert.equal(run('https://elkandoussi1.github.io/rabiti/public.html?store=ahmed'), 'https://rabiti.pages.dev/ahmed');
  assert.equal(run('https://elkandoussi1.github.io/rabiti/public.html?store=ahmed&shop=1'), 'https://rabiti.pages.dev/ahmed?shop=1');
  assert.equal(run('https://elkandoussi1.github.io/rabiti/public.html?store=ahmed&order=RB-1&t=abc'), 'https://rabiti.pages.dev/ahmed?order=RB-1&t=abc');
  assert.equal(run('https://elkandoussi1.github.io/rabiti/'), 'https://rabiti.pages.dev/');
  assert.equal(run('https://elkandoussi1.github.io/rabiti/index.html#/editor'), 'https://rabiti.pages.dev/#/editor');
  assert.equal(run('https://elkandoussi1.github.io/rabiti/public.html?store=ahmed&preview=1'), 'https://rabiti.pages.dev/public.html?store=ahmed&preview=1');
  assert.equal(run('https://rabiti.netlify.app/ahmed'), 'https://rabiti.pages.dev/ahmed');
  assert.equal(run('https://rabiti.pages.dev/ahmed'), null, 'the main site never forwards');
  assert.equal(run('http://localhost:8080/index.html'), null, 'local copies never forward');
  assert.equal(run('https://elkandoussi1.github.io/rabiti/', ''), null, 'empty primaryOrigin turns forwarding off');
  assert.match(src, /primaryOrigin: 'https:\/\/elkandoussi\.pages\.dev'/, 'the live config forwards to Cloudflare Pages');
}

/* ---------------- store URLs ---------------- */
assert.equal(api.storeUrl('teacher'), 'https://example.com/rabiti/public.html?store=teacher');
/* short links: on by guess only for https hosts other than github.io / localhost */
assert.equal(api.shortLinks(), false, 'the test location has no hostname rewrite support');
{
  const keep = globalThis.location;
  globalThis.location = { href: 'https://rabiti.pages.dev/index.html', search: '' };
  assert.equal(api.shortLinks(), true);
  assert.equal(api.storeUrl('teacher'), 'https://rabiti.pages.dev/teacher');
  assert.equal(api.storeUrl('Bad Slug'), 'https://rabiti.pages.dev/public.html?store=Bad+Slug', 'invalid slugs keep the long form');
  globalThis.location = { href: 'https://elkandoussi1.github.io/rabiti/index.html', search: '' };
  assert.equal(api.shortLinks(), false);
  assert.equal(api.storeUrl('teacher'), 'https://elkandoussi1.github.io/rabiti/public.html?store=teacher');
  globalThis.location = { href: 'http://localhost:8080/index.html', search: '' };
  assert.equal(api.shortLinks(), false);
  const cfg = globalThis.window?.RABITI_CONFIG || globalThis.RABITI_CONFIG;
  cfg.shortLinks = true;
  assert.equal(api.storeUrl('teacher'), 'http://localhost:8080/teacher', 'RABITI_CONFIG.shortLinks forces short links');
  delete cfg.shortLinks;
  globalThis.location = keep;
}
assert.equal(
  api.checkoutUrl('teacher', 'RB-ABC', 'a'.repeat(64)),
  `https://example.com/rabiti/public.html?store=teacher&order=RB-ABC&t=${'a'.repeat(64)}`
);

/* ---------------- static configuration guard ---------------- */
assert.equal(api.configured, true);

/* ---------------- link page model ---------------- */
const fresh = api.defaultDraft();
assert.deepEqual(fresh.design.blocks, []);
assert.equal(fresh.design.lp.preset, 'majorelle');
assert.deepEqual(fresh.vault, {});
const keep = api.normalizeDraft({ design: { blocks: [] }, links: [{ t: 'x', u: 'https://x.com' }] });
assert.equal(keep.links.length, 1, 'no second migration once blocks exist');

const lp = LP.normalizeLp({ bg: 'red', btnRadius: 99, fontHead: 'nope', layout: 'hero', customCss: 'x'.repeat(9000), bgImage: 'javascript:alert(1)' });
assert.equal(lp.bg, LP.defaultLp().bg);
assert.equal(lp.btnRadius, 40);
assert.equal(lp.fontHead, LP.defaultLp().fontHead);
assert.equal(lp.layout, 'hero');
assert.equal(lp.customCss.length, 8000);
assert.equal(lp.bgImage, '');
const pre = LP.applyPreset(LP.defaultLp(), 'neon');
assert.equal(pre.preset, 'neon');
assert.equal(pre.btnStyle, 'neon');
assert.equal(pre.layout, LP.defaultLp().layout, 'presets keep the layout');
assert.equal(LP.PRESETS.length >= 16, true);
assert.equal(new Set(LP.PRESETS.map((p) => p.id)).size, LP.PRESETS.length);
for (const p of LP.PRESETS) for (const k of Object.keys(p.lp)) assert.equal(LP.PRESET_KEYS.includes(k), true, `${p.id}.${k}`);
for (const f of LP.FONTS) if (f.family) assert.match(LP.fontHref(f.id), /^https:\/\/fonts\.googleapis\.com\/css2\?family=[A-Za-z+0-9]+(:wght@[0-9;]+)?&display=swap$/);

const blk = LP.normalizeBlock({ type: 'bogus', t: 'x' });
assert.equal(blk.type, 'link');
const locked = LP.normalizeBlock({ type: 'link', u: 'https://secret.example', lock: { salt: 'a', iv: 'b', ct: 'c' } });
assert.equal(locked.u, '', 'a locked link never keeps its URL in public data');
assert.equal(LP.normalizeBlock({ type: 'gallery', imgs: ['javascript:1', { src: 'https://x.com/a.jpg' }] }).imgs.length, 1);
for (const type of Object.keys(LP.BLOCKS)) assert.equal(LP.newBlock(type).type, type);

assert.equal(LP.detectPlatform('https://www.instagram.com/elkandoussicom'), 'instagram');
assert.equal(LP.detectPlatform('https://youtu.be/abc'), 'youtube');
assert.equal(LP.detectPlatform('https://wa.me/212600000000'), 'whatsapp');
assert.equal(LP.detectPlatform('https://t.me/elkandoussicom'), 'telegram');
assert.equal(LP.detectPlatform('https://x.com/a'), 'x');
assert.equal(LP.detectPlatform('https://elkandoussi.blogspot.com'), 'blogger');
assert.equal(LP.detectPlatform('mailto:a@b.co'), 'email');
assert.equal(LP.detectPlatform('https://example.com'), '');
assert.equal(LP.detectPlatform('https://notinstagram.example.com'), '');
assert.equal(LP.platformHref('instagram', '@elkandoussicom'), 'https://instagram.com/elkandoussicom');
assert.equal(LP.platformHref('whatsapp', '+212 600-000000'), 'https://wa.me/212600000000');
assert.equal(LP.platformHref('email', 'a@b.co'), 'mailto:a@b.co');
assert.equal(LP.safeHref('javascript:alert(1)'), '');
assert.equal(LP.safeHref('example.com/x'), 'https://example.com/x');
assert.equal(LP.safeImg('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
assert.equal(LP.safeImg('data:text/html;base64,AAAA'), '');

assert.equal(LP.videoEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ').id, 'dQw4w9WgXcQ');
assert.equal(LP.videoEmbed('https://youtube.com/shorts/dQw4w9WgXcQ').ratio, '9/16');
assert.equal(LP.videoEmbed('https://vimeo.com/76979871').kind, 'vimeo');
assert.equal(LP.videoEmbed('https://example.com/v.mp4'), null);
assert.match(LP.musicEmbed('https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC').src, /open\.spotify\.com\/embed\/track\//);
assert.match(LP.musicEmbed('https://soundcloud.com/a/b').src, /^https:\/\/w\.soundcloud\.com\/player\//);

/* rendering escapes everything the owner types */
const evil = '"><img src=x onerror=alert(1)>';
const page = LP.renderLinkPage({
  profile: { name: evil, bio: evil },
  design: { lp: { notice: evil, footerText: evil }, blocks: [{ type: 'link', t: evil, u: 'javascript:alert(1)' }, { type: 'text', t: evil }, { type: 'link', t: 'ok', u: 'https://ok.example' }], socials: [{ p: 'instagram', u: evil }] }
}, { mode: 'public' }).html;
assert.equal(page.includes('<img src=x'), false);
assert.equal(page.includes('javascript:'), false);
assert.match(page, /href="https:\/\/ok\.example"/);
const scheduled = LP.renderLinkPage({ design: { blocks: [{ type: 'link', t: 'FUTURE_LINK', u: 'https://a.example', from: '2999-01-01T00:00' }, { type: 'link', t: 'OFF_LINK', u: 'https://b.example', on: 0 }] } }, { mode: 'public' }).html;
assert.equal(scheduled.includes('FUTURE_LINK'), false);
assert.equal(scheduled.includes('OFF_LINK'), false);
assert.equal(LP.renderLinkPage({ design: { blocks: [{ type: 'link', t: 'FUTURE_LINK', u: 'https://a.example', from: '2999-01-01T00:00' }] } }, { mode: 'preview' }).html.includes('FUTURE_LINK'), true);

/* locked links round-trip with the right code only */
const lock = await LP.lockUrl('https://drive.example/secret', 'salam-2026', 'hint');
assert.equal(JSON.stringify(lock).includes('drive.example'), false);
assert.equal(await LP.unlockUrl(lock, 'salam-2026'), 'https://drive.example/secret');
await assert.rejects(() => LP.unlockUrl(lock, 'wrong'));

/* QR matrix sizes and templates */
assert.equal(QR.qrMatrix('hi').length, 21);
assert.equal(QR.qrMatrix('https://elkandoussi1.github.io/rabiti/public.html?store=elkandoussi').length, 37);
assert.match(QR.qrSvg('x'), /^<svg/);
for (const t of T.TEMPLATES) { assert.equal(t.blocks().length > 2, true); assert.equal(LP.PRESETS.some((p) => p.id === t.preset), true); }
assert.equal(T.demoPayload().design.blocks.length > 5, true);

console.log('PASS units: draft normalization, link-page model, rendering safety, locks, QR, product modes, pricing, URLs and view helpers');
