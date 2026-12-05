/* Starter templates for the link page, plus the demo page used by preview.html?demo=1. */
import { newBlock, defaultLp, applyPreset } from './linkpage.js';

const soc = (p, u) => ({ id: 'soc_' + p, p, u, on: 1 });

export const TEMPLATES = [
  {
    id: 'teacher', name: 'أستاذ ومعلّم', g: 'graduation-cap', preset: 'majorelle',
    blocks: () => [
      newBlock('link', { t: 'دروس هذا الأسبوع', sub: 'ملخصات وتمارين مصححة', u: '', thumb: 'glyph', thumbV: 'book-open', anim: 'pulse' }),
      newBlock('link', { t: 'قناة الدروس المصورة', u: 'https://youtube.com/', style: 'button' }),
      newBlock('header', { t: 'موارد للتلاميذ' }),
      newBlock('link', { t: 'فروض محروسة مع التصحيح', u: '', thumb: 'glyph', thumbV: 'file-text', style: 'tile' }),
      newBlock('link', { t: 'جذاذات جاهزة', u: '', thumb: 'glyph', thumbV: 'notebook-pen', style: 'tile' }),
      newBlock('countdown', { t: 'الامتحان الموحد بعد', done: 'بالتوفيق للجميع!' }),
      newBlock('faq', { t: 'أسئلة التلاميذ', items: [{ q: 'متى تُنشر الدروس الجديدة؟', a: 'كل أحد مساءً.' }, { q: 'كيف أتواصل مع الأستاذ؟', a: 'عبر نموذج التواصل أسفل الصفحة.' }] }),
      newBlock('contact', { t: 'سؤال للأستاذ' })
    ]
  },
  {
    id: 'creator', name: 'صانع محتوى', g: 'video', preset: 'shafaq',
    blocks: () => [
      newBlock('video', { t: 'آخر فيديو', u: '' }),
      newBlock('link', { t: 'اشترك في القناة', u: 'https://youtube.com/', anim: 'shine' }),
      newBlock('link', { t: 'تيك توك', u: 'https://tiktok.com/', style: 'tile' }),
      newBlock('link', { t: 'إنستغرام', u: 'https://instagram.com/', style: 'tile' }),
      newBlock('music', { t: 'البودكاست', u: '' }),
      newBlock('subscribe', { t: 'لا تفوّت جديدي', sub: 'رسالة واحدة في الأسبوع، بدون إزعاج.' })
    ]
  },
  {
    id: 'freelancer', name: 'مستقل ومصمم', g: 'pen-tool', preset: 'waraq',
    blocks: () => [
      newBlock('text', { t: 'أصمم هويات بصرية وقوالب مواقع. متاح لمشاريع جديدة هذا الشهر.', box: 1 }),
      newBlock('link', { t: 'معرض أعمالي', sub: 'Behance', u: 'https://behance.net/', style: 'card' }),
      newBlock('gallery', { imgs: [] }),
      newBlock('link', { t: 'اطلب عرض سعر', u: '', thumb: 'glyph', thumbV: 'briefcase', anim: 'pulse', badge: 'متاح' }),
      newBlock('quote', { t: 'عمل احترافي وتسليم قبل الموعد.', by: 'عميل سعيد' }),
      newBlock('vcard', {})
    ]
  },
  {
    id: 'shop', name: 'متجر رقمي', g: 'shopping-bag', preset: 'nasim',
    blocks: () => [
      newBlock('link', { t: 'عرض الأسبوع: خصم 30%', u: '', anim: 'glow', badge: 'جديد' }),
      newBlock('products', { t: 'الأكثر طلبًا', limit: 4 }),
      newBlock('link', { t: 'تواصل على واتساب', u: 'https://wa.me/' }),
      newBlock('faq', { t: 'قبل الشراء', items: [{ q: 'متى يصلني المنتج؟', a: 'فور تأكيد الدفع.' }] })
    ]
  },
  {
    id: 'event', name: 'حدث أو إطلاق', g: 'rocket', preset: 'neon',
    blocks: () => [
      newBlock('countdown', { t: 'ينطلق البث بعد', done: 'البث مباشر الآن!' }),
      newBlock('link', { t: 'سجّل حضورك', u: '', anim: 'bounce' }),
      newBlock('map', { t: 'مكان الحدث', q: '' }),
      newBlock('link', { t: 'أضف إلى التقويم', u: '', thumb: 'glyph', thumbV: 'calendar-days' })
    ]
  }
];

/* The demo page: Ahmed's own brand, used to show off the renderer without an account. */
export function demoPayload() {
  const lp = applyPreset({ ...defaultLp(), verified: 1, layout: 'classic', avatarSize: 112 }, 'majorelle');
  return {
    lang: 'ar',
    profile: { name: 'أحمد القندوسي', bio: 'أستاذ التربية الإسلامية. أصمّم قوالب بلوجر وأنتج محتوى تعليميًا لتلاميذ الإعدادي.', avatar: '', location: 'تاونات، المغرب' },
    shop: { currency: 'MAD' },
    products: [
      { id: 'p1', t: 'قالب بلوجر تعليمي', pr: '149', mode: 'paid', imgs: [] },
      { id: 'p2', t: 'حقيبة جذاذات السنة الأولى', pr: '', mode: 'link', imgs: [] }
    ],
    design: {
      lp: { ...lp, notice: 'دروس الأسبوع متاحة الآن', noticeUrl: 'https://elkandoussi.com' },
      socials: [soc('youtube', 'elkandoussicom'), soc('facebook', 'elkandoussicom'), soc('instagram', 'elkandoussicom'), soc('tiktok', 'elkandoussicom'), soc('telegram', 'elkandoussicom')],
      blocks: [
        newBlock('link', { t: 'منصة القندوسي التعليمية', sub: 'elkandoussi.com', u: 'https://elkandoussi.com', thumb: 'glyph', thumbV: 'graduation-cap', anim: 'shine' }),
        newBlock('link', { t: 'قناة الدروس على يوتيوب', u: 'https://youtube.com/@elkandoussicom' }),
        newBlock('header', { t: 'للتلاميذ' }),
        newBlock('link', { t: 'ملخصات الدروس', u: 'https://elkandoussi.com', thumb: 'glyph', thumbV: 'book-open', style: 'tile' }),
        newBlock('link', { t: 'فروض محروسة', u: 'https://elkandoussi.com', thumb: 'glyph', thumbV: 'file-text', style: 'tile' }),
        newBlock('countdown', { t: 'الامتحان الموحد المحلي بعد', to: new Date(Date.now() + 12 * 864e5 + 5 * 36e5).toISOString(), done: 'بالتوفيق للجميع' }),
        newBlock('header', { t: 'للأساتذة والمدونين' }),
        newBlock('products', { t: '', limit: 2, cta: 'كل المنتجات' }),
        newBlock('link', { t: 'اطلب تصميم قالب بلوجر', sub: 'تصميم، تطوير، وتهيئة لأدسنس', u: 'https://t.me/elkandoussicom', thumb: 'glyph', thumbV: 'pen-tool', badge: 'متاح', anim: 'pulse' }),
        newBlock('faq', { t: 'أسئلة متكررة', items: [{ q: 'هل الموارد مجانية؟', a: 'الدروس والملخصات مجانية. القوالب الجاهزة مدفوعة.' }, { q: 'كيف أطلب قالبًا خاصًا؟', a: 'راسلني على تيليجرام مع رابط مدونتك وما تحتاجه.' }] }),
        newBlock('subscribe', { t: 'جديد الدروس في بريدك', sub: 'رسالة واحدة كل أسبوع.' })
      ]
    }
  };
}
