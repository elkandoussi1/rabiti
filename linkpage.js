/* Rabiti link page: one renderer for the public page and the dashboard live preview.
 * Everything under draft.design is PUBLIC (it is published as-is). Never put secrets there.
 * Locked links keep their real URL in draft.vault (private) and publish only ciphertext. */
import { BRANDS, GLYPHS } from './icons.js';
import { qrSvg, qrPng } from './qr.js';

/* ============================== helpers ============================== */
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const attr = (v) => esc(v).replace(/`/g, '&#96;');
const uid = (p = '') => p + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const arr = (v) => (Array.isArray(v) ? v : []);
const num = (v, d, min, max) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
const pick = (v, list, d) => (list.includes(v) ? v : d);
const isHex = (v) => /^#[0-9a-f]{6}$/i.test(String(v || ''));
const hex = (v, d) => (isHex(v) ? String(v).toLowerCase() : d);

export function safeHref(u) {
  const s = String(u || '').trim();
  if (/^https?:\/\/[^\s<>"]+$/i.test(s)) return s;
  if (/^mailto:[^\s<>"]+$/i.test(s)) return s;
  if (/^tel:[+0-9 ()-]{3,}$/i.test(s)) return s.replace(/\s/g, '');
  if (/^sms:[+0-9]{3,}/i.test(s)) return s;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/[^\s<>"]*)?$/i.test(s)) return 'https://' + s;
  return '';
}
export function safeImg(u) {
  const s = String(u || '').trim();
  if (/^https:\/\/[^\s<>"]+$/i.test(s)) return s;
  if (/^data:image\/(png|jpe?g|webp|gif|svg\+xml);base64,[a-z0-9+/=]+$/i.test(s)) return s;
  return '';
}
const cssUrl = (u) => { const s = safeImg(u); return s ? `url("${s.replace(/["\\\n]/g, '')}")` : 'none'; };

function rgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function lum(h) {
  return rgb(h).map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; })
    .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
}
export const onColor = (h) => (lum(hex(h, '#000000')) > 0.42 ? '#141824' : '#ffffff');
const alpha = (h, a) => { const [r, g, b] = rgb(hex(h, '#000000')); return `rgba(${r},${g},${b},${a})`; };

/* ============================== icons ============================== */
export const brandSvg = (key, cls = '') => {
  const b = BRANDS[key];
  if (!b) return '';
  return `<svg class="ico ${cls}" viewBox="${b.vb}" fill="currentColor" aria-hidden="true">${b.d}</svg>`;
};
export const glyphSvg = (name, cls = '') => {
  const g = GLYPHS[name] || GLYPHS.link;
  return `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${g}</svg>`;
};
export const BRAND_KEYS = Object.keys(BRANDS);
export const GLYPH_KEYS = Object.keys(GLYPHS);
export const brandName = (k) => BRANDS[k]?.n || '';
export const brandColor = (k) => BRANDS[k]?.c || '';

/* Contact pseudo-platforms used by social icons. */
export const CONTACTS = {
  email: { n: 'البريد', g: 'mail', ph: 'you@example.com' },
  phone: { n: 'الهاتف', g: 'phone', ph: '+212600000000' },
  sms: { n: 'رسالة SMS', g: 'message-square', ph: '+212600000000' },
  website: { n: 'موقع', g: 'globe', ph: 'https://example.com' },
  location: { n: 'الموقع الجغرافي', g: 'map-pin', ph: 'https://maps.app.goo.gl/…' }
};

