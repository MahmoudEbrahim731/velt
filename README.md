<div align="center">

<img src="build/icon.png" alt="Velt Logo" width="110" height="110" />

# Velt — Arabic-First Offline Clipboard Manager & Text Toolkit

**مدير الحافظة السريع وأداة النصوص العربية والإنجليزية — يعمل 100% أوفلاين بدون إنترنت**

[![Release](https://img.shields.io/github/v/release/MahmoudEbrahim731/velt?label=Release&color=4F6CC7&style=flat-square)](https://github.com/MahmoudEbrahim731/velt/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11%20(x64)-0078D6?style=flat-square&logo=windows)](https://github.com/MahmoudEbrahim731/velt/releases/latest)
[![Offline](https://img.shields.io/badge/Privacy-100%25%20Offline-10B981?style=flat-square)](#)
[![License](https://img.shields.io/badge/License-MIT-8E8E93?style=flat-square)](LICENSE)

<br />

<a href="https://github.com/MahmoudEbrahim731/velt/releases/latest">
  <img src="https://img.shields.io/badge/%E2%AC%87%EF%B8%8F%20Download%20Velt%20for%20Windows%20(.exe)%20%E2%80%94%20%D8%AA%D8%AD%D9%85%D9%8A%D9%84%20%D8%A7%D9%84%D8%A8%D8%B1%D9%86%D8%A7%D9%85%D8%AC%20%D9%84%D9%84%D9%88%D9%8A%D9%86%D8%AF%D9%88%D8%B2-4F6CC7?style=for-the-badge" alt="Download Velt for Windows (.exe)" />
</a>

<br /><br />

Fast, 100% offline Windows clipboard manager & Arabic/English text toolkit with offline OCR.<br />
**لا حسابات، لا سحابة، ولا بيانات تغادر جهازك — كل شيء محفوظ محلياً.**

</div>

---

## Screenshots · صور البرنامج

<div align="center">

### Dark Mode · الوضع الداكن
<img src="docs/screenshots/dark.png" alt="Velt Dark Mode" width="840" />

<br /><br />

### Light Mode · الوضع الفاتح
<img src="docs/screenshots/light.png" alt="Velt Light Mode" width="840" />

</div>

---

## 3-Step Installation · التثبيت في 3 خطوات

### English
1. **Download:** Click **[Download Velt for Windows (.exe)](https://github.com/MahmoudEbrahim731/velt/releases/latest)** and download `Velt Setup 1.2.0.exe`.
2. **SmartScreen Notice:** Because Velt is an open-source, unsigned installer, Windows Defender SmartScreen may show *"Windows protected your PC"*. Click **More info** → **Run anyway**.
3. **Install & Launch:** Complete the setup wizard and press **`Alt + V`** anytime from any Windows app to open Velt.

### العربية
1. **التحميل:** اضغط على **[تحميل البرنامج للويندوز (.exe)](https://github.com/MahmoudEbrahim731/velt/releases/latest)** وحمّل ملف `Velt Setup 1.2.0.exe`.
2. **تنبيه Windows SmartScreen:** لأن التطبيق مفتوح المصدر وغير موقّع بشهادة مدفوعة، قد يعرض ويندوز رسالة *"Windows protected your PC"*. اضغط **More info (معلومات إضافية)** ثم **Run anyway (التشغيل على أي حال)**.
3. **التثبيت والتشغيل:** أكمل خطوات التثبيت البسيطة، ثم اضغط **`Alt + V`** في أي وقت لفتح Velt فوراً واللصق داخل أي نافذة.

---

## Key Features · أبرز المميزات

- **Direct Auto-Paste (`Enter` / `Ctrl+1–9`) · لصق مباشر:** Select an item or press `Ctrl+1–9` to paste straight into your previous window (`Shift+Enter` strips formatting).
- **Arabic ↔ English Keyboard Fixer (`Alt+L` / `Ctrl+L`) · مصحح الكيبورد:** Instantly converts mistyped layout text (e.g., `hgsghl ugd;l` → `السلام عليكم`) plus a live Scratchpad (`Ctrl+Shift+S`).
- **Offline Arabic + English OCR & QR (`Alt+X`) · استخراج النصوص أوفلاين:** Drag over any area of your screen to extract Arabic & English text or decode QR codes — completely offline via bundled Tesseract traineddata.
- **Screen Color Picker (`Alt+C`) · أداة التقاط الألوان:** Magnified loupe to pick any pixel on screen and copy its `#HEX` color.
- **Sequential Paste Queue (`Alt+Q`) · طابور اللصق المتسلسل:** Queue multiple items and paste them one by one in FIFO order.
- **Smart Organization · تنظيم ذكي:** Categories (`All`, `Pinned`, `Links`, `Code`, `Images`, `Files`, `Colors`, `Snippets`), custom Tags/Collections, up to `3,000` history items, configurable auto-expiration (including `1h` / `6h` / `12h` / `24h` / `7d` / `30d` / `90d`), and protected Pinned items & Snippets (`Ctrl+P`).
- **Multi-Format Save As (`Ctrl+S`) · تصدير متعدد الصيغ:** Export copied images (`PNG`, `JPG`, `WebP`, `PDF`), text (`TXT`, `MD`, `PDF`), JSON, or tabular data (`CSV`, `Excel .xlsx`).
- **Privacy & Incognito (`Alt+P`) · وضع الخصوصية:** Pause clipboard capture anytime, exclude sensitive apps (password managers, etc.), or auto-redact detected secrets.
- **In-App GitHub Auto-Update · تحديثات تلقائية:** Check, download, and install new versions directly from **Settings → General → Updates** (never deletes your local history on upgrade or uninstall).

---

## Keyboard Shortcuts · اختصارات لوحة المفاتيح

### Global Hotkeys (Customizable in Settings) · الاختصارات العامة

| Shortcut | Action | الوظيفة |
| :--- | :--- | :--- |
| `Alt + V` | Show / hide Velt on active monitor | إظهار / إخفاء Velt |
| `Alt + X` | Offline Screen Region OCR & QR (AR + EN) | استخراج النص أو QR من الشاشة |
| `Alt + C` | Screen Color Picker loupe (`#HEX`) | التقاط لون من الشاشة |
| `Alt + Q` | Paste next item from FIFO Queue | لصق العنصر التالي من الطابور |
| `Alt + L` | Convert OS clipboard AR ↔ EN in place | تحويل نص الحافظة عربي ↔ إنجليزي |
| `Alt + P` | Pause / Incognito clipboard recording | إيقاف مؤقت للتسجيل (وضع الخصوصية) |
| `Alt + B` | Toggle floating quick-launch button | إظهار / إخفاء الزر العائم |

### In-App Shortcuts · اختصارات داخل التطبيق

| Shortcut | Action | الوظيفة |
| :--- | :--- | :--- |
| `↑ / ↓` | Move between clipboard items | التنقل بين العناصر |
| `Enter` | Direct Auto-Paste into previous window | لصق مباشر في النافذة السابقة |
| `Shift + Enter` | Paste as Plain Text (strip formatting) | لصق كنص عادي بدون تنسيق |
| `Ctrl + 1–9` | Quick Direct Auto-Paste item 1–9 | لصق سريع للعناصر 1–9 |
| `Ctrl + Enter` | Open Actions popover for selected item | فتح قائمة الإجراءات |
| `Ctrl + Click` | Multi-select items to merge or queue | تحديد متعدد للدمج أو الطابور |
| `Ctrl + K` | Focus search bar | التركيز على شريط البحث |
| `Ctrl + S` | Save As / Export selected item | حفظ / تصدير العنصر بصيغ متعددة |
| `Ctrl + L` | Convert selected item AR ↔ EN layout | تحويل تخطيط الكيبورد للعنصر |
| `Ctrl + Shift + S` | Open live AR ↔ EN Scratchpad | فتح لوحة التحويل الفوري |
| `Ctrl + E` | Quick Edit selected text item inline | تعديل سريع للنص |
| `Ctrl + O` | Open selected Link URL in browser | فتح الرابط في المتصفح |
| `Ctrl + P` | Pin or unpin selected item | تثبيت / إلغاء تثبيت العنصر |
| `Delete` | Delete item (4s Undo window) | حذف العنصر (مع 4 ثوانٍ للتراجع) |
| `Ctrl + Z` | Undo last deleted item | التراجع عن آخر حذف |
| `Ctrl + D` | Switch Dark / Light mode | التبديل بين الوضع الداكن والفاتح |
| `F1` | Open Bilingual How to Use & Features Guide | فتح دليل الاستخدام والمميزات |
| `Ctrl + /` or `?` | Open Keyboard Shortcuts guide | عرض اختصارات لوحة المفاتيح |
| `Esc` | Clear search, close modal, or hide Velt | مسح البحث أو إغلاق النافذة |

---

## FAQ · الأسئلة الشائعة

**Does Velt send any clipboard data or screenshots to the internet?**
No. Velt runs 100% locally on your Windows PC. Clipboard history, images, collections, and Arabic/English OCR (`tesseract.js` + bundled `eng`/`ara` traineddata) all execute offline. Network requests only happen if you manually click **Check for Updates** in Settings.

**هل يرسل البرنامج أي بيانات أو صور للإنترنت؟**
لا. يعمل Velt محلياً بالكامل على جهازك، بما في ذلك سجل الحافظة والصور واستخراج النصوص بالعربية والإنجليزية (OCR). لا يتصل بالإنترنت إلا عند الضغط يدوياً على **Check for Updates** في الإعدادات.

**Will updating or uninstalling Velt delete my saved history and snippets?**
No. App updates keep your local AppData directory intact, and the NSIS installer explicitly preserves user data (`deleteAppDataOnUninstall: false`). You can also export a manual backup anytime from **Settings → Backup**.

---

<details>
<summary><strong>Developer Setup & Build from Source</strong></summary>

### Prerequisites
- Node.js 20+
- npm
- Windows 10/11 (x64)

### Commands

```bash
# Install dependencies
npm install

# Run in development mode (Vite + Electron)
npm run dev

# Type-check renderer and main process
npx tsc --noEmit
npx tsc -p tsconfig.main.json --noEmit

# Build renderer + main process
npm run build

# Package Windows NSIS installer (release/)
npm run dist
```

### Offline OCR Assets
Bundled Tesseract fast models live in `resources/tessdata/` (`eng.traineddata` and `ara.traineddata`) and are packaged via `extraResources`.

</details>

---

## License · الترخيص

MIT © 2026 [Mahmoud Ibrahim](https://github.com/MahmoudEbrahim731) — see [LICENSE](LICENSE).
