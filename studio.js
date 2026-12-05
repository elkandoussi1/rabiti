/* Rabiti studio: the link-page editor, appearance controls, live preview,
 * audience (subscribers and messages) and link analytics for the dashboard. */
import {
  $, $$, esc, attr, icon, toast, modal, confirmDialog, copyText, downloadText, downloadCsv,
  compressImage, uid, timeAgo, fmtDateTime, emptyState, closeOverlay
} from './ui.js';
import * as api from './api.js';
import * as LP from './linkpage.js';
import { TEMPLATES } from './templates.js';
import { qrSvg, qrPng } from './qr.js';

let ctx = null;
const DOC = typeof document !== 'undefined' ? document : { addEventListener() {} };
const WIN = typeof window !== 'undefined' && window.addEventListener ? window : { addEventListener() {} };
const S = {
  open: new Set(), panel: {}, history: [], future: [], base: null, snapTimer: 0, syncTimer: 0,
  stats: null, statsErr: null, statsDays: 30, statsAt: 0, leadsTab: 'subscribe', picked: '', qrColor: '#141824'
};
const draft = () => ctx.draft;
const lp = () => draft().design.lp;
const blocks = () => draft().design.blocks;
const socials = () => draft().design.socials;
const g = (name, cls = '') => LP.glyphSvg(name, cls);
const b = (key, cls = '') => LP.brandSvg(key, cls);
const PREVIEW_VIEWS = ['editor', 'appearance'];

export function initStudio(appCtx) { ctx = appCtx; }
export function resetStudio() { S.history = []; S.future = []; S.base = null; S.stats = null; S.statsErr = null; S.open.clear(); S.panel = {}; commitSnap(); }

/* ============================== preview ============================== */
export function previewAside() {
  return `<aside class="st-preview" id="st-preview" aria-label="معاينة مباشرة">
    <div class="st-preview-top"><span class="st-live"><i></i>معاينة مباشرة</span><span class="spacer"></span>
      <button class="btn icon sm ghost st-preview-close" data-act="st-preview-close" aria-label="إغلاق المعاينة">${icon('x', 'sm')}</button></div>
    <div class="st-phone"><iframe id="lp-preview" src="preview.html" title="معاينة الصفحة"></iframe></div>
    <div class="st-preview-foot"><a class="btn sm" data-act="open-store" target="_blank" rel="noopener" id="st-open-page">${icon('external', 'sm')} فتح الصفحة</a><button class="btn sm" data-act="st-qr">${icon('qr', 'sm')} QR</button></div>
  </aside>
  <button class="st-preview-fab" data-act="st-preview-open">${icon('eye', 'sm')} معاينة</button>`;
}
export function syncChromeForView(view) {
  document.body.classList.toggle('has-preview', PREVIEW_VIEWS.includes(view));
  const a = $('#st-open-page'); if (a) a.href = ctx.storeUrl();
  if (PREVIEW_VIEWS.includes(view)) syncPreview(true);
}
function previewPayload() {
  const d = draft();
  return {
    lang: d.lang, profile: d.profile, design: d.design, shop: { currency: d.shop.currency },
    products: d.products.filter((p) => p.on).map((p) => ({ id: p.id, t: p.t, pr: p.pr, cur: p.cur, mode: p.mode, on: 1, imgs: (p.imgs || []).slice(0, 1) })),
    __url: ctx.storeUrl()
  };
}
export function syncPreview(now = false) {
  clearTimeout(S.syncTimer);
  const run = () => {
    const f = document.getElementById('lp-preview');
    if (!f?.contentWindow || !draft()) return;
    try { f.contentWindow.postMessage({ type: 'rabiti:render', draft: previewPayload() }, location.origin); } catch { /* not ready */ }
  };
  if (now) run(); else S.syncTimer = setTimeout(run, 110);
}
function focusPreview(id) {
  S.picked = id;
  const f = document.getElementById('lp-preview');
  f?.contentWindow?.postMessage({ type: 'rabiti:focus', id }, location.origin);
}
WIN.addEventListener('message', (e) => {
  if (e.origin !== location.origin || !ctx?.draft) return;
  const d = e.data || {};
  if (d.type === 'rabiti:ready') syncPreview(true);
  if (d.type === 'rabiti:pick') {
    if (d.id === 'profile') { if (ctx.state.view !== 'editor') ctx.go('editor'); setTimeout(() => $('#st-profile')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60); return; }
    if (ctx.state.view !== 'editor') { S.open.add(d.id); ctx.go('editor'); setTimeout(() => revealBlock(d.id), 120); return; }
    S.open.add(d.id); refreshList(); revealBlock(d.id);
  }
});
function revealBlock(id) {
  const el = document.querySelector(`.st-card[data-id="${CSS.escape(id)}"]`);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1200);
  focusPreview(id);
}

/* ============================== history ============================== */
const snapshot = () => { const d = draft(); return d ? JSON.stringify({ profile: d.profile, design: d.design, vault: d.vault }) : null; };
function commitSnap() {
  const cur = snapshot(); if (cur === null) return;
  if (S.base === null) { S.base = cur; return; }
  if (cur !== S.base) { S.history.push(S.base); if (S.history.length > 80) S.history.shift(); S.future = []; S.base = cur; }
  paintUndo();
}
export function onDraftChange() {
  syncPreview();
  clearTimeout(S.snapTimer);
  S.snapTimer = setTimeout(commitSnap, 420);
  paintUndo();
}
function restore(json) {
  const v = JSON.parse(json); const d = draft();
  d.profile = v.profile; d.design = v.design; d.vault = v.vault;
  S.base = json; ctx.touch(); ctx.refreshView(); paintUndo();
}
function undo() { clearTimeout(S.snapTimer); commitSnap(); if (!S.history.length) return; S.future.push(S.base); restore(S.history.pop()); toast('تم التراجع'); }
function redo() { if (!S.future.length) return; S.history.push(S.base); restore(S.future.pop()); toast('تمت الإعادة'); }
function paintUndo() {
  const u = $('[data-act="st-undo"]'), r = $('[data-act="st-redo"]');
  if (u) u.disabled = !S.history.length && snapshot() === S.base;
  if (r) r.disabled = !S.future.length;
}
DOC.addEventListener('keydown', (e) => {
  if (!ctx?.draft || !PREVIEW_VIEWS.includes(ctx.state.view)) return;
  const tag = (e.target.tagName || '').toLowerCase();
  if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return;
  if (tag === 'textarea' || (tag === 'input' && !['checkbox', 'range', 'color', 'radio'].includes(e.target.type))) return;
  e.preventDefault(); e.shiftKey ? redo() : undo();
});

/* ============================== small builders ============================== */
const field = (label, inner, hint = '') => `<div class="field"><label>${label}${hint ? ` <span class="hint">${hint}</span>` : ''}</label>${inner}</div>`;
const seg = (attrs, opts, cur) => `<div class="seg st-seg">${opts.map(([v, t]) => `<button type="button" ${attrs} data-v="${attr(v)}" class="${String(cur) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
const sw = (attrs, on, label, hint = '') => `<label class="st-switch-row"><span><b>${label}</b>${hint ? `<small>${hint}</small>` : ''}</span><span class="switch"><input type="checkbox" ${attrs} ${on ? 'checked' : ''}><i></i></span></label>`;
const range = (attrs, v, min, max, step = 1, unit = '') => `<div class="st-range"><input type="range" ${attrs} min="${min}" max="${max}" step="${step}" value="${attr(v)}"><output>${esc(v)}${unit}</output></div>`;
const color = (key, label) => `<label class="st-color"><span class="st-swatch" style="background:${attr(lp()[key])}"><input type="color" data-lp="${key}" value="${attr(lp()[key])}"></span><span><b>${label}</b><input class="st-hex" data-lp="${key}" data-hex value="${attr(lp()[key])}" dir="ltr" maxlength="7" spellcheck="false"></span></label>`;
const card = (title, sub, body, { id = '', open = true, tools = '' } = {}) => `<section class="card st-sec ${open ? '' : 'collapsed'}" ${id ? `id="${id}"` : ''}><div class="card-head st-sec-head" data-act="st-collapse"><div><h3>${title}</h3>${sub ? `<p>${sub}</p>` : ''}</div>${tools}<span class="st-chev">${icon('chevron', 'sm')}</span></div><div class="card-body">${body}</div></section>`;

function blockIcon(bl) {
  if (bl.type === 'link') {
    if (bl.lock) return g('lock');
    if (bl.thumb === 'glyph' && bl.thumbV) return g(bl.thumbV);
    if (bl.thumb === 'brand' && bl.thumbV) return b(bl.thumbV);
    if (bl.thumb === 'emoji' && bl.thumbV) return `<span class="st-emoji">${esc([...bl.thumbV].slice(0, 2).join(''))}</span>`;
    if (bl.thumb === 'image' && bl.thumbV) return `<img src="${attr(bl.thumbV)}" alt="">`;
    const p = LP.detectPlatform(bl.u || draft().vault[bl.id]?.u);
    if (LP.BRAND_KEYS.includes(p)) return `<span style="color:${LP.brandColor(p)}">${b(p)}</span>`;
    return g('link');
  }
  return g(LP.BLOCKS[bl.type]?.g || 'square');
}
function summary(bl) {
  switch (bl.type) {
    case 'header': case 'text': case 'quote': return esc((bl.t || 'فارغ').slice(0, 70));
    case 'image': return bl.src ? (bl.caption ? esc(bl.caption) : 'صورة') : 'أضف صورة';
    case 'gallery': return `${bl.imgs.length} صور`;
    case 'video': { const v = LP.videoEmbed(bl.u); return v ? `${v.kind} · ${esc(bl.t || 'فيديو')}` : 'ألصق رابط الفيديو'; }
    case 'music': { const m = LP.musicEmbed(bl.u); return m ? esc(bl.t || m.kind) : 'ألصق رابط المقطع'; }
    case 'products': return bl.ids.length ? `${bl.ids.length} منتجات مختارة` : `أول ${bl.limit} منتجات`;
    case 'subscribe': case 'contact': return esc(bl.t || LP.BLOCKS[bl.type].n);
    case 'countdown': return bl.to ? esc(fmtDateTime(bl.to)) : 'حدّد التاريخ';
    case 'faq': return `${bl.items.length} أسئلة`;
    case 'map': return esc(bl.q || 'اكتب العنوان');
    case 'vcard': return esc(bl.t);
    case 'socials': return `${socials().filter((s) => s.on).length} منصات`;
    case 'divider': return { line: 'خط', dots: 'نقاط', space: 'مسافة', zellige: 'نجمة زليج', wave: 'موجة' }[bl.style];
    default: return '';
  }
}
const statFor = (id) => (S.stats?.links || []).find((x) => x.id === id);

/* ============================== editor view ============================== */
export async function editor() {
  const d = draft();
  loadStats();
  return `<div class="st st-editor">
  <div class="page-head st-head"><div><h2>صفحتي</h2><p>أضف روابطك ورتّبها بالسحب. كل تعديل يظهر في المعاينة فورًا ويُحفظ تلقائيًا.</p></div>
    <div class="actions"><button class="btn icon" data-act="st-undo" title="تراجع (Ctrl+Z)" aria-label="تراجع">${icon('undo', 'sm')}</button><button class="btn icon" data-act="st-redo" title="إعادة (Ctrl+Shift+Z)" aria-label="إعادة" style="transform:scaleX(-1)">${icon('undo', 'sm')}</button><button class="btn" data-act="st-templates">${icon('layout', 'sm')} قوالب جاهزة</button><button class="btn primary" data-act="publish">${icon('rocket', 'sm')} نشر</button></div></div>

  ${profileCard(d)}
  ${socialsCard()}

  <div class="st-add-row">
    <form class="st-quick" id="st-quick" autocomplete="off"><span class="st-quick-ic">${g('link')}</span><input id="st-quick-url" dir="auto" placeholder="ألصق رابطًا وسنتعرف على المنصة… instagram.com/…" aria-label="رابط سريع"><button class="btn primary" type="submit">${icon('plus', 'sm')} أضف رابطًا</button></form>
    <button class="btn st-add-block" data-act="st-library">${icon('layers', 'sm')} عنصر آخر</button>
  </div>
  <div class="st-list" id="st-list" data-sort="blocks">${blocksHTML()}</div>
  <div class="st-hint">${icon('info', 'sm')}<span>اسحب المقبض لإعادة الترتيب، أو اضغط على أي عنصر في المعاينة لتعديله. الأسهم ↑↓ على المقبض تعمل من لوحة المفاتيح.</span></div>
</div>`;
}

