/*
 * Static release checks: files that must exist, files that must be gone,
 * PWA/version consistency, local asset references and legacy references.
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const exists = (file) => fs.existsSync(path.join(root, file));

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const rel = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) walk(rel, out);
    else out.push(rel);
  }
  return out;
}

/* ---------------- required files ---------------- */
const required = [
  'index.html', 'public.html', 'preview.html', 'app.js', 'views.js', 'api.js', 'ui.js', 'public.js',
  'linkpage.js', 'linkpage.css', 'studio.js', 'studio.css', 'icons.js', 'qr.js', 'templates.js',
  'app.css', 'store.css', 'sw.js', 'app-update.js', 'manifest.webmanifest', 'release.json',
  'config.js', 'supabase.min.js', '_headers', 'scripts/build-site.mjs', 'functions/[slug].js', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png',
  'supabase/schema.sql', 'supabase/v2.sql', 'supabase/v3-receipts.sql', 'supabase/v4-links.sql',
  'supabase/functions/youcanpay-tokenize/index.ts',
  'supabase/functions/youcanpay-webhook/index.ts',
  'supabase/functions/rabiti-receipt/index.ts',
  'tests/schema.cjs', 'tests/units.mjs', 'tests/static.cjs', 'tests/functions.cjs',
  'README.md', 'SETUP-AR.md', 'AUTOMATIC-PAYMENTS.md', 'TESTING.md', 'CHANGELOG.md',
  'SECURITY-STATUS.md', 'ACTIVATION-STATUS.md', 'CONTRIBUTING.md', 'THIRD-PARTY.txt'
];
for (const file of required) assert.equal(exists(file), true, `missing ${file}`);

/* ---------------- removed files ---------------- */
const removed = [
  'cloud.js', 'commerce-editor.js', 'paid-editor.js', 'store-renderer.js', 'commerce.css',
  'GUMROAD-SETUP.md', 'README.txt', 'supabase/paid-delivery.sql', 'supabase/external-checkout.sql',
  'tests/database.cjs', 'tests/paid.cjs', 'tests/ui.cjs', 'tests/paid-ui.cjs',
  'tests/checkout.cjs', 'tests/commerce-ui.cjs', 'tests/_smoke-v2.cjs'
];
for (const file of removed) assert.equal(exists(file), false, `legacy file still present: ${file}`);

/* ---------------- no legacy references ---------------- */
const legacyPatterns = [
  /local=1/i,
  /gumroad/i,
  /cloud\.js/i,
  /commerce-editor/i,
  /paid-editor/i,
  /store-renderer/i,
  /commerce\.css/i,
  /paid-delivery\.sql/i,
  /external-checkout\.sql/i,
  /index\.html\?local/i
];
const scanFiles = walk('.')
  .filter((file) => !/\.(png|jpg|jpeg|webp|gif|ico|woff2?|ttf|otf|apk|zip)$/i.test(file))
  .filter((file) => file !== 'package-lock.json')
  .filter((file) => file !== 'tests/static.cjs');
for (const file of scanFiles) {
  const text = fs.readFileSync(path.join(root, file), 'utf8');
  for (const pattern of legacyPatterns) {
    assert.equal(pattern.test(text), false, `${file} still references ${pattern}`);
  }
}

/* ---------------- shell and storefront wiring ---------------- */
const index = read('index.html');
const publicHtml = read('public.html');
assert.match(index, /<script src="config\.js"><\/script>/);
assert.match(index, /<script src="supabase\.min\.js"><\/script>/);
assert.match(index, /<script type="module" src="app\.js"><\/script>/);
assert.match(index, /<script src="app-update\.js" defer><\/script>/);
assert.match(index, /<link rel="stylesheet" href="app\.css">/);
assert.match(publicHtml, /<script type="module" src="public\.js"><\/script>/);
assert.match(publicHtml, /<link rel="stylesheet" href="store\.css">/);
assert.match(publicHtml, /<link rel="stylesheet" href="linkpage\.css">/);
assert.match(index, /<link rel="stylesheet" href="studio\.css">/);
const previewHtml = read('preview.html');
assert.match(previewHtml, /<link rel="stylesheet" href="linkpage\.css">/);
assert.match(previewHtml, /e\.origin !== location\.origin/, 'preview only accepts same-origin messages');
assert.match(publicHtml, /<script src="config\.js"><\/script>/);
assert.match(publicHtml, /<script src="supabase\.min\.js"><\/script>/);
assert.equal(index.indexOf('config.js') < index.indexOf('supabase.min.js'), true);
assert.equal(index.indexOf('supabase.min.js') < index.indexOf('app.js'), true);
assert.equal(publicHtml.indexOf('config.js') < publicHtml.indexOf('public.js'), true);

