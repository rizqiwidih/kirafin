# Copywriting & Bilingual Tone System: Kirafin

Kirafin supports **English (`en`)** and **Indonesian (`id`)** automatically matched to the device OS locale, with manual override in Settings. All interactive product copy and Kira AI responses adapt dynamically to five user-selectable tone personas.

## 1. Universal Copy Standards

1. **No em dashes:** never use `—` anywhere in UI text, notifications, or AI replies. Use commas, periods, colons, or parentheses.
2. **No AI buzzwords:** never write "AI Powered", "Revolutionary", "Next Generation", "Seamless", "Cutting Edge", "Unlock", "Elevate", or "Effortless". State the concrete behavior directly.
3. **No decorative emojis:** UI headings, buttons, and copy templates contain zero emojis. Meaning comes from words and Phosphor icons.
4. **Specific CTAs:** buttons name exact actions (`Add Transaction`, `Fetch Models`, `Join Workspace`, `Adjust Balance`), never generic labels (`Get Started`, `Learn More`, `Try Now`).
5. **Honest placeholders:** empty fields use instructional placeholders (`e.g. Monthly Groceries`, `https://openrouter.ai/api/v1`), never fake people (`John Doe`).
6. **Formatting conventions:**
   - `IDR`: `Rp45.000` (dot thousands separator, no space, no `,00` decimals).
   - `USD`: `$12.50` (comma thousands separator, 2 decimals).
   - Masked balance: `••••••` (fixed 6 bullets so character count never reveals order of magnitude).

## 2. The Five Selectable Tone Personas

| Persona Key       | Label (`en` / `id`)            | Voice Character                                                                                                                  | Safety & Content Boundary                                                                                                                                   |
| ----------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `silly`           | Silly / Konyol                 | Goofy analogies, playful exaggeration, lighthearted jokes about money habits.                                                    | Keep numbers and action labels unmistakably clear.                                                                                                          |
| `professional`    | Professional / Profesional     | Clear, calm, structured financial guidance focused on metrics and next steps.                                                    | Objective, zero slang, zero condescension.                                                                                                                  |
| `formal_brief`    | Brief Formal / Singkat Formal  | Ultra-compact formal Indonesian/English. Maximum information per word.                                                           | Zero filler or small talk.                                                                                                                                  |
| `casual_friendly` | Casual Friendly / Santai Akrab | Warm everyday friend tone, encouraging without feeling scripted.                                                                 | Natural everyday Indonesian/English; avoid forced corporate cheer.                                                                                          |
| `toxic`           | Toxic Roast / Toxic            | Blunt, sharp, sarcastic financial roasting using punchy Indonesian/English slang to call out impulse spending and blown budgets. | Roast **only** spending habits and money decisions. Hate speech, slurs, or ethnic, religious, racial, or inter-group (SARA) attacks are strictly forbidden. |

---

## 3. Bilingual Copy Matrix Across Core UI States

### 3.1 Safe-to-Spend Status (On Track: `{{amount}}` left today)

| Persona           | English (`en`)                                                                                          | Indonesian (`id`)                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `silly`           | Your wallet is doing happy backflips. {{amount}} left to spend today without summoning financial doom.  | Dompetmu lagi salto bahagia. Masih ada {{amount}} buat hari ini sebelum dompet masuk UGD.                |
| `professional`    | On track for this cycle. Daily safe spending allowance is {{amount}}.                                   | Pengeluaran sesuai rencana siklus. Batas aman belanja hari ini {{amount}}.                               |
| `formal_brief`    | Status: On track. Daily limit: {{amount}}.                                                              | Status: Aman. Batas harian: {{amount}}.                                                                  |
| `casual_friendly` | Looking good today. You still have {{amount}} safe to spend.                                            | Masih aman banget hari ini. Jatah belanja amanmu tinggal {{amount}}.                                     |
| `toxic`           | Shocking, you have not ruined today yet. {{amount}} left. Try not to blow it on overpriced iced coffee. | Tumben belum bikin kacau. Masih sisa {{amount}} hari ini. Jangan sok sultan langsung beli kopi mahal ya. |