function profileCard(d) {
  const lpx = lp();
  return card('الملف الشخصي', 'الصورة والاسم والنبذة', `
    <div class="st-profile">
      <div class="st-avatar-edit"><span class="st-av">${d.profile.avatar ? `<img src="${attr(d.profile.avatar)}" alt="">` : esc((d.profile.name || 'R').trim().slice(0, 1))}</span>
        <div class="st-av-tools"><label class="btn sm">${icon('upload', 'sm')} صورة<input type="file" accept="image/*" data-upload="avatar" hidden></label>${d.profile.avatar ? `<button class="btn sm icon danger" data-act="st-avatar-remove" aria-label="حذف الصورة">${icon('trash', 'sm')}</button>` : ''}</div></div>
      <div class="st-profile-fields">
        <div class="grid c2" style="gap:12px">${field('الاسم', `<input class="input" data-field="profile.name" value="${attr(d.profile.name)}" maxlength="60" placeholder="اسمك أو اسم علامتك">`)}${field('المدينة', `<input class="input" data-field="profile.location" value="${attr(d.profile.location)}" maxlength="60" placeholder="اختياري">`)}</div>
        ${field('النبذة', `<textarea class="textarea" data-field="profile.bio" rows="2" maxlength="300" placeholder="سطران عنك وعمّا تقدمه">${esc(d.profile.bio)}</textarea>`, '**كلمة** بين نجمتين تصبح عريضة')}
        ${sw('data-lp-check="verified"', lpx.verified, 'شارة التوثيق', 'علامة ✓ بجانب الاسم')}
      </div>
    </div>`, { id: 'st-profile' });
}

function socialsCard() {
  const list = socials();
  return card('أيقونات التواصل', `${list.length} منصات · تظهر ${lp().socialPos === 'bottom' ? 'أسفل الصفحة' : lp().socialPos === 'none' ? 'داخل عنصر «أيقونات التواصل» فقط' : 'تحت النبذة'}`, `
    <div class="st-socials" data-sort="socials">${list.map((s) => socialRow(s)).join('') || '<p class="muted small" style="margin:0 0 10px">أضف حساباتك: واتساب، إنستغرام، يوتيوب…</p>'}</div>
    <div class="row wrap" style="gap:8px;margin-top:10px"><button class="btn sm" data-act="st-social-add">${icon('plus', 'sm')} إضافة منصة</button><span class="spacer"></span>
      ${seg('data-lp-set="socialPos"', [['top', 'أعلى'], ['bottom', 'أسفل'], ['none', 'مخفي']], lp().socialPos)}
      ${seg('data-lp-set="socialStyle"', LP.SOCIAL_STYLES, lp().socialStyle)}</div>`, { id: 'st-socials-card', open: true });
}
function socialRow(s) {
  const brand = LP.BRAND_KEYS.includes(s.p);
  const ph = brand ? (['whatsapp', 'phone', 'sms'].includes(s.p) ? '+212600000000' : '@اسم_المستخدم أو رابط') : (LP.CONTACTS[s.p]?.ph || 'https://');
  return `<div class="st-soc ${s.on ? '' : 'off'}" data-sort-item data-id="${attr(s.id)}">
    <button type="button" class="st-grip" data-sort-handle aria-label="إعادة الترتيب">${icon('grip', 'sm')}</button>
    <span class="st-soc-ic" style="${brand ? `color:${LP.brandColor(s.p)}` : ''}" title="${attr(LP.brandName(s.p) || LP.CONTACTS[s.p]?.n || '')}">${brand ? b(s.p) : g(LP.CONTACTS[s.p]?.g || 'globe')}</span>
    <input class="input" data-soc="${attr(s.id)}" value="${attr(s.u)}" placeholder="${attr(ph)}" dir="ltr" aria-label="${attr(LP.brandName(s.p) || s.p)}">
    <label class="switch"><input type="checkbox" data-soc-toggle="${attr(s.id)}" ${s.on ? 'checked' : ''}><i></i></label>
    <button type="button" class="btn icon sm ghost" data-act="st-social-del" data-id="${attr(s.id)}" aria-label="حذف">${icon('trash', 'sm')}</button></div>`;
}

function blocksHTML() {
  const list = blocks();
  if (!list.length) {
    return `<div class="st-empty"><div class="st-empty-art">${g('sparkles')}</div><h3>صفحتك جاهزة لأول رابط</h3><p>ألصق رابطًا في الحقل أعلاه، أو ابدأ من قالب جاهز ثم عدّله.</p><div class="row wrap" style="justify-content:center;gap:8px"><button class="btn primary" data-act="st-templates">${icon('layout', 'sm')} اختر قالبًا</button><button class="btn" data-act="st-library">${icon('layers', 'sm')} تصفح العناصر</button></div></div>`;
  }
  return list.map((bl, i) => blockCard(bl, i, list.length)).join('');
}
function refreshList() { const el = $('#st-list'); if (el) { el.innerHTML = blocksHTML(); bindSortable(el); } paintUndo(); }

function blockCard(bl, i, n) {
  const open = S.open.has(bl.id);
  const panel = S.panel[bl.id] || '';
  const st = statFor(bl.id);
  const now = Date.now();
  const sched = (bl.from && Date.parse(bl.from) > now) || (bl.to && Date.parse(bl.to) < now);
  const isLink = bl.type === 'link';
  const vaultU = bl.lock ? draft().vault[bl.id]?.u || '' : '';
  const main = isLink
    ? `<div class="st-fields"><input class="st-inline st-title" data-bk="${attr(bl.id)}" data-k="t" value="${attr(bl.t)}" placeholder="عنوان الزر" maxlength="120" aria-label="العنوان"><input class="st-inline st-url" data-bk="${attr(bl.id)}" data-k="${bl.lock ? 'vaultU' : 'u'}" value="${attr(bl.lock ? vaultU : bl.u)}" placeholder="https://… أو واتساب أو بريد" dir="ltr" aria-label="الرابط"></div>`
    : `<button type="button" class="st-fields st-fields-btn" data-act="st-open" data-id="${attr(bl.id)}"><b>${LP.BLOCKS[bl.type].n}</b><span>${summary(bl)}</span></button>`;
  const feat = isLink ? [
    ['thumb', 'image', 'الأيقونة', bl.thumb !== 'auto'], ['look', 'layout-grid', 'الشكل', bl.style !== 'button' || !!bl.badge || !!bl.sub], ['anim', 'sparkles', 'تمييز', bl.anim !== 'none'],
    ['schedule', 'calendar-days', 'جدولة', !!(bl.from || bl.to)], ['lock', 'lock', 'قفل', !!bl.lock], ['sensitive', 'triangle-alert', 'حساس', !!bl.sensitive]
  ].map(([k, ic, t, on]) => `<button type="button" class="st-feat ${on ? 'on' : ''} ${panel === k ? 'active' : ''}" data-act="st-panel" data-id="${attr(bl.id)}" data-panel="${k}" title="${t}" aria-pressed="${panel === k}">${g(ic)}<span>${t}</span></button>`).join('') : `<button type="button" class="st-feat ${open ? 'active' : ''}" data-act="st-open" data-id="${attr(bl.id)}">${icon('edit', 'sm')}<span>تعديل</span></button><button type="button" class="st-feat ${bl.from || bl.to ? 'on' : ''} ${panel === 'schedule' ? 'active' : ''}" data-act="st-panel" data-id="${attr(bl.id)}" data-panel="schedule">${g('calendar-days')}<span>جدولة</span></button>`;
  const body = isLink ? (panel ? linkPanel(bl, panel) : '') : (open ? blockForm(bl) + (panel === 'schedule' ? schedulePanel(bl) : '') : (panel === 'schedule' ? schedulePanel(bl) : ''));
  return `<div class="st-card ${bl.on ? '' : 'off'} ${body ? 'expanded' : ''}" data-sort-item data-id="${attr(bl.id)}">
    <div class="st-card-main">
      <button type="button" class="st-grip" data-sort-handle aria-label="إعادة الترتيب: ${i + 1} من ${n}">${icon('grip', 'sm')}</button>
      <span class="st-ico">${blockIcon(bl)}</span>
      ${main}
      <label class="switch" title="${bl.on ? 'ظاهر' : 'مخفي'}"><input type="checkbox" data-bk-toggle="${attr(bl.id)}" ${bl.on ? 'checked' : ''} aria-label="إظهار"><i></i></label>
    </div>
    <div class="st-card-tools">${feat}<span class="spacer"></span>
      ${sched ? '<span class="chip amber">مجدول</span>' : ''}${bl.lock ? '<span class="chip violet">مقفل</span>' : ''}
      ${isLink && st ? `<span class="chip blue" title="آخر ${S.statsDays} يومًا">${st.clicks} نقرة</span>` : ''}
      <button type="button" class="btn icon sm ghost" data-act="st-dup" data-id="${attr(bl.id)}" title="نسخ" aria-label="نسخ">${icon('copy', 'sm')}</button>
      <button type="button" class="btn icon sm ghost danger-ghost" data-act="st-del" data-id="${attr(bl.id)}" title="حذف" aria-label="حذف">${icon('trash', 'sm')}</button>
    </div>
    ${body ? `<div class="st-card-body">${body}</div>` : ''}
  </div>`;
}

const bk = (bl, k) => `data-bk="${attr(bl.id)}" data-k="${k}"`;
const inp = (bl, k, label, { ph = '', dir = '', max = 200, hint = '', type = 'text' } = {}) => field(label, `<input class="input" type="${type}" ${bk(bl, k)} value="${attr(bl[k])}" placeholder="${attr(ph)}" maxlength="${max}" ${dir ? `dir="${dir}"` : ''}>`, hint);
const area = (bl, k, label, { ph = '', rows = 3, max = 2000, hint = '' } = {}) => field(label, `<textarea class="textarea" ${bk(bl, k)} rows="${rows}" maxlength="${max}" placeholder="${attr(ph)}">${esc(bl[k])}</textarea>`, hint);
const bseg = (bl, k, opts) => seg(`data-bk-set="${attr(bl.id)}" data-k="${k}"`, opts, bl[k]);
const bsw = (bl, k, label, hint = '') => sw(`data-bk-check="${attr(bl.id)}" data-k="${k}"`, bl[k], label, hint);
const imgField = (bl, k, label) => field(label, `<div class="st-img-field">${bl[k] ? `<img src="${attr(bl[k])}" alt="">` : `<span class="st-img-ph">${g('image')}</span>`}<div class="st-img-tools"><label class="btn sm">${icon('upload', 'sm')} رفع<input type="file" accept="image/*" hidden data-upload="block" data-id="${attr(bl.id)}" data-k="${k}"></label><input class="input" ${bk(bl, k)} value="${attr(String(bl[k]).startsWith('data:') ? '' : bl[k])}" placeholder="أو ألصق رابط صورة https://" dir="ltr">${bl[k] ? `<button type="button" class="btn sm icon ghost" data-act="st-img-clear" data-id="${attr(bl.id)}" data-k="${k}" aria-label="إزالة">${icon('x', 'sm')}</button>` : ''}</div></div>`);

