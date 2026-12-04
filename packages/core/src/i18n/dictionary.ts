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

export interface UiCopyCatalog {
  readonly common: {
    readonly skip: string;
    readonly next: string;
    readonly save: string;
    readonly cancel: string;
    readonly retry: string;
    readonly addAction: string;
    readonly later: string;
    readonly settings: string;
    readonly generalTab: string;
    readonly appearanceTab: string;
    readonly loadingData: string;
  };
  readonly onboarding: {
    readonly slide1Title: string;
    readonly slide1Desc: string;
    readonly slide2Title: string;
    readonly slide2Desc: string;
    readonly slide3Title: string;
    readonly slide3Desc: string;
    readonly slide4Title: string;
    readonly slide4Desc: string;
    readonly startNow: string;
    readonly setupTitle: string;
    readonly setupSubtitle: string;
    readonly nicknameLabel: string;
    readonly nicknamePlaceholder: string;
    readonly firstWalletLabel: string;
    readonly openingBalanceLabel: string;
    readonly skipAndSetupLater: string;
    readonly securityTitle: string;
    readonly securitySubtitle: string;
    readonly signInCloud: string;
    readonly setupPinNow: string;
    readonly continueOffline: string;
    readonly reminderTitle: string;
    readonly reminderSubtitle: string;
    readonly reminderItemBills: string;
    readonly reminderItemBudget: string;
    readonly reminderItemCredit: string;
    readonly allowNotifications: string;
    readonly notNow: string;
  };
  readonly home: {
    readonly recordedBalance: string;
    readonly balanceBreakdown: string;
    readonly dailySafeToSpend: string;
    readonly daysLeft: string;
    readonly quickLog: string;
    readonly quickVoice: string;
    readonly quickScan: string;
    readonly quickKira: string;
    readonly recentTransactions: string;
    readonly viewAll: string;
    readonly reportsShortcut: string;
    readonly planningShortcut: string;
    readonly transferLabel: string;
    readonly homeTab: string;
    readonly walletsTab: string;
    readonly budgetTab: string;
    readonly menuTab: string;
    readonly cycleSpending: string;
    readonly netWorthAndAssets: string;
    readonly billsAndGoals: string;
    readonly monthlyInflow: string;
    readonly monthlyOutflow: string;
    readonly walletActivity: string;
    readonly recurringShortcut: string;
    readonly analyticsShortcut: string;
  };
  readonly nfc: {
    readonly sheetTitle: string;
    readonly readyInstruction: string;
    readonly supportedCards: string;
    readonly readingCard: string;
    readonly startScan: string;
    readonly retryScan: string;
    readonly openNfcSettings: string;
    readonly nfcDisabledTitle: string;
    readonly nfcDisabledDesc: string;
    readonly nfcUnsupportedTitle: string;
    readonly nfcUnsupportedDesc: string;
    readonly tagLostError: string;
    readonly flazzGen1EncryptedError: string;
    readonly unsupportedCardError: string;
    readonly genericReadError: string;
    readonly saveAndSync: string;
    readonly addEmoneyCard: string;
    readonly cardUpToDate: string;
  };
  readonly update: {
    readonly sheetTitle: string;
    readonly updateNow: string;
    readonly later: string;
    readonly checkUpdates: string;
    readonly checking: string;
    readonly upToDate: string;
    readonly offlineOrUnavailable: string;
    readonly downloading: string;
    readonly downloadFailed: string;
    readonly currentVersionLabel: string;
  };
  readonly settingsHub: {
    readonly title: string;
    readonly profileSection: string;
    readonly preferencesSection: string;
    readonly automationSection: string;
    readonly workspaceSection: string;
    readonly appSection: string;
    readonly themeLabel: string;
    readonly themeDark: string;
    readonly themeLight: string;
    readonly themeSystem: string;
    readonly accountAndSync: string;
    readonly pinAndBiometrics: string;
    readonly remindersAndTicker: string;
    readonly languageAndTone: string;
    readonly bankNotifRules: string;
    readonly kiraAiProvider: string;
    readonly importAndExport: string;
    readonly workspacesAndMembers: string;
  };
  readonly pin: {
    readonly createTitle: string;
    readonly confirmTitle: string;
    readonly unlockTitle: string;
    readonly verifyCurrentTitle: string;
    readonly manageTitle: string;
    readonly setupSubtitle: string;
    readonly unlockSubtitle: string;
    readonly manageSubtitle: string;
    readonly savingLabel: string;
    readonly verifyingLabel: string;
    readonly mismatchError: string;
    readonly wrongPinError: string;
    readonly cooldownPrefix: string;
    readonly maxAttemptsError: string;
    readonly resetButton: string;
    readonly resetDone: string;
    readonly changePin: string;
    readonly removePin: string;
    readonly biometricLabel: string;
    readonly biometricUnavailable: string;
    readonly backLabel: string;
  };
  readonly auth: {
    readonly loginTitle: string;
    readonly loginSubtitle: string;
    readonly emailLabel: string;
    readonly passwordLabel: string;
    readonly signInBtn: string;
    readonly signingInBtn: string;
    readonly googleBtn: string;
    readonly createAccountBtn: string;
    readonly continueOfflineBtn: string;
    readonly signedInTitle: string;
    readonly signedInSubtitle: string;
    readonly signOutBtn: string;
    readonly backToAppBtn: string;
    readonly registerTitle: string;
    readonly registerSubtitle: string;
    readonly displayNameLabel: string;
    readonly registerBtn: string;
    readonly registeringBtn: string;
    readonly backToSignInBtn: string;
    readonly verifyEmailTitle: string;
    readonly verifyEmailDesc: string;
    readonly otpLabel: string;
    readonly verifyOtpBtn: string;
    readonly verifyingOtpBtn: string;
    readonly resendEmailBtn: string;
    readonly resendSuccess: string;
    readonly invalidSignupFields: string;
    readonly googleNotEnabled: string;
    readonly callbackLoading: string;
    readonly callbackSuccess: string;
    readonly callbackFailed: string;
  };
}