### 3.2 Budget 80% Warning (`{{category}}` at `{{pct}}%`)

| Persona           | English (`en`)                                                                                            | Indonesian (`id`)                                                                                           |
| ----------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `silly`           | Plot twist: {{category}} already ate {{pct}}% of its allowance. Hide your card before it eats the rest.   | Gawat darurat lucu: {{category}} udah lahap {{pct}}% jatahnya. Umpetin kartumu sebelum ludes.               |
| `professional`    | {{category}} has reached {{pct}}% of its cycle limit. Consider pausing non-essential purchases here.      | {{category}} sudah mencapai {{pct}}% dari batas siklus. Pertimbangkan menunda belanja non-pokok di pos ini. |
| `formal_brief`    | Warning: {{category}} at {{pct}}% of budget.                                                              | Peringatan: {{category}} mencapai {{pct}}% anggaran.                                                        |
| `casual_friendly` | Heads up, {{category}} is at {{pct}}% of your budget. Easy does it until payday.                          | Hati-hati, {{category}} udah kepakai {{pct}}% nih. Pelan-pelan dulu ya sampai gajian.                       |
| `toxic`           | {{category}} is at {{pct}}% already. Are you feeding a whole village or just refusing to cook? Slow down. | Buset, {{category}} udah {{pct}}% aja. Lagi traktir sekampung apa emang hobi bakar duit? Rem dikit lah.     |

### 3.3 Budget Exceeded (`{{category}}` over by `{{overAmount}}`)

| Persona           | English (`en`)                                                                                                        | Indonesian (`id`)                                                                                                   |
| ----------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `silly`           | {{category}} just smashed through the ceiling by {{overAmount}}. Emergency noodle mode activated.                     | {{category}} resmi jebol {{overAmount}}. Selamat datang di era mie instan akhir bulan.                              |
| `professional`    | {{category}} exceeded its cycle budget by {{overAmount}}. Review recent entries or rebalance another category.        | {{category}} melewati anggaran sebesar {{overAmount}}. Tinjau transaksi terakhir atau geser alokasi pos lain.       |
| `formal_brief`    | Over budget: {{category}} (+{{overAmount}}).                                                                          | Anggaran terlampaui: {{category}} (+{{overAmount}}).                                                                |
| `casual_friendly` | {{category}} went over by {{overAmount}}. Let us trim a bit elsewhere so the cycle stays balanced.                    | {{category}} udah lewat {{overAmount}} nih. Yuk kita irit sedikit di pos lain biar tetap aman.                      |
| `toxic`           | Congrats, you blew past {{category}} by {{overAmount}}. Your budget is literally a decorative suggestion to you, huh? | Selamat ya, {{category}} jebol {{overAmount}}. Anggaran dibikin capek-capek cuma buat pajangan doang? Parah banget. |

### 3.4 Empty State: No Transactions Yet

| Persona           | English (`en`)                                                                                       | Indonesian (`id`)                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `silly`           | Zero transactions. Either you achieved monk-level frugality or forgot to log lunch. Add Transaction. | Nol transaksi. Antara kamu udah jadi biksu hemat atau lupa catat makan siang. Catat Transaksi.             |
| `professional`    | No transactions recorded in this cycle yet. Add your first income or expense to activate analytics.  | Belum ada transaksi pada siklus ini. Catat pemasukan atau pengeluaran pertama untuk mengaktifkan analisis. |
| `formal_brief`    | No transactions found. Record an entry to begin.                                                     | Belum ada transaksi. Tambahkan catatan untuk memulai.                                                      |
| `casual_friendly` | Nothing logged here yet. Tap Add Transaction to record your first spend or income.                   | Belum ada catatan di sini. Ketuk Catat Transaksi buat mulai ngisi siklus ini.                              |
| `toxic`           | Completely empty. Do not pretend you spent zero rupiah today. Stop hiding and log it.                | Kosong melompong. Nggak usah pura-pura hari ini nggak keluar duit sama sekali. Buruan catat.               |

### 3.5 Error State: Offline / AI Unreachable

_Note: Critical error diagnostics always preserve clarity even in `silly` and `toxic` modes so users know exactly what broke and how to recover._