function linkPanel(bl, panel) {
  switch (panel) {
    case 'thumb': return `<div class="st-panel-title">الأيقونة بجانب العنوان</div>
      ${bseg(bl, 'thumb', [['auto', 'تلقائي'], ['glyph', 'أيقونة'], ['brand', 'شعار منصة'], ['emoji', 'إيموجي'], ['image', 'صورة'], ['none', 'بدون']])}
      ${bl.thumb === 'glyph' ? `<div class="st-icon-grid">${LP.GLYPH_KEYS.slice(0, 120).map((k) => `<button type="button" class="${bl.thumbV === k ? 'on' : ''}" data-bk-set="${attr(bl.id)}" data-k="thumbV" data-v="${k}" title="${k}">${g(k)}</button>`).join('')}</div>` : ''}
      ${bl.thumb === 'brand' ? `<div class="st-icon-grid brands">${LP.BRAND_KEYS.map((k) => `<button type="button" class="${bl.thumbV === k ? 'on' : ''}" data-bk-set="${attr(bl.id)}" data-k="thumbV" data-v="${k}" title="${attr(LP.brandName(k))}" style="--c:${LP.brandColor(k)}">${b(k)}</button>`).join('')}</div>` : ''}
      ${bl.thumb === 'emoji' ? `<div class="st-emoji-row">${['🔥', '⭐', '🎁', '📚', '🎓', '🕌', '📖', '🎧', '🎬', '🛍️', '💬', '📍', '✅', '🚀', '💡', '❤️', '📩', '🎉'].map((e) => `<button type="button" data-bk-set="${attr(bl.id)}" data-k="thumbV" data-v="${e}" class="${bl.thumbV === e ? 'on' : ''}">${e}</button>`).join('')}<input class="input" ${bk(bl, 'thumbV')} value="${attr(bl.thumbV.length < 8 ? bl.thumbV : '')}" maxlength="4" placeholder="أو اكتب" style="width:90px"></div>` : ''}
      ${bl.thumb === 'image' ? imgField(bl, 'thumbV', 'صورة صغيرة') : ''}
      ${bl.thumb === 'auto' ? '<p class="hint" style="margin:8px 0 0">نختار شعار المنصة تلقائيًا من الرابط (يوتيوب، واتساب، إنستغرام…).</p>' : ''}`;
    case 'look': return `<div class="st-panel-title">شكل الرابط</div>
      ${bseg(bl, 'style', [['button', 'زر كامل'], ['tile', 'مربع نصف عرض'], ['card', 'بطاقة بصورة']])}
      <div class="grid c2" style="gap:12px;margin-top:12px">${inp(bl, 'sub', 'سطر توضيحي', { ph: 'مثال: مجاني للتلاميذ', max: 140 })}${inp(bl, 'badge', 'شارة', { ph: 'جديد، خصم، متاح…', max: 24 })}</div>
      ${bl.style === 'card' ? imgField(bl, 'img', 'صورة البطاقة') : ''}`;
    case 'anim': return `<div class="st-panel-title">لفت الانتباه</div><p class="hint" style="margin:0 0 10px">استخدمه لرابط واحد أو اثنين فقط، حتى يبقى مميزًا.</p>
      <div class="st-anim-grid">${LP.ANIMS.map(([v, t]) => `<button type="button" class="st-anim-tile ${bl.anim === v ? 'on' : ''}" data-bk-set="${attr(bl.id)}" data-k="anim" data-v="${v}"><span class="st-anim-demo anim-${v}"></span>${t}</button>`).join('')}</div>`;
    case 'schedule': return schedulePanel(bl);
    case 'lock': return `<div class="st-panel-title">قفل برمز</div>
      ${bl.lock ? `<div class="callout ok">${icon('lock')}<div><b>الرابط مقفل</b><span>يُنشر الرابط مشفّرًا. لا يفتحه إلا من يعرف الرمز. ${bl.lock.hint ? `التلميح: ${esc(bl.lock.hint)}` : ''}</span></div></div><div class="row wrap" style="gap:8px;margin-top:10px"><button type="button" class="btn sm" data-act="st-lock-change" data-id="${attr(bl.id)}">${icon('key', 'sm')} تغيير الرمز</button><button type="button" class="btn sm danger" data-act="st-unlock" data-id="${attr(bl.id)}">${icon('lock', 'sm')} إزالة القفل</button></div>`
      : `<p class="hint" style="margin:0 0 10px">يُشفَّر الرابط في متصفحك قبل النشر (AES-256)، فلا يظهر في الصفحة العامة. اختر رمزًا طويلًا يصعب تخمينه.</p><div class="grid c2" style="gap:12px">${field('الرمز', `<input class="input" type="password" id="lock-code-${attr(bl.id)}" minlength="4" maxlength="64" autocomplete="new-password" dir="ltr">`)}${field('تلميح للزائر', `<input class="input" id="lock-hint-${attr(bl.id)}" maxlength="80" placeholder="اختياري: الرمز في المجموعة">`)}</div><button type="button" class="btn sm primary" data-act="st-lock" data-id="${attr(bl.id)}">${icon('lock', 'sm')} قفل الرابط</button>`}`;
    case 'sensitive': return `<div class="st-panel-title">محتوى حساس</div>${bsw(bl, 'sensitive', 'إظهار تنبيه قبل الفتح', 'يسأل الزائر قبل الانتقال إلى الرابط')}`;
    default: return '';
  }
}
function schedulePanel(bl) {
  return `<div class="st-panel-title">جدولة الظهور</div><p class="hint" style="margin:0 0 10px">يظهر العنصر في الصفحة العامة بين هذين الوقتين فقط (بتوقيت جهاز الزائر).</p>
    <div class="grid c2" style="gap:12px">${field('من', `<input class="input" type="datetime-local" ${bk(bl, 'from')} value="${attr(bl.from)}">`)}${field('إلى', `<input class="input" type="datetime-local" ${bk(bl, 'to')} value="${attr(bl.to)}">`)}</div>${bl.from || bl.to ? `<button type="button" class="btn sm ghost" data-act="st-sched-clear" data-id="${attr(bl.id)}">${icon('x', 'sm')} إلغاء الجدولة</button>` : ''}`;
}
function blockForm(bl) {
  const ratioOpts = [['auto', 'أصلي'], ['1/1', 'مربع'], ['16/9', 'عريض'], ['4/5', 'طولي'], ['3/1', 'بانر']];
  switch (bl.type) {
    case 'header': return inp(bl, 't', 'نص العنوان', { max: 120 }) + bseg(bl, 'align', [['center', 'وسط'], ['start', 'بداية السطر']]);
    case 'text': return area(bl, 't', 'النص', { rows: 4, hint: '**عريض** · الروابط https تعمل تلقائيًا' }) + `<div class="row wrap" style="gap:10px">${bseg(bl, 'align', [['center', 'وسط'], ['start', 'بداية']])}</div>` + bsw(bl, 'box', 'داخل إطار', 'خلفية خفيفة حول النص');
    case 'image': return imgField(bl, 'src', 'الصورة') + `<div class="grid c2" style="gap:12px">${inp(bl, 'u', 'رابط عند الضغط', { ph: 'اختياري', dir: 'ltr', max: 2000 })}${inp(bl, 'caption', 'تعليق', { max: 200 })}</div>${inp(bl, 'alt', 'وصف الصورة لقارئات الشاشة', { max: 140 })}${field('الأبعاد', bseg(bl, 'ratio', ratioOpts))}`;
    case 'gallery': return `<div class="st-gallery">${bl.imgs.map((im, k) => `<div class="st-gal-item"><img src="${attr(im.src)}" alt=""><input class="input" data-gal="${attr(bl.id)}" data-i="${k}" value="${attr(im.u)}" placeholder="رابط (اختياري)" dir="ltr"><div class="st-gal-tools"><button type="button" class="btn icon sm ghost" data-act="st-gal-move" data-id="${attr(bl.id)}" data-i="${k}" data-dir="-1" aria-label="قبل">${icon('chevron-right', 'sm')}</button><button type="button" class="btn icon sm ghost" data-act="st-gal-move" data-id="${attr(bl.id)}" data-i="${k}" data-dir="1" aria-label="بعد">${icon('chevron-left', 'sm')}</button><button type="button" class="btn icon sm ghost" data-act="st-gal-del" data-id="${attr(bl.id)}" data-i="${k}" aria-label="حذف">${icon('trash', 'sm')}</button></div></div>`).join('')}<label class="st-gal-add">${icon('plus')}<span>أضف صورًا</span><input type="file" accept="image/*" multiple hidden data-upload="gallery" data-id="${attr(bl.id)}"></label></div>${field('الأبعاد', bseg(bl, 'ratio', [['1/1', 'مربع'], ['4/5', 'طولي'], ['16/9', 'عريض']]))}`;
    case 'video': { const v = LP.videoEmbed(bl.u); return inp(bl, 'u', 'رابط الفيديو', { ph: 'https://youtu.be/…', dir: 'ltr', max: 500, hint: 'يوتيوب وShorts، فيميو، تيك توك، إنستغرام' }) + (bl.u && !v ? '<p class="form-error" style="margin-top:-6px">لم نتعرف على الرابط. انسخه من زر «مشاركة» في المنصة.</p>' : '') + inp(bl, 't', 'عنوان فوق الفيديو', { max: 120, hint: 'اختياري' }); }
    case 'music': { const m = LP.musicEmbed(bl.u); return inp(bl, 'u', 'رابط المقطع أو القائمة', { ph: 'https://open.spotify.com/…', dir: 'ltr', max: 500, hint: 'سبوتيفاي، ساوندكلاود، آبل ميوزك، ديزر' }) + (bl.u && !m ? '<p class="form-error" style="margin-top:-6px">رابط غير مدعوم.</p>' : '') + inp(bl, 't', 'عنوان', { max: 120, hint: 'اختياري' }) + field('الحجم', bseg(bl, 'size', [['compact', 'مضغوط'], ['large', 'كبير']])); }
    case 'products': { const all = draft().products; return inp(bl, 't', 'عنوان القسم', { max: 80 }) + field('المنتجات', all.length ? `<div class="st-prod-pick">${all.map((p) => `<label class="${p.on ? '' : 'off'}"><input type="checkbox" data-bk-ids="${attr(bl.id)}" value="${attr(p.id)}" ${bl.ids.includes(p.id) ? 'checked' : ''}><span>${p.imgs?.[0] ? `<img src="${attr(p.imgs[0])}" alt="">` : g('package')}</span><b>${esc(p.t || 'منتج')}</b></label>`).join('')}</div><p class="hint" style="margin-top:6px">لا تختر شيئًا لعرض أحدث المنتجات تلقائيًا.</p>` : `<div class="callout">${icon('info')}<div><b>لا منتجات بعد</b><span><a href="#/products">أضف منتجًا</a> ليظهر هنا.</span></div></div>`) + `<div class="grid c2" style="gap:12px">${field('العدد', `<input class="input" type="number" min="1" max="24" ${bk(bl, 'limit')} value="${bl.limit}">`)}${inp(bl, 'cta', 'زر المتجر', { max: 40, hint: 'اتركه فارغًا لإخفائه' })}</div>` + field('العرض', bseg(bl, 'style', [['grid', 'شبكة'], ['list', 'قائمة'], ['carousel', 'شريط']])); }
    case 'subscribe': return `<div class="grid c2" style="gap:12px">${inp(bl, 't', 'العنوان', { max: 80 })}${inp(bl, 'btn', 'نص الزر', { max: 30 })}</div>${inp(bl, 'sub', 'وصف قصير', { max: 200 })}${inp(bl, 'done', 'رسالة النجاح', { max: 140 })}${bsw(bl, 'name', 'اطلب الاسم أيضًا')}${v4Note()}`;
    case 'contact': return `<div class="grid c2" style="gap:12px">${inp(bl, 't', 'العنوان', { max: 80 })}${inp(bl, 'btn', 'نص الزر', { max: 30 })}</div>${inp(bl, 'sub', 'وصف قصير', { max: 200 })}${inp(bl, 'done', 'رسالة النجاح', { max: 140 })}${bsw(bl, 'phone', 'حقل الهاتف')}${v4Note()}`;
    case 'countdown': return `${inp(bl, 't', 'العنوان', { ph: 'ينطلق البث بعد', max: 100 })}<div class="grid c2" style="gap:12px">${field('الموعد', `<input class="input" type="datetime-local" ${bk(bl, 'to')} value="${attr(bl.to)}">`)}${inp(bl, 'done', 'نص عند الانتهاء', { max: 100 })}</div>${inp(bl, 'u', 'رابط (اختياري)', { dir: 'ltr', max: 2000, ph: 'https://' })}`;
    case 'faq': return inp(bl, 't', 'عنوان القسم', { max: 80 }) + `<div class="st-faq">${bl.items.map((q, k) => `<div class="st-faq-item"><input class="input" data-faq="${attr(bl.id)}" data-i="${k}" data-f="q" value="${attr(q.q)}" placeholder="السؤال" maxlength="200"><textarea class="textarea" data-faq="${attr(bl.id)}" data-i="${k}" data-f="a" rows="2" placeholder="الجواب" maxlength="1200">${esc(q.a)}</textarea><button type="button" class="btn icon sm ghost" data-act="st-faq-del" data-id="${attr(bl.id)}" data-i="${k}" aria-label="حذف السؤال">${icon('trash', 'sm')}</button></div>`).join('')}</div><button type="button" class="btn sm" data-act="st-faq-add" data-id="${attr(bl.id)}">${icon('plus', 'sm')} سؤال</button>`;
    case 'map': return inp(bl, 'q', 'العنوان أو اسم المكان', { ph: 'ثانوية بوهودة الإعدادية، تاونات', max: 200 }) + inp(bl, 't', 'عنوان فوق الخريطة', { max: 100, hint: 'اختياري' });
    case 'vcard': return `${inp(bl, 't', 'نص الزر', { max: 60 })}<div class="grid c2" style="gap:12px">${inp(bl, 'name', 'الاسم', { max: 80, ph: draft().profile.name })}${inp(bl, 'org', 'الجهة / العمل', { max: 80 })}${inp(bl, 'phone', 'الهاتف', { dir: 'ltr', max: 30 })}${inp(bl, 'email', 'البريد', { dir: 'ltr', max: 120, type: 'email' })}</div>${inp(bl, 'url', 'الموقع', { dir: 'ltr', max: 300, ph: 'يُستعمل رابط صفحتك إن تركته فارغًا' })}${inp(bl, 'note', 'ملاحظة', { max: 200 })}`;
    case 'quote': return area(bl, 't', 'النص', { rows: 3, max: 600 }) + inp(bl, 'by', 'القائل', { max: 80 });
    case 'socials': return `<p class="hint" style="margin:0">يعرض أيقونات المنصات من بطاقة «أيقونات التواصل» في هذا الموضع. لإخفائها من أعلى الصفحة اختر «مخفي» هناك.</p>`;
    case 'divider': return field('النمط', bseg(bl, 'style', [['line', 'خط'], ['dots', 'نقاط'], ['zellige', 'نجمة زليج'], ['wave', 'موجة'], ['space', 'مسافة']]));
    default: return '';
  }
}
function v4Note() {
  return `<p class="hint" style="margin:8px 0 0">${icon('info', 'sm')} تصلك الرسائل في صفحة <a href="#/audience">الجمهور</a> بعد تشغيل <code>supabase/v4-links.sql</code>.</p>`;
}