const localRefs = (html) => [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
  .map((match) => match[1])
  .filter((ref) => !/^(?:https?:|data:|mailto:|tel:|#)/i.test(ref));
for (const [file, html] of [['index.html', index], ['public.html', publicHtml], ['preview.html', previewHtml]]) {
  for (const ref of localRefs(html)) {
    const clean = ref.split(/[?#]/)[0];
    assert.equal(exists(clean), true, `${file} references missing ${clean}`);
  }
}

/* ---------------- service worker and PWA ---------------- */
const sw = read('sw.js');
const cache = /const CACHE = "([^"]+)";/.exec(sw)?.[1] || '';
assert.match(cache, /^rabiti-v\d+-v2$/);
const assetsBlock = /const ASSETS = \[([\s\S]*?)\];/.exec(sw)?.[1] || '';
const assets = [...assetsBlock.matchAll(/"\.\/([^"]+)"/g)].map((match) => match[1]);
for (const file of assets) assert.equal(exists(file), true, `service worker caches missing ${file}`);
for (const file of [
  'index.html', 'public.html', 'app.css', 'store.css', 'ui.js', 'api.js', 'views.js',
  'app.js', 'public.js', 'app-update.js', 'config.js', 'supabase.min.js',
  'linkpage.js', 'linkpage.css', 'studio.js', 'studio.css', 'icons.js', 'qr.js', 'templates.js', 'preview.html',
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'
]) {
  assert.equal(assets.includes(file), true, `service worker does not cache ${file}`);
}
assert.equal(assets.some((file) => /cloud\.js|store-renderer|commerce|paid-editor/.test(file)), false);

const manifest = JSON.parse(read('manifest.webmanifest'));
assert.equal(manifest.start_url, './index.html');
assert.equal(manifest.scope, './');
assert.equal(manifest.display, 'standalone');
assert.equal(manifest.lang, 'ar');
assert.equal(manifest.dir, 'rtl');
for (const icon of manifest.icons) assert.equal(exists(icon.src), true, `manifest icon missing ${icon.src}`);

const release = JSON.parse(read('release.json'));
const update = read('app-update.js');
assert.equal(release.name, 'Rabiti 3.0');
assert.match(release.date, /^\d{4}-\d{2}-\d{2}$/);
assert.match(update, new RegExp(`const version = "${release.version.replace(/\./g, '\\.')}";`));
assert.match(update, /RABITI_APP\?\.persist/);
assert.match(update, /\.overlay/);
assert.match(update, /release\.json/);

/* ---------------- Cloudflare Pages build and short links ---------------- */
assert.equal(exists('netlify.toml'), false, 'the site moved to Cloudflare Pages');
assert.equal(JSON.parse(read('package.json')).scripts.build, 'node scripts/build-site.mjs');
{
  const { execFileSync } = require('node:child_process');
  const os = require('node:os');
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'rabiti-site-'));
  execFileSync(process.execPath, [path.join(root, 'scripts/build-site.mjs'), out], { stdio: 'pipe' });
  const built = (f) => fs.existsSync(path.join(out, f));
  // every file the service worker caches ships, and nothing private does
  const swAssets = [...read('sw.js').matchAll(/"\.\/([^"]+)"/g)].map((m) => m[1]);
  for (const f of swAssets) assert.equal(built(f), true, `build does not ship ${f}`);
  for (const f of ['tests', 'supabase', 'scripts', 'functions', 'package.json', 'README.md', 'node_modules']) assert.equal(built(f), false, `build must not ship ${f}`);
  assert.equal(built('_headers'), true);
  const routes = JSON.parse(fs.readFileSync(path.join(out, '_routes.json'), 'utf8'));
  assert.deepEqual(routes.include, ['/*']);
  assert.equal(routes.include.length + routes.exclude.length <= 100, true, '_routes.json rule limit');
  const skipsFunction = (f) => routes.exclude.includes('/' + f) || (f.includes('/') && routes.exclude.includes('/' + f.split('/')[0] + '/*'));
  for (const f of swAssets) assert.equal(skipsFunction(f), true, `${f} would run the Function`);
  for (const p of ['/', '/public', '/preview', '/index', '/assets/*']) assert.equal(routes.exclude.includes(p), true, `${p} must skip the Function`);
  fs.rmSync(out, { recursive: true, force: true });
}
assert.match(read('_headers'), /\/sw\.js\s+Cache-Control: no-cache/);
assert.match(read('_headers'), /\/release\.json\s+Cache-Control: no-cache/);
assert.match(read('public.js'), /PATH_SLUG/);
assert.match(read('sw.js'), /\/\^\[a-z0-9\]\[a-z0-9-\]\{2,39\}\$\/\.test\(rel\)/);
assert.match(read('sw.js'), /response\.redirected/);
assert.match(read('.gitignore'), /^_site\/$/m);

/* ---------------- public configuration and payment flow ---------------- */
const config = read('config.js');
assert.match(config, /window\.RABITI_CONFIG/);
assert.equal(/sb_secret_|SUPABASE_SERVICE_ROLE_KEY|pri_live_|pri_sandbox_/.test(config), false);
assert.match(config, /primaryOrigin: '(https:\/\/[a-z0-9.-]+)?'/);
assert.match(config, /\\\.github\\\.io\|\\\.netlify\\\.app/);

const storefront = read('public.js');
assert.match(storefront, /youcanpay-tokenize/);
assert.match(storefront, /elements\.confirm\(\)/);
assert.match(storefront, /result\?\.status === 'succeeded'/);
assert.match(storefront, /safeUrl/);
assert.match(storefront, /functions\/v1\/rabiti-receipt/);
assert.match(storefront, /claim-file/);
assert.equal(/gumroad|Gumroad/.test(storefront), false);

/* ---------------- SQL and Edge Function surface ---------------- */
const sql = read('supabase/v2.sql');
assert.match(sql, /create or replace function public\.rabiti_confirm_payment\(/);
assert.match(sql, /grant execute on function public\.rabiti_confirm_payment\([^)]*\) to service_role/);
assert.match(sql, /revoke all on function[\s\S]*public\.rabiti_confirm_payment/);
assert.match(sql, /rabiti_payment_secret_for_order/);
assert.match(sql, /PAID_SOURCE_REQUIRED/);
assert.match(sql, /PAYMENT_METHOD_REQUIRED/);
assert.match(sql, /INVALID_COUPON/);
assert.match(sql, /create table if not exists public\.rabiti_orders/);
assert.match(sql, /create table if not exists public\.rabiti_payment_secrets/);
assert.match(sql, /receipt_path text not null default ''/);
assert.match(sql, /p_receipt text default null/);
assert.match(sql, /'receipt_path', o\.receipt_path/);
assert.match(sql, /grant execute on function\s+rabiti_private\.rabiti_order_status\(text,text,text\),\s+rabiti_private\.rabiti_order_download\(text,text,text,text\)\s+to service_role/);
assert.equal(/create or replace function public\.rabiti_redeem/.test(sql), false);

const tokenize = read('supabase/functions/youcanpay-tokenize/index.ts');
const webhook = read('supabase/functions/youcanpay-webhook/index.ts');
assert.match(tokenize, /SUPABASE_SERVICE_ROLE_KEY/);
assert.match(tokenize, /rabiti_payment_secret_for_order/);
assert.match(tokenize, /order_no/);
assert.match(tokenize, /p_token/);
assert.match(tokenize, /public_key/);
assert.equal(/private_key\s*:/.test(tokenize.slice(tokenize.lastIndexOf('return json('))), false);
assert.match(webhook, /x-youcanpay-signature/);
assert.match(webhook, /HMAC/);
assert.match(webhook, /transaction\.paid/);
assert.match(webhook, /rabiti_confirm_payment/);
assert.match(webhook, /p_event_id/);

/* ---------------- v4: link page leads and stats (additive) ---------------- */
const v4 = read('supabase/v4-links.sql');
assert.match(v4, /^begin;$/m);
assert.match(v4, /^commit;$/m);
assert.match(v4, /create table if not exists public\.rabiti_leads/);
assert.match(v4, /alter table public\.rabiti_leads enable row level security/);
assert.match(v4, /grant select, delete on public\.rabiti_leads to authenticated/);
assert.equal(/grant[^;]*insert[^;]*rabiti_leads/i.test(v4), false, 'visitors insert only through rabiti_lead()');
assert.match(v4, /TOO_MANY_LEADS/);
assert.match(v4, /create or replace function rabiti_private\.rabiti_link_stats/);
assert.match(v4, /grant execute on function\s+rabiti_private\.rabiti_link_stats\(integer\),\s+public\.rabiti_link_stats\(integer\)\s+to authenticated;/);
assert.equal(/rabiti_public_payload|rabiti_publish\(/.test(v4), false, 'v4 must not replace publishing');
const lpSrc = read('linkpage.js');
assert.match(lpSrc, /style\.textContent = /, 'custom CSS is set as text, never markup');
assert.equal(/innerHTML\s*=\s*[^;]*customCss/.test(lpSrc), false);

/* ---------------- receipt upload function ---------------- */
const receipt = read('supabase/functions/rabiti-receipt/index.ts');
assert.match(receipt, /Deno\.serve/);
assert.match(receipt, /req\.method === "OPTIONS"/);
assert.match(receipt, /req\.method !== "POST"/);
assert.match(receipt, /req\.formData\(\)/);
assert.match(receipt, /\^\[a-f0-9\]\{64\}\$/);
assert.match(receipt, /5 \* 1024 \* 1024/);
assert.match(receipt, /rabiti_order_status/);
assert.match(receipt, /order\.status !== "pending"/);
assert.match(receipt, /storage\/v1\/object\/rabiti-receipts/);
assert.match(receipt, /x-upsert/);
assert.match(receipt, /p_receipt: path/);
assert.match(receipt, /method: "DELETE"/);
assert.match(receipt, /authHeaders\(serviceKey\)/);
assert.equal(receipt.includes('Authorization: `Bearer ${serviceKey}`'), false);
assert.equal(/console\.(?:log|info|debug)/.test(receipt), false);

/* ---------------- package scripts ---------------- */
const pkg = JSON.parse(read('package.json'));
assert.equal(pkg.type, 'module');
for (const test of ['tests/schema.cjs', 'tests/units.mjs', 'tests/static.cjs', 'tests/functions.cjs']) {
  assert.match(pkg.scripts.test, new RegExp(test.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
}

console.log('PASS static: files, PWA version, assets, legacy removal, SQL surface and package scripts');