const BRAND_RX = Object.entries(BRANDS).map(([k, b]) => [k, new RegExp('(^|[/.])(' + b.m + ')', 'i')]);
export function detectPlatform(u) {
  const s = String(u || '').trim();
  if (!s) return '';
  if (/^mailto:/i.test(s) || /^[^@\s/]+@[^@\s/]+\.[a-z]{2,}$/i.test(s)) return 'email';
  if (/^tel:/i.test(s)) return 'phone';
  if (/^sms:/i.test(s)) return 'sms';
  const host = s.replace(/^[a-z]+:\/\//i, '');
  for (const [k, rx] of BRAND_RX) if (rx.test(host)) return k;
  return '';
}
/* Turn what a person types (handle, number, email) into a link for a platform. */
export function platformHref(p, raw) {
  const v = String(raw || '').trim();
  if (!v) return '';
  if (/^(https?:|mailto:|tel:|sms:)/i.test(v)) return safeHref(v);
  const h = v.replace(/^@/, '');
  const digits = v.replace(/[^0-9+]/g, '');
  const map = {
    email: () => `mailto:${v}`, phone: () => `tel:${digits}`, sms: () => `sms:${digits}`,
    whatsapp: () => `https://wa.me/${digits.replace(/^\+/, '')}`, telegram: () => `https://t.me/${h}`,
    instagram: () => `https://instagram.com/${h}`, tiktok: () => `https://www.tiktok.com/@${h}`,
    x: () => `https://x.com/${h}`, youtube: () => `https://www.youtube.com/@${h}`, facebook: () => `https://facebook.com/${h}`,
    snapchat: () => `https://www.snapchat.com/add/${h}`, threads: () => `https://www.threads.net/@${h}`,
    github: () => `https://github.com/${h}`, linkedin: () => `https://www.linkedin.com/in/${h}`,
    pinterest: () => `https://pinterest.com/${h}`, twitch: () => `https://twitch.tv/${h}`, kick: () => `https://kick.com/${h}`,
    behance: () => `https://www.behance.net/${h}`, dribbble: () => `https://dribbble.com/${h}`, medium: () => `https://medium.com/@${h}`,
    patreon: () => `https://patreon.com/${h}`, kofi: () => `https://ko-fi.com/${h}`, buymeacoffee: () => `https://buymeacoffee.com/${h}`,
    paypal: () => `https://paypal.me/${h}`, discord: () => `https://discord.gg/${h}`, reddit: () => `https://reddit.com/u/${h}`,
    soundcloud: () => `https://soundcloud.com/${h}`, bluesky: () => `https://bsky.app/profile/${h}`, messenger: () => `https://m.me/${h}`
  };
  return safeHref(map[p] ? map[p]() : v);
}

/* ============================== fonts ============================== */
/* [id, label, Google family, weights, script, mood] */
export const FONTS = [
  ['readex', 'Readex Pro', 'Readex Pro', '400;500;600;700', 'ar', 'حديث'],
  ['reem-kufi', 'ريم كوفي', 'Reem Kufi', '400;500;600;700', 'ar', 'كوفي هندسي'],
  ['cairo', 'القاهرة', 'Cairo', '400;600;700;800', 'ar', 'عصري'],
  ['tajawal', 'تجوال', 'Tajawal', '400;500;700;800', 'ar', 'نظيف'],
  ['ibm', 'IBM Plex عربي', 'IBM Plex Sans Arabic', '400;500;600;700', 'ar', 'تقني'],
  ['almarai', 'المراعي', 'Almarai', '400;700;800', 'ar', 'بسيط'],
  ['noto-kufi', 'نوتو كوفي', 'Noto Kufi Arabic', '400;500;600;700;800', 'ar', 'كوفي'],
  ['noto-naskh', 'نوتو نسخ', 'Noto Naskh Arabic', '400;500;600;700', 'ar', 'نسخ'],
  ['amiri', 'أميري', 'Amiri', '400;700', 'ar', 'كلاسيكي'],
  ['scheherazade', 'شهرزاد', 'Scheherazade New', '400;700', 'ar', 'تراثي'],
  ['el-messiri', 'المسيري', 'El Messiri', '400;500;600;700', 'ar', 'أنيق'],
  ['markazi', 'مركزي', 'Markazi Text', '400;500;600;700', 'ar', 'صحفي'],
  ['aref-ruqaa', 'عارف رقعة', 'Aref Ruqaa', '400;700', 'ar', 'رقعة'],
  ['changa', 'تشانغا', 'Changa', '400;500;600;700;800', 'ar', 'جريء'],
  ['kufam', 'كوفام', 'Kufam', '400;500;600;700;800', 'ar', 'رياضي'],
  ['alexandria', 'الإسكندرية', 'Alexandria', '400;500;600;700;800', 'ar', 'هندسي'],
  ['rubik', 'روبيك', 'Rubik', '400;500;600;700;800', 'ar', 'ودود'],
  ['baloo', 'بالو', 'Baloo Bhaijaan 2', '400;500;600;700;800', 'ar', 'مرح'],
  ['lemonada', 'ليمونادة', 'Lemonada', '400;500;600;700', 'ar', 'دائري'],
  ['mada', 'مدى', 'Mada', '400;500;700', 'ar', 'خفيف'],
  ['zain', 'زين', 'Zain', '400;700;800', 'ar', 'رشيق'],
  ['playpen', 'بلاي بن', 'Playpen Sans Arabic', '400;500;600;700', 'ar', 'يدوي'],
  ['marhey', 'مرحي', 'Marhey', '400;500;600;700', 'ar', 'عفوي'],
  ['mirza', 'ميرزا', 'Mirza', '400;700', 'ar', 'أدبي'],
  ['lalezar', 'لاله‌زار', 'Lalezar', '400', 'ar', 'عناوين'],
  ['rakkas', 'رقّاص', 'Rakkas', '400', 'ar', 'عناوين'],
  ['jomhuria', 'جمهورية', 'Jomhuria', '400', 'ar', 'ملصقات'],
  ['katibeh', 'كاتبة', 'Katibeh', '400', 'ar', 'زخرفي'],
  ['blaka', 'بلاكا', 'Blaka', '400', 'ar', 'قوطي'],
  ['inter', 'Inter', 'Inter', '400;500;600;700;800', 'latin', 'UI'],
  ['poppins', 'Poppins', 'Poppins', '400;500;600;700;800', 'latin', 'Geometric'],
  ['montserrat', 'Montserrat', 'Montserrat', '400;500;600;700;800', 'latin', 'Bold'],
  ['space-grotesk', 'Space Grotesk', 'Space Grotesk', '400;500;600;700', 'latin', 'Tech'],
  ['outfit', 'Outfit', 'Outfit', '400;500;600;700;800', 'latin', 'Clean'],
  ['playfair', 'Playfair Display', 'Playfair Display', '400;500;600;700;800', 'latin', 'Serif'],
  ['dm-serif', 'DM Serif Display', 'DM Serif Display', '400', 'latin', 'Display'],
  ['system', 'خط الجهاز', '', '', 'ar', 'أسرع تحميل']
].map(([id, label, family, weights, script, mood]) => ({ id, label, family, weights, script, mood }));
const FONT_MAP = Object.fromEntries(FONTS.map((f) => [f.id, f]));
export const fontStack = (id) => {
  const f = FONT_MAP[id];
  const sys = 'system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif';
  return f && f.family ? `"${f.family}",${sys}` : sys;
};
export const fontHref = (id) => {
  const f = FONT_MAP[id];
  if (!f || !f.family) return '';
  return `https://fonts.googleapis.com/css2?family=${encodeURIComponent(f.family).replace(/%20/g, '+')}${f.weights.includes(';') ? ':wght@' + f.weights : ''}&display=swap`;
};
export function loadFonts(ids, doc = document) {
  ids.filter(Boolean).forEach((id) => {
    const href = fontHref(id);
    if (!href || doc.querySelector(`link[data-font="${id}"]`)) return;
    const l = doc.createElement('link');
    l.rel = 'stylesheet'; l.href = href; l.dataset.font = id;
    doc.head.appendChild(l);
  });
}

/* ============================== appearance ============================== */
export const LAYOUTS = [['classic', 'كلاسيكي'], ['hero', 'غلاف وصورة'], ['side', 'جانبي'], ['poster', 'ملصق كبير'], ['minimal', 'بسيط']];
export const BG_TYPES = [['solid', 'لون'], ['gradient', 'تدرّج'], ['radial', 'هالة'], ['mesh', 'شبكي'], ['animated', 'متحرك'], ['image', 'صورة']];
export const PATTERNS = [['none', 'بدون'], ['zellige', 'زليج'], ['arabesque', 'أرابيسك'], ['dots', 'نقاط'], ['grid', 'شبكة'], ['lines', 'خطوط'], ['waves', 'أمواج'], ['stars', 'نجوم']];
export const EFFECTS = [['none', 'بدون'], ['particles', 'جزيئات'], ['stars', 'نجوم تلمع'], ['bubbles', 'فقاعات'], ['snow', 'ثلج'], ['fireflies', 'يراعات'], ['confetti', 'قصاصات']];
export const BTN_STYLES = [['fill', 'مصمت'], ['soft', 'ناعم'], ['outline', 'إطار'], ['glass', 'زجاجي'], ['shadow', 'ظل'], ['hard', 'ظل حاد'], ['neon', 'نيون'], ['gradient', 'متدرج'], ['underline', 'سطر']];
export const BTN_HOVERS = [['lift', 'ارتفاع'], ['grow', 'تكبير'], ['glow', 'توهج'], ['shine', 'لمعان'], ['none', 'بدون']];
export const AVATAR_SHAPES = [['circle', 'دائرة'], ['squircle', 'مربع ناعم'], ['square', 'مربع'], ['khatam', 'خاتم ثماني'], ['hexagon', 'سداسي'], ['arch', 'قوس'], ['blob', 'عضوي']];
export const AVATAR_RINGS = [['none', 'بدون'], ['solid', 'لون'], ['gradient', 'تدرّج'], ['spin', 'دوّار']];
export const SOCIAL_STYLES = [['plain', 'أيقونة'], ['circle', 'دائرة'], ['brand', 'ألوان المنصات'], ['square', 'مربع']];
export const ENTRANCES = [['rise', 'صعود'], ['fade', 'ظهور'], ['zoom', 'تكبير'], ['none', 'بدون']];
export const ANIMS = [['none', 'بدون'], ['pulse', 'نبض'], ['shake', 'اهتزاز'], ['glow', 'توهج'], ['bounce', 'قفز'], ['shine', 'لمعة']];

export const defaultLp = () => ({
  v: 1, preset: 'majorelle', layout: 'classic',
  bg: '#22307a', bg2: '#33449f', bg3: '#f2b705', text: '#ffffff', accent: '#f2b705', btnBg: '#ffffff', btnText: '#1d2766',
  bgType: 'solid', bgAngle: 165, bgImage: '', bgBlur: 0, bgDim: 35,
  pattern: 'zellige', patternOpacity: 9, effect: 'none',
  btnStyle: 'fill', btnRadius: 14, btnAlign: 'center', btnSize: 'md', btnHover: 'lift', btnIcons: 1,
  fontHead: 'reem-kufi', fontBody: 'readex', fontScale: 100,
  avatarShape: 'khatam', avatarSize: 108, avatarRing: 'solid', verified: 0, cover: '', coverHeight: 170,
  socialPos: 'top', socialStyle: 'plain', entrance: 'rise', width: 580,
  showShare: 1, showLang: 0, showFooter: 1, footerText: '', showBrand: 1,
  notice: '', noticeUrl: '', customCss: ''
});

/* Theme presets only touch colour, background, button, font and avatar keys. */
export const PRESETS = [
  { id: 'majorelle', name: 'ماجوريل', lp: { bg: '#22307a', bg2: '#33449f', bg3: '#f2b705', text: '#ffffff', accent: '#f2b705', btnBg: '#ffffff', btnText: '#1d2766', bgType: 'solid', pattern: 'zellige', patternOpacity: 9, effect: 'none', btnStyle: 'fill', btnRadius: 14, btnHover: 'lift', fontHead: 'reem-kufi', fontBody: 'readex', avatarShape: 'khatam', avatarRing: 'solid' } },
  { id: 'zellige', name: 'زليج فاس', lp: { bg: '#0d4b43', bg2: '#0a3a34', bg3: '#e9b44c', text: '#eaf4ee', accent: '#e9b44c', btnBg: '#eaf4ee', btnText: '#eaf4ee', bgType: 'radial', pattern: 'zellige', patternOpacity: 13, effect: 'none', btnStyle: 'outline', btnRadius: 6, btnHover: 'glow', fontHead: 'el-messiri', fontBody: 'ibm', avatarShape: 'arch', avatarRing: 'solid' } },
  { id: 'nasim', name: 'نسيم', lp: { bg: '#f4f7fc', bg2: '#dfe7f7', bg3: '#3d5afe', text: '#1b2333', accent: '#3d5afe', btnBg: '#ffffff', btnText: '#1b2333', bgType: 'radial', pattern: 'none', effect: 'none', btnStyle: 'shadow', btnRadius: 16, btnHover: 'lift', fontHead: 'tajawal', fontBody: 'tajawal', avatarShape: 'circle', avatarRing: 'gradient' } },
  { id: 'layl', name: 'ليل', lp: { bg: '#13151d', bg2: '#1d2131', bg3: '#8ab4ff', text: '#eef1f7', accent: '#8ab4ff', btnBg: '#222738', btnText: '#eef1f7', bgType: 'gradient', pattern: 'none', effect: 'stars', btnStyle: 'soft', btnRadius: 12, btnHover: 'glow', fontHead: 'ibm', fontBody: 'ibm', avatarShape: 'squircle', avatarRing: 'none' } },
  { id: 'shafaq', name: 'شفق', lp: { bg: '#1a1240', bg2: '#0e7c86', bg3: '#c2367a', text: '#ffffff', accent: '#7cf5e0', btnBg: '#ffffff', btnText: '#ffffff', bgType: 'animated', pattern: 'none', effect: 'particles', btnStyle: 'glass', btnRadius: 18, btnHover: 'grow', fontHead: 'changa', fontBody: 'changa', avatarShape: 'circle', avatarRing: 'spin' } },
  { id: 'ghurub', name: 'غروب', lp: { bg: '#ff7e5f', bg2: '#9b2c77', bg3: '#ffe29a', text: '#ffffff', accent: '#ffe29a', btnBg: '#ffffff', btnText: '#8a2466', bgType: 'gradient', pattern: 'none', effect: 'none', btnStyle: 'fill', btnRadius: 40, btnHover: 'grow', fontHead: 'lalezar', fontBody: 'cairo', avatarShape: 'circle', avatarRing: 'solid' } },
  { id: 'waraq', name: 'ورق', lp: { bg: '#ecebe4', bg2: '#ecebe4', bg3: '#ff5c39', text: '#1e1e1e', accent: '#ff5c39', btnBg: '#ffffff', btnText: '#1e1e1e', bgType: 'solid', pattern: 'grid', patternOpacity: 7, effect: 'none', btnStyle: 'hard', btnRadius: 6, btnHover: 'lift', fontHead: 'noto-kufi', fontBody: 'noto-kufi', avatarShape: 'square', avatarRing: 'none' } },
  { id: 'neon', name: 'نيون', lp: { bg: '#0a0f1e', bg2: '#101a33', bg3: '#ff2e88', text: '#e6fffb', accent: '#00f5d4', btnBg: '#00f5d4', btnText: '#00f5d4', bgType: 'radial', pattern: 'none', effect: 'particles', btnStyle: 'neon', btnRadius: 12, btnHover: 'glow', fontHead: 'kufam', fontBody: 'kufam', avatarShape: 'hexagon', avatarRing: 'gradient' } },
  { id: 'halwa', name: 'حلوى', lp: { bg: '#ffd6e8', bg2: '#e2d5ff', bg3: '#ff6fa8', text: '#4a2c5e', accent: '#ff6fa8', btnBg: '#ffffff', btnText: '#4a2c5e', bgType: 'gradient', pattern: 'none', effect: 'bubbles', btnStyle: 'fill', btnRadius: 40, btnHover: 'grow', fontHead: 'baloo', fontBody: 'baloo', avatarShape: 'blob', avatarRing: 'solid' } },
  { id: 'sahra', name: 'صحراء', lp: { bg: '#ead5b3', bg2: '#d9a86c', bg3: '#b4471c', text: '#3b2414', accent: '#b4471c', btnBg: '#fff8ee', btnText: '#3b2414', bgType: 'gradient', pattern: 'arabesque', patternOpacity: 9, effect: 'none', btnStyle: 'fill', btnRadius: 10, btnHover: 'lift', fontHead: 'aref-ruqaa', fontBody: 'markazi', avatarShape: 'arch', avatarRing: 'solid' } },
  { id: 'muhit', name: 'محيط', lp: { bg: '#0f4c81', bg2: '#1fa2c3', bg3: '#9be7ff', text: '#ffffff', accent: '#9be7ff', btnBg: '#ffffff', btnText: '#ffffff', bgType: 'gradient', pattern: 'waves', patternOpacity: 8, effect: 'bubbles', btnStyle: 'glass', btnRadius: 16, btnHover: 'lift', fontHead: 'alexandria', fontBody: 'alexandria', avatarShape: 'circle', avatarRing: 'solid' } },
  { id: 'dhahabi', name: 'ذهبي', lp: { bg: '#1a1712', bg2: '#2a241a', bg3: '#d4af37', text: '#f3e6c4', accent: '#d4af37', btnBg: '#d4af37', btnText: '#d4af37', bgType: 'radial', pattern: 'lines', patternOpacity: 5, effect: 'none', btnStyle: 'outline', btnRadius: 2, btnHover: 'shine', fontHead: 'amiri', fontBody: 'amiri', avatarShape: 'circle', avatarRing: 'solid' } },
  { id: 'zujaj', name: 'زجاج', lp: { bg: '#6a5ae0', bg2: '#ff8fb1', bg3: '#44d7b6', text: '#ffffff', accent: '#ffffff', btnBg: '#ffffff', btnText: '#ffffff', bgType: 'mesh', pattern: 'none', effect: 'none', btnStyle: 'glass', btnRadius: 20, btnHover: 'lift', fontHead: 'rubik', fontBody: 'rubik', avatarShape: 'squircle', avatarRing: 'none' } },
  { id: 'ahadi', name: 'أحادي', lp: { bg: '#ffffff', bg2: '#f1f1f1', bg3: '#1c1c1c', text: '#1c1c1c', accent: '#1c1c1c', btnBg: '#1c1c1c', btnText: '#ffffff', bgType: 'solid', pattern: 'none', effect: 'none', btnStyle: 'fill', btnRadius: 0, btnHover: 'lift', fontHead: 'alexandria', fontBody: 'ibm', avatarShape: 'square', avatarRing: 'none' } },
  { id: 'ghaba', name: 'غابة', lp: { bg: '#1f3b2c', bg2: '#3e6b48', bg3: '#c6e377', text: '#f0f7ee', accent: '#c6e377', btnBg: '#2b4f3a', btnText: '#f0f7ee', bgType: 'gradient', pattern: 'none', effect: 'fireflies', btnStyle: 'soft', btnRadius: 14, btnHover: 'glow', fontHead: 'changa', fontBody: 'tajawal', avatarShape: 'blob', avatarRing: 'solid' } },
  { id: 'thalj', name: 'ثلج', lp: { bg: '#dcebfa', bg2: '#f7fbff', bg3: '#4f9be8', text: '#1c3a5a', accent: '#4f9be8', btnBg: '#ffffff', btnText: '#1c3a5a', bgType: 'gradient', pattern: 'none', effect: 'snow', btnStyle: 'shadow', btnRadius: 14, btnHover: 'lift', fontHead: 'mada', fontBody: 'mada', avatarShape: 'circle', avatarRing: 'gradient' } }
];
export const PRESET_KEYS = ['bg', 'bg2', 'bg3', 'text', 'accent', 'btnBg', 'btnText', 'bgType', 'pattern', 'patternOpacity', 'effect', 'btnStyle', 'btnRadius', 'btnHover', 'fontHead', 'fontBody', 'avatarShape', 'avatarRing'];

export function normalizeLp(raw) {
  const d = defaultLp();
  const j = obj(raw);
  const s = (k, list) => pick(j[k], list.map((x) => x[0]), d[k]);
  return {
    v: 1,
    preset: typeof j.preset === 'string' ? j.preset.slice(0, 30) : d.preset,
    layout: s('layout', LAYOUTS),
    bg: hex(j.bg, d.bg), bg2: hex(j.bg2, d.bg2), bg3: hex(j.bg3, d.bg3), text: hex(j.text, d.text), accent: hex(j.accent, d.accent),
    btnBg: hex(j.btnBg, d.btnBg), btnText: hex(j.btnText, d.btnText),
    bgType: s('bgType', BG_TYPES), bgAngle: num(j.bgAngle, d.bgAngle, 0, 360), bgImage: safeImg(j.bgImage), bgBlur: num(j.bgBlur, 0, 0, 30), bgDim: num(j.bgDim, d.bgDim, 0, 90),
    pattern: s('pattern', PATTERNS), patternOpacity: num(j.patternOpacity, d.patternOpacity, 2, 40), effect: s('effect', EFFECTS),
    btnStyle: s('btnStyle', BTN_STYLES), btnRadius: num(j.btnRadius, d.btnRadius, 0, 40), btnAlign: pick(j.btnAlign, ['center', 'start'], 'center'),
    btnSize: pick(j.btnSize, ['sm', 'md', 'lg'], 'md'), btnHover: s('btnHover', BTN_HOVERS), btnIcons: j.btnIcons === 0 ? 0 : 1,
    fontHead: FONT_MAP[j.fontHead] ? j.fontHead : d.fontHead, fontBody: FONT_MAP[j.fontBody] ? j.fontBody : d.fontBody, fontScale: num(j.fontScale, 100, 85, 125),
    avatarShape: s('avatarShape', AVATAR_SHAPES), avatarSize: num(j.avatarSize, d.avatarSize, 64, 180), avatarRing: s('avatarRing', AVATAR_RINGS),
    verified: j.verified ? 1 : 0, cover: safeImg(j.cover), coverHeight: num(j.coverHeight, d.coverHeight, 90, 320),
    socialPos: pick(j.socialPos, ['top', 'bottom', 'none'], 'top'), socialStyle: s('socialStyle', SOCIAL_STYLES),
    entrance: s('entrance', ENTRANCES), width: num(j.width, 580, 420, 760),
    showShare: j.showShare === 0 ? 0 : 1, showLang: j.showLang ? 1 : 0, showFooter: j.showFooter === 0 ? 0 : 1,
    footerText: String(j.footerText || '').slice(0, 160), showBrand: j.showBrand === 0 ? 0 : 1,
    notice: String(j.notice || '').slice(0, 160), noticeUrl: String(j.noticeUrl || '').slice(0, 500),
    customCss: String(j.customCss || '').slice(0, 8000)
  };
}
export function applyPreset(lp, id) {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) return lp;
  const out = { ...lp };
  PRESET_KEYS.forEach((k) => { if (k in p.lp) out[k] = p.lp[k]; });
  if (!('patternOpacity' in p.lp)) out.patternOpacity = 9;
  out.preset = id;
  return out;
}