/* ============================== appearance view ============================== */
export async function appearance() {
  const l = lp();
  LP.loadFonts([l.fontHead, l.fontBody]);
  const lay = (id) => ({ classic: '<i class="c"></i><b></b><b></b>', hero: '<i class="cov"></i><i class="c o"></i><b></b>', side: '<span class="sd"><i class="c s"></i><em></em></span><b></b><b></b>', poster: '<i class="pst"></i><b></b>', minimal: '<em class="big"></em><b></b><b></b>' }[id]);
  return `<div class="st st-appearance">
  <div class="page-head st-head"><div><h2>المظهر</h2><p>اختر قالبًا ثم خصّص كل تفصيل: الخلفية، الأزرار، الخطوط والحركة.</p></div>
    <div class="actions"><button class="btn icon" data-act="st-undo" title="تراجع" aria-label="تراجع">${icon('undo', 'sm')}</button><button class="btn icon" data-act="st-redo" title="إعادة" aria-label="إعادة" style="transform:scaleX(-1)">${icon('undo', 'sm')}</button><button class="btn" data-act="st-palette-from-photo" ${draft().profile.avatar ? '' : 'disabled title="ارفع صورة شخصية أولًا"'}>${icon('wand', 'sm')} ألوان من صورتي</button><button class="btn primary" data-act="publish">${icon('rocket', 'sm')} نشر</button></div></div>

  ${card('القوالب', `${LP.PRESETS.length} قالبًا · القالب الحالي: ${esc(LP.PRESETS.find((p) => p.id === l.preset)?.name || 'مخصص')}`, `<div class="st-presets">${LP.PRESETS.map((p) => presetTile(p, l.preset === p.id)).join('')}</div>`)}

  ${card('الملف الشخصي', 'التخطيط وشكل الصورة', `
    ${field('التخطيط', `<div class="st-layouts">${LP.LAYOUTS.map(([v, t]) => `<button type="button" class="st-lay ${l.layout === v ? 'on' : ''}" data-lp-set="layout" data-v="${v}"><span class="st-lay-art">${lay(v)}</span>${t}</button>`).join('')}</div>`)}
    ${field('شكل الصورة', `<div class="st-shapes">${LP.AVATAR_SHAPES.map(([v, t]) => `<button type="button" class="${l.avatarShape === v ? 'on' : ''}" data-lp-set="avatarShape" data-v="${v}" title="${t}"><span class="st-shape st-shape-${v}"></span>${t}</button>`).join('')}</div>`)}
    <div class="grid c2" style="gap:14px">${field('حجم الصورة', range('data-lp="avatarSize" data-num', l.avatarSize, 64, 180, 2, 'px'))}${field('إطار الصورة', seg('data-lp-set="avatarRing"', LP.AVATAR_RINGS, l.avatarRing))}</div>
    ${l.layout === 'hero' ? field('صورة الغلاف', `<div class="st-img-field">${l.cover ? `<img src="${attr(l.cover)}" alt="">` : `<span class="st-img-ph">${g('image')}</span>`}<div class="st-img-tools"><label class="btn sm">${icon('upload', 'sm')} رفع<input type="file" accept="image/*" hidden data-upload="lp" data-k="cover"></label>${l.cover ? `<button type="button" class="btn sm ghost" data-act="st-lp-clear" data-k="cover">${icon('x', 'sm')} إزالة</button>` : ''}</div></div>`, 'بدونها نستخدم تدرّجًا من ألوانك') + field('ارتفاع الغلاف', range('data-lp="coverHeight" data-num', l.coverHeight, 90, 320, 5, 'px')) : ''}
  `)}

  ${card('الخلفية', '', `
    ${field('النوع', seg('data-lp-set="bgType"', LP.BG_TYPES, l.bgType))}
    <div class="st-colors">${color('bg', 'اللون الأساسي')}${['gradient', 'radial', 'mesh', 'animated'].includes(l.bgType) ? color('bg2', 'اللون الثاني') : ''}${['mesh', 'animated'].includes(l.bgType) ? color('bg3', 'اللون الثالث') : ''}</div>
    ${['gradient', 'animated'].includes(l.bgType) ? field('زاوية التدرّج', range('data-lp="bgAngle" data-num', l.bgAngle, 0, 360, 5, '°')) : ''}
    ${l.bgType === 'image' ? field('صورة الخلفية', `<div class="st-img-field">${l.bgImage ? `<img src="${attr(l.bgImage)}" alt="">` : `<span class="st-img-ph">${g('image')}</span>`}<div class="st-img-tools"><label class="btn sm">${icon('upload', 'sm')} رفع<input type="file" accept="image/*" hidden data-upload="lp" data-k="bgImage"></label>${l.bgImage ? `<button type="button" class="btn sm ghost" data-act="st-lp-clear" data-k="bgImage">${icon('x', 'sm')} إزالة</button>` : ''}</div></div>`) + `<div class="grid c2" style="gap:14px">${field('تمويه', range('data-lp="bgBlur" data-num', l.bgBlur, 0, 30, 1, 'px'))}${field('تعتيم', range('data-lp="bgDim" data-num', l.bgDim, 0, 90, 1, '%'))}</div>` : ''}
    ${field('زخرفة', `<div class="st-patterns">${LP.PATTERNS.map(([v, t]) => `<button type="button" class="${l.pattern === v ? 'on' : ''}" data-lp-set="pattern" data-v="${v}"><span class="st-pat" style="background-color:${attr(l.bg)};background-image:${attr(v === 'none' ? 'none' : LP.patternSvg(v, l.text))}"></span>${t}</button>`).join('')}</div>`)}
    ${l.pattern !== 'none' ? field('وضوح الزخرفة', range('data-lp="patternOpacity" data-num', l.patternOpacity, 2, 40, 1, '%')) : ''}
    ${field('تأثير متحرك', seg('data-lp-set="effect"', LP.EFFECTS, l.effect), 'يتوقف تلقائيًا لمن يفضّل تقليل الحركة')}
  `)}

  ${card('الأزرار', '', `
    <div class="st-btn-styles">${LP.BTN_STYLES.map(([v, t]) => `<button type="button" class="st-bs ${l.btnStyle === v ? 'on' : ''}" data-lp-set="btnStyle" data-v="${v}"><span class="st-bs-demo st-bs-${v}" style="--bb:${attr(l.btnBg)};--bt:${attr(l.btnText)};--ac:${attr(l.accent)};--tx:${attr(l.text)};--pg:${attr(l.bg)};--r:${Math.min(l.btnRadius, 18)}px">${esc(t)}</span></button>`).join('')}</div>
    <div class="st-colors">${color('btnBg', 'لون الزر')}${color('btnText', 'لون نص الزر')}</div>
    ${field('استدارة الحواف', range('data-lp="btnRadius" data-num', l.btnRadius, 0, 40, 1, 'px'))}
    <div class="grid c2" style="gap:14px">${field('الحجم', seg('data-lp-set="btnSize"', [['sm', 'صغير'], ['md', 'متوسط'], ['lg', 'كبير']], l.btnSize))}${field('محاذاة النص', seg('data-lp-set="btnAlign"', [['center', 'وسط'], ['start', 'بداية']], l.btnAlign))}</div>
    ${field('عند المرور', seg('data-lp-set="btnHover"', LP.BTN_HOVERS, l.btnHover))}
    ${sw('data-lp-check="btnIcons"', l.btnIcons, 'شعارات المنصات داخل الأزرار', 'يوتيوب، واتساب… تظهر تلقائيًا')}
  `)}

  ${card('الألوان والخطوط', '', `
    <div class="st-colors">${color('text', 'لون النص')}${color('accent', 'لون التمييز')}</div>
    <div class="grid c2" style="gap:14px">
      ${field('خط العناوين', `<button type="button" class="st-font-btn" data-act="st-font" data-k="fontHead" style="font-family:${attr(LP.fontStack(l.fontHead))}"><b>${esc(fontLabel(l.fontHead))}</b><span>أبجد هوز حطي</span>${icon('chevron-left', 'sm')}</button>`)}
      ${field('خط النص', `<button type="button" class="st-font-btn" data-act="st-font" data-k="fontBody" style="font-family:${attr(LP.fontStack(l.fontBody))}"><b>${esc(fontLabel(l.fontBody))}</b><span>أبجد هوز حطي</span>${icon('chevron-left', 'sm')}</button>`)}
    </div>
    ${field('حجم الخط', range('data-lp="fontScale" data-num', l.fontScale, 85, 125, 1, '%'))}
    ${field('حركة الظهور عند فتح الصفحة', seg('data-lp-set="entrance"', LP.ENTRANCES, l.entrance))}
  `)}

  ${card('إضافات الصفحة', 'المشاركة، اللغة، الإعلان والتذييل', `
    <div class="st-switches">
      ${sw('data-lp-check="showShare"', l.showShare, 'زر المشاركة وQR', 'أعلى الصفحة')}
      ${sw('data-lp-check="showLang"', l.showLang, 'مبدّل اللغة', 'عربي، English، Français')}
      ${sw('data-lp-check="showFooter"', l.showFooter, 'التذييل')}
      ${sw('data-lp-check="showBrand"', l.showBrand, 'شارة «صُنعت بـ رابطي»')}
    </div>
    ${field('نص التذييل', `<input class="input" data-lp="footerText" value="${attr(l.footerText)}" maxlength="160" placeholder="© {year} اسمك">`, '{year} = السنة الحالية')}
    <div class="grid c2" style="gap:12px">${field('شريط إعلان أعلى الصفحة', `<input class="input" data-lp="notice" value="${attr(l.notice)}" maxlength="160" placeholder="مثال: دروس الأسبوع متاحة الآن">`)}${field('رابط الإعلان', `<input class="input" data-lp="noticeUrl" value="${attr(l.noticeUrl)}" dir="ltr" placeholder="https://">`)}</div>
    ${field('عرض الصفحة على الحاسوب', range('data-lp="width" data-num', l.width, 420, 760, 10, 'px'))}
  `)}

  ${card('CSS مخصص', 'للمستخدمين المتقدمين', `<textarea class="textarea mono" data-lp="customCss" rows="7" dir="ltr" spellcheck="false" placeholder=".lp-btn { letter-spacing: .02em; }\n.lp-name { text-shadow: 0 2px 12px rgba(0,0,0,.3); }">${esc(l.customCss)}</textarea><p class="hint" style="margin-top:6px">الأصناف المتاحة: <code>.lp</code> <code>.lp-name</code> <code>.lp-bio</code> <code>.lp-btn</code> <code>.lp-card</code> <code>.lp-socials</code> <code>.lp-form</code> <code>.lp-foot</code>. يُطبَّق على صفحتك فقط.</p>`, { open: !!l.customCss })}
</div>`;
}
const fontLabel = (id) => { const f = LP.FONTS.find((x) => x.id === id); return f ? f.label : id; };
function presetTile(p, on) {
  const l = { ...LP.defaultLp(), ...p.lp };
  const bg = { solid: l.bg, gradient: `linear-gradient(165deg,${l.bg},${l.bg2})`, radial: `radial-gradient(120% 80% at 50% 0%,${l.bg2},${l.bg} 65%)`, mesh: `radial-gradient(at 15% 20%,${l.bg2},transparent 55%),radial-gradient(at 85% 15%,${l.bg3},transparent 55%),${l.bg}`, animated: `linear-gradient(165deg,${l.bg},${l.bg2},${l.bg3})`, image: l.bg }[l.bgType];
  const btn = ['outline', 'neon'].includes(l.btnStyle) ? `background:transparent;border:1.5px solid ${l.btnBg}` : l.btnStyle === 'glass' ? `background:${l.btnBg}33;border:1px solid ${l.btnBg}55` : l.btnStyle === 'hard' ? `background:${l.btnBg};border:1.5px solid ${l.text};box-shadow:2px 2px 0 ${l.text}` : `background:${l.btnBg}`;
  return `<button type="button" class="st-preset ${on ? 'on' : ''}" data-act="st-preset" data-id="${p.id}" aria-pressed="${on}"><span class="st-preset-art" style="background:${bg};color:${l.text}"><i style="background:${l.accent}"></i><em style="${btn};border-radius:${Math.min(l.btnRadius, 10)}px"></em><em style="${btn};border-radius:${Math.min(l.btnRadius, 10)}px"></em><em style="${btn};border-radius:${Math.min(l.btnRadius, 10)}px"></em></span><b>${esc(p.name)}</b></button>`;
}

