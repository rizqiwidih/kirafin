import type { Locale, TonePersona } from '../types/domain';

export type DynamicCopyKey =
  | 'safe_to_spend_on_track'
  | 'budget_warning_80'
  | 'budget_exceeded'
  | 'empty_transactions'
  | 'error_ai_offline'
  | 'streak_milestone'
  | 'quick_reconcile_prompt'
  | 'reminder_bill_tomorrow'
  | 'reminder_budget_80'
  | 'reminder_credit_due_h3';

type PersonaCopyMap = Record<TonePersona, string>;
type LocaleCopyMap = Record<Locale, Record<DynamicCopyKey, PersonaCopyMap>>;

export const DYNAMIC_COPY_DICTIONARY: LocaleCopyMap = {
  en: {
    safe_to_spend_on_track: {
      silly:
        'Your wallet is doing happy backflips. {{amount}} left to spend today without summoning financial doom.',
      professional: 'On track for this cycle. Daily safe spending allowance is {{amount}}.',
      formal_brief: 'Status: On track. Daily limit: {{amount}}.',
      casual_friendly: 'Looking good today. You still have {{amount}} safe to spend.',
      toxic:
        'Shocking, you have not ruined today yet. {{amount}} left. Try not to blow it on overpriced iced coffee.',
    },
    budget_warning_80: {
      silly:
        'Plot twist: {{category}} already ate {{pct}}% of its allowance. Hide your card before it eats the rest.',
      professional:
        '{{category}} has reached {{pct}}% of its cycle limit. Consider pausing non-essential purchases here.',
      formal_brief: 'Warning: {{category}} at {{pct}}% of budget.',
      casual_friendly:
        'Heads up, {{category}} is at {{pct}}% of your budget. Easy does it until payday.',
      toxic:
        '{{category}} is at {{pct}}% already. Are you feeding a whole village or just refusing to cook? Slow down.',
    },
    budget_exceeded: {
      silly:
        '{{category}} just smashed through the ceiling by {{overAmount}}. Emergency noodle mode activated.',
      professional:
        '{{category}} exceeded its cycle budget by {{overAmount}}. Review recent entries or rebalance another category.',
      formal_brief: 'Over budget: {{category}} (+{{overAmount}}).',
      casual_friendly:
        '{{category}} went over by {{overAmount}}. Let us trim a bit elsewhere so the cycle stays balanced.',
      toxic:
        'Congrats, you blew past {{category}} by {{overAmount}}. Your budget is literally a decorative suggestion to you, huh?',
    },
    empty_transactions: {
      silly:
        'Zero transactions. Either you achieved monk-level frugality or forgot to log lunch. Add Transaction.',
      professional:
        'No transactions recorded in this cycle yet. Add your first income or expense to activate analytics.',
      formal_brief: 'No transactions found. Record an entry to begin.',
      casual_friendly:
        'Nothing logged here yet. Tap Add Transaction to record your first spend or income.',
      toxic:
        'Completely empty. Do not pretend you spent zero rupiah today. Stop hiding and log it.',
    },
    error_ai_offline: {
      silly:
        'The internet took a nap, so Kira cannot answer right now. Local OCR and manual tracking still work fine. Retry.',
      professional:
        'Cannot reach the configured AI endpoint while offline. Local tracking and on-device OCR remain available. Retry.',
      formal_brief: 'AI endpoint unreachable (offline). Local capture active. Retry.',
      casual_friendly:
        'Looks like you are offline, so Kira is on pause. You can still log and scan receipts locally. Retry.',
      toxic:
        'No internet, so Kira cannot roast your spending right now. Still no excuse to skip logging locally. Retry.',
    },
    streak_milestone: {
      silly: '{{days}} days straight. Your spreadsheet ancestors are wiping away proud tears.',
      professional:
        '{{days}}-day logging streak reached. Consistent records improve forecast accuracy.',
      formal_brief: 'Logging streak: {{days}} days.',
      casual_friendly: 'Nice, {{days}} days in a row! Keep that rhythm going.',
      toxic:
        '{{days}} days in a row. Okay fine, at least your logging habit is disciplined even if your spending is questionable.',
    },
    quick_reconcile_prompt: {
      silly:
        'Plot twist in wallet count: difference is {{delta}}. Log an instant adjustment so the math stays honest.',
      professional:
        'Reconciliation variance is {{delta}}. Save a balance adjustment entry to align records.',
      formal_brief: 'Balance variance: {{delta}}. Adjustment ready.',
      casual_friendly:
        'Wallet count differs by {{delta}}. Want to save a quick balance adjustment?',
      toxic:
        'Off by {{delta}} again? At least reconcile it cleanly instead of letting phantom rupiah haunt your dashboard.',
    },
    reminder_bill_tomorrow: {
      silly:
        'Heads up: {{name}} is due tomorrow{{amountSuffix}}. Keep your wallet happy before deadline drama starts.',
      professional: '{{name}} is due tomorrow{{amountSuffix}}. Prepare funds to stay on schedule.',
      formal_brief: 'Bill due tomorrow: {{name}}{{amountSuffix}}.',
      casual_friendly: 'Quick reminder: {{name}} is due tomorrow{{amountSuffix}}.',
      toxic:
        '{{name}} is due tomorrow{{amountSuffix}}. Pay it on time instead of paying avoidable late fees.',
    },
    reminder_budget_80: {
      silly:
        'Plot twist alert: {{category}} hit {{pct}}% of its budget{{amountSuffix}}. Guard your card.',
      professional:
        '{{category}} budget usage reached {{pct}}%{{amountSuffix}}. Consider slowing discretionary spend.',
      formal_brief: 'Budget notice: {{category}} at {{pct}}%{{amountSuffix}}.',
      casual_friendly: 'Just a nudge: {{category}} is at {{pct}}% of budget{{amountSuffix}}.',
      toxic:
        '{{category}} already hit {{pct}}%{{amountSuffix}}. Try walking past checkout once this week.',
    },
    reminder_credit_due_h3: {
      silly:
        'Three-day countdown: {{wallet}} statement is due in {{days}} days{{amountSuffix}}. Dodge those late fees.',
      professional:
        '{{wallet}} payment is due in {{days}} days{{amountSuffix}}. Schedule payment early to avoid interest.',
      formal_brief: 'Statement due in {{days}} days: {{wallet}}{{amountSuffix}}.',
      casual_friendly: 'Reminder: {{wallet}} bill is due in {{days}} days{{amountSuffix}}.',
      toxic:
        '{{wallet}} is due in {{days}} days{{amountSuffix}}. Do not donate extra cash to late-fee penalties.',
    },
  },
  id: {
    safe_to_spend_on_track: {
      silly:
        'Dompetmu lagi salto bahagia. Masih ada {{amount}} buat hari ini sebelum dompet masuk UGD.',
      professional: 'Pengeluaran sesuai rencana siklus. Batas aman belanja hari ini {{amount}}.',
      formal_brief: 'Status: Aman. Batas harian: {{amount}}.',
      casual_friendly: 'Masih aman banget hari ini. Jatah belanja amanmu tinggal {{amount}}.',
      toxic:
        'Tumben belum bikin kacau. Masih sisa {{amount}} hari ini. Jangan sok sultan langsung beli kopi mahal ya.',
    },
    budget_warning_80: {
      silly:
        'Gawat darurat lucu: {{category}} udah lahap {{pct}}% jatahnya. Umpetin kartumu sebelum ludes.',
      professional:
        '{{category}} sudah mencapai {{pct}}% dari batas siklus. Pertimbangkan menunda belanja non-pokok di pos ini.',
      formal_brief: 'Peringatan: {{category}} mencapai {{pct}}% anggaran.',
      casual_friendly:
        'Hati-hati, {{category}} udah kepakai {{pct}}% nih. Pelan-pelan dulu ya sampai gajian.',
      toxic:
        'Buset, {{category}} udah {{pct}}% aja. Lagi traktir sekampung apa emang hobi bakar duit? Rem dikit lah.',
    },
    budget_exceeded: {
      silly:
        '{{category}} resmi jebol {{overAmount}}. Selamat datang di era mie instan akhir bulan.',
      professional:
        '{{category}} melewati anggaran sebesar {{overAmount}}. Tinjau transaksi terakhir atau geser alokasi pos lain.',
      formal_brief: 'Anggaran terlampaui: {{category}} (+{{overAmount}}).',
      casual_friendly:
        '{{category}} udah lewat {{overAmount}} nih. Yuk kita irit sedikit di pos lain biar tetap aman.',
      toxic:
        'Selamat ya, {{category}} jebol {{overAmount}}. Anggaran dibikin capek-capek cuma buat pajangan doang? Parah banget.',
    },
    empty_transactions: {
      silly:
        'Nol transaksi. Antara kamu udah jadi biksu hemat atau lupa catat makan siang. Catat Transaksi.',
      professional:
        'Belum ada transaksi pada siklus ini. Catat pemasukan atau pengeluaran pertama untuk mengaktifkan analisis.',
      formal_brief: 'Belum ada transaksi. Tambahkan catatan untuk memulai.',
      casual_friendly:
        'Belum ada catatan di sini. Ketuk Catat Transaksi buat mulai ngisi siklus ini.',
      toxic:
        'Kosong melompong. Nggak usah pura-pura hari ini nggak keluar duit sama sekali. Buruan catat.',
    },
    error_ai_offline: {
      silly:
        'Sinyal lagi tidur siang, jadi Kira belum bisa nyaut. OCR lokal dan catat manual tetap jalan kok. Coba Lagi.',
      professional:
        'Endpoint AI tidak dapat dijangkau saat offline. Pencatatan lokal dan OCR perangkat tetap tersedia. Coba Lagi.',
      formal_brief: 'Endpoint AI tidak terjangkau (offline). Pencatatan lokal aktif. Coba Lagi.',
      casual_friendly:
        'Lagi offline nih, jadi Kira istirahat sebentar. Kamu tetap bisa catat manual dan scan struk lokal. Coba Lagi.',
      toxic:
        'Internet putus, Kira jadi nggak bisa nyinyirin pengeluaranmu sekarang. Tetap nggak ada alasan buat malas catat lokal. Coba Lagi.',
    },
    streak_milestone: {
      silly:
        '{{days}} hari berturut-turut. Kalkulator di seluruh dunia ikut terharu melihat kedisiplinanmu.',
      professional:
        'Rekor pencatatan {{days}} hari berturut-turut tercapai. Data rutin meningkatkan akurasi proyeksi kas.',
      formal_brief: 'Konsistensi pencatatan: {{days}} hari.',
      casual_friendly: 'Keren, udah {{days}} hari berturut-turut catat terus! Pertahankan ya.',
      toxic:
        '{{days}} hari nonstop. Oke deh, minimal rajin nyatetnya nggak wacana doang, tinggal belanja impulsifnya dibenerin.',
    },
    quick_reconcile_prompt: {
      silly:
        'Hitungan dompet selisih {{delta}}. Catat penyesuaian instan biar matematikanya tetap jujur.',
      professional:
        'Selisih rekonsiliasi sebesar {{delta}}. Simpan penyesuaian saldo agar catatan tetap akurat.',
      formal_brief: 'Selisih saldo: {{delta}}. Penyesuaian siap disimpan.',
      casual_friendly: 'Selisih saldo dompetnya {{delta}}. Mau langsung catat penyesuaian cepat?',
      toxic:
        'Selisih {{delta}} lagi? Mending rapikan penyesuaiannya sekarang daripada saldo hantu bikin laporan ngaco.',
    },
    reminder_bill_tomorrow: {
      silly:
        'Siap-siap: {{name}} jatuh tempo besok{{amountSuffix}}. Biar nggak dikejar drama denda telat bayar.',
      professional: 'Tagihan {{name}} jatuh tempo besok{{amountSuffix}}. Siapkan dana tepat waktu.',
      formal_brief: 'Tagihan jatuh tempo besok: {{name}}{{amountSuffix}}.',
      casual_friendly: 'Pengingat nih: {{name}} jatuh tempo besok{{amountSuffix}}.',
      toxic:
        '{{name}} jatuh tempo besok{{amountSuffix}}. Jangan pura-pura lupa terus bayar denda telat ya.',
    },
    reminder_budget_80: {
      silly:
        'Alarm lucu: {{category}} sudah tembus {{pct}}%{{amountSuffix}}. Umpetin kartu belanjamu dulu.',
      professional:
        'Anggaran {{category}} mencapai {{pct}}%{{amountSuffix}}. Pertimbangkan menahan belanja non-pokok.',
      formal_brief: 'Notifikasi anggaran: {{category}} {{pct}}%{{amountSuffix}}.',
      casual_friendly: 'Kabar anggaran: {{category}} sudah {{pct}}% terpakai{{amountSuffix}}.',
      toxic:
        '{{category}} udah {{pct}}% aja{{amountSuffix}}. Bisa berhenti jajan sebentar sebelum dompet pingsan?',
    },
    reminder_credit_due_h3: {
      silly:
        'Hitung mundur: tagihan {{wallet}} jatuh tempo {{days}} hari lagi{{amountSuffix}}. Hindari denda.',
      professional:
        'Tagihan {{wallet}} jatuh tempo dalam {{days}} hari{{amountSuffix}}. Jadwalkan pembayaran lebih awal.',
      formal_brief: 'Jatuh tempo {{days}} hari lagi: {{wallet}}{{amountSuffix}}.',
      casual_friendly: 'Jangan lupa ya, {{wallet}} jatuh tempo {{days}} hari lagi{{amountSuffix}}.',
      toxic:
        '{{wallet}} jatuh tempo {{days}} hari lagi{{amountSuffix}}. Jangan hobi setor denda keterlambatan ke bank.',
    },
  },
};