/* ============================== blocks ============================== */
export const BLOCKS = {
  link: { n: 'رابط', g: 'link', d: 'زر يقود إلى أي موقع أو حساب' },
  header: { n: 'عنوان قسم', g: 'layers', d: 'يفصل الروابط إلى مجموعات' },
  text: { n: 'نص', g: 'file-text', d: 'فقرة تعريف أو إعلان قصير' },
  image: { n: 'صورة', g: 'image', d: 'صورة أو بانر مع رابط اختياري' },
  gallery: { n: 'معرض صور', g: 'images', d: 'شريط صور قابل للسحب' },
  video: { n: 'فيديو', g: 'video', d: 'يوتيوب، فيميو، تيك توك، إنستغرام' },
  music: { n: 'موسيقى وبودكاست', g: 'headphones', d: 'سبوتيفاي، ساوندكلاود، آبل ميوزك، ديزر' },
  products: { n: 'منتجات المتجر', g: 'shopping-bag', d: 'بطاقات من منتجاتك مع زر الشراء' },
  subscribe: { n: 'اشتراك بالبريد', g: 'mail', d: 'اجمع بريد متابعيك' },
  contact: { n: 'نموذج تواصل', g: 'message-square', d: 'رسائل تصلك في لوحة التحكم' },
  countdown: { n: 'عدّ تنازلي', g: 'hourglass', d: 'لإطلاق أو بث أو عرض محدود' },
  faq: { n: 'أسئلة شائعة', g: 'circle-help', d: 'أسئلة وأجوبة قابلة للطي' },
  map: { n: 'خريطة', g: 'map', d: 'موقعك على خرائط جوجل' },
  vcard: { n: 'حفظ جهة الاتصال', g: 'contact', d: 'زر يحفظ رقمك وبريدك في الهاتف' },
  quote: { n: 'اقتباس', g: 'quote', d: 'شهادة أو حكمة أو رأي عميل' },
  socials: { n: 'أيقونات التواصل', g: 'share2', d: 'صف أيقونات منصاتك في أي مكان' },
  divider: { n: 'فاصل', g: 'minus', d: 'خط أو زخرفة أو مسافة' }
};
const BLOCK_DEFAULTS = {
  link: { t: '', u: '', sub: '', thumb: 'auto', thumbV: '', style: 'button', img: '', anim: 'none', badge: '', sensitive: 0, lock: null },
  header: { t: 'قسم جديد', align: 'center' },
  text: { t: '', align: 'center', box: 0 },
  image: { src: '', u: '', alt: '', ratio: 'auto', caption: '' },
  gallery: { imgs: [], ratio: '1/1' },
  video: { u: '', t: '' },
  music: { u: '', t: '', size: 'compact' },
  products: { t: 'من متجري', ids: [], limit: 4, style: 'grid', cta: 'زيارة المتجر' },
  subscribe: { t: 'اشترك في النشرة', sub: 'جديد الدروس والموارد في بريدك.', btn: 'اشترك', done: 'شكرًا! تم تسجيل اشتراكك.', name: 0 },
  contact: { t: 'راسلني', sub: '', btn: 'إرسال', done: 'وصلت رسالتك، سأرد قريبًا.', phone: 0 },
  countdown: { t: '', to: '', done: 'بدأ الحدث!', u: '' },
  faq: { t: 'أسئلة شائعة', items: [] },
  map: { q: '', t: '' },
  vcard: { t: 'احفظ جهة الاتصال', name: '', org: '', phone: '', email: '', url: '', note: '' },
  quote: { t: '', by: '' },
  socials: {},
  divider: { style: 'line' }
};
export function newBlock(type, extra = {}) {
  return normalizeBlock({ id: uid('blk_'), type, on: 1, ...structuredCloneSafe(BLOCK_DEFAULTS[type] || {}), ...extra });
}
function structuredCloneSafe(v) { return JSON.parse(JSON.stringify(v)); }
const str = (v, max) => String(v ?? '').slice(0, max);
export function normalizeBlock(raw) {
  const j = obj(raw);
  const type = BLOCKS[j.type] ? j.type : 'link';
  const base = { id: str(j.id, 40) || uid('blk_'), type, on: j.on === 0 || j.on === '0' ? 0 : 1, from: str(j.from, 20), to: str(j.to, 20) };
  const d = BLOCK_DEFAULTS[type];
  switch (type) {
    case 'link': {
      const lock = j.lock && j.lock.ct ? { salt: str(j.lock.salt, 64), iv: str(j.lock.iv, 64), ct: str(j.lock.ct, 4000), hint: str(j.lock.hint, 80) } : null;
      return { ...base, t: str(j.t, 120), u: lock ? '' : str(j.u, 2000), sub: str(j.sub, 140), thumb: pick(j.thumb, ['auto', 'brand', 'glyph', 'emoji', 'image', 'none'], 'auto'), thumbV: str(j.thumbV, 300000), style: pick(j.style, ['button', 'card', 'tile'], 'button'), img: safeImg(j.img), anim: pick(j.anim, ANIMS.map((a) => a[0]), 'none'), badge: str(j.badge, 24), sensitive: j.sensitive ? 1 : 0, lock };
    }
    case 'header': return { ...base, t: str(j.t, 120), align: pick(j.align, ['center', 'start'], 'center') };
    case 'text': return { ...base, t: str(j.t, 2000), align: pick(j.align, ['center', 'start'], 'center'), box: j.box ? 1 : 0 };
    case 'image': return { ...base, src: safeImg(j.src), u: str(j.u, 2000), alt: str(j.alt, 140), ratio: pick(j.ratio, ['auto', '1/1', '16/9', '4/5', '3/1'], 'auto'), caption: str(j.caption, 200) };
    case 'gallery': return { ...base, imgs: arr(j.imgs).map((x) => ({ src: safeImg(obj(x).src || x), u: str(obj(x).u, 2000) })).filter((x) => x.src).slice(0, 12), ratio: pick(j.ratio, ['1/1', '4/5', '16/9'], '1/1') };
    case 'video': return { ...base, u: str(j.u, 500), t: str(j.t, 120) };
    case 'music': return { ...base, u: str(j.u, 500), t: str(j.t, 120), size: pick(j.size, ['compact', 'large'], 'compact') };
    case 'products': return { ...base, t: str(j.t, 80), ids: arr(j.ids).map((x) => str(x, 40)).slice(0, 24), limit: num(j.limit, 4, 1, 24), style: pick(j.style, ['grid', 'list', 'carousel'], 'grid'), cta: str(j.cta, 40) };
    case 'subscribe': return { ...base, t: str(j.t, 80), sub: str(j.sub, 200), btn: str(j.btn, 30) || d.btn, done: str(j.done, 140) || d.done, name: j.name ? 1 : 0 };
    case 'contact': return { ...base, t: str(j.t, 80), sub: str(j.sub, 200), btn: str(j.btn, 30) || d.btn, done: str(j.done, 140) || d.done, phone: j.phone ? 1 : 0 };
    case 'countdown': return { ...base, t: str(j.t, 100), to: str(j.to, 25), done: str(j.done, 100), u: str(j.u, 2000) };
    case 'faq': return { ...base, t: str(j.t, 80), items: arr(j.items).map((x) => ({ q: str(obj(x).q, 200), a: str(obj(x).a, 1200) })).filter((x) => x.q || x.a).slice(0, 30) };
    case 'map': return { ...base, q: str(j.q, 200), t: str(j.t, 100) };
    case 'vcard': return { ...base, t: str(j.t, 60) || d.t, name: str(j.name, 80), org: str(j.org, 80), phone: str(j.phone, 30), email: str(j.email, 120), url: str(j.url, 300), note: str(j.note, 200) };
    case 'quote': return { ...base, t: str(j.t, 600), by: str(j.by, 80) };
    case 'socials': return { ...base };
    case 'divider': return { ...base, style: pick(j.style, ['line', 'dots', 'space', 'zellige', 'wave'], 'line') };
    default: return base;
  }
}
export const normalizeSocials = (list) => arr(list).map((s) => ({ id: str(obj(s).id, 40) || uid('soc_'), p: (BRANDS[s.p] || CONTACTS[s.p]) ? s.p : 'website', u: str(s.u, 500), on: s.on === 0 ? 0 : 1 })).slice(0, 30);