/* ============================== audience view ============================== */
export async function audience() {
  let res = null, err = null;
  try { res = await api.listLeads({ kind: S.leadsTab }); } catch (e) { err = e; }
  const tab = S.leadsTab;
  const head = `<div class="page-head"><div><h2>الجمهور</h2><p>المشتركون في نشرتك والرسائل التي تصلك من نموذج التواصل.</p></div><div class="actions">${res?.rows.length ? `<button class="btn" data-act="st-leads-export">${icon('download', 'sm')} تصدير CSV</button>` : ''}</div></div>
  <div class="seg st-tabs" role="tablist"><button type="button" class="${tab === 'subscribe' ? 'on' : ''}" data-act="st-leads-tab" data-v="subscribe" role="tab">${icon('mail', 'sm')} المشتركون</button><button type="button" class="${tab === 'contact' ? 'on' : ''}" data-act="st-leads-tab" data-v="contact" role="tab">${icon('message', 'sm')} الرسائل</button></div>`;
  if (err) return head + v4Callout(err);
  S.leadsRows = res.rows;
  if (!res.rows.length) {
    return head + `<div class="card">${emptyState({ icon: tab === 'subscribe' ? 'mail' : 'message', title: tab === 'subscribe' ? 'لا مشتركين بعد' : 'لا رسائل بعد', text: tab === 'subscribe' ? 'أضف عنصر «اشتراك بالبريد» إلى صفحتك ليبدأ متابعوك بالاشتراك.' : 'أضف عنصر «نموذج تواصل» إلى صفحتك لتصلك الرسائل هنا.', action: `<button class="btn primary" data-act="st-add-type" data-type="${tab}">${icon('plus', 'sm')} أضف العنصر إلى صفحتي</button>` })}</div>`;
  }
  return head + `<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr><th>${tab === 'subscribe' ? 'المشترك' : 'المرسل'}</th>${tab === 'contact' ? '<th>الرسالة</th>' : ''}<th>التاريخ</th><th></th></tr></thead><tbody>${res.rows.map((r) => `<tr><td><div class="cell-main"><b>${esc(r.name || r.email.split('@')[0])}</b><span dir="ltr" style="text-align:start">${esc(r.email)}${r.phone ? ` · ${esc(r.phone)}` : ''}</span></div></td>${tab === 'contact' ? `<td class="st-msg">${esc(r.message)}</td>` : ''}<td class="tiny muted" title="${attr(fmtDateTime(r.created_at))}">${esc(timeAgo(r.created_at))}</td><td style="white-space:nowrap"><a class="btn icon sm ghost" href="mailto:${attr(r.email)}" aria-label="رد بالبريد" title="رد">${icon('mail', 'sm')}</a><button class="btn icon sm ghost" data-act="st-lead-del" data-id="${attr(r.id)}" aria-label="حذف" title="حذف">${icon('trash', 'sm')}</button></td></tr>`).join('')}</tbody></table></div></div><p class="tiny muted" style="margin-top:10px">${res.count} ${tab === 'subscribe' ? 'مشتركًا' : 'رسالة'}.</p>`;
}
function v4Callout(err) {
  if (api.needsV4(err)) return `<div class="callout warn" style="margin-top:14px">${icon('db')}<div><b>خطوة إعداد واحدة</b><span>شغّل الملف <code>supabase/v4-links.sql</code> مرة واحدة في Supabase ← SQL Editor لتفعيل المشتركين والرسائل وإحصاءات الروابط. لا يغيّر شيئًا في المتجر أو الطلبات.</span></div></div>`;
  return `<div class="callout warn" style="margin-top:14px">${icon('alert')}<div><b>تعذّر التحميل</b><span>${esc(api.errorText(err))}</span></div></div>`;
}