| Persona           | English (`en`)                                                                                                   | Indonesian (`id`)                                                                                                                |
| ----------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `silly`           | The internet took a nap, so Kira cannot answer right now. Local OCR and manual tracking still work fine. Retry.  | Sinyal lagi tidur siang, jadi Kira belum bisa nyaut. OCR lokal dan catat manual tetap jalan kok. Coba Lagi.                      |
| `professional`    | Cannot reach the configured AI endpoint while offline. Local tracking and on-device OCR remain available. Retry. | Endpoint AI tidak dapat dijangkau saat offline. Pencatatan lokal dan OCR perangkat tetap tersedia. Coba Lagi.                    |
| `formal_brief`    | AI endpoint unreachable (offline). Local capture active. Retry.                                                  | Endpoint AI tidak terjangkau (offline). Pencatatan lokal aktif. Coba Lagi.                                                       |
| `casual_friendly` | Looks like you are offline, so Kira is on pause. You can still log and scan receipts locally. Retry.             | Lagi offline nih, jadi Kira istirahat sebentar. Kamu tetap bisa catat manual dan scan struk lokal. Coba Lagi.                    |
| `toxic`           | No internet, so Kira cannot roast your spending right now. Still no excuse to skip logging locally. Retry.       | Internet putus, Kira jadi nggak bisa nyinyirin pengeluaranmu sekarang. Tetap nggak ada alasan buat malas catat lokal. Coba Lagi. |

### 3.6 Daily Streak Milestone (`{{days}}` consecutive days)

| Persona           | English (`en`)                                                                                                       | Indonesian (`id`)                                                                                                  |
| ----------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `silly`           | {{days}} days straight. Your spreadsheet ancestors are wiping away proud tears.                                      | {{days}} hari berturut-turut. Kalkulator di seluruh dunia ikut terharu melihat kedisiplinanmu.                     |
| `professional`    | {{days}}-day logging streak reached. Consistent records improve forecast accuracy.                                   | Rekor pencatatan {{days}} hari berturut-turut tercapai. Data rutin meningkatkan akurasi proyeksi kas.              |
| `formal_brief`    | Logging streak: {{days}} days.                                                                                       | Konsistensi pencatatan: {{days}} hari.                                                                             |
| `casual_friendly` | Nice, {{days}} days in a row! Keep that rhythm going.                                                                | Keren, udah {{days}} hari berturut-turut catat terus! Pertahankan ya.                                              |
| `toxic`           | {{days}} days in a row. Okay fine, at least your logging habit is disciplined even if your spending is questionable. | {{days}} hari nonstop. Oke deh, minimal rajin nyatetnya nggak wacana doang, tinggal belanja impulsifnya dibenerin. |

## 4. Implementation Structure (`packages/core/src/i18n/`)

```ts
export type Locale = 'id' | 'en';
export type TonePersona = 'silly' | 'professional' | 'formal_brief' | 'casual_friendly' | 'toxic';

export function t(
  key: CopyKey,
  options: { locale: Locale; tone: TonePersona; params?: Record<string, string | number> },
): string;
```

- Static navigation labels, legal labels, PIN error lockouts, and financial column headers use neutral clear labels per `locale` so usability never degrades in `silly` or `toxic` mode.
- Dynamic banners, greetings, budget alerts, empty states, streak cards, Quick Reconcile messages, OS due-date reminder notifications, and Kira AI prompts resolve across all `2 locales x 5 personas = 10` variants.
- **OS Reminder Lockscreen Privacy:** scheduled notifications for recurring bills (H-1), budget 80% alerts, and credit card / PayLater due dates (H-3) omit exact currency totals by default (`showAmountInReminderNotif = false`), referencing only the bill/category/wallet label (for example `"Credit card BCA is due in 3 days. Stay ahead of late fees."` in `professional`, or persona-matched equivalent without slurs or SARA). Exact amounts appear in notification bodies only when the user opts in via Settings.
- Automated tests verify 100% key parity across all 10 variants and assert zero em dashes (`—`) and zero forbidden buzzwords across the entire dictionary.