/* Pull the public page model out of a draft or a published payload. */
export function pageModel(src) {
  const s = obj(src);
  const design = obj(s.design);
  return {
    lang: ['ar', 'en', 'fr'].includes(s.lang) ? s.lang : 'ar',
    profile: { name: str(s.profile?.name, 80), bio: str(s.profile?.bio, 400), avatar: safeImg(s.profile?.avatar), location: str(s.profile?.location, 80) },
    lp: normalizeLp(design.lp),
    blocks: arr(design.blocks).map(normalizeBlock),
    socials: normalizeSocials(design.socials),
    products: arr(s.products).filter((p) => p && p.id && p.on !== 0),
    currency: s.shop?.currency || 'MAD'
  };
}

/* ============================== video / music / map embeds ============================== */
export function videoEmbed(u) {
  const s = String(u || '').trim();
  let m = s.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{6,20})/);
  if (m) return { kind: 'youtube', id: m[1], src: `https://www.youtube-nocookie.com/embed/${m[1]}?autoplay=1&rel=0`, thumb: `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg`, ratio: /shorts\//.test(s) ? '9/16' : '16/9' };
  m = s.match(/vimeo\.com\/(?:video\/)?(\d{5,12})/);
  if (m) return { kind: 'vimeo', id: m[1], src: `https://player.vimeo.com/video/${m[1]}?autoplay=1`, thumb: '', ratio: '16/9' };
  m = s.match(/tiktok\.com\/@[^/]+\/video\/(\d{8,25})/);
  if (m) return { kind: 'tiktok', id: m[1], src: `https://www.tiktok.com/player/v1/${m[1]}?autoplay=1`, thumb: '', ratio: '9/16' };
  m = s.match(/instagram\.com\/(?:p|reel|reels)\/([A-Za-z0-9_-]{5,20})/);
  if (m) return { kind: 'instagram', id: m[1], src: `https://www.instagram.com/p/${m[1]}/embed`, thumb: '', ratio: '4/5' };
  return null;
}
export function musicEmbed(u, size = 'compact') {
  const s = String(u || '').trim();
  let m = s.match(/open\.spotify\.com\/(?:intl-[a-z]+\/)?(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]{10,40})/);
  if (m) return { kind: 'spotify', src: `https://open.spotify.com/embed/${m[1]}/${m[2]}`, h: size === 'large' || !['track', 'episode'].includes(m[1]) ? 352 : 152 };
  if (/^https:\/\/(www\.|m\.)?soundcloud\.com\//i.test(s)) return { kind: 'soundcloud', src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(s)}&visual=${size === 'large'}&hide_related=true&show_comments=false`, h: size === 'large' ? 320 : 166 };
  m = s.match(/^https:\/\/music\.apple\.com\/(.+)$/i);
  if (m) return { kind: 'applemusic', src: `https://embed.music.apple.com/${m[1]}`, h: size === 'large' ? 450 : 175 };
  m = s.match(/deezer\.com\/(?:[a-z]{2}\/)?(track|album|playlist|episode|show)\/(\d+)/);
  if (m) return { kind: 'deezer', src: `https://widget.deezer.com/widget/auto/${m[1]}/${m[2]}`, h: size === 'large' ? 380 : 152 };
  return null;
}
export const mapEmbed = (q) => `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=14&output=embed`;

/* ============================== locked links (AES-GCM + PBKDF2) ============================== */
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function lockKey(code, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(code)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function lockUrl(url, code, hint = '') {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await lockKey(code, salt);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(url));
  return { salt: b64(salt), iv: b64(iv), ct: b64(ct), hint: String(hint || '').slice(0, 80) };
}
export async function unlockUrl(lock, code) {
  const key = await lockKey(code, unb64(lock.salt));
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(lock.iv) }, key, unb64(lock.ct));
  return new TextDecoder().decode(pt);
}

/* ============================== strings ============================== */
const STR = {
  ar: { share: 'مشاركة', copy: 'نسخ الرابط', copied: 'تم نسخ الرابط', scan: 'امسح الرمز لفتح الصفحة', dlqr: 'تنزيل QR', shareVia: 'شارك عبر', close: 'إغلاق', email: 'بريدك الإلكتروني', name: 'الاسم', phone: 'الهاتف', message: 'رسالتك', invalidEmail: 'اكتب بريدًا صحيحًا', sensitive: 'محتوى حساس', sensitiveText: 'قد لا يناسب هذا الرابط الجميع. هل تريد المتابعة؟', cont: 'متابعة', back: 'رجوع', locked: 'رابط محمي', enterCode: 'أدخل الرمز لفتح الرابط', unlock: 'فتح', wrongCode: 'الرمز غير صحيح', d: 'يوم', h: 'ساعة', m: 'دقيقة', s: 'ثانية', shop: 'المتجر', free: 'مجاني', play: 'تشغيل', openMap: 'فتح في الخرائط', sending: 'جارٍ الإرسال…', failed: 'تعذّر الإرسال، حاول مجددًا', scheduled: 'مجدول', hidden: 'مخفي', made: 'صُنعت بـ رابطي', notConfigured: 'سيعمل هذا الزر بعد النشر' },
  en: { share: 'Share', copy: 'Copy link', copied: 'Link copied', scan: 'Scan to open this page', dlqr: 'Download QR', shareVia: 'Share via', close: 'Close', email: 'Your email', name: 'Name', phone: 'Phone', message: 'Your message', invalidEmail: 'Enter a valid email', sensitive: 'Sensitive content', sensitiveText: 'This link may not be suitable for everyone. Continue?', cont: 'Continue', back: 'Go back', locked: 'Protected link', enterCode: 'Enter the code to open this link', unlock: 'Unlock', wrongCode: 'Wrong code', d: 'days', h: 'hrs', m: 'min', s: 'sec', shop: 'Shop', free: 'Free', play: 'Play', openMap: 'Open in Maps', sending: 'Sending…', failed: 'Could not send, try again', scheduled: 'Scheduled', hidden: 'Hidden', made: 'Made with Rabiti', notConfigured: 'Works after publishing' },
  fr: { share: 'Partager', copy: 'Copier le lien', copied: 'Lien copié', scan: 'Scannez pour ouvrir la page', dlqr: 'Télécharger le QR', shareVia: 'Partager via', close: 'Fermer', email: 'Votre e-mail', name: 'Nom', phone: 'Téléphone', message: 'Votre message', invalidEmail: 'E-mail invalide', sensitive: 'Contenu sensible', sensitiveText: 'Ce lien peut ne pas convenir à tous. Continuer ?', cont: 'Continuer', back: 'Retour', locked: 'Lien protégé', enterCode: 'Entrez le code pour ouvrir ce lien', unlock: 'Ouvrir', wrongCode: 'Code incorrect', d: 'jours', h: 'h', m: 'min', s: 's', shop: 'Boutique', free: 'Gratuit', play: 'Lire', openMap: 'Ouvrir dans Maps', sending: 'Envoi…', failed: "Échec de l'envoi", scheduled: 'Programmé', hidden: 'Masqué', made: 'Créé avec Rabiti', notConfigured: 'Actif après publication' }
};