/* ============================== link analytics ============================== */
async function loadStats(force = false) {
  if (!force && S.stats && Date.now() - S.statsAt < 60000) return S.stats;
  try { S.stats = await api.linkStats(S.statsDays); S.statsErr = null; S.statsAt = Date.now(); }
  catch (e) { S.statsErr = e; S.stats = null; }
  if (ctx.state.view === 'editor' && S.stats) { const el = $('#st-list'); if (el && !el.contains(document.activeElement)) refreshList(); }
  return S.stats;
}
function blockTitle(id) {
  if (id === 'notice') return 'شريط الإعلان';
  const bl = blocks().find((x) => x.id === id);
  if (bl) return bl.t || LP.BLOCKS[bl.type]?.n || 'عنصر';
  const s = socials().find((x) => x.id === id);
  if (s) return `أيقونة ${LP.brandName(s.p) || LP.CONTACTS[s.p]?.n || s.p}`;
  const p = draft().products.find((x) => x.id === id);
  if (p) return `منتج: ${p.t}`;
  return id ? 'عنصر محذوف' : 'روابط أخرى';
}
function dualChart(rows) {
  if (!rows.length) return '';
  const W = 720, H = 220, pad = { t: 14, b: 26, l: 8, r: 8 };
  const w = W - pad.l - pad.r, h = H - pad.t - pad.b;
  const max = Math.max(1, ...rows.map((r) => Math.max(r.views, r.clicks)));
  const x = (i) => pad.l + (rows.length > 1 ? (i * w) / (rows.length - 1) : w / 2);
  const y = (v) => pad.t + h - (v / max) * h;
  const path = (k) => rows.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(r[k]).toFixed(1)}`).join(' ');
  const labels = rows.map((r, i) => (rows.length <= 10 || i % Math.ceil(rows.length / 7) === 0 || i === rows.length - 1) ? `<text x="${x(i).toFixed(1)}" y="${H - 6}" font-size="9" fill="#98a2b3" text-anchor="middle">${esc(r.day.slice(5))}</text>` : '').join('');
  return `<svg class="chart st-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="الزيارات والنقرات اليومية">${[0, 1, 2, 3].map((i) => `<line class="grid-line" x1="${pad.l}" x2="${W - pad.r}" y1="${pad.t + (h / 3) * i}" y2="${pad.t + (h / 3) * i}"/>`).join('')}
    <path d="${path('views')} L${x(rows.length - 1)},${pad.t + h} L${pad.l},${pad.t + h} Z" fill="var(--accent)" opacity=".12"/><path d="${path('views')}" fill="none" stroke="var(--accent)" stroke-width="2.2" vector-effect="non-scaling-stroke"/><path d="${path('clicks')}" fill="none" stroke="#e6a100" stroke-width="2.2" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>${labels}
    ${rows.map((r, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(r.views).toFixed(1)}" r="5" fill="transparent"><title>${esc(r.day)}: ${r.views} زيارة · ${r.clicks} نقرة</title></circle>`).join('')}</svg>`;
}
export async function linkAnalyticsCard({ compact = false } = {}) {
  await loadStats();
  if (S.statsErr) return `<div class="card"><div class="card-head"><div><h3>أداء الروابط</h3><p>النقرات لكل رابط</p></div></div><div class="card-body">${v4Callout(S.statsErr)}</div></div>`;
  const s = S.stats || {};
  const ctr = s.views ? Math.round((s.clicks / s.views) * 1000) / 10 : 0;
  const links = (s.links || []).slice(0, compact ? 5 : 30);
  const max = Math.max(1, ...links.map((l) => l.clicks));
  const kpis = [['eye', 'الزيارات', s.views || 0, 'amber'], ['users', 'زوار فريدون', s.visitors || 0, 'blue'], ['mouse', 'النقرات', s.clicks || 0, 'violet'], ['trending', 'نسبة النقر', ctr + '%', 'teal']];
  if (!compact) kpis.push(['share', 'المشاركات', s.shares || 0, 'green']);
  const daily = (s.daily || []).map((r) => ({ day: r.day, views: Number(r.views || 0), clicks: Number(r.clicks || 0) }));
  return `<div class="stack st-analytics">
    ${compact ? '' : `<div class="row wrap between"><div class="seg st-seg">${[[7, '7 أيام'], [30, '30 يومًا'], [90, '90 يومًا']].map(([v, t]) => `<button type="button" data-act="st-stats-days" data-v="${v}" class="${S.statsDays === v ? 'on' : ''}">${t}</button>`).join('')}</div><button class="btn sm" data-act="st-stats-export">${icon('download', 'sm')} تصدير CSV</button></div>`}
    <div class="grid ${compact ? 'c4' : 'st-c5'}">${kpis.map(([ic, t, v, c]) => `<div class="card stat"><div class="ico ${c}">${icon(ic)}</div><div class="label">${t}</div><div class="value">${v}</div></div>`).join('')}</div>
    ${compact ? '' : `<div class="card"><div class="card-head"><div><h3>الزيارات والنقرات</h3><p>آخر ${S.statsDays} يومًا</p></div><div class="chart-legend" style="margin:0"><span><i style="background:var(--accent)"></i>زيارات</span><span><i style="background:#e6a100"></i>نقرات</span></div></div><div class="card-body">${dualChart(daily) || '<p class="muted small">لا بيانات بعد.</p>'}</div></div>`}
    <div class="grid ${compact ? '' : 'split'}" style="--split:1.4fr 1fr">
      <div class="card"><div class="card-head"><div><h3>الروابط الأكثر نقرًا</h3><p>${compact ? `آخر ${S.statsDays} يومًا` : 'النقرات والزوار الفريدون لكل عنصر'}</p></div>${compact ? `<a class="btn sm" href="#/analytics">التفاصيل ${icon('arrow-left', 'sm')}</a>` : ''}</div><div class="card-body">${links.length ? `<div class="bars">${links.map((l) => `<div class="bar-row"><span class="truncate" title="${attr(blockTitle(l.id))}">${esc(blockTitle(l.id))}</span><span class="bar-track"><span class="bar-fill" style="width:${Math.max(3, (l.clicks / max) * 100)}%"></span></span><b>${l.clicks}</b></div>`).join('')}</div>` : '<p class="muted small" style="margin:0">لا نقرات بعد. شارك رابط صفحتك لتبدأ الأرقام بالظهور.</p>'}</div></div>
      ${compact ? '' : `<div class="card"><div class="card-head"><div><h3>من أين يأتي الزوار</h3><p>المواقع المُحيلة</p></div></div><div class="card-body">${(s.referrers || []).length ? `<div class="bars">${s.referrers.map((r) => `<div class="bar-row"><span class="truncate" dir="ltr" style="text-align:start">${esc(r.host || 'مباشر / تطبيقات')}</span><span class="bar-track"><span class="bar-fill" style="width:${Math.max(3, (r.views / Math.max(1, s.referrers[0].views)) * 100)}%;background:#e6a100"></span></span><b>${r.views}</b></div>`).join('')}</div>` : '<p class="muted small" style="margin:0">لا بيانات بعد.</p>'}</div></div>`}
    </div>
  </div>`;
}

/* ============================== share card (QR) ============================== */
export function shareCard() {
  const url = ctx.storeUrl();
  let svg = '';
  try { svg = qrSvg(url, { fg: S.qrColor }); } catch { svg = ''; }
  return `<div class="card st-share"><div class="card-head"><div><h3>رمز QR لصفحتك</h3><p>للطباعة على البطاقات والملصقات والكراسات</p></div></div><div class="card-body">
    <div class="st-qr-wrap"><div class="st-qr" id="st-qr">${svg}</div>
      <div class="stack" style="gap:12px;flex:1;min-width:200px">
        ${field('لون الرمز', `<div class="row wrap" style="gap:6px">${['#141824', '#22307a', '#0d4b43', '#9b2c77', '#b4471c', '#1a1712'].map((c) => `<button type="button" class="st-dot ${S.qrColor === c ? 'on' : ''}" style="background:${c}" data-act="st-qr-color" data-v="${c}" aria-label="${c}"></button>`).join('')}</div>`)}
        <div class="row wrap" style="gap:8px"><button class="btn primary sm" data-act="st-qr-png">${icon('download', 'sm')} PNG عالي الدقة</button><button class="btn sm" data-act="st-qr-svg">${icon('download', 'sm')} SVG للطباعة</button></div>
        <div class="row wrap" style="gap:8px"><a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(url)}">${b('whatsapp')} واتساب</a><a class="btn sm" target="_blank" rel="noopener" href="https://t.me/share/url?url=${encodeURIComponent(url)}">${b('telegram')} تيليجرام</a><a class="btn sm" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}">${b('facebook')} فيسبوك</a></div>
      </div></div></div></div>`;
}
function openQrModal() {
  modal({ title: 'شارك صفحتك', sub: ctx.storeUrl(), body: shareCard().replace('class="card st-share"', 'class="st-share"'), wide: true });
}

/* ============================== library & templates ============================== */
const LIB_GROUPS = [['أساسي', ['link', 'header', 'text', 'divider', 'socials']], ['وسائط', ['image', 'gallery', 'video', 'music', 'map']], ['تفاعل', ['subscribe', 'contact', 'faq', 'countdown', 'vcard', 'quote']], ['المتجر', ['products']]];
function openLibrary() {
  modal({
    title: 'أضف عنصرًا', sub: 'يُضاف في أعلى الصفحة ويمكنك سحبه لأي مكان.', wide: true,
    body: `<div class="searchbox st-lib-search">${icon('search', 'sm')}<input id="st-lib-q" placeholder="ابحث: فيديو، خريطة، اشتراك…"></div>${LIB_GROUPS.map(([gname, types]) => `<div class="st-lib-group"><h4>${gname}</h4><div class="st-lib">${types.map((t) => `<button type="button" class="st-lib-item" data-type="${t}" data-q="${attr(LP.BLOCKS[t].n + ' ' + LP.BLOCKS[t].d)}"><span>${g(LP.BLOCKS[t].g)}</span><b>${LP.BLOCKS[t].n}</b><small>${LP.BLOCKS[t].d}</small></button>`).join('')}</div></div>`).join('')}`,
    onMount: (box) => {
      box.querySelectorAll('.st-lib-item').forEach((el) => { el.onclick = () => { closeOverlay(); addBlock(el.dataset.type); }; });
      box.querySelector('#st-lib-q').oninput = (e) => {
        const q = e.target.value.trim();
        box.querySelectorAll('.st-lib-item').forEach((el) => { el.style.display = !q || el.dataset.q.includes(q) ? '' : 'none'; });
        box.querySelectorAll('.st-lib-group').forEach((gr) => { gr.style.display = [...gr.querySelectorAll('.st-lib-item')].some((x) => x.style.display !== 'none') ? '' : 'none'; });
      };
    }
  });
}
function addBlock(type, extra = {}) {
  const bl = LP.newBlock(type, extra);
  blocks().unshift(bl);
  if (type !== 'link' && type !== 'divider' && type !== 'socials') S.open.add(bl.id);
  ctx.touch();
  if (ctx.state.view !== 'editor') { ctx.go('editor'); setTimeout(() => revealBlock(bl.id), 150); return bl; }
  refreshList();
  setTimeout(() => { revealBlock(bl.id); $(`.st-card[data-id="${CSS.escape(bl.id)}"] input, .st-card[data-id="${CSS.escape(bl.id)}"] textarea`)?.focus(); }, 60);
  return bl;
}
function openTemplates() {
  modal({
    title: 'قوالب جاهزة', sub: 'نقطة بداية تعدّل كل شيء فيها لاحقًا.', wide: true,
    body: `<div class="st-tpls">${TEMPLATES.map((t) => { const p = LP.PRESETS.find((x) => x.id === t.preset); return `<div class="st-tpl"><div class="st-tpl-art">${presetTile(p, false).replace(/<button[^>]*>/, '<div class="st-preset">').replace('</button>', '</div>')}</div><div class="st-tpl-body"><b>${g(t.g)} ${esc(t.name)}</b><small>${t.blocks().map((x) => LP.BLOCKS[x.type].n).filter((v, i, a) => a.indexOf(v) === i).slice(0, 5).join('، ')}</small><div class="row" style="gap:6px;margin-top:8px"><button type="button" class="btn sm primary" data-tpl="${t.id}" data-mode="add">إضافة العناصر</button><button type="button" class="btn sm" data-tpl="${t.id}" data-mode="replace">استبدال الصفحة</button></div></div></div>`; }).join('')}</div>`,
    onMount: (box) => {
      box.querySelectorAll('[data-tpl]').forEach((el) => {
        el.onclick = async () => {
          const t = TEMPLATES.find((x) => x.id === el.dataset.tpl);
          const replace = el.dataset.mode === 'replace';
          if (replace && blocks().length && !(await confirmDialog({ title: 'استبدال الصفحة', text: 'ستُستبدل العناصر الحالية بعناصر القالب ومظهره. يمكنك التراجع بـ Ctrl+Z.', confirm: 'استبدال' }))) return;
          const list = t.blocks();
          const d = draft();
          if (replace) { d.design.blocks = list; d.design.lp = LP.applyPreset(d.design.lp, t.preset); }
          else d.design.blocks = [...list, ...d.design.blocks];
          closeOverlay(); ctx.touch(); ctx.refreshView(); toast(replace ? 'طُبّق القالب' : 'أُضيفت العناصر', 'ok');
        };
      });
    }
  });
}
function openSocialPicker() {
  const all = [...Object.keys(LP.CONTACTS).map((k) => [k, LP.CONTACTS[k].n, g(LP.CONTACTS[k].g), '']), ...LP.BRAND_KEYS.map((k) => [k, LP.brandName(k), b(k), LP.brandColor(k)])];
  modal({
    title: 'إضافة منصة', wide: true,
    body: `<div class="searchbox st-lib-search">${icon('search', 'sm')}<input id="st-soc-q" placeholder="ابحث عن منصة…" dir="auto"></div><div class="st-plats">${all.map(([k, n, ic, c]) => `<button type="button" data-p="${k}" data-q="${attr((n + ' ' + k).toLowerCase())}"><span style="${c ? `color:${c}` : ''}">${ic}</span>${esc(n)}</button>`).join('')}</div>`,
    onMount: (box) => {
      box.querySelectorAll('[data-p]').forEach((el) => {
        el.onclick = () => {
          const s = { id: uid('soc_'), p: el.dataset.p, u: '', on: 1 };
          socials().push(s); closeOverlay(); ctx.touch(); ctx.refreshView();
          setTimeout(() => $(`[data-soc="${s.id}"]`)?.focus(), 80);
        };
      });
      box.querySelector('#st-soc-q').oninput = (e) => { const q = e.target.value.trim().toLowerCase(); box.querySelectorAll('[data-p]').forEach((el) => { el.style.display = !q || el.dataset.q.includes(q) ? '' : 'none'; }); };
    }
  });
}
function openFontPicker(key) {
  const ids = LP.FONTS.map((f) => f.id);
  LP.loadFonts(ids);
  const cur = lp()[key];
  modal({
    title: key === 'fontHead' ? 'خط العناوين' : 'خط النص', wide: true,
    body: `<div class="row wrap" style="gap:8px;margin-bottom:12px"><div class="searchbox" style="flex:1;min-width:180px">${icon('search', 'sm')}<input id="st-font-q" placeholder="ابحث عن خط"></div><div class="seg st-seg"><button type="button" class="on" data-script="">الكل</button><button type="button" data-script="ar">عربي</button><button type="button" data-script="latin">لاتيني</button></div></div>
      <div class="st-fonts">${LP.FONTS.map((f) => `<button type="button" class="st-font ${f.id === cur ? 'on' : ''}" data-font="${f.id}" data-script="${f.script}" data-q="${attr((f.label + ' ' + f.family + ' ' + f.mood).toLowerCase())}" style="font-family:${attr(LP.fontStack(f.id))}"><span class="st-font-sample">${f.script === 'latin' ? 'Aa Bb 123' : 'بسم الله نبدأ'}</span><b>${esc(f.label)}</b><small>${esc(f.mood)}</small></button>`).join('')}</div>`,
    onMount: (box) => {
      const filter = () => {
        const q = box.querySelector('#st-font-q').value.trim().toLowerCase();
        const sc = box.querySelector('[data-script].on:not(.st-font)')?.dataset.script || '';
        box.querySelectorAll('.st-font').forEach((el) => { el.style.display = (!q || el.dataset.q.includes(q)) && (!sc || el.dataset.script === sc) ? '' : 'none'; });
      };
      box.querySelector('#st-font-q').oninput = filter;
      box.querySelectorAll('.seg [data-script]').forEach((el) => { el.onclick = () => { box.querySelectorAll('.seg [data-script]').forEach((x) => x.classList.toggle('on', x === el)); filter(); }; });
      box.querySelectorAll('.st-font').forEach((el) => { el.onclick = () => { lp()[key] = el.dataset.font; lp().preset = lp().preset; closeOverlay(); ctx.touch(); ctx.refreshView(); }; });
    }
  });
}

/* Dominant colours from the avatar: a dark base and a saturated accent. */
async function paletteFromPhoto() {
  const src = draft().profile.avatar;
  if (!src) return;
  const img = new Image(); img.crossOrigin = 'anonymous';
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = src; }).catch(() => null);
  if (!img.width) return toast('تعذّر قراءة الصورة', 'err');
  const c = document.createElement('canvas'); c.width = 48; c.height = 48;
  const x = c.getContext('2d');
  let px;
  try { x.drawImage(img, 0, 0, 48, 48); px = x.getImageData(0, 0, 48, 48).data; } catch { return toast('الصورة من موقع آخر لا يسمح بقراءة ألوانها. ارفعها من جهازك.', 'err'); }
  const buckets = new Map();
  for (let i = 0; i < px.length; i += 4) {
    const k = ((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4);
    buckets.set(k, (buckets.get(k) || 0) + 1);
  }
  const cols = [...buckets.entries()].sort((a, z) => z[1] - a[1]).slice(0, 24).map(([k]) => [((k >> 8) & 15) * 16 + 8, ((k >> 4) & 15) * 16 + 8, (k & 15) * 16 + 8]);
  const hsl = ([r, g2, bl]) => { r /= 255; g2 /= 255; bl /= 255; const mx = Math.max(r, g2, bl), mn = Math.min(r, g2, bl); const l = (mx + mn) / 2; const s = mx === mn ? 0 : l > 0.5 ? (mx - mn) / (2 - mx - mn) : (mx - mn) / (mx + mn); return { s, l }; };
  const hex = ([r, g2, bl]) => '#' + [r, g2, bl].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const accent = cols.slice().sort((a, z) => (hsl(z).s * (1 - Math.abs(hsl(z).l - 0.55))) - (hsl(a).s * (1 - Math.abs(hsl(a).l - 0.55))))[0];
  const base = cols.slice().sort((a, z) => hsl(a).l - hsl(z).l)[0];
  const deep = base.map((v) => v * 0.55);
  const l = lp();
  Object.assign(l, { bg: hex(deep), bg2: hex(base.map((v, i) => (v + accent[i]) / 2 * 0.7)), bg3: hex(accent), accent: hex(accent), text: '#ffffff', btnBg: '#ffffff', btnText: hex(deep), preset: 'custom' });
  ctx.touch(); ctx.refreshView(); toast('طُبّقت ألوان صورتك', 'ok');
}

