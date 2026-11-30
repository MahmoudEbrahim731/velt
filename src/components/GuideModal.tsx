import { BookOpen, Keyboard, X } from 'lucide-react';
import type { GlobalShortcutConfig, GuideLanguage } from '../../shared/types';

interface GuideModalProps {
  open: boolean;
  language: GuideLanguage;
  shortcuts: GlobalShortcutConfig;
  onChangeLanguage: (lang: GuideLanguage) => void;
  onOpenShortcuts: () => void;
  onClose: () => void;
}

interface GuideEntry {
  title: string;
  desc: string;
  badge?: string;
}

interface GuideSection {
  heading: string;
  entries: GuideEntry[];
}

export function GuideModal({
  open,
  language,
  shortcuts,
  onChangeLanguage,
  onOpenShortcuts,
  onClose,
}: GuideModalProps) {
  if (!open) return null;

  const isAr = language === 'ar';
  const scToggle = shortcuts.toggleWindow || 'Alt+V';
  const scOcr = shortcuts.screenOcr || 'Alt+X';
  const scColor = shortcuts.screenColorPicker || 'Alt+C';
  const scConvert = shortcuts.convertClipboard || 'Alt+L';
  const scFloating = shortcuts.toggleFloating || 'Alt+B';
  const scPause = shortcuts.togglePause || 'Alt+P';
  const scQueue = shortcuts.pasteQueueNext || 'Alt+Q';

  const sections: GuideSection[] = isAr
    ? [
        {
          heading: '١. البدء السريع والتنقل',
          entries: [
            {
              title: 'فتح وإخفاء Velt فورًا',
              badge: scToggle,
              desc: 'استدعِ Velt في أي وقت على الشاشة النشطة (المنتصف أو بجانب المؤشر من الإعدادات).',
            },
            {
              title: 'بحث فوري يشمل نصوص الصور (OCR)',
              badge: 'Ctrl+K',
              desc: 'ابحث في النصوص، اسم التطبيق، المجموعات، وحتى النصوص المستخرجة من الصور.',
            },
            {
              title: 'التصنيفات والمجموعات الأفقية',
              badge: 'Wheel / ‹ ›',
              desc: 'مرّر بعجلة الماوس أو أزرار الأسهم للتنقل السلس بين التصنيفات والمجموعات.',
            },
            {
              title: 'لصق مباشر أو لصق كنص صافي',
              badge: 'Enter / Shift+Enter',
              desc: 'Enter للصق المباشر في تطبيقك السابق، وShift+Enter للصق كنص عادي بدون تنسيق.',
            },
            {
              title: 'تثبيت النافذة، المظهر والزر العائم',
              badge: `Ctrl+D · ${scFloating}`,
              desc: 'ثبّت النافذة فوق التطبيقات (Pin)، بدّل بين الوضع الداكن والفاتح، أو فعّل الزر العائم.',
            },
          ],
        },
        {
          heading: '٢. إدارة السجل والتخزين',
          entries: [
            {
              title: 'التثبيت، المجموعات، والحذف مع التراجع',
              badge: 'Ctrl+P · Del · Ctrl+Z',
              desc: 'ثبّت العناصر من أيقونة الدبوس أو Ctrl+P (مع خيار إبقاء المثبتات بالأعلى)، نظّمها في مجموعات، أو احذف مع 4 ثوانٍ للتراجع.',
            },
            {
              title: 'التحرير السريع ولوحة AR/EN وطابور اللصق',
              badge: `Ctrl+E · Ctrl+Shift+S · ${scQueue}`,
              desc: 'عدّل أي نص مباشرة، افتح لوحة التحويل الحية، أو أضف عناصر لطابور اللصق المتتابع.',
            },
            {
              title: 'السعة، انتهاء الصلاحية، التشغيل التلقائي والنسخ الاحتياطي',
              desc: 'سعة حتى 3,000 عنصر، حذف تلقائي (1س–90ي أو أبدًا)، بدء صامت مع ويندوز، لصق نص صافي دائمًا، تخصيص اختصار الفتح، مسح غير المثبت، ونسخ JSON.',
            },
          ],
        },
        {
          heading: '٣. أدوات العربية والنصوص الذكية',
          entries: [
            {
              title: 'مصحح لوحة المفاتيح AR ↔ EN',
              badge: scConvert,
              desc: 'حوّل النصوص المكتوبة بلغة لوحة مفاتيح خاطئة (مثل hgsghl ugd;l ← السلام عليكم) في الحافظة أو داخل Velt (Ctrl+L).',
            },
            {
              title: 'تحويل الأرقام وتنظيف النصوص',
              badge: 'Ctrl+Enter',
              desc: 'حوّل الأرقام (١٢٣ ↔ 123)، أزل المحارف المخفية، نظّف التشكيل والمسافات، وأصلح فواصل أسطر PDF.',
            },
            {
              title: 'تنظيف الروابط والاستخراج الذكي',
              badge: 'Ctrl+Enter',
              desc: 'احذف معلمات التتبع من الروابط، أو استخرج كل الروابط والإيميلات والأرقام دفعة واحدة.',
            },
          ],
        },
        {
          heading: '٤. الالتقاط، OCR، قراءة QR، والألوان',
          entries: [
            {
              title: 'التقاط جزء من الشاشة (OCR عربي + إنجليزي)',
              badge: scOcr,
              desc: 'اسحب على أي منطقة في الشاشة لاستخراج النص أوفلاين، ويُحفظ النص للبحث لاحقًا.',
            },
            {
              title: 'قراءة QR وقطارة ألوان الشاشة',
              badge: scColor,
              desc: 'يفك تشفير رموز QR تلقائيًا أثناء الالتقاط، والتقط أي لون على الشاشة بصيغة #HEX.',
            },
          ],
        },
        {
          heading: '٥. القوالب الجاهزة والمتغيرات الديناميكية',
          entries: [
            {
              title: 'قوالب {date} و{time} و{clipboard}',
              desc: 'احفظ النصوص المتكررة كقوالب؛ يتم استبدال التاريخ والوقت ومحتوى الحافظة الحالي تلقائيًا عند اللصق.',
            },
          ],
        },
        {
          heading: '٦. التصدير وحفظ الملفات متعدد الصيغ',
          entries: [
            {
              title: 'حفظ باسم (Save As…)',
              badge: 'Ctrl+S',
              desc: 'صدّر الصور كـ PNG/JPG/WebP/PDF أو استخرج نصها كـ TXT/Excel، وصدّر النصوص والجداول إلى PDF وExcel (.xlsx) وCSV (UTF-8 BOM للعربية) وTXT وMarkdown وJSON وملفات الأكواد.',
            },
          ],
        },
        {
          heading: '٧. الخصوصية والأمان',
          entries: [
            {
              title: 'حماية محلية 100% واستثناء التطبيقات',
              badge: scPause,
              desc: 'تعتيم وحذف تلقائي لبطاقات الائتمان ومفاتيح API بعد 5 دقائق، تجاهل تطبيقات كلمات المرور (KeePass/Bitwarden/1Password)، ووضع التصفح الخفي.',
            },
          ],
        },
      ]
    : [
        {
          heading: '1. Quick Start & Navigation',
          entries: [
            {
              title: 'Show / Hide Velt Anywhere',
              badge: scToggle,
              desc: 'Summon Velt on your active monitor (centered or near mouse cursor in Settings).',
            },
            {
              title: 'Instant Search (Including Image OCR Text)',
              badge: 'Ctrl+K',
              desc: 'Filter by text, source app, collection tag, or OCR text extracted from screenshots.',
            },
            {
              title: 'Category & Collection Horizontal Strips',
              badge: 'Wheel / ‹ ›',
              desc: 'Scroll horizontally with your mouse wheel or the chevron buttons across Categories and Tags.',
            },
            {
              title: 'Auto-Paste & Paste as Plain Text',
              badge: 'Enter / Shift+Enter',
              desc: 'Press Enter to paste directly into your previous app, or Shift+Enter to strip formatting and paste plain text.',
            },
            {
              title: 'Pin Window, Light/Dark Theme & Floating Button',
              badge: `Ctrl+D · ${scFloating}`,
              desc: 'Keep Velt above apps via the Pin icon, toggle Light/Dark mode, or dock the magnetic Floating Button.',
            },
          ],
        },
        {
          heading: '2. Managing History & Storage',
          entries: [
            {
              title: 'Pinning, Collections & Direct Delete with 4s Undo',
              badge: 'Ctrl+P · Del · Ctrl+Z',
              desc: 'Pin via row/preview buttons or Ctrl+P (with Keep Pinned on Top), organize with tags, or delete with 4s Undo.',
            },
            {
              title: 'Quick Edit, Scratchpad & FIFO Paste Queue',
              badge: `Ctrl+E · Ctrl+Shift+S · ${scQueue}`,
              desc: 'Edit text inline, open the live AR/EN Scratchpad, or queue multiple items to paste sequentially.',
            },
            {
              title: 'Pro Settings, Auto-Expire & JSON Backup',
              desc: 'Up to 3,000 items, Auto-Expire (1h–90d/Never), Launch at Startup, Always Paste Plain Text, Custom Toggle Shortcut, Clear Unpinned, and JSON Backup.',
            },
          ],
        },
        {
          heading: '3. Arabic & Smart Text Tools',
          entries: [
            {
              title: 'AR ↔ EN Keyboard Layout Fixer',
              badge: scConvert,
              desc: 'Fix mistyped keyboard layouts (e.g. hgsghl ugd;l → السلام عليكم) in-place or inside Velt (Ctrl+L).',
            },
            {
              title: 'Numerals, Invisible Cleaner, Arabic & PDF Fixes',
              badge: 'Ctrl+Enter',
              desc: 'Convert numerals (١٢٣ ↔ 123), strip zero-width chars, clean tashkeel/spaces, and repair PDF line breaks.',
            },
            {
              title: 'Clean Tracking URLs & Smart Extract',
              badge: 'Ctrl+Enter',
              desc: 'Strip utm_/fbclid params from links, or extract all URLs, emails, and numbers in one click.',
            },
          ],
        },
        {
          heading: '4. Capture, OCR, QR & Colors',
          entries: [
            {
              title: 'Offline Screen Region OCR (Arabic + English)',
              badge: scOcr,
              desc: 'Drag over any screen area to extract text offline; extracted image text becomes searchable in Ctrl+K.',
            },
            {
              title: 'QR Code Decoding & Screen Color Picker',
              badge: scColor,
              desc: 'Automatically decodes QR codes during region capture or in Actions, and samples any screen pixel as #HEX.',
            },
          ],
        },
        {
          heading: '5. Snippets & Dynamic Variables',
          entries: [
            {
              title: 'Templates with {date}, {time} & {clipboard}',
              desc: 'Save reusable snippets; placeholders resolve dynamically with the current date, time, and active clipboard on paste.',
            },
          ],
        },
        {
          heading: '6. Multi-Format Save As / Export',
          entries: [
            {
              title: 'Context-Aware Save As…',
              badge: 'Ctrl+S',
              desc: 'Export images to PNG/JPG/WebP/PDF or OCR-to-TXT/Excel; export text/tables/code to PDF, Excel (.xlsx), CSV (UTF-8 BOM), TXT, Markdown, JSON, or code files.',
            },
          ],
        },
        {
          heading: '7. Privacy & Security',
          entries: [
            {
              title: '100% Local Storage, Sensitive Blur & Excluded Apps',
              badge: scPause,
              desc: 'Blurs and auto-purges credit cards & API keys after 5 min, ignores password managers (KeePass, Bitwarden, 1Password), and supports Incognito Pause.',
            },
          ],
        },
      ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        className="velt-pop-in overscroll-contain flex w-full max-w-2xl flex-col rounded-2xl border border-[#E4E6EB] bg-white shadow-2xl dark:border-[#2A2A2E] dark:bg-[#1A1A1E]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Compact Language Toggle */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E4E6EB] px-4 py-3 dark:border-[#2A2A2E]">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#4F6CC7]" aria-hidden="true" />
            <h2
              id="guide-title"
              className="text-sm font-semibold text-[#111827] dark:text-[#ECECEF]"
            >
              {isAr ? 'دليل استخدام Velt v1.2.0 والمميزات' : 'Velt v1.2.0 — Complete Guide & Features'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Guide language"
              className="inline-flex rounded-lg border border-[#E4E6EB] bg-[#F7F8FA] p-0.5 text-[11px] font-medium dark:border-[#2A2A2E] dark:bg-[#121214]"
            >
              <button
                type="button"
                onClick={() => onChangeLanguage('en')}
                className={`velt-motion rounded-md px-2 py-0.5 ${
                  !isAr
                    ? 'bg-[#4F6CC7] text-white'
                    : 'text-[#6B7280] hover:text-[#111827] dark:text-[#8E8E93] dark:hover:text-[#ECECEF]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('ar')}
                className={`velt-motion rounded-md px-2 py-0.5 ${
                  isAr
                    ? 'bg-[#4F6CC7] text-white'
                    : 'text-[#6B7280] hover:text-[#111827] dark:text-[#8E8E93] dark:hover:text-[#ECECEF]'
                }`}
              >
                عربي
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={isAr ? 'إغلاق الدليل' : 'Close guide'}
              className="velt-motion rounded-md p-1 text-[#6B7280] hover:bg-[#F7F8FA] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:text-[#8E8E93] dark:hover:bg-[#121214] dark:hover:text-[#ECECEF]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Bilingual 7-Section Content */}
        <div className="velt-scroll max-h-[430px] space-y-4 overflow-y-auto p-4 text-xs">
          {sections.map((section) => (
            <section key={section.heading}>
              <h3 className="mb-2 text-[11.5px] font-semibold text-[#6B7280] dark:text-[#8E8E93]">
                {section.heading}
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {section.entries.map((entry) => (
                  <div
                    key={entry.title}
                    className="rounded-xl border border-[#E4E6EB] bg-[#F7F8FA] p-2.5 dark:border-[#2A2A2E] dark:bg-[#121214]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-[#111827] dark:text-[#ECECEF]">
                        {entry.title}
                      </span>
                      {entry.badge ? (
                        <kbd
                          dir="ltr"
                          className="shrink-0 rounded border border-[#E4E6EB] bg-white px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-[#435EB5] dark:border-[#2A2A2E] dark:bg-[#1A1A1E] dark:text-[#7A93E6]"
                        >
                          {entry.badge}
                        </kbd>
                      ) : null}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#6B7280] dark:text-[#8E8E93]">
                      {entry.desc}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#E4E6EB] px-4 py-2.5 text-[11.5px] dark:border-[#2A2A2E]">
          <span className="text-[#6B7280] dark:text-[#8E8E93]">
            {isAr ? 'اضغط Esc للإغلاق' : 'Press Esc to close'}
          </span>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenShortcuts();
            }}
            className="velt-motion inline-flex items-center gap-1.5 rounded-lg border border-[#E4E6EB] bg-[#F7F8FA] px-3 py-1 font-medium text-[#111827] hover:border-[#4F6CC7]/50 hover:text-[#4F6CC7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F6CC7] dark:border-[#2A2A2E] dark:bg-[#121214] dark:text-[#ECECEF] dark:hover:border-[#4F6CC7]/60"
          >
            <Keyboard className="h-3.5 w-3.5 text-[#4F6CC7]" />
            <span>
              {isAr ? 'دليل الاختصارات الكامل (Ctrl+/)' : 'Shortcuts Cheat Sheet (Ctrl+/)'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