/* ============================== rendering ============================== */
const KHATAM = (() => {
  const pts = [];
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8 - Math.PI / 2;
    const r = i % 2 === 0 ? 50 : 50 * 0.7654;
    pts.push(`${(50 + r * Math.cos(a)).toFixed(2)}% ${(50 + r * Math.sin(a)).toFixed(2)}%`);
  }
  return `polygon(${pts.join(',')})`;
})();
const SHAPE_CLIP = { khatam: KHATAM, hexagon: 'polygon(25% 4%,75% 4%,100% 50%,75% 96%,25% 96%,0 50%)' };

export function patternSvg(kind, color) {
  const c = encodeURIComponent(color);
  const svg = {
    zellige: `<svg xmlns='http://www.w3.org/2000/svg' width='72' height='72' viewBox='0 0 72 72'><g fill='none' stroke='${c}' stroke-width='1.3'><path d='M36 10l7.6 18.4L62 36l-18.4 7.6L36 62l-7.6-18.4L10 36l18.4-7.6z'/><rect x='24' y='24' width='24' height='24' transform='rotate(45 36 36)'/><path d='M0 0l7.6 18.4L0 21M72 0l-7.6 18.4L72 21M0 72l7.6-18.4L0 51M72 72l-7.6-18.4L72 51M21 0l-2.6 7.6M51 0l2.6 7.6M21 72l-2.6-7.6M51 72l2.6-7.6'/></g></svg>`,
    arabesque: `<svg xmlns='http://www.w3.org/2000/svg' width='60' height='60' viewBox='0 0 60 60'><g fill='none' stroke='${c}' stroke-width='1.2'><circle cx='30' cy='30' r='15'/><circle cx='0' cy='30' r='15'/><circle cx='60' cy='30' r='15'/><circle cx='30' cy='0' r='15'/><circle cx='30' cy='60' r='15'/></g></svg>`,
    dots: `<svg xmlns='http://www.w3.org/2000/svg' width='22' height='22'><circle cx='3' cy='3' r='1.6' fill='${c}'/></svg>`,
    grid: `<svg xmlns='http://www.w3.org/2000/svg' width='28' height='28'><path d='M28 0H0v28' fill='none' stroke='${c}' stroke-width='1'/></svg>`,
    lines: `<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16'><path d='M-4 4l8-8M0 16L16 0M12 20l8-8' stroke='${c}' stroke-width='1.1'/></svg>`,
    waves: `<svg xmlns='http://www.w3.org/2000/svg' width='80' height='24' viewBox='0 0 80 24'><path d='M0 12c10 0 10-8 20-8s10 8 20 8 10-8 20-8 10 8 20 8' fill='none' stroke='${c}' stroke-width='1.4'/></svg>`,
    stars: `<svg xmlns='http://www.w3.org/2000/svg' width='90' height='90' viewBox='0 0 90 90'><g fill='${c}'><path d='M20 10l1.6 4.4L26 16l-4.4 1.6L20 22l-1.6-4.4L14 16l4.4-1.6z'/><path d='M66 52l1.2 3.3 3.3 1.2-3.3 1.2L66 61l-1.2-3.3-3.3-1.2 3.3-1.2z'/><circle cx='70' cy='18' r='1.2'/><circle cx='32' cy='70' r='1.4'/><circle cx='50' cy='36' r='.9'/></g></svg>`
  }[kind];
  return svg ? `url("data:image/svg+xml,${svg.replace(/"/g, "'").replace(/#/g, '%23').replace(/\n/g, '')}")` : 'none';
}

function cssVars(lp) {
  const btnFg = lp.btnText;
  const fills = {
    fill: [lp.btnBg, btnFg, 'transparent'],
    soft: [alpha(lp.btnBg, 0.82), btnFg, alpha(lp.text, 0.12)],
    outline: ['transparent', btnFg, lp.btnBg],
    glass: [alpha(lp.btnBg, 0.16), btnFg, alpha(lp.btnBg, 0.32)],
    shadow: [lp.btnBg, btnFg, 'transparent'],
    hard: [lp.btnBg, btnFg, lp.text],
    neon: [alpha(lp.btnBg, 0.06), btnFg, lp.btnBg],
    gradient: [`linear-gradient(120deg, ${lp.accent}, ${lp.bg3 === lp.accent ? lp.bg2 : lp.bg3})`, onColor(lp.accent), 'transparent'],
    underline: ['transparent', lp.text, alpha(lp.text, 0.35)]
  }[lp.btnStyle];
  const bg = {
    solid: lp.bg,
    gradient: `linear-gradient(${lp.bgAngle}deg, ${lp.bg}, ${lp.bg2})`,
    radial: `radial-gradient(120% 80% at 50% 0%, ${lp.bg2} 0%, ${lp.bg} 62%)`,
    mesh: `radial-gradient(at 12% 18%, ${lp.bg2} 0, transparent 52%), radial-gradient(at 88% 12%, ${lp.bg3} 0, transparent 50%), radial-gradient(at 70% 88%, ${lp.bg2} 0, transparent 55%), radial-gradient(at 18% 92%, ${lp.bg3} 0, transparent 45%), ${lp.bg}`,
    animated: `linear-gradient(${lp.bgAngle}deg, ${lp.bg}, ${lp.bg2}, ${lp.bg3}, ${lp.bg})`,
    image: lp.bgImage ? `${cssUrl(lp.bgImage)} center/cover no-repeat, ${lp.bg}` : lp.bg
  }[lp.bgType];
  const v = {
    '--lp-bg': lp.bg, '--lp-bg2': lp.bg2, '--lp-bg3': lp.bg3, '--lp-text': lp.text, '--lp-muted': alpha(lp.text, 0.72), '--lp-faint': alpha(lp.text, 0.14),
    '--lp-accent': lp.accent, '--lp-on-accent': onColor(lp.accent), '--lp-surface': alpha(lp.text, 0.07), '--lp-surface-2': alpha(lp.text, 0.12),
    '--lp-btn-bg': fills[0], '--lp-btn-fg': fills[1], '--lp-btn-bd': fills[2], '--lp-btn-solid': lp.btnBg, '--lp-btn-r': lp.btnRadius + 'px',
    '--lp-page': bg, '--lp-pattern': lp.pattern === 'none' ? 'none' : patternSvg(lp.pattern, lp.text), '--lp-pattern-o': (lp.patternOpacity / 100).toFixed(2),
    '--lp-blur': lp.bgBlur + 'px', '--lp-dim': (lp.bgType === 'image' && lp.bgImage ? lp.bgDim / 100 : 0).toFixed(2),
    '--lp-head': fontStack(lp.fontHead), '--lp-body': fontStack(lp.fontBody), '--lp-scale': (lp.fontScale / 100).toFixed(2),
    '--lp-av': lp.avatarSize + 'px', '--lp-cover-h': lp.coverHeight + 'px', '--lp-w': lp.width + 'px',
    '--lp-shadow-c': alpha(onColor(lp.bg) === '#ffffff' ? '#000000' : '#1b2333', onColor(lp.bg) === '#ffffff' ? 0.4 : 0.14)
  };
  return Object.entries(v).map(([k, val]) => `${k}:${val}`).join(';');
}

function thumbHTML(b, lp) {
  if (!lp.btnIcons && b.thumb === 'auto') return '';
  const p = detectPlatform(b.u);
  switch (b.thumb) {
    case 'none': return '';
    case 'emoji': return b.thumbV ? `<span class="lp-th lp-th-emoji" aria-hidden="true">${esc([...b.thumbV].slice(0, 2).join(''))}</span>` : '';
    case 'image': { const s = safeImg(b.thumbV); return s ? `<span class="lp-th lp-th-img"><img src="${attr(s)}" alt="" loading="lazy"></span>` : ''; }
    case 'glyph': return `<span class="lp-th">${glyphSvg(GLYPHS[b.thumbV] ? b.thumbV : 'link')}</span>`;
    case 'brand': return BRANDS[b.thumbV] ? `<span class="lp-th">${brandSvg(b.thumbV)}</span>` : '';
    default:
      if (b.lock) return `<span class="lp-th">${glyphSvg('lock')}</span>`;
      if (BRANDS[p]) return `<span class="lp-th">${brandSvg(p)}</span>`;
      if (CONTACTS[p]) return `<span class="lp-th">${glyphSvg(CONTACTS[p].g)}</span>`;
      return '';
  }
}

const inlineText = (t) => esc(t)
  .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
  .replace(/(^|[\s(])(https:\/\/[^\s<]+[^\s<.,)])/g, (m, pre, u) => `${pre}<a href="${u}" target="_blank" rel="noopener nofollow">${u.replace(/^https:\/\//, '').slice(0, 40)}</a>`)
  .replace(/\n/g, '<br>');

function isLive(b, now) {
  const from = b.from ? Date.parse(b.from) : NaN;
  const to = b.to ? Date.parse(b.to) : NaN;
  if (!Number.isNaN(from) && now < from) return false;
  if (!Number.isNaN(to) && now > to) return false;
  return true;
}

function socialsHTML(m, t) {
  const list = m.socials.filter((s) => s.on && (s.u || '').trim());
  if (!list.length) return '';
  return `<nav class="lp-socials lp-so-${m.lp.socialStyle}" aria-label="social">${list.map((s) => {
    const href = platformHref(s.p, s.u);
    const label = BRANDS[s.p]?.n || CONTACTS[s.p]?.n || s.p;
    const ic = BRANDS[s.p] ? brandSvg(s.p) : glyphSvg(CONTACTS[s.p]?.g || 'globe');
    const color = BRANDS[s.p]?.c || '';
    return href ? `<a href="${attr(href)}" target="_blank" rel="noopener me" aria-label="${attr(label)}" title="${attr(label)}" data-lp-track="social" data-id="${attr(s.id)}" style="${color ? `--brand:${color};--on-brand:${onColor(color)}` : ''}">${ic}</a>` : '';
  }).join('')}</nav>`;
}