export const UI_COPY_DICTIONARY: Record<Locale, UiCopyCatalog> = {
  id: {
    common: {
      skip: 'Lewati',
      next: 'Lanjut',
      save: 'Simpan',
      cancel: 'Batal',
      retry: 'Coba Lagi',
      addAction: '+ Tambah',
      later: 'Nanti saja',
      settings: 'Pengaturan',
      generalTab: 'Umum',
      appearanceTab: 'Tampilan',
      loadingData: 'Memuat data',
    },
    onboarding: {
      slide1Title: 'Satu tempat untuk semua dompet',
      slide1Desc:
        'Catat arus kas rekening bank, e-wallet, uang tunai, hingga kartu kredit dengan rapi.',
      slide2Title: 'Cek saldo e-money lewat NFC',
      slide2Desc:
        'Tempelkan kartu Mandiri e-money, Flazz, TapCash, Brizzi, JakCard, atau KMT di belakang HP.',
      slide3Title: 'Anggaran dan pengingat tagihan',
      slide3Desc:
        'Pantau batas Safe-to-Spend harian dan terima pengingat sebelum tagihan jatuh tempo.',
      slide4Title: 'Offline-first, aman untuk keluarga',
      slide4Desc:
        'Data tersimpan lokal dengan cepat dan siap disinkronkan ke workspace pribadi atau keluarga.',
      startNow: 'Mulai Sekarang',
      setupTitle: 'Kenalan singkat dulu',
      setupSubtitle: 'Atur nama panggilan untuk avatar profil dan pilih dompet pertama Anda.',
      nicknameLabel: 'Nama panggilan',
      nicknamePlaceholder: 'Contoh: Rizqi',
      firstWalletLabel: 'Dompet pertama (opsional)',
      openingBalanceLabel: 'Saldo awal (opsional)',
      skipAndSetupLater: 'Lewati & atur nanti',
      securityTitle: 'Sinkronisasi & kunci PIN',
      securitySubtitle:
        'Masuk untuk cadangan cloud atau pasang PIN 6-digit. Bisa diatur nanti kapan saja.',
      signInCloud: 'Masuk Akun Cloud',
      setupPinNow: 'Atur PIN 6-Digit',
      continueOffline: 'Lanjut mode lokal saja',
      reminderTitle: 'Mau diingatkan sebelum tagihan jatuh tempo?',
      reminderSubtitle:
        'Aktifkan pengingat lokal agar jadwal pembayaran dan batas anggaran tidak terlewat.',
      reminderItemBills: 'Tagihan rutin dan cicilan H-1 sebelum jatuh tempo',
      reminderItemBudget: 'Peringatan saat kategori anggaran menyentuh 80%',
      reminderItemCredit: 'Pengingat jatuh tempo kartu kredit dan PayLater H-3',
      allowNotifications: 'Izinkan notifikasi',
      notNow: 'Nanti saja',
    },
    home: {
      recordedBalance: 'Saldo Tercatat',
      balanceBreakdown: 'Rincian saldo tercatat',
      dailySafeToSpend: 'Aman Harian',
      daysLeft: 'hari tersisa',
      quickLog: 'Catat',
      quickVoice: 'Suara',
      quickScan: 'Scan',
      quickKira: 'Tanya Kira',
      recentTransactions: 'Transaksi',
      viewAll: 'Lihat semua',
      reportsShortcut: 'Laporan & Skor',
      planningShortcut: 'Target & Aset',
      transferLabel: 'Transfer',
      homeTab: 'Beranda',
      walletsTab: 'Dompet',
      budgetTab: 'Anggaran',
      menuTab: 'Menu',
      cycleSpending: 'Pengeluaran Siklus',
      netWorthAndAssets: 'Kekayaan & Aset',
      billsAndGoals: 'Tagihan & Target',
      monthlyInflow: 'Masuk bulan ini',
      monthlyOutflow: 'Keluar bulan ini',
      walletActivity: 'Aktivitas',
      recurringShortcut: 'Rutin',
      analyticsShortcut: 'Analitik',
    },
    nfc: {
      sheetTitle: 'Pindai e-money',
      readyInstruction: 'Tempelkan kartu di bagian belakang HP, dekat kamera, lalu tahan 2 detik',
      supportedCards:
        'Mendukung Mandiri e-money, BCA Flazz, BNI TapCash, BRI Brizzi, JakCard, MegaCash, dan KMT.',
      readingCard: 'Sedang membaca chip kartu...',
      startScan: 'Mulai Pindai NFC',
      retryScan: 'Coba Lagi',
      openNfcSettings: 'Buka Pengaturan NFC',
      nfcDisabledTitle: 'NFC HP belum aktif',
      nfcDisabledDesc:
        'Aktifkan fitur NFC di pengaturan perangkat untuk membaca saldo kartu e-money.',
      nfcUnsupportedTitle: 'Perangkat tidak mendukung NFC',
      nfcUnsupportedDesc: 'Anda tetap dapat memperbarui saldo kartu e-money secara manual.',
      tagLostError: 'Kartu terlepas terlalu cepat, tempel dan tahan kembali',
      flazzGen1EncryptedError:
        'Terdeteksi kartu BCA Flazz Gen 1 (chip MIFARE terenkripsi BCA). Gunakan input saldo manual di bawah untuk kartu Flazz Gen 1.',
      unsupportedCardError:
        'Kartu belum didukung. Gunakan Mandiri e-money, Flazz Gen 2, TapCash, Brizzi, JakCard, atau KMT',
      genericReadError:
        'Gagal membaca chip kartu. Tempelkan kartu lebih stabil di belakang HP lalu coba lagi',
      saveAndSync: 'Simpan & Sinkronkan',
      addEmoneyCard: 'Tambah Kartu e-money',
      cardUpToDate: 'Saldo dan riwayat kartu sudah sinkron.',
    },
    update: {
      sheetTitle: 'Pembaruan Aplikasi Tersedia',
      updateNow: 'Update Sekarang',
      later: 'Nanti saja',
      checkUpdates: 'Cek Pembaruan',
      checking: 'Memeriksa rilis terbaru...',
      upToDate: 'Aplikasi sudah menggunakan versi terbaru.',
      offlineOrUnavailable: 'Belum dapat memeriksa pembaruan saat ini. Coba lagi saat online.',
      downloading: 'Mengunduh pembaruan APK',
      downloadFailed: 'Unduhan pembaruan gagal. Periksa koneksi lalu coba lagi.',
      currentVersionLabel: 'Versi terpasang',
    },
    settingsHub: {
      title: 'Pengaturan',
      profileSection: 'Akun & Keamanan',
      preferencesSection: 'Tampilan & Bahasa',
      automationSection: 'Otomatisasi & AI',
      workspaceSection: 'Workspace & Data',
      appSection: 'Aplikasi',
      themeLabel: 'Tema Aplikasi',
      themeDark: 'Gelap',
      themeLight: 'Terang',
      themeSystem: 'Sistem',
      accountAndSync: 'Akun & Sinkronisasi Cloud',
      pinAndBiometrics: 'Kunci PIN & Biometrik',
      remindersAndTicker: 'Pengingat & Ticker Kurs',
      languageAndTone: 'Bahasa & Gaya Bicara Kira',
      bankNotifRules: 'Aturan Notifikasi Bank',
      kiraAiProvider: 'Pengaturan Provider AI Kira',
      importAndExport: 'Impor & Ekspor Mutasi',
      workspacesAndMembers: 'Kelola Workspace & Anggota',
    },
    pin: {
      createTitle: 'Buat PIN 6-digit',
      confirmTitle: 'Konfirmasi PIN 6-digit',
      unlockTitle: 'Masukkan PIN Kirafin',
      verifyCurrentTitle: 'Masukkan PIN saat ini',
      manageTitle: 'Kelola Kunci PIN',
      setupSubtitle: 'Saldo selalu disamarkan saat aplikasi dibuka sampai PIN diverifikasi.',
      unlockSubtitle: 'Masukkan 6 digit PIN untuk mengakses buku kas lokal Anda.',
      manageSubtitle: 'Ubah PIN, atur sidik jari perangkat, atau nonaktifkan kunci lokal.',
      savingLabel: 'Menyimpan PIN...',
      verifyingLabel: 'Memverifikasi PIN...',
      mismatchError: 'PIN konfirmasi tidak cocok. Masukkan PIN 6-digit baru.',
      wrongPinError: 'PIN salah. Periksa kembali lalu coba lagi.',
      cooldownPrefix: 'Terlalu banyak percobaan. Tunggu',
      maxAttemptsError: 'Batas percobaan PIN terlampaui. Reset PIN untuk melanjutkan.',
      resetButton: 'Reset PIN & Data Lokal',
      resetDone: 'PIN lokal dihapus. Buat PIN 6-digit baru.',
      changePin: 'Ubah PIN 6-digit',
      removePin: 'Hapus Kunci PIN',
      biometricLabel: 'Kunci Biometrik / Sidik Jari',
      biometricUnavailable: 'Perangkat belum mengaktifkan biometrik.',
      backLabel: 'Kembali',
    },
    auth: {
      loginTitle: 'Masuk ke Kirafin',
      loginSubtitle:
        'Sinkronkan workspace Anda di HP dan Web, atau lanjutkan secara lokal tanpa akun.',
      emailLabel: 'Email',
      passwordLabel: 'Kata Sandi',
      signInBtn: 'Masuk',
      signingInBtn: 'Memproses...',
      googleBtn: 'Lanjutkan dengan Google',
      createAccountBtn: 'Buat akun baru',
      continueOfflineBtn: 'Lanjut Mode Lokal',
      signedInTitle: 'Akun Cloud Aktif',
      signedInSubtitle: 'Workspace Anda terhubung ke cadangan Supabase.',
      signOutBtn: 'Keluar & Hapus Cache Lokal',
      backToAppBtn: 'Kembali',
      registerTitle: 'Buat Akun Kirafin',
      registerSubtitle: 'Daftar akun cloud untuk sinkronisasi antar perangkat dan keluarga.',
      displayNameLabel: 'Nama Tampilan',
      registerBtn: 'Buat Akun',
      registeringBtn: 'Membuat Akun...',
      backToSignInBtn: 'Kembali ke Halaman Masuk',
      verifyEmailTitle: 'Verifikasi Email Anda',
      verifyEmailDesc:
        'Ketuk tautan konfirmasi di kotak masuk email Anda, atau masukkan kode OTP 6-digit dari email konfirmasi.',
      otpLabel: 'Kode Verifikasi (OTP)',
      verifyOtpBtn: 'Verifikasi Kode',
      verifyingOtpBtn: 'Memverifikasi...',
      resendEmailBtn: 'Kirim Ulang Email Konfirmasi',
      resendSuccess: 'Email konfirmasi baru sudah dikirim ke kotak masuk Anda.',
      invalidSignupFields:
        'Isi nama tampilan, alamat email valid, dan kata sandi minimal 8 karakter.',
      googleNotEnabled:
        'Masuk Google belum diaktifkan di Supabase Dashboard (Authentication -> Providers -> Google). Gunakan masuk Email atau Mode Lokal dulu.',
      callbackLoading: 'Menyelesaikan autentikasi akun...',
      callbackSuccess: 'Email terverifikasi. Mengalihkan ke aplikasi...',
      callbackFailed: 'Tautan autentikasi tidak valid atau sudah kedaluwarsa.',
    },
  },
  en: {
    common: {
      skip: 'Skip',
      next: 'Continue',
      save: 'Save',
      cancel: 'Cancel',
      retry: 'Try Again',
      addAction: '+ Add',
      later: 'Not now',
      settings: 'Settings',
      generalTab: 'General',
      appearanceTab: 'Appearance',
      loadingData: 'Loading data',
    },
    onboarding: {
      slide1Title: 'All your wallets in one view',
      slide1Desc: 'Track bank accounts, e-wallets, cash, and credit cards from a single ledger.',
      slide2Title: 'Instant NFC e-money balance check',
      slide2Desc: 'Tap Mandiri e-money, Flazz, TapCash, Brizzi, JakCard, or KMT behind your phone.',
      slide3Title: 'Daily budgets and bill alerts',
      slide3Desc:
        'Monitor your daily Safe-to-Spend limit and receive timely reminders before due dates.',
      slide4Title: 'Offline-first for you and family',
      slide4Desc: 'Entries save locally at once and sync cleanly to personal or family workspaces.',
      startNow: 'Start Now',
      setupTitle: 'Quick setup',
      setupSubtitle:
        'Add a nickname for your profile avatar and optionally pick your first wallet.',
      nicknameLabel: 'Nickname',
      nicknamePlaceholder: 'Example: Rizqi',
      firstWalletLabel: 'First wallet (optional)',
      openingBalanceLabel: 'Opening balance (optional)',
      skipAndSetupLater: 'Skip and set up later',
      securityTitle: 'Cloud sync & PIN lock',
      securitySubtitle:
        'Sign in for cloud backup or set a 6-digit PIN. You can always do this later.',
      signInCloud: 'Sign in to Cloud',
      setupPinNow: 'Set 6-Digit PIN',
      continueOffline: 'Continue offline locally',
      reminderTitle: 'Want reminders before bills are due?',
      reminderSubtitle:
        'Enable local alerts so recurring payments and budget thresholds stay visible.',
      reminderItemBills: 'Recurring bills and installments 1 day before due date',
      reminderItemBudget: 'Warning when a category budget reaches 80%',
      reminderItemCredit: 'Credit card and PayLater reminders 3 days before due date',
      allowNotifications: 'Allow notifications',
      notNow: 'Not now',
    },
    home: {
      recordedBalance: 'Recorded Balance',
      balanceBreakdown: 'Recorded balance breakdown',
      dailySafeToSpend: 'Safe to Spend',
      daysLeft: 'days left',
      quickLog: 'Log',
      quickVoice: 'Voice',
      quickScan: 'Scan',
      quickKira: 'Ask Kira',
      recentTransactions: 'Transactions',
      viewAll: 'View all',
      reportsShortcut: 'Reports & Score',
      planningShortcut: 'Goals & Assets',
      transferLabel: 'Transfer',
      homeTab: 'Home',
      walletsTab: 'Wallets',
      budgetTab: 'Budget',
      menuTab: 'Menu',
      cycleSpending: 'Cycle Spending',
      netWorthAndAssets: 'Net Worth & Assets',
      billsAndGoals: 'Bills & Goals',
      monthlyInflow: 'Monthly inflow',
      monthlyOutflow: 'Monthly outflow',
      walletActivity: 'Activity',
      recurringShortcut: 'Recurring',
      analyticsShortcut: 'Analytics',
    },
    nfc: {
      sheetTitle: 'Scan e-money',
      readyInstruction:
        'Hold your card behind the phone near the camera and keep steady for 2 seconds',
      supportedCards:
        'Supports Mandiri e-money, BCA Flazz, BNI TapCash, BRI Brizzi, JakCard, MegaCash, and KMT.',
      readingCard: 'Reading card chip...',
      startScan: 'Start NFC Scan',
      retryScan: 'Try Again',
      openNfcSettings: 'Open NFC Settings',
      nfcDisabledTitle: 'Phone NFC is off',
      nfcDisabledDesc: 'Turn on NFC in device settings to read e-money card balances.',
      nfcUnsupportedTitle: 'NFC hardware unavailable',
      nfcUnsupportedDesc: 'You can still update your e-money card balance manually.',
      tagLostError: 'Card moved away too quickly. Hold it flat and steady again',
      flazzGen1EncryptedError:
        'Detected legacy BCA Flazz Gen 1 (encrypted MIFARE chip). Use the manual balance entry below for Flazz Gen 1 cards.',
      unsupportedCardError:
        'Card not supported yet. Use Mandiri e-money, Flazz Gen 2, TapCash, Brizzi, JakCard, or KMT',
      genericReadError:
        'Could not read card chip. Hold the card steady behind your phone and try again',
      saveAndSync: 'Save & Sync',
      addEmoneyCard: 'Add E-Money Card',
      cardUpToDate: 'Card balance and history are already up to date.',
    },
    update: {
      sheetTitle: 'App Update Available',
      updateNow: 'Update Now',
      later: 'Not now',
      checkUpdates: 'Check for Updates',
      checking: 'Checking latest release...',
      upToDate: 'You are already running the latest version.',
      offlineOrUnavailable: 'Unable to check for updates right now. Try again when online.',
      downloading: 'Downloading APK update',
      downloadFailed: 'Update download failed. Check your connection and try again.',
      currentVersionLabel: 'Installed version',
    },
    settingsHub: {
      title: 'Settings',
      profileSection: 'Account & Security',
      preferencesSection: 'Appearance & Language',
      automationSection: 'Automation & AI',
      workspaceSection: 'Workspace & Data',
      appSection: 'App',
      themeLabel: 'App Theme',
      themeDark: 'Dark',
      themeLight: 'Light',
      themeSystem: 'System',
      accountAndSync: 'Account & Cloud Sync',
      pinAndBiometrics: 'PIN Lock & Biometrics',
      remindersAndTicker: 'Reminders & FX Ticker',
      languageAndTone: 'Language & Kira Tone',
      bankNotifRules: 'Bank Notification Rules',
      kiraAiProvider: 'Kira AI Provider Settings',
      importAndExport: 'Import & Export Statements',
      workspacesAndMembers: 'Workspaces & Members',
    },
    pin: {
      createTitle: 'Create a 6-digit PIN',
      confirmTitle: 'Confirm your 6-digit PIN',
      unlockTitle: 'Enter your Kirafin PIN',
      verifyCurrentTitle: 'Enter current PIN',
      manageTitle: 'Manage PIN Lock',
      setupSubtitle: 'Balances stay masked on launch until your PIN is verified.',
      unlockSubtitle: 'Verify your identity to access your local ledger.',
      manageSubtitle: 'Change your PIN, toggle device biometrics, or remove local lock.',
      savingLabel: 'Saving PIN...',
      verifyingLabel: 'Verifying PIN...',
      mismatchError: 'PIN confirmation did not match. Enter a new 6-digit PIN.',
      wrongPinError: 'Incorrect PIN. Check your digits and try again.',
      cooldownPrefix: 'Too many attempts. Wait',
      maxAttemptsError: 'Maximum PIN attempts exceeded. Reset PIN to continue.',
      resetButton: 'Reset PIN & Local Data',
      resetDone: 'Local PIN cleared. Set a new 6-digit PIN.',
      changePin: 'Change 6-digit PIN',
      removePin: 'Remove PIN Lock',
      biometricLabel: 'Device Biometric Lock',
      biometricUnavailable: 'No fingerprint or face lock enrolled on this device.',
      backLabel: 'Back',
    },
    auth: {
      loginTitle: 'Sign In to Kirafin',
      loginSubtitle: 'Sync your workspace across mobile and web, or continue offline locally.',
      emailLabel: 'Email',
      passwordLabel: 'Password',
      signInBtn: 'Sign In',
      signingInBtn: 'Signing in...',
      googleBtn: 'Continue with Google',
      createAccountBtn: 'Create new account',
      continueOfflineBtn: 'Continue Local Mode',
      signedInTitle: 'Cloud Account Connected',
      signedInSubtitle: 'Your workspace is linked with Supabase cloud sync.',
      signOutBtn: 'Sign Out & Clear Local Cache',
      backToAppBtn: 'Back',
      registerTitle: 'Create Kirafin Account',
      registerSubtitle: 'Register a cloud account to sync wallets across devices and family.',
      displayNameLabel: 'Display Name',
      registerBtn: 'Create Account',
      registeringBtn: 'Creating Account...',
      backToSignInBtn: 'Back to Sign In',
      verifyEmailTitle: 'Verify Your Email',
      verifyEmailDesc:
        'Open the confirmation link sent to your inbox, or enter the 6-digit OTP code from the email.',
      otpLabel: 'Verification Code (OTP)',
      verifyOtpBtn: 'Verify Code',
      verifyingOtpBtn: 'Verifying...',
      resendEmailBtn: 'Resend Confirmation Email',
      resendSuccess: 'A fresh confirmation email has been sent to your inbox.',
      invalidSignupFields:
        'Provide your display name, a valid email, and an 8+ character password.',
      googleNotEnabled:
        'Google Sign-In is not enabled in Supabase Dashboard (Authentication -> Providers -> Google) yet. Use Email Sign-In or Local Mode for now.',
      callbackLoading: 'Completing account verification...',
      callbackSuccess: 'Email verified. Returning to app...',
      callbackFailed: 'Verification link is invalid or expired.',
    },
  },
};

export function getUiCopy(locale: Locale): UiCopyCatalog {
  return UI_COPY_DICTIONARY[locale];
}