export interface StaticUiLabels {
  readonly addTransaction: string;
  readonly fetchModels: string;
  readonly saveConfiguration: string;
  readonly aiPrivacyMode: string;
  readonly askKira: string;
  readonly languageAndTone: string;
  readonly retry: string;
}

export const STATIC_UI_LABELS: Record<Locale, StaticUiLabels> = {
  en: {
    addTransaction: 'Add Transaction',
    fetchModels: 'Fetch Models',
    saveConfiguration: 'Save Configuration',
    aiPrivacyMode: 'AI Privacy Mode',
    askKira: 'Ask Kira',
    languageAndTone: 'Language & Tone',
    retry: 'Retry',
  },
  id: {
    addTransaction: 'Catat Transaksi',
    fetchModels: 'Ambil Daftar Model',
    saveConfiguration: 'Simpan Konfigurasi',
    aiPrivacyMode: 'Mode Privasi AI',
    askKira: 'Tanya Kira',
    languageAndTone: 'Bahasa & Gaya Bicara',
    retry: 'Coba Lagi',
  },
};

export function formatDynamicCopy(
  key: DynamicCopyKey,
  options: {
    readonly locale: Locale;
    readonly tone: TonePersona;
    readonly params?: Readonly<Record<string, string | number>>;
  },
): string {
  const template = DYNAMIC_COPY_DICTIONARY[options.locale][key][options.tone];
  if (!options.params) {
    return template;
  }
  return template.replace(/\{\{(\w+)\}\}/g, (_match, placeholder: string) => {
    const replacement = options.params?.[placeholder];
    return replacement !== undefined ? String(replacement) : `{{${placeholder}}}`;
  });
}