function headerHTML(m, t, opts) {
  const { lp, profile } = m;
  const name = profile.name || (opts.mode === 'preview' ? 'اسمك هنا' : '');
  const initials = (name || 'R').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('');
  const clip = SHAPE_CLIP[lp.avatarShape];
  const av = `<div class="lp-av lp-av-${lp.avatarShape} lp-ring-${lp.avatarRing}" ${clip ? `style="clip-path:${clip}"` : ''}><div class="lp-av-in" ${clip ? `style="clip-path:${clip}"` : ''}>${profile.avatar ? `<img src="${attr(profile.avatar)}" alt="${attr(name)}">` : `<span>${esc(initials)}</span>`}</div></div>`;
  const badge = lp.verified ? `<span class="lp-verified" title="✓">${glyphSvg('badge-check')}</span>` : '';
  const socials = lp.socialPos === 'top' ? socialsHTML(m, t) : '';
  const loc = profile.location ? `<p class="lp-loc">${glyphSvg('map-pin')}<span>${esc(profile.location)}</span></p>` : '';
  const body = `<h1 class="lp-name">${esc(name)}${badge}</h1>${profile.bio ? `<p class="lp-bio">${inlineText(profile.bio)}</p>` : ''}${loc}`;
  if (lp.layout === 'poster') {
    return `<header class="lp-head lp-head-poster lp-in" style="--i:0"><div class="lp-poster">${profile.avatar ? `<img src="${attr(profile.avatar)}" alt="${attr(name)}">` : `<span>${esc(initials)}</span>`}</div><div class="lp-head-body">${body}${socials}</div></header>`;
  }
  if (lp.layout === 'hero') {
    return `<header class="lp-head lp-head-hero lp-in" style="--i:0"><div class="lp-cover" ${lp.cover ? `style="background-image:${attr(cssUrl(lp.cover))}"` : ''}></div>${av}<div class="lp-head-body">${body}${socials}</div></header>`;
  }
  if (lp.layout === 'side') {
    return `<header class="lp-head lp-head-side lp-in" style="--i:0">${av}<div class="lp-head-body">${body}${socials}</div></header>`;
  }
  return `<header class="lp-head lp-head-${lp.layout} lp-in" style="--i:0">${lp.layout === 'minimal' ? '' : av}<div class="lp-head-body">${body}${socials}</div></header>`;
}

function money(pr, cur, lang) {
  const n = Number(String(pr ?? '').replace(',', '.'));
  if (!n) return '';
  try { return new Intl.NumberFormat(lang === 'ar' ? 'ar-MA' : lang, { style: 'currency', currency: cur || 'MAD', maximumFractionDigits: 2 }).format(n); }
  catch { return `${n} ${cur}`; }
}

function blockHTML(b, m, t, opts, i) {
  const lp = m.lp;
  const pre = opts.mode === 'preview';
  const wrap = (inner, cls = '') => `<div class="lp-block lp-b-${b.type} ${cls} lp-in" style="--i:${i}" data-block="${attr(b.id)}">${inner}${pre && (!b.on || b.__sched) ? `<span class="lp-flag">${!b.on ? t.hidden : t.scheduled}</span>` : ''}</div>`;
  switch (b.type) {
    case 'link': {
      const href = b.lock ? '#' : safeHref(b.u);
      if (!href && !pre) return '';
      const th = thumbHTML(b, lp);
      const title = b.t || (BRANDS[detectPlatform(b.u)]?.n) || (pre ? 'رابط جديد' : b.u);
      const inner = `${th}<span class="lp-btn-txt"><b>${esc(title)}</b>${b.sub ? `<small>${esc(b.sub)}</small>` : ''}</span>${b.badge ? `<em class="lp-badge">${esc(b.badge)}</em>` : ''}`;
      const attrs = `href="${attr(href || '#')}" ${b.lock || b.sensitive ? `data-lp-gate="${attr(b.id)}"` : ''} target="_blank" rel="noopener" data-lp-track="link" data-id="${attr(b.id)}"`;
      if (b.style === 'card') {
        return wrap(`<a class="lp-card anim-${b.anim}" ${attrs}><span class="lp-card-media">${b.img ? `<img src="${attr(b.img)}" alt="" loading="lazy">` : `<span class="lp-card-ph">${th || glyphSvg('link')}</span>`}</span><span class="lp-card-body">${inner}</span></a>`);
      }
      return wrap(`<a class="lp-btn ${th ? 'has-th' : ''} anim-${b.anim}" ${attrs}>${inner}</a>`, b.style === 'tile' ? 'lp-half' : '');
    }
    case 'header': return wrap(`<h2 class="lp-h2" style="text-align:${b.align === 'start' ? 'start' : 'center'}">${esc(b.t)}</h2>`);
    case 'text': return b.t ? wrap(`<p class="lp-text ${b.box ? 'lp-boxed' : ''}" style="text-align:${b.align === 'start' ? 'start' : 'center'}">${inlineText(b.t)}</p>`) : (pre ? wrap('<p class="lp-text lp-muted">نص فارغ</p>') : '');
    case 'image': {
      if (!b.src) return pre ? wrap(`<div class="lp-ph">${glyphSvg('image')}</div>`) : '';
      const img = `<img src="${attr(b.src)}" alt="${attr(b.alt)}" loading="lazy" style="${b.ratio !== 'auto' ? `aspect-ratio:${b.ratio};object-fit:cover` : ''}">`;
      const href = safeHref(b.u);
      return wrap(`<figure class="lp-figure">${href ? `<a href="${attr(href)}" target="_blank" rel="noopener" data-lp-track="link" data-id="${attr(b.id)}">${img}</a>` : img}${b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ''}</figure>`);
    }
    case 'gallery': {
      if (!b.imgs.length) return pre ? wrap(`<div class="lp-ph">${glyphSvg('images')}</div>`) : '';
      return wrap(`<div class="lp-gallery" style="--ratio:${b.ratio}">${b.imgs.map((g) => { const h = safeHref(g.u); const im = `<img src="${attr(g.src)}" alt="" loading="lazy">`; return h ? `<a href="${attr(h)}" target="_blank" rel="noopener" data-lp-track="link" data-id="${attr(b.id)}">${im}</a>` : `<span>${im}</span>`; }).join('')}</div>${b.imgs.length > 1 ? `<div class="lp-dots">${b.imgs.map((_, k) => `<i class="${k === 0 ? 'on' : ''}"></i>`).join('')}</div>` : ''}`);
    }
    case 'video': {
      const v = videoEmbed(b.u);
      if (!v) return pre ? wrap(`<div class="lp-ph">${glyphSvg('video')}<small>ألصق رابط فيديو</small></div>`) : '';
      return wrap(`${b.t ? `<p class="lp-cap">${esc(b.t)}</p>` : ''}<div class="lp-video" style="aspect-ratio:${v.ratio}" data-lp-video="${attr(v.src)}">${v.thumb ? `<img src="${attr(v.thumb)}" alt="" loading="lazy">` : `<span class="lp-video-ph">${brandSvg(v.kind === 'vimeo' ? 'vimeo' : v.kind)}</span>`}<button type="button" class="lp-play" aria-label="${t.play}">${glyphSvg('play')}</button></div>`);
    }
    case 'music': {
      const mu = musicEmbed(b.u, b.size);
      if (!mu) return pre ? wrap(`<div class="lp-ph">${glyphSvg('headphones')}<small>ألصق رابط سبوتيفاي أو ساوندكلاود</small></div>`) : '';
      return wrap(`${b.t ? `<p class="lp-cap">${esc(b.t)}</p>` : ''}<iframe class="lp-embed" src="${attr(mu.src)}" height="${mu.h}" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title="${attr(b.t || mu.kind)}"></iframe>`);
    }
    case 'map': {
      if (!b.q) return pre ? wrap(`<div class="lp-ph">${glyphSvg('map')}<small>اكتب العنوان</small></div>`) : '';
      return wrap(`${b.t ? `<p class="lp-cap">${esc(b.t)}</p>` : ''}<div class="lp-map"><iframe src="${attr(mapEmbed(b.q))}" loading="lazy" title="${attr(b.q)}" referrerpolicy="no-referrer-when-downgrade"></iframe></div><a class="lp-mini" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.q)}" target="_blank" rel="noopener" data-lp-track="link" data-id="${attr(b.id)}">${glyphSvg('navigation')} ${t.openMap}</a>`);
    }
    case 'countdown': {
      const target = Date.parse(b.to);
      if (Number.isNaN(target)) return pre ? wrap(`<div class="lp-ph">${glyphSvg('hourglass')}<small>حدّد التاريخ</small></div>`) : '';
      const href = safeHref(b.u);
      return wrap(`<div class="lp-count" data-lp-count="${target}" data-done="${attr(b.done)}">${b.t ? `<p class="lp-cap">${esc(b.t)}</p>` : ''}<div class="lp-count-row">${['d', 'h', 'm', 's'].map((k) => `<span><b data-u="${k}">00</b><small>${t[k]}</small></span>`).join('')}</div>${href ? `<a class="lp-mini" href="${attr(href)}" target="_blank" rel="noopener" data-lp-track="link" data-id="${attr(b.id)}">${glyphSvg('external-link')} ${esc(b.done || 'فتح')}</a>` : ''}</div>`);
    }
    case 'subscribe':
      return wrap(`<form class="lp-form" data-lp-form="subscribe" data-id="${attr(b.id)}" data-done="${attr(b.done)}" novalidate>${b.t ? `<h3>${esc(b.t)}</h3>` : ''}${b.sub ? `<p>${esc(b.sub)}</p>` : ''}${b.name ? `<input name="name" autocomplete="name" placeholder="${attr(t.name)}" maxlength="80">` : ''}<div class="lp-form-row"><input name="email" type="email" inputmode="email" autocomplete="email" placeholder="${attr(t.email)}" dir="ltr" maxlength="160" required><button type="submit">${esc(b.btn)}</button></div><p class="lp-form-msg" role="status"></p></form>`);
    case 'contact':
      return wrap(`<form class="lp-form" data-lp-form="contact" data-id="${attr(b.id)}" data-done="${attr(b.done)}" novalidate>${b.t ? `<h3>${esc(b.t)}</h3>` : ''}${b.sub ? `<p>${esc(b.sub)}</p>` : ''}<input name="name" autocomplete="name" placeholder="${attr(t.name)}" maxlength="80" required><input name="email" type="email" inputmode="email" autocomplete="email" placeholder="${attr(t.email)}" dir="ltr" maxlength="160" required>${b.phone ? `<input name="phone" type="tel" autocomplete="tel" placeholder="${attr(t.phone)}" dir="ltr" maxlength="30">` : ''}<textarea name="message" rows="3" placeholder="${attr(t.message)}" maxlength="1500" required></textarea><button type="submit" class="lp-form-wide">${esc(b.btn)}</button><p class="lp-form-msg" role="status"></p></form>`);
    case 'faq':
      if (!b.items.length) return pre ? wrap(`<div class="lp-ph">${glyphSvg('circle-help')}<small>أضف سؤالًا</small></div>`) : '';
      return wrap(`${b.t ? `<h2 class="lp-h2">${esc(b.t)}</h2>` : ''}<div class="lp-faq">${b.items.map((q) => `<details><summary>${esc(q.q)}<span>${glyphSvg('chevron-down')}</span></summary><div>${inlineText(q.a)}</div></details>`).join('')}</div>`);
    case 'vcard':
      return wrap(`<button type="button" class="lp-btn has-th" data-lp-vcard="${attr(b.id)}"><span class="lp-th">${glyphSvg('contact')}</span><span class="lp-btn-txt"><b>${esc(b.t)}</b></span></button>`);
    case 'quote':
      return b.t ? wrap(`<blockquote class="lp-quote"><p>${inlineText(b.t)}</p>${b.by ? `<cite>${esc(b.by)}</cite>` : ''}</blockquote>`) : (pre ? wrap(`<div class="lp-ph">${glyphSvg('quote')}</div>`) : '');
    case 'socials': { const s = socialsHTML(m, t); return s ? wrap(s) : (pre ? wrap(`<div class="lp-ph">${glyphSvg('share2')}<small>أضف حساباتك من «الملف الشخصي»</small></div>`) : ''); }
    case 'divider': return wrap(`<hr class="lp-hr lp-hr-${b.style}">`);
    case 'products': {
      let list = m.products;
      if (b.ids.length) list = b.ids.map((id) => list.find((p) => p.id === id)).filter(Boolean);
      list = list.slice(0, b.limit);
      if (!list.length) return pre ? wrap(`<div class="lp-ph">${glyphSvg('shopping-bag')}<small>أضف منتجات من صفحة «المنتجات»</small></div>`) : '';
      return wrap(`${b.t ? `<h2 class="lp-h2">${esc(b.t)}</h2>` : ''}<div class="lp-prods lp-prods-${b.style}">${list.map((p) => { const im = safeImg(p.imgs?.[0]); const price = p.mode === 'paid' ? money(p.pr, p.cur || m.currency, m.lang) : t.free; return `<button type="button" class="lp-prod" data-lp-product="${attr(p.id)}"><span class="lp-prod-media">${im ? `<img src="${attr(im)}" alt="" loading="lazy">` : glyphSvg('package')}</span><span class="lp-prod-body"><b>${esc(p.t)}</b><small>${esc(price || t.free)}</small></span></button>`; }).join('')}</div>${b.cta ? `<button type="button" class="lp-mini" data-lp-shop>${glyphSvg('shopping-bag')} ${esc(b.cta)}</button>` : ''}`);
    }
    default: return '';
  }
}