/* ============================== sortable (pointer + keyboard) ============================== */
function bindSortable(container) {
  if (!container || container.dataset.sortBound) return;
  container.dataset.sortBound = '1';
  container.addEventListener('pointerdown', (e) => {
    const h = e.target.closest('[data-sort-handle]');
    if (!h || !container.contains(h)) return;
    const item = h.closest('[data-sort-item]');
    if (!item || item.parentElement !== container) return;
    e.preventDefault();
    const startY = e.clientY;
    const rect = item.getBoundingClientRect();
    const ph = document.createElement('div'); ph.className = 'st-placeholder'; ph.style.height = rect.height + 'px';
    item.after(ph);
    item.classList.add('st-dragging'); item.style.width = rect.width + 'px'; item.style.top = rect.top + 'px'; item.style.left = rect.left + 'px';
    document.body.classList.add('st-sorting');
    const move = (ev) => {
      item.style.transform = `translateY(${ev.clientY - startY}px)`;
      const siblings = [...container.querySelectorAll(':scope > [data-sort-item]')].filter((x) => x !== item);
      let before = null;
      for (const s of siblings) { const r = s.getBoundingClientRect(); if (ev.clientY < r.top + r.height / 2) { before = s; break; } }
      if (before) { if (ph.nextElementSibling !== before) container.insertBefore(ph, before); } else if (container.lastElementChild !== ph) container.appendChild(ph);
      if (ev.clientY < 70) window.scrollBy(0, -12); else if (ev.clientY > window.innerHeight - 70) window.scrollBy(0, 12);
    };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      ph.replaceWith(item);
      item.classList.remove('st-dragging'); item.style.cssText = '';
      document.body.classList.remove('st-sorting');
      applyOrder(container);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  });
  container.addEventListener('keydown', (e) => {
    const h = e.target.closest('[data-sort-handle]');
    if (!h || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const item = h.closest('[data-sort-item]');
    const sib = e.key === 'ArrowUp' ? item.previousElementSibling : item.nextElementSibling;
    if (!sib) return;
    if (e.key === 'ArrowUp') container.insertBefore(item, sib); else container.insertBefore(sib, item);
    applyOrder(container); h.focus();
  });
}
function applyOrder(container) {
  const ids = [...container.querySelectorAll(':scope > [data-sort-item]')].map((x) => x.dataset.id);
  const list = container.dataset.sort === 'socials' ? socials() : blocks();
  const sorted = ids.map((id) => list.find((x) => x.id === id)).filter(Boolean);
  if (sorted.length !== list.length || sorted.every((x, i) => x === list[i])) return;
  list.splice(0, list.length, ...sorted);
  ctx.touch();
}

export function mount(view) {
  syncChromeForView(view);
  if (view === 'editor') { bindSortable($('#st-list')); bindSortable($('.st-socials')); }
  paintUndo();
  if (S.picked && view === 'editor') focusPreview(S.picked);
}

/* ============================== events ============================== */
const findBlock = (id) => blocks().find((x) => x.id === id);
let lockTimers = {};
async function relock(bl) {
  const v = draft().vault[bl.id];
  if (!v?.u || !v?.code) return;
  bl.lock = await LP.lockUrl(v.u, v.code, bl.lock?.hint || '');
  ctx.touch();
}
function setBlockValue(bl, k, v) {
  if (k === 'vaultU') {
    draft().vault[bl.id] = { ...(draft().vault[bl.id] || {}), u: v };
    clearTimeout(lockTimers[bl.id]); lockTimers[bl.id] = setTimeout(() => relock(bl), 500);
    return;
  }
  if (k === 'limit') v = Math.max(1, Math.min(24, Number(v) || 4));
  bl[k] = v;
}

DOC.addEventListener('input', (e) => {
  if (!ctx?.draft) return;
  const t = e.target;
  if (t.dataset.bk) {
    const bl = findBlock(t.dataset.bk); if (!bl) return;
    setBlockValue(bl, t.dataset.k, t.value);
    const cardEl = t.closest('.st-card');
    if (t.dataset.k === 'u' || t.dataset.k === 'vaultU') { const ic = cardEl?.querySelector('.st-ico'); if (ic) ic.innerHTML = blockIcon(bl); }
    if (bl.type !== 'link') { const sm = cardEl?.querySelector('.st-fields-btn span'); if (sm) sm.innerHTML = summary(bl); }
    ctx.touch(); return;
  }
  if (t.dataset.soc) { const s = socials().find((x) => x.id === t.dataset.soc); if (s) { s.u = t.value; ctx.touch(); } return; }
  if (t.dataset.faq) { const bl = findBlock(t.dataset.faq); const it = bl?.items[Number(t.dataset.i)]; if (it) { it[t.dataset.f] = t.value; ctx.touch(); } return; }
  if (t.dataset.gal) { const bl = findBlock(t.dataset.gal); const it = bl?.imgs[Number(t.dataset.i)]; if (it) { it.u = t.value; ctx.touch(); } return; }
  if (t.dataset.lp) {
    let v = t.value;
    if (t.dataset.hex !== undefined) { if (!/^#[0-9a-f]{6}$/i.test(v)) return; v = v.toLowerCase(); }
    if (t.dataset.num !== undefined) v = Number(v);
    lp()[t.dataset.lp] = v;
    if (['bg', 'bg2', 'bg3', 'text', 'accent', 'btnBg', 'btnText'].includes(t.dataset.lp)) {
      lp().preset = 'custom';
      const wrap = t.closest('.st-color');
      if (wrap) { wrap.querySelector('.st-swatch').style.background = v; wrap.querySelectorAll('input').forEach((x) => { if (x !== t) x.value = v; }); }
    }
    const out = t.parentElement.querySelector('output'); if (out) out.textContent = v + (out.textContent.replace(/^[\d.\-]+/, '') || '');
    ctx.touch();
  }
});
DOC.addEventListener('focusout', (e) => {
  const t = e.target;
  if (!ctx?.draft || !t.dataset?.bk || t.dataset.k !== 'u') return;
  const bl = findBlock(t.dataset.bk); if (!bl || !bl.u) return;
  let u = bl.u.trim();
  if (/^[^@\s/]+@[^@\s/]+\.[a-z]{2,}$/i.test(u)) u = 'mailto:' + u;
  else if (/^\+?[0-9][0-9 ]{6,}$/.test(u)) u = 'https://wa.me/' + u.replace(/[^0-9]/g, '');
  else if (!/^[a-z]+:/i.test(u) && /\./.test(u)) u = 'https://' + u.replace(/^\/+/, '');
  if (u !== bl.u) { bl.u = u; t.value = u; ctx.touch(); }
  if (!bl.t) { const p = LP.detectPlatform(u); const n = LP.brandName(p); if (n) { bl.t = n; const ti = t.closest('.st-card')?.querySelector('.st-title'); if (ti) ti.value = n; ctx.touch(); } }
});
DOC.addEventListener('change', async (e) => {
  if (!ctx?.draft) return;
  const t = e.target;
  if (t.dataset.bkToggle) { const bl = findBlock(t.dataset.bkToggle); if (bl) { bl.on = t.checked ? 1 : 0; t.closest('.st-card')?.classList.toggle('off', !t.checked); ctx.touch(); } return; }
  if (t.dataset.bkCheck) { const bl = findBlock(t.dataset.bkCheck); if (bl) { bl[t.dataset.k] = t.checked ? 1 : 0; ctx.touch(); const card = t.closest('.st-card'); if (card) refreshCard(bl.id); } return; }
  if (t.dataset.bkIds) { const bl = findBlock(t.dataset.bkIds); if (bl) { bl.ids = $$(`[data-bk-ids="${CSS.escape(bl.id)}"]:checked`).map((x) => x.value); ctx.touch(); } return; }
  if (t.dataset.socToggle) { const s = socials().find((x) => x.id === t.dataset.socToggle); if (s) { s.on = t.checked ? 1 : 0; t.closest('.st-soc')?.classList.toggle('off', !t.checked); ctx.touch(); } return; }
  if (t.dataset.lpCheck) { lp()[t.dataset.lpCheck] = t.checked ? 1 : 0; ctx.touch(); return; }
  if (t.dataset.upload) {
    const files = [...(t.files || [])]; if (!files.length) return;
    const kind = t.dataset.upload;
    const max = kind === 'lp' ? 1600 : kind === 'avatar' ? 600 : 1200;
    const urls = (await Promise.all(files.slice(0, 12).map((f) => compressImage(f, max, 0.82)))).filter(Boolean);
    if (!urls.length) return toast('تعذّر قراءة الصورة', 'err');
    if (kind === 'avatar') draft().profile.avatar = urls[0];
    else if (kind === 'lp') lp()[t.dataset.k] = urls[0];
    else if (kind === 'block') { const bl = findBlock(t.dataset.id); if (bl) bl[t.dataset.k] = urls[0]; }
    else if (kind === 'gallery') { const bl = findBlock(t.dataset.id); if (bl) bl.imgs.push(...urls.map((src) => ({ src, u: '' }))); bl.imgs = bl.imgs.slice(0, 12); }
    ctx.touch(); ctx.refreshView(); toast('تم رفع الصورة', 'ok');
  }
});
DOC.addEventListener('submit', (e) => {
  if (e.target.id !== 'st-quick') return;
  e.preventDefault();
  const input = $('#st-quick-url');
  let u = input.value.trim();
  if (!u) { addBlock('link'); return; }
  if (/^[^@\s/]+@[^@\s/]+\.[a-z]{2,}$/i.test(u)) u = 'mailto:' + u;
  else if (/^\+?[0-9][0-9 ]{6,}$/.test(u)) u = 'https://wa.me/' + u.replace(/[^0-9]/g, '');
  else if (!/^[a-z]+:/i.test(u)) u = 'https://' + u;
  if (!LP.safeHref(u)) return toast('هذا لا يبدو رابطًا صالحًا', 'err');
  const p = LP.detectPlatform(u);
  let title = LP.brandName(p);
  if (!title) { try { title = new URL(u).hostname.replace(/^www\./, ''); } catch { title = ''; } }
  input.value = '';
  addBlock('link', { u, t: title });
  toast('أُضيف الرابط', 'ok');
});
function refreshCard(id) {
  const el = document.querySelector(`.st-card[data-id="${CSS.escape(id)}"]`);
  const list = blocks(); const i = list.findIndex((x) => x.id === id);
  if (!el || i < 0) return;
  const tmp = document.createElement('div'); tmp.innerHTML = blockCard(list[i], i, list.length);
  el.replaceWith(tmp.firstElementChild);
}

/* click actions registered on the dashboard's action table */
const actions = {
  'st-undo': () => undo(),
  'st-redo': () => redo(),
  'st-library': () => openLibrary(),
  'st-templates': () => openTemplates(),
  'st-social-add': () => openSocialPicker(),
  'st-social-del': (btn) => { const list = socials(); const i = list.findIndex((x) => x.id === btn.dataset.id); if (i >= 0) { list.splice(i, 1); ctx.touch(); btn.closest('.st-soc')?.remove(); } },
  'st-add-type': (btn) => { addBlock(btn.dataset.type); },
  'st-open': (btn) => { const id = btn.dataset.id; S.open.has(id) ? S.open.delete(id) : S.open.add(id); refreshCard(id); focusPreview(id); },
  'st-panel': (btn) => { const id = btn.dataset.id; S.panel[id] = S.panel[id] === btn.dataset.panel ? '' : btn.dataset.panel; refreshCard(id); focusPreview(id); },
  'st-dup': (btn) => { const list = blocks(); const i = list.findIndex((x) => x.id === btn.dataset.id); if (i < 0) return; const copy = LP.normalizeBlock({ ...JSON.parse(JSON.stringify(list[i])), id: uid('blk_') }); if (list[i].lock) { copy.lock = null; copy.u = draft().vault[list[i].id]?.u || ''; } list.splice(i + 1, 0, copy); ctx.touch(); refreshList(); toast('تم النسخ', 'ok'); },
  'st-del': async (btn) => {
    const list = blocks(); const i = list.findIndex((x) => x.id === btn.dataset.id); if (i < 0) return;
    const [removed] = list.splice(i, 1); delete draft().vault[removed.id];
    ctx.touch(); refreshList();
    toastUndo(`حُذف «${removed.t || LP.BLOCKS[removed.type].n}»`);
  },
  'st-sched-clear': (btn) => { const bl = findBlock(btn.dataset.id); if (bl) { bl.from = ''; bl.to = ''; ctx.touch(); refreshCard(bl.id); } },
  'st-img-clear': (btn) => { const bl = findBlock(btn.dataset.id); if (bl) { bl[btn.dataset.k] = ''; ctx.touch(); refreshCard(bl.id); } },
  'st-lp-clear': (btn) => { lp()[btn.dataset.k] = ''; ctx.touch(); ctx.refreshView(); },
  'st-avatar-remove': () => { draft().profile.avatar = ''; ctx.touch(); ctx.refreshView(); },
  'st-gal-del': (btn) => { const bl = findBlock(btn.dataset.id); if (bl) { bl.imgs.splice(Number(btn.dataset.i), 1); ctx.touch(); refreshCard(bl.id); } },
  'st-gal-move': (btn) => { const bl = findBlock(btn.dataset.id); if (!bl) return; const i = Number(btn.dataset.i), j = i + Number(btn.dataset.dir); if (j < 0 || j >= bl.imgs.length) return; [bl.imgs[i], bl.imgs[j]] = [bl.imgs[j], bl.imgs[i]]; ctx.touch(); refreshCard(bl.id); },
  'st-faq-add': (btn) => { const bl = findBlock(btn.dataset.id); if (bl) { bl.items.push({ q: '', a: '' }); ctx.touch(); refreshCard(bl.id); $(`[data-faq="${CSS.escape(bl.id)}"][data-i="${bl.items.length - 1}"]`)?.focus(); } },
  'st-faq-del': (btn) => { const bl = findBlock(btn.dataset.id); if (bl) { bl.items.splice(Number(btn.dataset.i), 1); ctx.touch(); refreshCard(bl.id); } },
  'st-lock': async (btn) => {
    const bl = findBlock(btn.dataset.id); if (!bl) return;
    const code = $(`#lock-code-${CSS.escape(bl.id)}`)?.value || '';
    const hint = $(`#lock-hint-${CSS.escape(bl.id)}`)?.value.trim() || '';
    if (!LP.safeHref(bl.u)) return toast('أضف رابطًا صالحًا أولًا', 'err');
    if (code.length < 4) return toast('الرمز 4 أحرف على الأقل', 'err');
    if (!window.crypto?.subtle) return toast('القفل يحتاج اتصالًا آمنًا (https)', 'err');
    btn.disabled = true;
    try { draft().vault[bl.id] = { u: bl.u, code }; bl.lock = await LP.lockUrl(bl.u, code, hint); bl.u = ''; ctx.touch(); refreshCard(bl.id); toast('قُفل الرابط', 'ok'); }
    catch { btn.disabled = false; toast('تعذّر التشفير', 'err'); }
  },
  'st-lock-change': (btn) => {
    const bl = findBlock(btn.dataset.id); if (!bl) return;
    modal({
      title: 'تغيير رمز القفل', body: `${field('الرمز الجديد', '<input class="input" type="password" id="nl-code" minlength="4" maxlength="64" dir="ltr" autocomplete="new-password">')}${field('التلميح', `<input class="input" id="nl-hint" value="${attr(bl.lock?.hint || '')}" maxlength="80">`)}`,
      foot: '<button class="btn" data-close>إلغاء</button><button class="btn primary" id="nl-save">حفظ</button>',
      onMount: (box) => {
        box.querySelector('#nl-save').onclick = async () => {
          const code = box.querySelector('#nl-code').value; const hint = box.querySelector('#nl-hint').value.trim();
          if (code.length < 4) return toast('الرمز 4 أحرف على الأقل', 'err');
          const v = draft().vault[bl.id]; if (!v?.u) return toast('الرابط الأصلي غير محفوظ. أزل القفل وأعد إضافته.', 'err');
          v.code = code; bl.lock = await LP.lockUrl(v.u, code, hint); ctx.touch(); closeOverlay(); refreshCard(bl.id); toast('تم تغيير الرمز', 'ok');
        };
      }
    });
  },
  'st-unlock': (btn) => { const bl = findBlock(btn.dataset.id); if (!bl) return; bl.u = draft().vault[bl.id]?.u || ''; bl.lock = null; delete draft().vault[bl.id]; ctx.touch(); refreshCard(bl.id); toast('أُزيل القفل', 'ok'); },
  'st-preset': (btn) => { const d = draft(); d.design.lp = LP.applyPreset(lp(), btn.dataset.id); ctx.touch(); ctx.refreshView(); },
  'st-font': (btn) => openFontPicker(btn.dataset.k),
  'st-palette-from-photo': () => paletteFromPhoto(),
  'st-collapse': (btn, e) => { if (e.target.closest('button:not(.st-sec-head),a,input,label')) return; btn.closest('.st-sec')?.classList.toggle('collapsed'); },
  'st-preview-open': () => { document.body.classList.add('st-show-preview'); syncPreview(true); },
  'st-preview-close': () => document.body.classList.remove('st-show-preview'),
  'st-qr': () => openQrModal(),
  'st-qr-color': (btn) => { S.qrColor = btn.dataset.v; const q = $('#st-qr'); if (q) q.innerHTML = qrSvg(ctx.storeUrl(), { fg: S.qrColor }); $$('[data-act="st-qr-color"]').forEach((x) => x.classList.toggle('on', x === btn)); },
  'st-qr-png': async () => { try { const png = await qrPng(ctx.storeUrl(), { size: 1600, fg: S.qrColor }); const a = document.createElement('a'); a.href = png; a.download = `qr-${ctx.store.slug}.png`; a.click(); } catch { toast('تعذّر إنشاء الصورة', 'err'); } },
  'st-qr-svg': () => downloadText(qrSvg(ctx.storeUrl(), { fg: S.qrColor }), `qr-${ctx.store.slug}.svg`, 'image/svg+xml'),
  'st-leads-tab': (btn) => { S.leadsTab = btn.dataset.v; ctx.refreshView(); },
  'st-lead-del': async (btn) => { if (!(await confirmDialog({ title: 'حذف', text: 'سيُحذف هذا السجل نهائيًا.', confirm: 'حذف', danger: true }))) return; try { await api.deleteLead(btn.dataset.id); ctx.refreshView(); toast('حُذف', 'ok'); } catch (e) { toast(api.errorText(e), 'err'); } },
  'st-leads-export': () => {
    const rows = [['kind', 'name', 'email', 'phone', 'message', 'created_at']];
    (S.leadsRows || []).forEach((r) => rows.push([r.kind, r.name, r.email, r.phone, r.message, r.created_at]));
    downloadCsv(`rabiti-${S.leadsTab}-${new Date().toISOString().slice(0, 10)}.csv`, rows); toast('تم التصدير', 'ok');
  },
  'st-stats-days': async (btn) => { S.statsDays = Number(btn.dataset.v); S.stats = null; ctx.refreshView(); },
  'st-stats-export': () => {
    const s = S.stats || {}; const rows = [['link', 'clicks', 'unique_visitors']];
    (s.links || []).forEach((l) => rows.push([blockTitle(l.id), l.clicks, l.visitors]));
    rows.push([]); rows.push(['day', 'views', 'clicks']); (s.daily || []).forEach((r) => rows.push([r.day, r.views, r.clicks]));
    downloadCsv(`rabiti-links-${new Date().toISOString().slice(0, 10)}.csv`, rows); toast('تم التصدير', 'ok');
  }
};
DOC.addEventListener('click', (e) => {
  if (!ctx?.draft) return;
  const t = e.target.closest('[data-lp-set],[data-bk-set]');
  if (!t) return;
  if (t.dataset.lpSet) {
    const k = t.dataset.lpSet;
    let v = t.dataset.v; if (['avatarSize', 'btnRadius'].includes(k)) v = Number(v);
    lp()[k] = v;
    $$(`[data-lp-set="${k}"]`).forEach((x) => x.classList.toggle('on', x === t));
    ctx.touch();
    if (['bgType', 'pattern', 'layout', 'btnStyle'].includes(k) && ctx.state.view === 'appearance') ctx.refreshView();
    if (['socialPos'].includes(k) && ctx.state.view === 'editor') { /* subtitle only */ }
    return;
  }
  const bl = findBlock(t.dataset.bkSet); if (!bl) return;
  bl[t.dataset.k] = t.dataset.v;
  if (t.dataset.k === 'thumb' && !['glyph', 'brand', 'emoji', 'image'].includes(t.dataset.v)) bl.thumbV = '';
  if (t.dataset.k === 'thumb' && t.dataset.v === 'glyph' && !LP.GLYPH_KEYS.includes(bl.thumbV)) bl.thumbV = 'star';
  if (t.dataset.k === 'thumb' && t.dataset.v === 'brand' && !LP.BRAND_KEYS.includes(bl.thumbV)) bl.thumbV = LP.detectPlatform(bl.u) || 'youtube';
  if (t.dataset.k === 'thumb' && t.dataset.v === 'emoji') bl.thumbV = '🔥';
  if (t.dataset.k === 'thumb' && t.dataset.v === 'image') bl.thumbV = '';
  ctx.touch(); refreshCard(bl.id);
});
function toastUndo(msg) {
  const wrap = document.querySelector('.toast-wrap') || (() => { const w = document.createElement('div'); w.className = 'toast-wrap'; document.body.appendChild(w); return w; })();
  const el = document.createElement('div'); el.className = 'toast';
  el.innerHTML = `${icon('trash')}<span>${esc(msg)}</span><button class="btn sm" style="margin-inline-start:10px">تراجع</button>`;
  el.querySelector('button').onclick = () => { el.remove(); undo(); };
  wrap.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = '.25s'; setTimeout(() => el.remove(), 260); }, 5200);
}

export function registerActions(table) { Object.assign(table, actions); }
export const studioCommands = [
  ['editor', 'المحرر: أضف رابطًا أو عنصرًا'], ['appearance', 'المظهر: القوالب والألوان والخطوط'],
  ['audience', 'الجمهور: المشتركون والرسائل'], ['analytics', 'التحليلات: النقرات والزيارات']
];
export { openLibrary, openTemplates, openQrModal, addBlock, loadStats };