export function renderLinkPage(src, opts = {}) {
  const m = pageModel(src);
  const lp = m.lp;
  const lang = opts.lang || m.lang;
  const t = STR[lang] || STR.ar;
  const now = Date.now();
  const pre = opts.mode === 'preview';
  const blocks = m.blocks.filter((b) => {
    const live = isLive(b, now);
    if (pre) { b.__sched = !live; return true; }
    return b.on && live;
  });
  const notice = lp.notice ? (() => { const h = safeHref(lp.noticeUrl); return `<div class="lp-notice">${h ? `<a href="${attr(h)}" target="_blank" rel="noopener" data-lp-track="link" data-id="notice">${esc(lp.notice)} ${glyphSvg('arrow-left')}</a>` : esc(lp.notice)}</div>`; })() : '';
  const year = new Date().getFullYear();
  const footer = lp.showFooter ? `<footer class="lp-foot lp-in" style="--i:${blocks.length + 2}">${lp.socialPos === 'bottom' ? socialsHTML(m, t) : ''}${lp.footerText ? `<p>${esc(lp.footerText.replace('{year}', year))}</p>` : ''}${lp.showBrand ? `<a class="lp-made" href="${attr(opts.brandHref || 'index.html')}" target="_blank" rel="noopener">${glyphSvg('link')} ${t.made}</a>` : ''}</footer>` : '';
  const hasShop = m.products.length > 0 && opts.shop !== false;
  const tools = `<div class="lp-tools">${lp.showShare ? `<button type="button" class="lp-tool" data-lp-share aria-label="${t.share}">${glyphSvg('share')}</button>` : ''}${hasShop ? `<button type="button" class="lp-tool" data-lp-shop aria-label="${t.shop}">${glyphSvg('shopping-bag')}<i class="lp-cart-count hidden" data-cart-count>0</i></button>` : ''}${lp.showLang ? `<div class="lp-langs">${['ar', 'en', 'fr'].map((l) => `<button type="button" data-lp-lang="${l}" class="${l === lang ? 'on' : ''}">${l.toUpperCase()}</button>`).join('')}</div>` : ''}</div>`;
  const html = `<div class="lp lp-btn-${lp.btnStyle} lp-hover-${lp.btnHover} lp-size-${lp.btnSize} lp-align-${lp.btnAlign} lp-enter-${lp.entrance} lp-bgt-${lp.bgType} lp-lay-${lp.layout}${opts.static ? ' lp-static' : ''}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" lang="${lang}" style="${attr(cssVars(lp))}">
  <div class="lp-bg" aria-hidden="true"></div><div class="lp-pat" aria-hidden="true"></div><canvas class="lp-fx" aria-hidden="true"></canvas>
  ${notice}
  <main class="lp-main">${tools}${headerHTML(m, t, opts)}<section class="lp-blocks">${blocks.map((b, i) => blockHTML(b, m, t, opts, i + 1)).join('')}</section>${footer}</main>
  <div class="lp-sheet-root"></div>
</div>`;
  return { html, model: m, t, lang };
}

/* ============================== effects ============================== */
function startEffect(canvas, kind, lp) {
  if (!canvas || kind === 'none') return () => {};
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return () => {};
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, raf = 0, parts = [];
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const light = lum(lp.bg) > 0.45;
  const color = kind === 'confetti' ? null : kind === 'fireflies' ? lp.accent : kind === 'snow' ? (light ? lp.accent : '#ffffff') : lp.text;
  const palette = [lp.accent, lp.bg2, lp.bg3, lp.btnBg, lp.text];
  const resize = () => { w = canvas.clientWidth; h = canvas.clientHeight; canvas.width = w * dpr; canvas.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  const count = { particles: 46, stars: 70, bubbles: 22, snow: 60, fireflies: 26, confetti: 44 }[kind] || 40;
  const make = (init) => {
    const r = kind === 'bubbles' ? 6 + Math.random() * 18 : kind === 'snow' ? 1 + Math.random() * 3 : kind === 'stars' ? 0.6 + Math.random() * 1.6 : kind === 'confetti' ? 3 + Math.random() * 4 : 1 + Math.random() * 2.4;
    return { x: Math.random() * w, y: init ? Math.random() * h : (kind === 'snow' || kind === 'confetti' ? -10 : h + 20), r, vx: (Math.random() - 0.5) * (kind === 'fireflies' ? 0.6 : 0.3), vy: kind === 'snow' ? 0.4 + Math.random() * 0.9 : kind === 'confetti' ? 0.8 + Math.random() * 1.2 : kind === 'stars' ? 0 : -(0.2 + Math.random() * (kind === 'bubbles' ? 0.7 : 0.4)), a: Math.random() * Math.PI * 2, s: 0.01 + Math.random() * 0.03, c: palette[Math.floor(Math.random() * palette.length)], rot: Math.random() * 6 };
  };
  resize(); parts = Array.from({ length: count }, () => make(true));
  const tick = () => {
    ctx.clearRect(0, 0, w, h);
    for (const p of parts) {
      p.a += p.s; p.x += p.vx + (kind === 'snow' ? Math.sin(p.a) * 0.3 : 0); p.y += p.vy;
      if (kind === 'fireflies') { p.vx += (Math.random() - 0.5) * 0.05; p.vy += (Math.random() - 0.5) * 0.05; p.vx = Math.max(-0.6, Math.min(0.6, p.vx)); p.vy = Math.max(-0.6, Math.min(0.6, p.vy)); }
      if (p.y < -30 || p.y > h + 30 || p.x < -30 || p.x > w + 30) Object.assign(p, make(false), kind === 'fireflies' ? { y: Math.random() * h, x: Math.random() * w } : {});
      ctx.beginPath();
      if (kind === 'bubbles') { ctx.strokeStyle = alpha(lp.text, 0.32); ctx.lineWidth = 1.2; ctx.arc(p.x, p.y, p.r, 0, 7); ctx.stroke(); ctx.fillStyle = alpha(lp.text, 0.05); ctx.fill(); }
      else if (kind === 'confetti') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot += 0.03); ctx.fillStyle = p.c; ctx.fillRect(-p.r, -p.r / 2.4, p.r * 2, p.r / 1.2); ctx.restore(); }
      else {
        const tw = kind === 'stars' ? 0.25 + Math.abs(Math.sin(p.a)) * 0.75 : kind === 'fireflies' ? 0.3 + Math.abs(Math.sin(p.a)) * 0.7 : 0.5;
        ctx.fillStyle = alpha(color, tw * (kind === 'particles' ? 0.55 : 0.9));
        if (kind === 'fireflies') { ctx.shadowColor = color; ctx.shadowBlur = 10; }
        ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
      }
    }
    raf = requestAnimationFrame(tick);
  };
  const vis = () => { cancelAnimationFrame(raf); if (!document.hidden) raf = requestAnimationFrame(tick); };
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', vis);
  raf = requestAnimationFrame(tick);
  return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', vis); };
}

/* ============================== mount (interactions) ============================== */
let stopFx = () => {};
let countTimer = 0;
export function mountLinkPage(root, src, opts = {}) {
  const { html, model: m, t, lang } = renderLinkPage(src, opts);
  stopFx(); clearInterval(countTimer);
  root.innerHTML = html;
  const page = root.querySelector('.lp');
  loadFonts([m.lp.fontHead, m.lp.fontBody]);
  /* owner CSS: textContent only, so it can never become markup */
  let style = document.getElementById('lp-custom-css');
  if (!style) { style = document.createElement('style'); style.id = 'lp-custom-css'; document.head.appendChild(style); }
  style.textContent = m.lp.customCss ? m.lp.customCss.replace(/<\/?style/gi, '') : '';
  document.documentElement.style.background = m.lp.bg;
  const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = m.lp.bg;
  stopFx = startEffect(page.querySelector('.lp-fx'), m.lp.effect, m.lp);
  if (opts.mode === 'preview') page.classList.add('lp-preview');

  /* countdowns */
  const counts = page.querySelectorAll('[data-lp-count]');
  const tickCount = () => counts.forEach((el) => {
    let left = Math.max(0, Number(el.dataset.lpCount) - Date.now());
    if (!left) { const row = el.querySelector('.lp-count-row'); if (row && !row.dataset.done) { row.dataset.done = '1'; row.innerHTML = `<strong class="lp-count-done">${esc(el.dataset.done || '')}</strong>`; } return; }
    const parts = { d: Math.floor(left / 864e5), h: Math.floor((left % 864e5) / 36e5), m: Math.floor((left % 36e5) / 6e4), s: Math.floor((left % 6e4) / 1e3) };
    Object.entries(parts).forEach(([k, v]) => { const b = el.querySelector(`[data-u="${k}"]`); if (b) b.textContent = String(v).padStart(2, '0'); });
  });
  if (counts.length) { tickCount(); countTimer = setInterval(tickCount, 1000); }

  /* gallery dots */
  page.querySelectorAll('.lp-gallery').forEach((g) => {
    const dots = g.parentElement.querySelectorAll('.lp-dots i');
    if (!dots.length) return;
    g.addEventListener('scroll', () => {
      const idx = Math.round(Math.abs(g.scrollLeft) / g.clientWidth);
      dots.forEach((d, k) => d.classList.toggle('on', k === idx));
    }, { passive: true });
  });

  const sheetRoot = page.querySelector('.lp-sheet-root');
  const closeSheet = () => { sheetRoot.innerHTML = ''; page.classList.remove('lp-locked'); };
  const sheet = (inner, cls = '') => {
    sheetRoot.innerHTML = `<div class="lp-scrim" data-lp-close></div><div class="lp-sheet ${cls}" role="dialog" aria-modal="true"><button type="button" class="lp-x" data-lp-close aria-label="${t.close}">${glyphSvg('x')}</button>${inner}</div>`;
    page.classList.add('lp-locked');
    setTimeout(() => sheetRoot.querySelector('input,button:not(.lp-x)')?.focus(), 60);
  };
  const toast = (msg) => {
    const el = document.createElement('div'); el.className = 'lp-toast'; el.textContent = msg; page.appendChild(el);
    setTimeout(() => el.classList.add('out'), 1800); setTimeout(() => el.remove(), 2300);
  };
  const pageUrl = opts.url || location.href;
  const track = (type, id, url) => { if (opts.onTrack) { try { opts.onTrack(type, id, url); } catch { /* never block */ } } };
  const open = (href) => { const w = window.open(href, '_blank', 'noopener'); if (!w) location.href = href; };

  const shareSheet = async () => {
    const name = m.profile.name || '';
    const enc = encodeURIComponent(pageUrl);
    const chans = [['whatsapp', `https://wa.me/?text=${encodeURIComponent((name ? name + ' — ' : '') + pageUrl)}`], ['telegram', `https://t.me/share/url?url=${enc}`], ['facebook', `https://www.facebook.com/sharer/sharer.php?u=${enc}`], ['x', `https://x.com/intent/post?url=${enc}`], ['linkedin', `https://www.linkedin.com/sharing/share-offsite/?url=${enc}`]];
    let qr = '';
    try { qr = qrSvg(pageUrl, { fg: '#141824', bg: '#ffffff' }); } catch { qr = ''; }
    sheet(`<div class="lp-share"><div class="lp-share-id">${m.profile.avatar ? `<img src="${attr(m.profile.avatar)}" alt="">` : ''}<b>${esc(name)}</b><span dir="ltr">${esc(pageUrl.replace(/^https?:\/\//, ''))}</span></div>${qr ? `<div class="lp-qr">${qr}</div><p class="lp-share-hint">${t.scan}</p>` : ''}<div class="lp-share-row">${chans.map(([k, u]) => `<a href="${attr(u)}" target="_blank" rel="noopener" style="--brand:${BRANDS[k].c}" aria-label="${BRANDS[k].n}">${brandSvg(k)}</a>`).join('')}</div><div class="lp-share-actions"><button type="button" data-lp-copy>${glyphSvg('copy')} ${t.copy}</button>${qr ? `<button type="button" data-lp-dlqr>${glyphSvg('download')} ${t.dlqr}</button>` : ''}</div></div>`, 'lp-sheet-share');
    track('share', '', pageUrl);
  };

  const gate = async (b, link) => {
    if (b.sensitive && !b.__passed) {
      sheet(`<div class="lp-gate">${glyphSvg('triangle-alert', 'lg')}<h3>${t.sensitive}</h3><p>${t.sensitiveText}</p><div class="lp-gate-actions"><button type="button" data-lp-close class="ghost">${t.back}</button><button type="button" data-lp-pass>${t.cont}</button></div></div>`);
      sheetRoot.querySelector('[data-lp-pass]').onclick = () => { b.__passed = true; closeSheet(); gate(b, link); };
      return;
    }
    if (b.lock) {
      sheet(`<form class="lp-gate" data-lp-unlock>${glyphSvg('lock', 'lg')}<h3>${t.locked}</h3><p>${t.enterCode}${b.lock.hint ? `<br><small>${esc(b.lock.hint)}</small>` : ''}</p><input name="code" type="password" autocomplete="off" dir="ltr" required><p class="lp-form-msg" role="status"></p><div class="lp-gate-actions"><button type="submit">${t.unlock}</button></div></form>`);
      const f = sheetRoot.querySelector('form');
      f.onsubmit = async (e) => {
        e.preventDefault();
        const btn = f.querySelector('button[type=submit]'); btn.disabled = true;
        try {
          const url = safeHref(await unlockUrl(b.lock, f.code.value));
          if (!url) throw new Error('bad');
          closeSheet(); track('link_click', b.id, 'locked'); open(url);
        } catch { f.querySelector('.lp-form-msg').textContent = t.wrongCode; f.code.select(); }
        finally { btn.disabled = false; }
      };
      return;
    }
    closeSheet(); track('link_click', b.id, link); open(link);
  };

  page.addEventListener('click', async (e) => {
    const el = e.target;
    if (opts.mode === 'preview' && opts.onPick) {
      const blk = el.closest('[data-block]');
      const head = el.closest('.lp-head');
      if (blk || head) { e.preventDefault(); opts.onPick(blk ? blk.dataset.block : 'profile'); return; }
    }
    if (el.closest('[data-lp-close]')) { closeSheet(); return; }
    if (el.closest('[data-lp-share]')) { e.preventDefault(); shareSheet(); return; }
    if (el.closest('[data-lp-copy]')) { try { await navigator.clipboard.writeText(pageUrl); } catch { /* old browser */ } toast(t.copied); return; }
    if (el.closest('[data-lp-dlqr]')) { try { const png = await qrPng(pageUrl, { size: 1024 }); const a = document.createElement('a'); a.href = png; a.download = 'qr.png'; a.click(); } catch { /* ignore */ } return; }
    const lng = el.closest('[data-lp-lang]');
    if (lng) { opts.onLang ? opts.onLang(lng.dataset.lpLang) : mountLinkPage(root, src, { ...opts, lang: lng.dataset.lpLang }); return; }
    if (el.closest('[data-lp-shop]')) { e.preventDefault(); opts.onShop ? opts.onShop() : toast(t.notConfigured); return; }
    const prod = el.closest('[data-lp-product]');
    if (prod) { e.preventDefault(); opts.onProduct ? opts.onProduct(prod.dataset.lpProduct) : toast(t.notConfigured); return; }
    const vid = el.closest('[data-lp-video]');
    if (vid && !vid.querySelector('iframe')) {
      vid.innerHTML = `<iframe src="${attr(vid.dataset.lpVideo)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="video"></iframe>`;
      track('link_click', vid.closest('[data-block]')?.dataset.block || '', 'video');
      return;
    }
    const vc = el.closest('[data-lp-vcard]');
    if (vc) {
      const b = m.blocks.find((x) => x.id === vc.dataset.lpVcard); if (!b) return;
      const clean = (s) => String(s || '').replace(/[\r\n;,]/g, ' ');
      const card = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${clean(b.name || m.profile.name)}`, b.org && `ORG:${clean(b.org)}`, b.phone && `TEL;TYPE=CELL:${clean(b.phone)}`, b.email && `EMAIL:${clean(b.email)}`, `URL:${clean(b.url || pageUrl)}`, b.note && `NOTE:${clean(b.note)}`, 'END:VCARD'].filter(Boolean).join('\r\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([card], { type: 'text/vcard' })); a.download = `${(b.name || m.profile.name || 'contact').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'contact'}.vcf`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      track('link_click', b.id, 'vcard');
      return;
    }
    const g = el.closest('[data-lp-gate]');
    if (g) {
      e.preventDefault();
      const b = m.blocks.find((x) => x.id === g.dataset.lpGate); if (!b) return;
      gate(b, g.getAttribute('href'));
      return;
    }
    const tr = el.closest('[data-lp-track]');
    if (tr) track('link_click', tr.dataset.id || '', tr.getAttribute('href') || '');
  });
  page.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

  page.addEventListener('submit', async (e) => {
    const f = e.target.closest('[data-lp-form]');
    if (!f) return;
    e.preventDefault();
    const msg = f.querySelector('.lp-form-msg');
    const data = Object.fromEntries(new FormData(f).entries());
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(String(data.email || '').trim())) { msg.textContent = t.invalidEmail; msg.className = 'lp-form-msg err'; return; }
    if (f.dataset.lpForm === 'contact' && (!String(data.name || '').trim() || !String(data.message || '').trim())) { msg.textContent = t.failed; msg.className = 'lp-form-msg err'; return; }
    const btn = f.querySelector('button[type=submit]'); const old = btn.textContent; btn.disabled = true; btn.textContent = t.sending;
    try {
      if (opts.onLead) await opts.onLead({ kind: f.dataset.lpForm, block: f.dataset.id, ...data });
      f.reset(); msg.textContent = f.dataset.done; msg.className = 'lp-form-msg ok';
      const c = page.querySelector('.lp-fx');
      if (c && m.lp.effect === 'none' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { stopFx(); stopFx = startEffect(c, 'confetti', m.lp); setTimeout(() => { stopFx(); stopFx = () => {}; c.getContext('2d').clearRect(0, 0, c.width, c.height); }, 3500); }
    } catch { msg.textContent = t.failed; msg.className = 'lp-form-msg err'; }
    finally { btn.disabled = false; btn.textContent = old; }
  });
  return { model: m, page, t, lang, shareSheet };
}
