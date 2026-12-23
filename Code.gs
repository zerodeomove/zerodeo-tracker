/**
 * ZERODEO — Tracker Kegiatan & Budgeting (Apps Script, auto-generate)
 * ---------------------------------------------------------------------
 * Cara pasang di Google Sheet KOSONG (bebas nama filenya):
 * 1. Extensions -> Apps Script.
 * 2. Hapus isi Code.gs default, paste SELURUH isi file ini.
 * 3. Save (ikon disket), lalu RELOAD tab Google Sheets-nya (F5).
 * 4. Muncul menu baru "Zerodeo Tools" di sebelah menu Help.
 *    Klik Zerodeo Tools -> Setup / Reset Tracker.
 * 5. Google minta otorisasi pertama kali -> Allow / Izinkan.
 * 6. Tab "kegiatan", "plafon_fixed", "ringkasan" otomatis terbentuk
 *    lengkap dengan header, dropdown, formula, dan 1 baris contoh.
 * 7. Buat expose data ke dashboard nanti: Deploy -> New deployment
 *    -> Web app -> Execute as: Me -> Who has access: sesuai kebutuhan
 *    -> Deploy. Copy URL-nya.
 *
 * Menjalankan "Setup / Reset Tracker" lagi kapan saja akan MENGOSONGKAN
 * ULANG ketiga tab itu ke kondisi awal (formula & struktur, bukan data
 * yang sudah diisi tim) — hati-hati kalau sudah ada isian asli.
 *
 * PENTING: Code.gs bergantung pada Marketing.gs (isAuthorized_, mkt_getData,
 * mkt_handlePost) dan Hub.gs (identitas dari Hub, tim, aturan approve, log).
 * Di project Apps Script, paste KETIGANYA sebagai file terpisah, lalu
 * Deploy -> New version.
 */

// Penanda versi kode. Ubah setiap kali Code.gs diedit; tampil di dashboard (baris "Terakhir ambil data")
// supaya kelihatan versi mana yang sebenarnya melayani dashboard (beda dengan isi editor kalau
// belum Deploy -> New version).
var KODE_VERSI = '2026-12-23 unggah aman';

var HEADER_ROW = 4;
// BUKAN batas jumlah kegiatan. Ini hanya sampai baris mana template di Sheet disiapkan
// (rumus No/Selisih, format, dropdown). Lewat dari itu, dashboard membuat baris dan
// rumusnya sendiri, jadi jumlah kegiatan tidak dibatasi.
var TEMPLATE_LAST_ROW = 500;
var CURR_FORMAT = '"Rp"#,##0;("Rp"#,##0);-';
var DATE_FORMAT = 'dd-mmm-yy';

// Tidak ada lagi PIN bersama: yang boleh approve/reject ditentukan peran di token dari Hub
// (approver / admin), dan semua aksi dicatat di tab log_aktivitas. Lihat Hub.gs.

var KATEGORI_LIST = ['Peralatan/Kulak', 'Packaging Tambahan', 'Ongkos Kirim/Logistik',
                      'Konten & Aktivasi Akar', 'Operasional Tim', 'Lain-lain'];
// PIC disimpan sebagai ID anggota (daftarnya di tab Tim, disinkron dari Hub). Lihat Hub.gs.
var STATUS_LIST = ['Draft', 'Siap Ajukan', 'Diajukan', 'Approved', 'Ditolak', 'Revisi', 'Ditransfer', 'Selesai', 'Dibatalkan'];
// Status "Dibatalkan" = kegiatan yang dibatalkan/salah input (pengganti hapus). Tidak dihitung di
// total, saldo dana, dan Perlu Ditransfer, tapi barisnya tetap ada dan bisa dipulihkan.
var STATUS_BATAL = 'Dibatalkan';
// Mengubah atau membatalkan kegiatan berstatus ini hanya boleh oleh approver/admin (uangnya sudah diputuskan/bergerak).
var STATUS_KEPUTUSAN = ['Approved', 'Ditransfer', 'Selesai'];
var TIPE_LIST = ['Capex', 'Opex'];

// Posisi kolom di tab kegiatan (nomor kolom, mulai dari 1). Kalau nambah/geser
// kolom, ubah di sini DAN huruf kolom di formula (buildKegiatanSheet, plafon,
// ringkasan) — urutannya harus sama dengan array headers.
var COL = {
  NO: 1, TGL_DICATAT: 2, DEADLINE: 3, PROJECT: 4, ITEM: 5, KATEGORI: 6, TIPE: 7,
  JALUR: 8, PIC: 9, ESTIMASI: 10, STATUS: 11, PIC_TRANSAKSI: 12,
  NOMINAL_TRANSFER: 13, TGL_TRANSFER: 14, ACTUAL: 15, SELISIH: 16, NOTA: 17, CATATAN: 18,
  DANA: 19, ID: 20, INVOICE: 21
};

var NOTA_FOLDER_NAME = 'Zerodeo - Nota Bukti';
// Opsional: ID folder Drive buatan sendiri, diisi di Script Properties (NOTA_FOLDER_ID).
// ID = bagian terakhir alamat folder: drive.google.com/drive/folders/<ID>.
// Kalau kosong, folder NOTA_FOLDER_NAME dicari/dibuat otomatis.
var NOTA_FOLDER_ID_KEY = 'NOTA_FOLDER_ID';
// ID folder nota TIDAK ditulis di kode (repo ini public). Isi lewat Script Property NOTA_FOLDER_ID.
// Kalau kosong, folder NOTA_FOLDER_NAME dicari/dibuat otomatis.
var NOTA_FOLDER_ID = '';

// ============================================================
// MENU
// ============================================================
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Zerodeo Tools')
    .addItem('Setup / Reset Tracker', 'setupTracker')
    .addItem('Perluas Tabel', 'perluasTabel')
    .addItem('Sinkron Tim dari Hub', 'menuSinkronTim')
    .addItem('Pasang Sinkron Harian', 'pasangTriggerSinkron')
    .addItem('Isi ID Kegiatan', 'isiIdKegiatan')
    .addToUi();
}

// Menyiapkan tab kegiatan sampai baris TEMPLATE_LAST_ROW dan memperbarui rumus tab lain
// supaya tidak terbatas. Data yang sudah ada TIDAK dihapus (beda dengan Setup / Reset).
function perluasTabel() {
  var ui = SpreadsheetApp.getUi();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('kegiatan');
  if (!sheet) {
    ui.alert('Tab kegiatan tidak ditemukan. Jalankan Setup / Reset Tracker dulu.');
    return;
  }
  var res = ui.alert('Perluas Tabel',
    'Menyiapkan rumus, format, dan dropdown tab kegiatan sampai baris ' + TEMPLATE_LAST_ROW +
    ', serta memperbarui rumus tab ringkasan dan plafon_fixed. Data yang sudah ada TIDAK dihapus. Lanjut?',
    ui.ButtonSet.OK_CANCEL);
  if (res !== ui.Button.OK) return;
  extendTemplate_(ss, sheet);
  ui.alert('Selesai. Tab kegiatan siap sampai baris ' + TEMPLATE_LAST_ROW +
    '. Lewat dari itu pun tetap bisa: dashboard menambah baris dan rumusnya otomatis.');
}

function extendTemplate_(ss, sheet) {
  applyKegiatanTemplate_(sheet);
  recreateKegiatanFilter_(sheet);
  buildRingkasanSheet(ss); // isinya rumus semua, aman dibangun ulang

  // plafon_fixed: perbarui rumus "Terpakai" di tempat (kolom Plafon yang diisi manual tidak disentuh)
  var plafon = ss.getSheetByName('plafon_fixed');
  if (plafon) {
    KATEGORI_LIST.forEach(function (kat, i) {
      var r = HEADER_ROW + 1 + i;
      if (plafon.getRange(r, 1).getValue() === kat) {
        plafon.getRange(r, 3).setFormula(plafonUsedFormula_(r)).setNumberFormat(CURR_FORMAT);
      }
    });
  }

  // dana: rumus "Terpakai" tiap dana diperbarui (mengabaikan kegiatan Dibatalkan)
  var dana = ss.getSheetByName(DANA_TAB);
  if (dana) ensureDanaReimburseCol_(dana);
  if (dana && dana.getLastRow() >= 2) {
    for (var dr = 2; dr <= dana.getLastRow(); dr++) {
      if (cleanText_(dana.getRange(dr, 1).getValue(), 80)) {
        dana.getRange(dr, 6).setFormula(danaUsedFormula_(dr)).setNumberFormat(CURR_FORMAT);
        dana.getRange(dr, 7).setFormula(danaSaldoFormula_(dr)).setNumberFormat(CURR_FORMAT);
      }
    }
  }
}

function setupTracker() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  buildKegiatanSheet(ss);
  buildPlafonSheet(ss);
  buildRingkasanSheet(ss);
  SpreadsheetApp.getUi().alert('Setup selesai — cek tab kegiatan, plafon_fixed, ringkasan.');
}

function getOrResetSheet(ss, name) {
  var sheet = ss.getSheetByName(name);
  if (sheet) {
    sheet.clear();
    sheet.clearFormats();
    sheet.getDataRange().clearDataValidations();
    var existingFilter = sheet.getFilter();
    if (existingFilter) existingFilter.remove();
  } else {
    sheet = ss.insertSheet(name);
  }
  return sheet;
}

function styleHeaderRow(sheet, row, numCols) {
  sheet.getRange(row, 1, 1, numCols)
    .setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#1F4E5F')
    .setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
  sheet.setRowHeight(row, 34);
}

// ============================================================
// KATEGORI — daftar yang bisa bertambah
// Disimpan di tab "kategori" (dibuat otomatis, isi awal = KATEGORI_LIST).
// Kategori baru dari form dashboard ditambahkan ke sini. Setup / Reset Tracker
// TIDAK menghapus tab ini, jadi kategori tambahan tidak hilang.
// ============================================================
var KATEGORI_TAB = 'kategori';

function ensureKategoriTab_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(KATEGORI_TAB);
  if (sheet) return sheet;
  sheet = ss.insertSheet(KATEGORI_TAB);
  sheet.getRange(1, 1).setValue('Kategori')
    .setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#1F4E5F');
  sheet.setFrozenRows(1);
  sheet.setColumnWidth(1, 260);
  sheet.getRange(2, 1, KATEGORI_LIST.length, 1).setValues(KATEGORI_LIST.map(function (k) { return [k]; }));
  return sheet;
}

function cleanKategori_(s) {
  return String(s === null || s === undefined ? '' : s).replace(/\s+/g, ' ').trim().slice(0, 60);
}

function getKategoriList() {
  var sheet = ensureKategoriTab_();
  var last = sheet.getLastRow();
  var out = [];
  if (last >= 2) {
    sheet.getRange(2, 1, last - 1, 1).getValues().forEach(function (row) {
      var k = cleanKategori_(row[0]);
      if (k) out.push(k);
    });
  }
  return out.length ? out : KATEGORI_LIST.slice();
}

// Samakan dengan daftar yang ada (abaikan huruf besar/kecil dan spasi berlebih).
// Kategori yang benar-benar baru ditambahkan ke tab "kategori" dan dropdown
// di tab kegiatan ikut diperbarui. Return nama kanonik ('' kalau kosong).
function resolveKategori_(raw) {
  var clean = cleanKategori_(raw);
  if (!clean) return '';
  var list = getKategoriList();
  for (var i = 0; i < list.length; i++) {
    if (list[i].toLowerCase() === clean.toLowerCase()) return list[i];
  }
  // Cegah teks yang diawali = + - @ dibaca Sheets sebagai formula.
  var safe = /^[=+\-@]/.test(clean) ? ' ' + clean : clean;
  ensureKategoriTab_().appendRow([safe]);
  list.push(clean);
  var kegiatan = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('kegiatan');
  if (kegiatan) setColumnDropdown_(kegiatan, COL.KATEGORI, list);
  return clean;
}

// ============================================================
// DANA — transfer bulk yang dipakai untuk banyak kebutuhan
// Tab "dana" (dibuat otomatis): satu baris per transfer bulk. Kebutuhan ditautkan
// lewat kolom "Dana" (S) di tab kegiatan. Saldo = Nominal - total Actual kebutuhan
// yang tertaut. Kebutuhan tertaut tidak punya Nominal Transfer sendiri (uangnya sudah
// ada di dana), jadi tidak terhitung dua kali. Jalurnya "Dana", dan statusnya langsung
// "Ditransfer" sehingga tinggal di-Lengkapi.
// Setup / Reset Tracker TIDAK menghapus tab "dana".
// ============================================================
var DANA_TAB = 'dana';
var DANA_HEADERS = ['Nama Dana', 'Nominal (Rp)', 'Tgl Transfer', 'PIC Transaksi', 'Catatan', 'Terpakai (Rp)', 'Saldo (Rp)', 'Dicatat Pada', 'Reimburse (Rp)'];
var DANA_COL_REIMBURSE = 9;   // total uang talangan yang sudah diganti (menambah saldo)
var JALUR_DANA = 'Dana';

function colLetter_(n) {
  var s = '';
  while (n > 0) {
    var m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

// Rentang satu kolom di tab kegiatan, tanpa batas bawah (K5:K), jadi rumus di tab lain
// otomatis ikut kalau baris bertambah.
function kegiatanRange_(col) {
  var L = colLetter_(col);
  return 'kegiatan!$' + L + '$' + (HEADER_ROW + 1) + ':$' + L;
}

// ============================================================
// BARIS KEGIATAN — tidak ada batas jumlah
// ============================================================

// Dropdown untuk seluruh kolom (dari baris data pertama sampai baris terakhir di sheet).
function setColumnDropdown_(sheet, col, list) {
  var rule = SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(true).build();
  sheet.getRange(HEADER_ROW + 1, col, Math.max(sheet.getMaxRows() - HEADER_ROW, 1), 1).setDataValidation(rule);
}

// ============================================================
// ID tetap per kegiatan (kolom T). Nomor baris bisa bergeser kalau Sheet diurutkan atau
// ada baris dihapus, jadi hal yang perlu pengenal stabil (mis. penanda "menunggu tindakan")
// memakai ID ini. Baris baru diberi ID saat dibuat; baris lama diisi sekali di sini.
// ============================================================
function newKegiatanId_() {
  return 'k-' + Utilities.getUuid().replace(/-/g, '').slice(0, 10);
}

function ensureIdColumn_(sheet) {
  var cell = sheet.getRange(HEADER_ROW, COL.ID);
  if (String(cell.getValue() || '').trim() !== '') return;
  cell.setValue('ID')
    .setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#1F4E5F')
    .setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
  sheet.setColumnWidth(COL.ID, 90);
}

// Kolom Invoice (penawaran / invoice dari vendor saat pengajuan, sama seperti di Budget WBA). Dibuat otomatis kalau belum ada.
function ensureInvoiceColumn_(sheet) {
  var cell = sheet.getRange(HEADER_ROW, COL.INVOICE);
  if (String(cell.getValue() || '').trim() !== '') return;
  cell.setValue('Invoice')
    .setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#1F4E5F')
    .setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
  sheet.setColumnWidth(COL.INVOICE, 120);
}

// Isi sel Invoice: satu invoice per baris, "Keterangan: link" (mis. "DP: https://…", "Pelunasan: https://…").
// Sel lama yang hanya berisi link dibaca sebagai satu invoice berketerangan "Invoice".
function invoiceList_(v) {
  return String(v || '').split(/\n+/).map(function (line) {
    var m = /^(.*?)\s*:?\s*(https?:\/\/\S+)\s*$/.exec(line.trim());
    return m ? { ket: m[1].replace(/:$/, '').trim() || 'Invoice', url: m[2] } : null;
  }).filter(Boolean);
}
function invoiceKet_(v, cadangan) { return cleanText_(v, 40).replace(/[:\n]/g, ' ').trim() || cadangan; }

// Mengisi ID untuk baris berisi item yang belum punya ID. Mengembalikan jumlah ID yang dibuat.
// Aman dipanggil berulang; tidak menyentuh ID yang sudah ada.
function ensureKegiatanIds_() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('kegiatan');
  if (!sheet) return 0;
  var last = sheet.getLastRow();
  if (last <= HEADER_ROW) return 0;
  var n = last - HEADER_ROW;
  var missing = function (items, ids) {
    for (var i = 0; i < n; i++) {
      if (String(items[i][0] || '').trim() !== '' && String(ids[i][0] || '').trim() === '') return true;
    }
    return false;
  };
  ensureIdColumn_(sheet);
  var read = function () {
    return [sheet.getRange(HEADER_ROW + 1, COL.ITEM, n, 1).getValues(),
            sheet.getRange(HEADER_ROW + 1, COL.ID, n, 1).getValues()];
  };
  var cur = read();
  if (!missing(cur[0], cur[1])) return 0;

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return 0;   // dicoba lagi saat data dimuat berikutnya
  try {
    cur = read();   // baca ulang di dalam kunci: jangan menimpa ID yang baru dibuat proses lain
    var items = cur[0], ids = cur[1], made = 0;
    for (var i = 0; i < n; i++) {
      if (String(items[i][0] || '').trim() !== '' && String(ids[i][0] || '').trim() === '') {
        ids[i][0] = newKegiatanId_();
        made++;
      }
    }
    if (made) sheet.getRange(HEADER_ROW + 1, COL.ID, n, 1).setValues(ids);
    return made;
  } finally {
    lock.releaseLock();
  }
}

// Menu: jalankan manual kalau mau memastikan semua baris lama sudah punya ID.
function isiIdKegiatan() {
  var made = ensureKegiatanIds_();
  SpreadsheetApp.getUi().alert(made ? ('ID dibuat untuk ' + made + ' kegiatan.') : 'Semua kegiatan sudah punya ID.');
}

function lastKegiatanRow_() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('kegiatan');
  return sheet ? sheet.getLastRow() : 0;
}

// Baris kosong pertama di kolom Item Kegiatan; kalau semuanya terisi, baris setelah yang
// terakhir. Satu kali baca (bukan satu per baris), dan tanpa batas atas.
function nextKegiatanRow_(sheet) {
  var first = HEADER_ROW + 1;
  var last = sheet.getLastRow();
  if (last >= first) {
    var items = sheet.getRange(first, COL.ITEM, last - first + 1, 1).getValues();
    for (var i = 0; i < items.length; i++) {
      if (!items[i][0]) return first + i;
    }
  }
  return Math.max(last, first - 1) + 1;
}

// Pastikan baris ada di grid sheet dan punya rumus No (A) dan Selisih (P).
function prepareKegiatanRow_(sheet, row) {
  if (row > sheet.getMaxRows()) {
    sheet.insertRowsAfter(sheet.getMaxRows(), Math.max(row - sheet.getMaxRows(), 100));
  }
  var no = sheet.getRange(row, COL.NO);
  if (!no.getFormula() && no.getValue() === '') {
    no.setFormula('=IF(E' + row + '="","",ROW()-' + HEADER_ROW + ')');
  }
  var selisih = sheet.getRange(row, COL.SELISIH);
  if (!selisih.getFormula() && selisih.getValue() === '') {
    selisih.setFormula('=IF(O' + row + '="","",O' + row + '-J' + row + ')').setNumberFormat(CURR_FORMAT);
  }
}

// Isi rumus hanya di sel yang masih kosong (sel berisi, misal angka 1 di baris contoh,
// tidak disentuh). Satu panggilan per blok sel kosong yang berurutan.
function fillFormulasWhereMissing_(sheet, col, first, last, makeFormula) {
  var n = last - first + 1;
  var range = sheet.getRange(first, col, n, 1);
  var formulas = range.getFormulas();
  var values = range.getValues();
  var missing = function (i) { return formulas[i][0] === '' && (values[i][0] === '' || values[i][0] === null); };
  var i = 0;
  while (i < n) {
    if (!missing(i)) { i++; continue; }
    var block = [];
    var j = i;
    while (j < n && missing(j)) { block.push([makeFormula(first + j)]); j++; }
    sheet.getRange(first + i, col, block.length, 1).setFormulas(block);
    i = j;
  }
}

// Menyiapkan baris data pertama sampai TEMPLATE_LAST_ROW: rumus, format tanggal/Rp, dropdown.
// Aman dijalankan berulang dan tidak menghapus data.
function applyKegiatanTemplate_(sheet) {
  var first = HEADER_ROW + 1, last = TEMPLATE_LAST_ROW;
  if (sheet.getMaxRows() < last) sheet.insertRowsAfter(sheet.getMaxRows(), last - sheet.getMaxRows());
  fillFormulasWhereMissing_(sheet, COL.NO, first, last, function (r) {
    return '=IF(E' + r + '="","",ROW()-' + HEADER_ROW + ')';
  });
  fillFormulasWhereMissing_(sheet, COL.SELISIH, first, last, function (r) {
    return '=IF(O' + r + '="","",O' + r + '-J' + r + ')';
  });
  var n = last - first + 1;
  [[COL.TGL_DICATAT, DATE_FORMAT], [COL.DEADLINE, DATE_FORMAT], [COL.ESTIMASI, CURR_FORMAT],
   [COL.NOMINAL_TRANSFER, CURR_FORMAT], [COL.TGL_TRANSFER, DATE_FORMAT], [COL.ACTUAL, CURR_FORMAT],
   [COL.SELISIH, CURR_FORMAT]].forEach(function (f) {
    sheet.getRange(first, f[0], n, 1).setNumberFormat(f[1]);
  });
  setColumnDropdown_(sheet, COL.PROJECT, ['Zerodeo']);
  setColumnDropdown_(sheet, COL.KATEGORI, getKategoriList());
  setColumnDropdown_(sheet, COL.TIPE, TIPE_LIST);
  setColumnDropdown_(sheet, COL.JALUR, ['Fixed', 'Pengajuan', JALUR_DANA]);
  setColumnDropdown_(sheet, COL.PIC, picIdList_());
  setColumnDropdown_(sheet, COL.STATUS, STATUS_LIST);
  setColumnDropdown_(sheet, COL.PIC_TRANSAKSI, picIdList_());
  var danaNames = getDanaNames_();
  if (danaNames.length) setColumnDropdown_(sheet, COL.DANA, danaNames);
}

function recreateKegiatanFilter_(sheet) {
  var existing = sheet.getFilter();
  if (existing) existing.remove();
  sheet.getRange(HEADER_ROW, 1, TEMPLATE_LAST_ROW - HEADER_ROW + 1, COL.DANA).createFilter();
}

function cleanText_(s, max) {
  return String(s === null || s === undefined ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max || 200);
}

// Cegah teks yang diawali = + - @ dibaca Sheets sebagai formula.
function safeText_(s) {
  return /^[=+\-@]/.test(s) ? ' ' + s : s;
}

function ensureDanaTab_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(DANA_TAB);
  if (sheet) return sheet;
  sheet = ss.insertSheet(DANA_TAB);
  sheet.getRange(1, 1, 1, DANA_HEADERS.length).setValues([DANA_HEADERS])
    .setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#1F4E5F');
  sheet.setFrozenRows(1);
  [220, 130, 100, 110, 220, 130, 130, 110, 130].forEach(function (w, i) { sheet.setColumnWidth(i + 1, w); });
  return sheet;
}

// Header kolom "Dana" di tab kegiatan. Sheet yang dibuat sebelum fitur ini belum
// punya kolom itu, jadi ditambahkan di sini (hanya kalau selnya masih kosong).
function ensureDanaColumn_() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('kegiatan');
  if (!sheet) return;
  var cell = sheet.getRange(HEADER_ROW, COL.DANA);
  if (String(cell.getValue() || '').trim() !== '') return;
  cell.setValue('Dana')
    .setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#1F4E5F')
    .setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);
  sheet.setColumnWidth(COL.DANA, 140);
}

function readDana_() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(DANA_TAB);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, DANA_HEADERS.length).getValues();
  var tz = Session.getScriptTimeZone();
  var out = [];
  rows.forEach(function (row, i) {
    var nama = cleanText_(row[0], 80);
    if (!nama) return;
    var o = { _row: i + 2 };
    DANA_HEADERS.forEach(function (h, c) {
      var v = row[c];
      if (v instanceof Date) v = Utilities.formatDate(v, tz, 'yyyy-MM-dd');
      o[h] = (v === '' || v === null) ? null : v;
    });
    o['Nama Dana'] = nama;
    out.push(o);
  });
  return out;
}

function getDanaData_() {
  ensureDanaTab_();
  ensureDanaColumn_();
  return readDana_();
}

function getDanaNames_() {
  return readDana_().map(function (d) { return d['Nama Dana']; });
}

function findDana_(name) {
  var key = cleanText_(name, 80).toLowerCase();
  if (!key) return null;
  var list = readDana_();
  for (var i = 0; i < list.length; i++) {
    if (list[i]['Nama Dana'].toLowerCase() === key) return list[i];
  }
  return null;
}

function refreshDanaDropdown_() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('kegiatan');
  var names = getDanaNames_();
  if (!sheet || !names.length) return;
  setColumnDropdown_(sheet, COL.DANA, names);
}

// Header kolom Reimburse (I) untuk tab dana yang dibuat sebelum fitur ini.
function ensureDanaReimburseCol_(sheet) {
  var cell = sheet.getRange(1, DANA_COL_REIMBURSE);
  if (String(cell.getValue() || '').trim() !== '') return;
  cell.setValue('Reimburse (Rp)').setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#1F4E5F');
  sheet.setColumnWidth(DANA_COL_REIMBURSE, 130);
}

// Saldo = Nominal + Reimburse - Terpakai.
function danaSaldoFormula_(r) {
  return '=B' + r + '+N(I' + r + ')-F' + r;
}

// Rumus "Terpakai" di tab dana: total Actual kegiatan tertaut, tanpa yang Dibatalkan.
function danaUsedFormula_(r) {
  return '=SUMIFS(' + kegiatanRange_(COL.ACTUAL) + ',' + kegiatanRange_(COL.DANA) + ',A' + r + ',' +
    kegiatanRange_(COL.STATUS) + ',"<>' + STATUS_BATAL + '")';
}

// Catat transfer bulk baru.
function handleAddDana(data) {
  var nama = cleanText_(data.nama, 80);
  if (!nama) return jsonResponse({ ok: false, error: 'Nama dana wajib diisi.' });
  var nominal = Number(data.nominal);
  if (!nominal || nominal <= 0) return jsonResponse({ ok: false, error: 'Nominal dana harus angka lebih dari 0.' });
  var picTransaksi = normalizePic_(data.picTransaksi);
  if (!picTransaksi) return jsonResponse({ ok: false, error: 'PIC Transaksi tidak dikenali.' });
  var tgl = new Date();
  if (data.tglTransfer) {
    tgl = new Date(data.tglTransfer);
    if (isNaN(tgl.getTime())) return jsonResponse({ ok: false, error: 'Tanggal transfer tidak valid.' });
  }
  var catatan = cleanText_(data.catatan, 200);

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return jsonResponse({ ok: false, error: 'Server sedang sibuk, coba lagi sebentar.' });
  try {
    ensureDanaColumn_();
    var sheet = ensureDanaTab_();
    if (findDana_(nama)) {
      return jsonResponse({ ok: false, error: 'Sudah ada dana dengan nama itu. Pakai nama lain.' });
    }
    sheet.appendRow([safeText_(nama), nominal, tgl, picTransaksi, safeText_(catatan), '', '', new Date()]);
    var r = sheet.getLastRow();
    sheet.getRange(r, 2).setNumberFormat(CURR_FORMAT);
    sheet.getRange(r, 3).setNumberFormat(DATE_FORMAT);
    sheet.getRange(r, 6).setFormula(danaUsedFormula_(r)).setNumberFormat(CURR_FORMAT);
    sheet.getRange(r, 7).setFormula(danaSaldoFormula_(r)).setNumberFormat(CURR_FORMAT);
    sheet.getRange(r, 8).setNumberFormat(DATE_FORMAT);
    refreshDanaDropdown_();
    return jsonResponse({ ok: true, row: r, nama: nama });
  } finally {
    lock.releaseLock();
  }
}

// Catat reimburse: uang talangan (pengeluaran yang melebihi dana) sudah diganti.
// Menambah kolom Reimburse dana itu, jadi saldo naik; riwayatnya dicatat di Catatan. Tanpa PIN
// (uang masuk, sama seperti mencatat dana baru).
function handleReimburseDana(data) {
  var row = Number(data.row);
  var nominal = Number(data.nominal);
  if (!nominal || nominal <= 0) return jsonResponse({ ok: false, error: 'Nominal reimburse harus angka lebih dari 0.' });
  if (data.pic && !isKnownPic_(data.pic)) return jsonResponse({ ok: false, error: 'PIC tidak dikenali.' });
  var tgl = data.tgl ? new Date(data.tgl) : new Date();
  if (isNaN(tgl.getTime())) return jsonResponse({ ok: false, error: 'Tanggal tidak valid.' });
  var catatan = cleanText_(data.catatan, 150);

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return jsonResponse({ ok: false, error: 'Server sedang sibuk, coba lagi sebentar.' });
  try {
    var sheet = ensureDanaTab_();
    var cur = readDana_().filter(function (d) { return d._row === row; })[0];
    if (!cur) return jsonResponse({ ok: false, error: 'Dana tidak ditemukan.' });
    ensureDanaReimburseCol_(sheet);
    var total = (Number(cur['Reimburse (Rp)']) || 0) + nominal;
    sheet.getRange(row, DANA_COL_REIMBURSE).setValue(total).setNumberFormat(CURR_FORMAT);
    sheet.getRange(row, 7).setFormula(danaSaldoFormula_(row)).setNumberFormat(CURR_FORMAT);
    var stamp = 'Reimburse ' + fmtRp_(nominal) + ' (' + Utilities.formatDate(tgl, Session.getScriptTimeZone(), 'dd-MMM-yy') +
      (data.pic ? ', ' + picNama_(normalizePic_(data.pic)) : '') + ')' + (catatan ? ': ' + catatan : '');
    var noteCell = sheet.getRange(row, 5);
    var old = noteCell.getValue();
    noteCell.setValue(safeText_(old ? old + ' | ' + stamp : stamp));
    return jsonResponse({ ok: true, row: row, nama: cur['Nama Dana'], reimburse: total });
  } finally {
    lock.releaseLock();
  }
}

// ============================================================
// TAB 1 — kegiatan
// ============================================================
function buildKegiatanSheet(ss) {
  var sheet = getOrResetSheet(ss, 'kegiatan');
  sheet.getRange('A1').setValue('Zerodeo — Tracker Kegiatan & Budgeting')
    .setFontWeight('bold').setFontSize(14);
  sheet.getRange('A2').setValue(
    "Legend: sel kuning = isi manual. Status pakai dropdown. Jalur Fixed lompat langsung ke " +
    "'Ditransfer' (tidak perlu approve). Klik ikon filter di header buat lihat per Kategori/PIC/Status."
  ).setFontStyle('italic').setFontColor('#666666').setFontSize(9);

  // Urutan harus sama dengan COL di atas.
  var headers = ['No', 'Tanggal Dicatat', 'Deadline Kegiatan', 'Project/Brand', 'Item Kegiatan',
                  'Kategori', 'Tipe', 'Jalur', 'PIC', 'Estimasi (Rp)', 'Status', 'PIC Transaksi',
                  'Nominal Transfer (Rp)', 'Tgl Transfer', 'Actual (Rp)', 'Selisih (Rp)', 'Nota/Bukti', 'Catatan', 'Dana', 'ID', 'Invoice'];
  sheet.getRange(HEADER_ROW, 1, 1, headers.length).setValues([headers]);
  styleHeaderRow(sheet, HEADER_ROW, headers.length);

  var firstDataRow = HEADER_ROW + 1;
  var example = [1, new Date(2026, 8, 26), new Date(2026, 9, 5), 'Zerodeo',
                  'Contoh: sewa rak display sample Malang', 'Peralatan/Kulak', 'Opex', 'Pengajuan', 'Ricko',
                  1200000, 'Draft', '', '', '', '', '', '', ''];
  sheet.getRange(firstDataRow, 1, 1, example.length).setValues([example]);
  sheet.getRange(firstDataRow, 1, 1, example.length).setBackground('#FFFF00');

  // Rumus No/Selisih, format, dan dropdown untuk baris 5..TEMPLATE_LAST_ROW (satu kali, batch).
  applyKegiatanTemplate_(sheet);

  var widths = [40, 90, 90, 80, 260, 150, 70, 80, 70, 100, 90, 100, 110, 90, 100, 100, 120, 160, 140, 90];
  for (var i = 0; i < widths.length; i++) sheet.setColumnWidth(i + 1, widths[i]);

  sheet.setFrozenRows(HEADER_ROW);
  recreateKegiatanFilter_(sheet);
}

// ============================================================
// TAB 2 — plafon_fixed
// ============================================================
// Rumus "Terpakai" per kategori di plafon_fixed (jalur Fixed yang sudah Selesai), tanpa batas baris.
function plafonUsedFormula_(r) {
  return '=SUMIFS(' + kegiatanRange_(COL.ACTUAL) + ',' + kegiatanRange_(COL.KATEGORI) + ',A' + r + ',' +
    kegiatanRange_(COL.JALUR) + ',"Fixed",' + kegiatanRange_(COL.STATUS) + ',"Selesai")';
}

function buildPlafonSheet(ss) {
  var sheet = getOrResetSheet(ss, 'plafon_fixed');
  sheet.getRange('A1').setValue('Plafon Budget Fixed per Kategori').setFontWeight('bold').setFontSize(14);
  sheet.getRange('A2').setValue('Diisi Lemon/Budianto. Kosongkan dulu kalau belum disepakati.')
    .setFontStyle('italic').setFontColor('#666666').setFontSize(9);

  var headers = ['Kategori', 'Plafon per Bulan (Rp)', 'Terpakai (Rp)', 'Sisa (Rp)'];
  sheet.getRange(4, 1, 1, headers.length).setValues([headers]);
  styleHeaderRow(sheet, 4, headers.length);

  var firstDataRow = HEADER_ROW + 1;

  var r = firstDataRow;
  KATEGORI_LIST.forEach(function (kat) {
    sheet.getRange(r, 1).setValue(kat);
    sheet.getRange(r, 2).setBackground('#FFFF00').setNumberFormat(CURR_FORMAT);
    sheet.getRange(r, 3)
      .setFormula(plafonUsedFormula_(r))
      .setNumberFormat(CURR_FORMAT);
    sheet.getRange(r, 4).setFormula('=IF(B' + r + '="","",B' + r + '-C' + r + ')').setNumberFormat(CURR_FORMAT);
    r++;
  });

  sheet.getRange(r, 1).setValue('TOTAL').setFontWeight('bold');
  sheet.getRange(r, 2).setFormula('=SUM(B' + firstDataRow + ':B' + (r - 1) + ')').setNumberFormat(CURR_FORMAT).setFontWeight('bold');
  sheet.getRange(r, 3).setFormula('=SUM(C' + firstDataRow + ':C' + (r - 1) + ')').setNumberFormat(CURR_FORMAT).setFontWeight('bold');
  sheet.getRange(r, 4).setFormula('=SUM(D' + firstDataRow + ':D' + (r - 1) + ')').setNumberFormat(CURR_FORMAT).setFontWeight('bold');

  sheet.setColumnWidth(1, 220);
  sheet.setColumnWidths(2, 3, 150);
  sheet.setFrozenRows(4);
}

// ============================================================
// TAB 3 — ringkasan
// ============================================================
function buildRingkasanSheet(ss) {
  var sheet = getOrResetSheet(ss, 'ringkasan');
  sheet.getRange('A1').setValue('Ringkasan — untuk Lemon').setFontWeight('bold').setFontSize(14);
  sheet.getRange('A2').setValue('Semua angka formula, tarik otomatis dari tab kegiatan.')
    .setFontStyle('italic').setFontColor('#666666').setFontSize(9);

  var statusRange = kegiatanRange_(COL.STATUS);
  var jalurRange = kegiatanRange_(COL.JALUR);
  var katRange = kegiatanRange_(COL.KATEGORI);
  var actualRange = kegiatanRange_(COL.ACTUAL);
  var estRange = kegiatanRange_(COL.ESTIMASI);
  var transferRange = kegiatanRange_(COL.NOMINAL_TRANSFER);
  var deadlineRange = kegiatanRange_(COL.DEADLINE);

  var r = 4;
  sheet.getRange(r, 1).setValue('Status pengajuan (jalur Pengajuan saja)').setFontWeight('bold');
  r++;
  STATUS_LIST.forEach(function (s) {
    sheet.getRange(r, 1).setValue(s);
    sheet.getRange(r, 2).setFormula('=COUNTIFS(' + jalurRange + ',"Pengajuan",' + statusRange + ',A' + r + ')');
    r++;
  });

  r++;
  sheet.getRange(r, 1).setValue('Sudah cair, belum ada nota (ditransfer − actual)').setFontWeight('bold');
  r++;
  sheet.getRange(r, 1, 1, 3).setValues([['Total Diterima (Rp)', 'Total Actual (Rp)', 'Belum Ada Nota (Rp)']]);
  styleHeaderRow(sheet, r, 3);
  r++;
  // Actual dihitung hanya dari baris yang Nominal Transfer-nya terisi.
  // Kegiatan Dibatalkan tidak dihitung.
  sheet.getRange(r, 1).setFormula('=SUMIFS(' + transferRange + ',' + transferRange + ',"<>",' + statusRange + ',"<>' + STATUS_BATAL + '")').setNumberFormat(CURR_FORMAT);
  sheet.getRange(r, 2).setFormula('=SUMIFS(' + actualRange + ',' + transferRange + ',"<>",' + statusRange + ',"<>' + STATUS_BATAL + '")').setNumberFormat(CURR_FORMAT);
  sheet.getRange(r, 3).setFormula('=A' + r + '-B' + r).setNumberFormat(CURR_FORMAT);
  r++;

  r++;
  sheet.getRange(r, 1).setValue('Scorecard per modul (kegiatan belum Selesai)').setFontWeight('bold');
  r++;
  sheet.getRange(r, 1, 1, 5).setValues([['Modul', 'Kategori terkait', 'Jml Kegiatan Aktif', 'Total Estimasi (Rp)', 'Deadline Terdekat']]);
  styleHeaderRow(sheet, r, 5);
  r++;

  var modules = [
    ['Marketing', ['Konten & Aktivasi Akar']],
    ['Ops', ['Peralatan/Kulak', 'Packaging Tambahan', 'Ongkos Kirim/Logistik']]
  ];
  modules.forEach(function (mod) {
    var name = mod[0], kats = mod[1];
    // Aktif = status terisi, bukan Selesai, bukan Dibatalkan.
    var aktif = statusRange + ',"<>Selesai",' + statusRange + ',"<>",' + statusRange + ',"<>' + STATUS_BATAL + '"';
    var countParts = kats.map(function (k) {
      return 'COUNTIFS(' + katRange + ',"' + k + '",' + aktif + ')';
    }).join(' + ');
    var sumParts = kats.map(function (k) {
      return 'SUMIFS(' + estRange + ',' + katRange + ',"' + k + '",' + aktif + ')';
    }).join(' + ');
    var minParts = kats.map(function (k) {
      return 'IF(COUNTIFS(' + katRange + ',"' + k + '",' + aktif + ')=0,99999,' +
             'MINIFS(' + deadlineRange + ',' + katRange + ',"' + k + '",' + aktif + '))';
    }).join(',');
    sheet.getRange(r, 1).setValue(name);
    sheet.getRange(r, 2).setValue(kats.join(', '));
    sheet.getRange(r, 3).setFormula('=' + countParts);
    sheet.getRange(r, 4).setFormula('=' + sumParts).setNumberFormat(CURR_FORMAT);
    sheet.getRange(r, 5).setFormula('=IF(MIN(' + minParts + ')=99999,"-",MIN(' + minParts + '))').setNumberFormat(DATE_FORMAT);
    r++;
  });

  sheet.setColumnWidth(1, 200);
  sheet.setColumnWidths(2, 3, 180);
}

// ============================================================
// API — expose data as JSON (dipakai dashboard nanti)
// ============================================================
// ============================================================
// CACHE data dashboard
// Hasil doGet disimpan sebentar (CACHE_TTL detik) supaya buka/refresh dashboard cepat. Cache
// dihapus setiap ada simpan dari dashboard (doPost) dan setiap ada ketikan langsung di Sheet
// (onEdit), jadi data tidak basi. Tombol Refresh selalu mengambil langsung (fresh=1).
// Nilai cache dibatasi ~100 KB per kunci, jadi isinya dipotong-potong.
// ============================================================
// Nama cache ikut versi kode: setelah Code.gs baru dipasang, data siap-saji buatan kode lama tidak pernah tersaji lagi
// (dulu namanya tetap 'dash_v1', sehingga pembukaan biasa masih melihat versi lama sampai cache kedaluwarsa; Refresh melewatinya).
var CACHE_KEY = 'dash_' + String(KODE_VERSI).replace(/[^A-Za-z0-9]/g, '');
var CACHE_TTL = 300;
var CACHE_PART = 45000;

function cacheGet_() {
  try {
    var c = CacheService.getScriptCache();
    var n = Number(c.get(CACHE_KEY + '_n') || 0);
    if (!n) return null;
    var keys = [];
    for (var i = 0; i < n; i++) keys.push(CACHE_KEY + '_' + i);
    var parts = c.getAll(keys);
    var out = '';
    for (var j = 0; j < n; j++) {
      if (parts[keys[j]] === undefined || parts[keys[j]] === null) return null;
      out += parts[keys[j]];
    }
    return out;
  } catch (err) {
    return null;
  }
}

function cachePut_(text) {
  try {
    var obj = {};
    var n = Math.ceil(text.length / CACHE_PART);
    for (var i = 0; i < n; i++) obj[CACHE_KEY + '_' + i] = text.substr(i * CACHE_PART, CACHE_PART);
    obj[CACHE_KEY + '_n'] = String(n);
    CacheService.getScriptCache().putAll(obj, CACHE_TTL);
  } catch (err) { /* cache hanya percepatan; gagal = ambil langsung */ }
}

function cacheClear_() {
  try { CacheService.getScriptCache().remove(CACHE_KEY + '_n'); } catch (err) { /* abaikan */ }
}

// Ketikan langsung di Sheet: hapus cache supaya dashboard langsung melihat perubahannya.
function onEdit(e) {
  cacheClear_();
}

function doGet(e) {
  // Secret di query string ikut tercatat di log URL, jadi pembacaan data dipindah ke POST
  // (action "get_data"). Setelah proxy memakai POST, set Script Property BLOCK_GET = 1
  // untuk mematikan jalur GET ini sepenuhnya.
  if (PropertiesService.getScriptProperties().getProperty('BLOCK_GET') === '1') {
    return jsonResponse({ ok: false, error: 'unauthorized' });
  }
  // isAuthorized_ ada di Marketing.gs (file terpisah di project Apps Script ini).
  if (!isAuthorized_(e && e.parameter && e.parameter.secret)) {
    return jsonResponse({ ok: false, error: 'unauthorized' });
  }
  return serveData_(e && e.parameter && e.parameter.fresh === '1');
}

// Seluruh data dashboard (dipakai doGet dan POST action "get_data").
function serveData_(fresh) {
  // Peran marketing: data uang TIDAK PERNAH dikirim, dan hasil cache bersama (berisi uang) tidak boleh sampai ke dia.
  if (isMarketingOnly_()) {
    return ContentService.createTextOutput(JSON.stringify(buildMarketingPayload_())).setMimeType(ContentService.MimeType.JSON);
  }
  if (!fresh) {
    var cached = cacheGet_();
    if (cached) {
      return ContentService.createTextOutput(cached).setMimeType(ContentService.MimeType.JSON);
    }
  }
  var text = JSON.stringify(buildPayload_());
  cachePut_(text);
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON);
}

// Isi untuk peran marketing: hanya modul Marketing + daftar nama tim. Tidak ada kegiatan, dana, plafon, kategori, atau rekap.
function buildMarketingPayload_() {
  var m = mkt_getData();
  return {
    generated_at: new Date().toISOString(),
    marketing_only: true,
    tim: readTim_(),
    versi: KODE_VERSI,
    strategi: m.strategi,
    lane: m.lane,
    channel: m.channel,
    hasil_event: m.hasil_event,
    label_tersembunyi: m.label_tersembunyi,
    // seeding tanpa angka uang (peran marketing tidak melihat biaya / kegiatan Budgeting)
    seeding: (m.seeding || []).map(function (b) { var o = {}; Object.keys(b).forEach(function (k) { if (k !== 'Estimasi (Rp)' && k !== 'Kegiatan') o[k] = b[k]; }); return o; }),
    seeding_kreator: m.seeding_kreator || []
  };
}

function buildPayload_() {
  var t0 = Date.now();
  // ID kegiatan harus sudah terisi sebelum data dibaca. Kalau gagal, data tetap dikirim.
  try { ensureKegiatanIds_(); } catch (err) { /* abaikan: dicoba lagi di pemuatan berikutnya */ }
  try { maybeSyncTim_(); } catch (err) { /* abaikan: tab Tim memakai cadangan */ }
  TIM_MEMO_ = null;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var payload = {
    generated_at: new Date().toISOString(),
    tim: readTim_(),
    kegiatan: sheetToObjects(ss.getSheetByName('kegiatan')),
    plafon_fixed: sheetToObjects(ss.getSheetByName('plafon_fixed')),
  };
  // Fitur tambahan dibungkus supaya kalau salah satunya error, tracker utama tetap
  // jalan. Dashboard menganggap fitur itu belum tersedia kalau kuncinya tidak ada.
  try { payload.kategori = getKategoriList(); } catch (err) { payload.kategori_error = String(err.message); }
  try { payload.dana = getDanaData_(); } catch (err) { payload.dana_error = String(err.message); }
  try { payload.transfer = getTransferData_(); payload.transferBertahap = true; } catch (err) { payload.transfer_error = String(err.message); }
  payload.versi = KODE_VERSI;
  payload.reimburse = true;   // penanda: backend ini mengerti reimburse_dana
  payload.fotoBatch = true;   // penanda: Isi Actual sekaligus menerima foto/PDF per baris
  payload.fotoNota = true;   // penanda: backend ini menerima photoBase64 di data lama dan edit
  payload.invoice = true;   // penanda: backend ini menyimpan invoice / penawaran (kolom Invoice)
  payload.edit = true;   // penanda: backend ini mengerti edit / batalkan / pulihkan / edit dana
  var m = mkt_getData();
  payload.strategi = m.strategi;
  payload.lane = m.lane;
  payload.channel = m.channel;
  payload.hasil_event = m.hasil_event;
  payload.seeding = m.seeding;
  payload.label_tersembunyi = m.label_tersembunyi;
  payload.seeding_kreator = m.seeding_kreator;
  payload.dibuat_ms = Date.now() - t0;   // lama menyusun data (ms), untuk memantau kecepatan
  return payload;
}

// ============================================================
// API — terima kegiatan baru dari form input (halaman terpisah)
// Dikirim sebagai POST, body JSON, Content-Type text/plain (biar
// lolos tanpa CORS preflight yang tidak didukung Apps Script).
// ============================================================
function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    CURRENT_WHO_ = null;
    TIM_MEMO_ = null;

    // Titik merah: Hub memanggil dengan token servis bertanda tangan (bukan SHARED_SECRET) dan hanya boleh action ini.
    if (data.action === 'pending') return handlePending_(data);
    // Bot Telegram Hub: baca data atas nama satu orang (token servis Hub), mengikuti perannya. Hanya membaca.
    if (data.action === 'bot_baca') return handleBotBaca_(data);
    if (data.action === 'bot_aksi') return handleBotAksi_(data);

    if (!isAuthorized_(data.secret)) {
      return jsonResponse({ ok: false, error: 'unauthorized' });
    }
    // Identitas yang sudah diverifikasi proxy dari token Hub. Dipercaya hanya karena SHARED_SECRET benar di atas.
    CURRENT_WHO_ = normalizeWho_(data.hub);
    maybeSyncTim_();   // daftar tim ikut Hub secara otomatis (anggota baru, perubahan nama)
    var tolak = enforceTimAccess_();   // akses yang sudah dicabut di Hub ikut berhenti (maks. ~10 menit), peran mengikuti Hub
    if (tolak) return jsonResponse({ ok: false, error: tolak });
    // Membaca data tidak mengubah apa pun, jadi tidak menghapus cache.
    if (data.action === 'get_data') {
      return serveData_(data.fresh === true || data.fresh === '1' || data.fresh === 1);
    }
    try {
      var out = routePost_(data);
      logAktivitas_(data, out);
      return out;
    } finally {
      cacheClear_();   // data berubah: dashboard berikutnya mengambil langsung dari Sheet
    }
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

function routePost_(data) {
  if (isMarketingOnly_()) {
    // Peran marketing hanya boleh aksi modul Marketing; semua aksi lain (uang, kegiatan, dana, nota) ditolak.
    var onlyMkt = mkt_handlePost(data);
    if (onlyMkt) return jsonResponse(onlyMkt);
    return jsonResponse({ ok: false, error: 'Peran marketing hanya boleh memakai modul Marketing.' });
  }
  {
    // Aksi modul marketing (Marketing.gs). Return null = bukan aksi marketing.
    var mres = mkt_handlePost(data);
    if (mres) return jsonResponse(mres);

    if (data.action === 'update_status') {
      return handleUpdateStatus(data);
    }
    if (data.action === 'complete_kegiatan') {
      return handleCompleteKegiatan(data);
    }
    if (data.action === 'mark_transferred') {
      return handleMarkTransferred(data);
    }
    if (data.action === 'attach_transfer_proof') {
      return handleAttachTransferProof(data);
    }
    if (data.action === 'add_dana') {
      return handleAddDana(data);
    }
    if (data.action === 'link_dana') {
      return handleLinkDana(data);
    }
    if (data.action === 'link_dana_batch') {
      return handleLinkDanaBatch(data);
    }
    if (data.action === 'complete_batch') {
      return handleCompleteBatch(data);
    }
    if (data.action === 'edit_kegiatan') {
      return handleEditKegiatan(data);
    }
    if (data.action === 'cancel_kegiatan') {
      return handleCancelKegiatan(data);
    }
    if (data.action === 'restore_kegiatan') {
      return handleRestoreKegiatan(data);
    }
    if (data.action === 'edit_dana') {
      return handleEditDana(data);
    }
    if (data.action === 'reimburse_dana') {
      return handleReimburseDana(data);
    }
    if (data.action === 'invoice_kegiatan') {
      return handleInvoiceKegiatan(data);
    }
    if (data.action === 'ubah_invoice') {
      return handleUbahInvoice(data);
    }
    if (data.action === 'tambah_banyak') {
      return handleTambahBanyak(data);
    }
    if (data.action === 'aksi_massal') {
      return handleAksiMassal(data);
    }
    return handleAddKegiatan(data);
  }
}

// Tambah kegiatan baru. Kalau data.arsip === true, ini data lama: kegiatan yang
// sudah selesai sebelum dashboard dipakai. Dicatat langsung berstatus Selesai
// lengkap dengan Actual (+ transfer dan link nota kalau diisi).
function handleAddKegiatan(data) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('kegiatan');
  if (!sheet) return jsonResponse({ ok: false, error: 'Tab kegiatan tidak ditemukan.' });

  var arsip = data.arsip === true;
  var actual = 0, nominal = 0, picTrans = '', tglTf = null, nota = '';
  if (arsip) {
    actual = Number(data.actual);
    if (!actual || actual <= 0) {
      return jsonResponse({ ok: false, error: 'Data lama: Actual harus angka lebih dari 0.' });
    }
    nominal = Number(data.nominalTransfer) || actual;
    picTrans = normalizePic_(data.picTransaksi || data.pic || '');
    if ((data.picTransaksi || data.pic) && !picTrans) {
      return jsonResponse({ ok: false, error: 'PIC Transaksi tidak dikenali.' });
    }
    if (data.tglTransfer) {
      tglTf = new Date(data.tglTransfer);
      if (isNaN(tglTf.getTime())) return jsonResponse({ ok: false, error: 'Tanggal transfer tidak valid.' });
    }
    nota = String(data.nota || '').trim();
    if (nota && !/^https?:\/\/\S+$/i.test(nota)) {
      return jsonResponse({ ok: false, error: 'Link nota harus diawali http:// atau https://' });
    }
  }

  if (data.pic && !isKnownPic_(data.pic)) return jsonResponse({ ok: false, error: 'PIC tidak dikenali.' });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return jsonResponse({ ok: false, error: 'Server sedang sibuk, coba lagi sebentar.' });
  try {
    // Dibayar dari dana bulk: uangnya sudah ada di dana, jadi tidak ada approve/transfer
    // sendiri. Jalur "Dana", status langsung "Ditransfer" (tinggal Lengkapi), dan
    // Nominal Transfer dikosongkan supaya tidak terhitung dua kali.
    // (Divalidasi sebelum baris disiapkan, supaya penolakan tidak meninggalkan sisa di Sheet.)
    var danaName = '';
    if (data.dana) {
      ensureDanaColumn_();
      var dn = findDana_(data.dana);
      if (!dn) return jsonResponse({ ok: false, error: 'Dana tidak ditemukan: ' + cleanText_(data.dana, 80) });
      danaName = dn['Nama Dana'];
    }

    // Foto nota (data lama): diunggah ke Drive, linknya jadi nota. Setelah semua validasi lolos.
    if (arsip && data.photoBase64) nota = saveNotaPhoto_(data.item, data.photoBase64, data.photoMime);

    // Tidak ada batas jumlah kegiatan: kalau semua baris template terisi, baris baru
    // (beserta rumusnya) dibuat otomatis.
    var targetRow = nextKegiatanRow_(sheet);
    prepareKegiatanRow_(sheet, targetRow);

    // Ditulis sekaligus (2 blok: B..O dan Q..S), bukan per sel: lebih cepat dan tidak ada baris
    // setengah jadi kalau terputus. Kolom A (No) dan P (Selisih) berisi rumus, tidak disentuh.
    var kat = resolveKategori_(data.kategori);
    var vals = {};
    vals[COL.TGL_DICATAT] = arsip && tglTf ? tglTf : new Date();   // data lama: tanggal bayar
    vals[COL.DEADLINE] = data.deadline ? new Date(data.deadline) : '';
    vals[COL.PROJECT] = 'Zerodeo';
    vals[COL.ITEM] = safeText_(cleanText_(data.item, 200));
    vals[COL.KATEGORI] = kat;
    vals[COL.TIPE] = data.tipe || '';
    vals[COL.JALUR] = danaName ? JALUR_DANA : (data.jalur || '');
    vals[COL.PIC] = normalizePic_(data.pic);
    vals[COL.ESTIMASI] = Number(data.estimasi) || actual || 0;
    vals[COL.STATUS] = arsip ? 'Selesai' : (danaName ? 'Ditransfer' : (data.status || 'Draft'));
    vals[COL.PIC_TRANSAKSI] = arsip ? picTrans : '';
    vals[COL.NOMINAL_TRANSFER] = arsip && !danaName ? nominal : '';
    vals[COL.TGL_TRANSFER] = arsip && tglTf ? tglTf : '';
    vals[COL.ACTUAL] = arsip ? actual : '';
    vals[COL.NOTA] = arsip ? nota : '';
    vals[COL.CATATAN] = arsip ? 'Data lama, dicatat dari dashboard ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd-MMM-yy') : '';
    vals[COL.DANA] = danaName;
    var fmt = {};
    fmt[COL.TGL_DICATAT] = DATE_FORMAT; fmt[COL.DEADLINE] = DATE_FORMAT; fmt[COL.TGL_TRANSFER] = DATE_FORMAT;
    fmt[COL.ESTIMASI] = CURR_FORMAT; fmt[COL.NOMINAL_TRANSFER] = CURR_FORMAT; fmt[COL.ACTUAL] = CURR_FORMAT;
    var block = function (from, to) {
      var v = [], f = [];
      for (var c = from; c <= to; c++) { v.push(vals[c] === undefined ? '' : vals[c]); f.push(fmt[c] || 'General'); }
      sheet.getRange(targetRow, from, 1, v.length).setValues([v]).setNumberFormats([f]);
    };
    block(COL.TGL_DICATAT, COL.ACTUAL);   // B..O
    block(COL.NOTA, COL.DANA);            // Q..S
    ensureIdColumn_(sheet);
    sheet.getRange(targetRow, COL.ID).setValue(newKegiatanId_());

    // Invoice / penawaran (opsional): gagal unggah tidak menggagalkan pengajuan.
    var invoice = '', invoiceGagal = '';
    if (data.invoiceBase64) {
      try {
        invoice = saveNotaPhoto_(vals[COL.ITEM], data.invoiceBase64, data.invoiceMime, 'Invoice');
        ensureInvoiceColumn_(sheet);
        sheet.getRange(targetRow, COL.INVOICE).setValue(invoiceKet_(data.invoiceKet, 'Invoice') + ': ' + invoice);
      } catch (e) { invoiceGagal = String(e.message || e); }
    }

    return jsonResponse({ ok: true, row: targetRow, nota: (arsip && data.photoBase64) ? nota : undefined,
      invoice: invoice || undefined, invoice_gagal: invoiceGagal || undefined });
  } finally {
    lock.releaseLock();
  }
}

// Approve / Reject — hanya approver atau admin (dari token Hub), dan tidak boleh untuk kegiatan
// milik sendiri. Row diambil dari field "_row" yang doGet sisipkan ke tiap objek kegiatan, jadi
// dashboard tinggal kirim balik nomor itu tanpa perlu cari lagi.
function handleUpdateStatus(data) {
  var denied = checkDecider_();
  if (denied) return jsonResponse({ ok: false, error: denied });
  var row = Number(data.row);
  if (!row || row < HEADER_ROW + 1 || row > lastKegiatanRow_()) {
    return jsonResponse({ ok: false, error: 'Baris tidak valid.' });
  }
  var allowedStatus = ['Approved', 'Ditolak', 'Revisi'];
  if (allowedStatus.indexOf(data.status) === -1) {
    return jsonResponse({ ok: false, error: 'Status tidak dikenali: ' + data.status });
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('kegiatan');
  var currentStatus = sheet.getRange(row, COL.STATUS).getValue();
  if (currentStatus !== 'Diajukan') {
    return jsonResponse({ ok: false, error: 'Baris ini statusnya sudah "' + currentStatus + '", bukan "Diajukan" lagi — mungkin sudah diproses orang lain.' });
  }
  // Tidak ada yang memutuskan kegiatannya sendiri; approver memutuskan semua, admin hanya kegiatan milik approver.
  var denyRow = checkCanDecideRow_(sheet.getRange(row, COL.PIC).getValue());
  if (denyRow) return jsonResponse({ ok: false, error: denyRow });

  sheet.getRange(row, COL.STATUS).setValue(data.status);
  var noteCell = sheet.getRange(row, COL.CATATAN);
  var existingNote = noteCell.getValue();
  var stamp = data.status + ' oleh ' + picNama_(CURRENT_WHO_.uid) + ', ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd-MMM-yy HH:mm');
  noteCell.setValue(existingNote ? (existingNote + ' | ' + stamp) : stamp);

  return jsonResponse({ ok: true, row: row, status: data.status });
}

// Simpan foto nota (base64) ke folder Drive NOTA_FOLDER_NAME (dibuat otomatis), bisa dilihat
// siapa pun yang punya link. Return URL file.
function saveNotaPhoto_(itemName, base64, mime, awalan) {
  var folder;
  var folderId = String(PropertiesService.getScriptProperties().getProperty(NOTA_FOLDER_ID_KEY) || NOTA_FOLDER_ID || '').trim();
  if (folderId) {
    try {
      folder = DriveApp.getFolderById(folderId);
    } catch (err) {
      throw new Error('Folder nota tidak bisa dibuka. Cek Script Property NOTA_FOLDER_ID (harus ID folder Drive yang bisa diakses akun ini).');
    }
  } else {
    var folders = DriveApp.getFoldersByName(NOTA_FOLDER_NAME);
    folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(NOTA_FOLDER_NAME);
  }
  var isPdf = mime === 'application/pdf';
  mime = isPdf ? 'application/pdf' : 'image/jpeg';   // hanya foto (JPEG) atau PDF
  var safeName = String(itemName || 'kegiatan').replace(/[\\\/:*?"<>|]/g, '-');
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd-HHmmss');
  var blob = Utilities.newBlob(Utilities.base64Decode(base64), mime, (awalan || 'Nota') + ' - ' + safeName + ' - ' + stamp + (isPdf ? '.pdf' : '.jpg'));
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return file.getUrl();
}

// Lengkapi kegiatan yang sudah Ditransfer: isi Actual + foto nota, status -> Selesai.
// Tidak pakai PIN (ini kelanjutan kerja tim, bukan keputusan Lemon).
// Foto opsional; kalau ada, disimpan ke folder Drive NOTA_FOLDER_NAME.
function handleCompleteKegiatan(data) {
  var row = Number(data.row);
  if (!row || row < HEADER_ROW + 1 || row > lastKegiatanRow_()) {
    return jsonResponse({ ok: false, error: 'Baris tidak valid.' });
  }
  var actual = Number(data.actual);
  if (!actual || actual <= 0) {
    return jsonResponse({ ok: false, error: 'Actual harus angka lebih dari 0.' });
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('kegiatan');
  var currentStatus = sheet.getRange(row, COL.STATUS).getValue();
  if (currentStatus !== 'Ditransfer') {
    return jsonResponse({ ok: false, error: 'Baris ini statusnya "' + currentStatus + '", bukan "Ditransfer" — mungkin sudah dilengkapi orang lain atau belum waktunya.' });
  }

  var fileUrl = '';
  if (data.photoBase64) {
    fileUrl = saveNotaPhoto_(sheet.getRange(row, COL.ITEM).getValue(), data.photoBase64, data.photoMime);
  }

  sheet.getRange(row, COL.ACTUAL).setValue(actual).setNumberFormat(CURR_FORMAT);
  if (fileUrl) sheet.getRange(row, COL.NOTA).setValue(fileUrl);
  sheet.getRange(row, COL.STATUS).setValue('Selesai');

  return jsonResponse({ ok: true, row: row, nota: fileUrl || undefined });
}

// Tandai Ditransfer: isi PIC Transaksi + Nominal Transfer + Tgl Transfer,
// status -> "Ditransfer". Tidak pakai PIN (eksekusi transfer, bukan keputusan
// approve Lemon). Boleh dipakai kalau:
// - Status sekarang "Approved" (jalur Pengajuan yang sudah di-acc Lemon), atau
// - Jalur "Fixed" dan belum "Ditransfer"/"Selesai" (lompat tanpa approve,
//   sesuai catatan di tab kegiatan).
function handleMarkTransferred(data) {
  var row = Number(data.row);
  if (!row || row < HEADER_ROW + 1 || row > lastKegiatanRow_()) {
    return jsonResponse({ ok: false, error: 'Baris tidak valid.' });
  }
  var nominal = Number(data.nominalTransfer);
  if (!nominal || nominal <= 0) {
    return jsonResponse({ ok: false, error: 'Nominal transfer harus angka lebih dari 0.' });
  }
  var picTransaksi = normalizePic_(data.picTransaksi);
  if (!picTransaksi) {
    return jsonResponse({ ok: false, error: 'PIC Transaksi tidak dikenali.' });
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('kegiatan');
  var currentStatus = sheet.getRange(row, COL.STATUS).getValue();
  var jalur = sheet.getRange(row, COL.JALUR).getValue();

  // Penjaga anti-dobel: uang baris yang dibayar dari dana sudah dihitung di dana itu.
  var linkedDana = String(sheet.getRange(row, COL.DANA).getValue() || '').trim();
  if (linkedDana) {
    return jsonResponse({ ok: false, error: 'Baris ini dibayar dari dana "' + linkedDana + '", jadi tidak perlu ditandai ditransfer sendiri (nanti uangnya terhitung dua kali). Tinggal Lengkapi dengan Actual.' });
  }

  // Uang yang sudah keluar selalu boleh dicatat (data harus sesuai kenyataan), walau tombol approve belum sempat ditekan:
  // kegiatan itu dianggap acc dan jejaknya ditulis di Catatan. Yang tidak boleh dibayar: Ditolak / Dibatalkan; Ditransfer / Selesai sudah lunas.
  var bolehDicatat = ['Ditolak', STATUS_BATAL, 'Ditransfer', 'Selesai'].indexOf(String(currentStatus)) === -1;
  var accOtomatis = bolehDicatat && currentStatus !== 'Approved' && jalur !== 'Fixed';
  if (!bolehDicatat) {
    return jsonResponse({ ok: false, error: 'Baris ini statusnya "' + currentStatus + '" (Jalur ' + jalur + ') — belum bisa ditandai Ditransfer.' });
  }

  var tglTransfer = data.tglTransfer ? new Date(data.tglTransfer) : new Date();

  // Transfer bertahap: DP / Termin = sebagian (status tetap, bisa dicatat lagi); Lunas / Pelunasan = selesai ditransfer.
  // Nominal Transfer di tab kegiatan = JUMLAH semua transfer (rumus ringkasan & saldo tetap benar); rinciannya di tab "transfer".
  var ket = TRANSFER_KET.indexOf(String(data.keterangan || '')) !== -1 ? String(data.keterangan) : 'Lunas';   // tanpa keterangan = sekali bayar (perilaku lama)
  var sebagian = ket === 'DP' || ket === 'Termin';
  var sebelumnya = Number(sheet.getRange(row, COL.NOMINAL_TRANSFER).getValue()) || 0;
  var total = sebelumnya + nominal;
  var estimasi = Number(sheet.getRange(row, COL.ESTIMASI).getValue()) || 0;

  sheet.getRange(row, COL.PIC_TRANSAKSI).setValue(picTransaksi);
  sheet.getRange(row, COL.NOMINAL_TRANSFER).setValue(total).setNumberFormat(CURR_FORMAT);
  sheet.getRange(row, COL.TGL_TRANSFER).setValue(tglTransfer).setNumberFormat(DATE_FORMAT);
  if (accOtomatis) {
    var noteCell = sheet.getRange(row, COL.CATATAN), existingNote = noteCell.getValue();
    var stamp = 'Ditransfer sebelum di-approve, dianggap acc (dicatat oleh ' + (CURRENT_WHO_ ? picNama_(CURRENT_WHO_.uid) : '?') + ', ' +
      Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd-MMM-yy HH:mm') + ')';
    noteCell.setValue(existingNote ? (existingNote + ' | ' + stamp) : stamp);
  }
  sheet.getRange(row, COL.STATUS).setValue(sebagian ? (accOtomatis ? 'Approved' : currentStatus) : 'Ditransfer');
  // bukti transfer (foto/PDF) ke folder Drive yang sama dengan nota; gagal unggah tidak menggagalkan catatan transfer
  var bukti = '', buktiGagal = '';
  if (data.photoBase64) {
    try { bukti = saveNotaPhoto_('Bukti transfer ' + ket + ' - ' + String(sheet.getRange(row, COL.ITEM).getValue() || ''), data.photoBase64, data.photoMime); }
    catch (err) { buktiGagal = String(err.message || err); }
  }
  try {
    transferSheet_(true).appendRow([new Date(), String(sheet.getRange(row, COL.ID).getValue() || ''), String(sheet.getRange(row, COL.ITEM).getValue() || ''),
      ket, nominal, tglTransfer, picTransaksi, CURRENT_WHO_ ? CURRENT_WHO_.uid : '', bukti]);
  } catch (err) { /* riwayat gagal dicatat: transfernya tetap tersimpan di tab kegiatan */ }

  return jsonResponse({ ok: true, row: row, keterangan: ket, sebagian: sebagian, acc_otomatis: accOtomatis, bukti: bukti || undefined, bukti_gagal: buktiGagal || undefined, total_transfer: total,
    sisa: Math.max(0, estimasi - total), lebih: estimasi > 0 ? Math.max(0, total - estimasi) : 0 });
}

// Tempel bukti transfer ke transfer yang SUDAH tercatat (tidak menambah nominal). Transfer dipilih lewat index (urutan riwayat,
// dari web) atau keterangan (DP / Termin / Pelunasan / Lunas, dari bot). Kalau ada beberapa yang cocok: diminta memilih.
function handleAttachTransferProof(data) {
  var row = Number(data.row);
  if (!row || row < HEADER_ROW + 1 || row > lastKegiatanRow_()) return jsonResponse({ ok: false, error: 'Baris tidak valid.' });
  if (!data.photoBase64) return jsonResponse({ ok: false, error: 'Foto / PDF bukti transfernya tidak ikut terkirim.' });
  var keg = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('kegiatan');
  var id = String(keg.getRange(row, COL.ID).getValue() || ''), item = String(keg.getRange(row, COL.ITEM).getValue() || '');
  var sh = transferSheet_(false);
  var daftar = [];   // { baris (di tab transfer), ket, nominal, tgl, bukti }
  if (sh && sh.getLastRow() >= 2) {
    sh.getRange(2, 1, sh.getLastRow() - 1, TRANSFER_HEADER.length).getValues().forEach(function (r, i) {
      if (String(r[1] || '') === id) daftar.push({ baris: i + 2, ket: String(r[3] || ''), nominal: Number(r[4]) || 0, tgl: r[5], bukti: String(r[8] || '') });
    });
  }
  if (!daftar.length) return jsonResponse({ ok: false, error: 'Belum ada transfer tercatat untuk "' + item + '". Catat transfernya dulu (bisa sekalian lampirkan buktinya).' });
  var pilih;
  if (data.index !== undefined && data.index !== null && data.index !== '') pilih = daftar[Number(data.index)] ? [daftar[Number(data.index)]] : [];
  else {
    pilih = data.keterangan ? daftar.filter(function (t) { return t.ket.toLowerCase() === String(data.keterangan).toLowerCase(); }) : daftar;
    var tanpaBukti = pilih.filter(function (t) { return !t.bukti; });
    if (pilih.length > 1 && tanpaBukti.length === 1) pilih = tanpaBukti;   // yang belum punya bukti, kalau cuma satu
  }
  var tz = Session.getScriptTimeZone();
  var label = function (t) { return t.ket + ' ' + (t.tgl instanceof Date ? Utilities.formatDate(t.tgl, tz, 'd MMM') : String(t.tgl || '')) + ' ' + fmtRp_(t.nominal); };
  if (!pilih.length) return jsonResponse({ ok: false, error: 'Transfer itu tidak ditemukan. Yang tercatat: ' + daftar.map(label).join('; ') + '.' });
  if (pilih.length > 1) return jsonResponse({ ok: false, error: 'Ada beberapa transfer: ' + pilih.map(label).join('; ') + '. Bukti ini untuk yang mana (DP / Termin / Pelunasan)?' });
  var t = pilih[0];
  if (t.bukti && data.ganti !== true) return jsonResponse({ ok: false, error: 'Transfer ' + label(t) + ' sudah punya bukti. Kalau mau diganti, bilang "ganti buktinya".' });
  var url = saveNotaPhoto_('Bukti transfer ' + t.ket + ' - ' + item, data.photoBase64, data.photoMime);
  sh.getRange(t.baris, 9).setValue(url);
  return jsonResponse({ ok: true, row: row, bukti: url, transfer: label(t), message: 'Bukti transfer ' + label(t) + ' tersimpan.' });
}

// ---- Transfer bertahap: riwayat tiap transfer (DP, termin, pelunasan) per kegiatan ----
var TAB_TRANSFER = 'transfer';
var TRANSFER_HEADER = ['Dicatat', 'ID Kegiatan', 'Item Kegiatan', 'Keterangan', 'Nominal (Rp)', 'Tgl Transfer', 'PIC Transaksi', 'Oleh', 'Bukti Transfer'];
var TRANSFER_KET = ['Lunas', 'DP', 'Termin', 'Pelunasan'];

function transferSheet_(buat) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(TAB_TRANSFER);
  if (!sh && buat) { sh = ss.insertSheet(TAB_TRANSFER); sh.appendRow(TRANSFER_HEADER); }
  return sh;
}

// { "<ID kegiatan>": [ { ket, nominal, tgl "yyyy-MM-dd", pic } ] } — urut seperti dicatat.
function getTransferData_() {
  var sh = transferSheet_(false);
  var out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  var tz = Session.getScriptTimeZone();
  sh.getRange(2, 1, sh.getLastRow() - 1, TRANSFER_HEADER.length).getValues().forEach(function (r) {
    var id = String(r[1] || '');
    if (!id) return;
    (out[id] = out[id] || []).push({ ket: String(r[3] || ''), nominal: Number(r[4]) || 0,
      tgl: r[5] instanceof Date ? Utilities.formatDate(r[5], tz, 'yyyy-MM-dd') : String(r[5] || ''), pic: String(r[6] || ''),
      bukti: /^https:\/\/(drive|docs)\.google\.com\//.test(String(r[8] || '')) ? String(r[8]) : '' });
  });
  return out;
}

// Bayar dari dana: tautkan kegiatan yang SUDAH ada (pengajuan yang di-approve, atau jalur
// Fixed) ke sebuah dana bulk. Uangnya sudah ada di dana, jadi baris tidak punya Nominal
// Transfer sendiri; status langsung "Ditransfer" (tinggal Lengkapi). Syaratnya sama dengan
// Tandai Ditransfer, ditambah: belum tertaut ke dana, dan bukan yang ditolak.
function handleLinkDana(data) {
  var row = Number(data.row);
  if (!row || row < HEADER_ROW + 1 || row > lastKegiatanRow_()) {
    return jsonResponse({ ok: false, error: 'Baris tidak valid.' });
  }
  if (!cleanText_(data.dana, 80)) return jsonResponse({ ok: false, error: 'Pilih dananya dulu.' });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return jsonResponse({ ok: false, error: 'Server sedang sibuk, coba lagi sebentar.' });
  try {
    ensureDanaColumn_();
    var dn = findDana_(data.dana);
    if (!dn) return jsonResponse({ ok: false, error: 'Dana tidak ditemukan: ' + cleanText_(data.dana, 80) });

    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('kegiatan');
    var err = linkRowToDana_(sheet, row, dn['Nama Dana']);
    if (err) return jsonResponse({ ok: false, error: err });
    return jsonResponse({ ok: true, row: row, dana: dn['Nama Dana'] });
  } finally {
    lock.releaseLock();
  }
}

// Satu baris ditautkan ke dana. Return '' kalau berhasil, atau pesan alasan penolakan
// (tidak menulis apa pun kalau ditolak). Dipakai satuan dan sekaligus.
function linkRowToDana_(sheet, row, nama) {
  if (!row || row < HEADER_ROW + 1 || row > sheet.getLastRow()) return 'Baris tidak valid.';
  if (!sheet.getRange(row, COL.ITEM).getValue()) return 'Baris itu kosong.';
  var already = String(sheet.getRange(row, COL.DANA).getValue() || '').trim();
  if (already) return 'Baris ini sudah tertaut ke dana "' + already + '".';
  var status = sheet.getRange(row, COL.STATUS).getValue();
  var jalur = sheet.getRange(row, COL.JALUR).getValue();
  var fixedOk = jalur === 'Fixed' && ['Ditransfer', 'Selesai', 'Ditolak'].indexOf(status) === -1;
  if (status !== 'Approved' && !fixedOk) {
    return 'Baris ini statusnya "' + status + '" (Jalur ' + jalur + ') — baru bisa dibayar dari dana setelah Approved (atau jalur Fixed yang belum Ditransfer).';
  }
  sheet.getRange(row, COL.DANA).setValue(nama);
  sheet.getRange(row, COL.STATUS).setValue('Ditransfer');
  var noteCell = sheet.getRange(row, COL.CATATAN);
  var existing = noteCell.getValue();
  var stamp = 'Dibayar dari dana "' + nama + '" (' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd-MMM-yy') + ')';
  noteCell.setValue(existing ? (existing + ' | ' + stamp) : stamp);
  return '';
}

var MAX_BATCH = 200;

// Bayar SEMUA sekaligus: tautkan banyak kegiatan ke satu dana dalam satu kiriman.
// Baris yang tidak memenuhi syarat dilewati (dilaporkan di "skipped" beserta alasannya),
// sisanya tetap diproses. ok = true kalau minimal satu baris tertaut.
function handleLinkDanaBatch(data) {
  var rows = (Array.isArray(data.rows) ? data.rows : []).map(Number).filter(function (n, i, a) {
    return n && a.indexOf(n) === i;
  });
  if (!rows.length) return jsonResponse({ ok: false, error: 'Tidak ada baris yang dipilih.' });
  if (rows.length > MAX_BATCH) return jsonResponse({ ok: false, error: 'Terlalu banyak sekaligus (maksimal ' + MAX_BATCH + ' baris).' });
  if (!cleanText_(data.dana, 80)) return jsonResponse({ ok: false, error: 'Pilih dananya dulu.' });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return jsonResponse({ ok: false, error: 'Server sedang sibuk, coba lagi sebentar.' });
  try {
    ensureDanaColumn_();
    var dn = findDana_(data.dana);
    if (!dn) return jsonResponse({ ok: false, error: 'Dana tidak ditemukan: ' + cleanText_(data.dana, 80) });
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('kegiatan');
    var linked = [], skipped = [];
    rows.forEach(function (r) {
      var err = linkRowToDana_(sheet, r, dn['Nama Dana']);
      if (err) skipped.push({ row: r, alasan: err }); else linked.push(r);
    });
    return jsonResponse({
      ok: linked.length > 0, dana: dn['Nama Dana'], linked: linked, skipped: skipped,
      error: linked.length ? undefined : (skipped.length ? skipped[0].alasan : 'Tidak ada yang tertaut.')
    });
  } finally {
    lock.releaseLock();
  }
}

// Isi Actual SEKALIGUS: banyak kegiatan berstatus Ditransfer diselesaikan dalam satu
// kiriman (Actual wajib, link nota opsional). Foto nota tidak lewat sini; kegiatan yang
// mau diberi foto dilengkapi satu-satu lewat Lengkapi. Yang tidak memenuhi syarat dilewati
// dan dilaporkan di "skipped".
function handleCompleteBatch(data) {
  var items = Array.isArray(data.items) ? data.items : [];
  if (!items.length) return jsonResponse({ ok: false, error: 'Tidak ada yang diisi.' });
  var MAX_FOTO_BATCH = 10;
  if (items.filter(function (it) { return it && it.photoBase64; }).length > MAX_FOTO_BATCH) {
    return jsonResponse({ ok: false, error: 'Foto/PDF nota maksimal ' + MAX_FOTO_BATCH + ' sekali kirim. Sisanya kirim berikutnya.' });
  }
  if (items.length > MAX_BATCH) return jsonResponse({ ok: false, error: 'Terlalu banyak sekaligus (maksimal ' + MAX_BATCH + ' baris).' });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return jsonResponse({ ok: false, error: 'Server sedang sibuk, coba lagi sebentar.' });
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('kegiatan');
    var completed = [], skipped = [];
    items.forEach(function (it) {
      var row = Number(it && it.row);
      var actual = Number(it && it.actual);
      var nota = String((it && it.nota) || '').trim();
      var err = '';
      if (!row || row < HEADER_ROW + 1 || row > sheet.getLastRow()) err = 'Baris tidak valid.';
      else if (!actual || actual <= 0) err = 'Actual harus angka lebih dari 0.';
      else if (nota && !/^https?:\/\/\S+$/i.test(nota)) err = 'Link nota harus diawali http:// atau https://';
      else {
        var status = sheet.getRange(row, COL.STATUS).getValue();
        if (status !== 'Ditransfer') err = 'Statusnya "' + status + '", bukan "Ditransfer".';
      }
      if (err) { skipped.push({ row: row || null, alasan: err }); return; }
      if (it.photoBase64) {
        // Foto/PDF baris ini diunggah ke Drive; gagal unggah = baris dilewati (yang lain tetap jalan).
        try {
          nota = saveNotaPhoto_(sheet.getRange(row, COL.ITEM).getValue(), it.photoBase64, it.photoMime);
        } catch (e) {
          skipped.push({ row: row, alasan: 'Upload nota gagal: ' + e.message });
          return;
        }
      }
      sheet.getRange(row, COL.ACTUAL).setValue(actual).setNumberFormat(CURR_FORMAT);
      if (nota) sheet.getRange(row, COL.NOTA).setValue(nota);
      sheet.getRange(row, COL.STATUS).setValue('Selesai');
      completed.push(row);
    });
    return jsonResponse({
      ok: completed.length > 0, completed: completed, skipped: skipped,
      error: completed.length ? undefined : (skipped.length ? skipped[0].alasan : 'Tidak ada yang selesai.')
    });
  } finally {
    lock.releaseLock();
  }
}

// ============================================================
// EDIT / BATALKAN / PULIHKAN
// Tidak ada hapus permanen: kegiatan yang salah dibatalkan (status "Dibatalkan") dan
// bisa dipulihkan. Kegiatan berstatus Approved/Ditransfer/Selesai hanya boleh diubah atau
// dibatalkan oleh approver/admin, karena uangnya sudah diputuskan atau bergerak.
// ============================================================

// ============================================================
// MASSAL — unggah banyak kegiatan dari Excel, dan aksi untuk banyak kegiatan sekaligus (centang lalu Approve, dst).
// Tiap baris tetap lewat handler satuannya, jadi aturan akses dan validasinya persis sama dengan aksi satu per satu.
// Satu baris gagal tidak membatalkan yang lain; hasil per baris dilaporkan.
// ============================================================
var MASSAL_MAKS = 100;
function hasilHandler_(out) { try { return JSON.parse(out.getContent()); } catch (e) { return { ok: false, error: 'Jawaban server tidak terbaca.' }; } }

// Unggahan yang diulang (koneksi putus, tombol ditekan lagi) tidak boleh dobel: tiap baris punya kunci dari isinya + pengunggah +
// "ke" (urutan kembaran di file yang sama). Kunci diingat 6 jam; kalau kegiatannya masih ada (tidak Dibatalkan), baris itu dilewati.
function kunciUnggah_(it) {
  var isi = [CURRENT_WHO_ ? CURRENT_WHO_.uid : '', it.item, it.kategori, it.tipe, it.jalur, it.pic, it.estimasi, it.deadline, it.actual, it.tanggal_bayar, Number(it.ke) || 1]
    .map(function (x) { return String(x === null || x === undefined ? '' : x).trim(); }).join('|');
  return 'unggah:' + Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(isi, 'baris-unggah')).slice(0, 44);
}
// {row} = sudah pernah tersimpan · {tunggu} = sedang disimpan permintaan lain · null = boleh disimpan (sudah dipesan)
function pesanUnggah_(kunci) {
  var cache = CacheService.getScriptCache(), lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { tunggu: true };
  try {
    var v = cache.get(kunci);
    if (v === 'proses') return { tunggu: true };
    if (v) {
      var row = botBarisKegiatan_(v);
      if (row && String(SpreadsheetApp.getActiveSpreadsheet().getSheetByName('kegiatan').getRange(row, COL.STATUS).getValue()) !== STATUS_BATAL) return { row: row };
    }
    cache.put(kunci, 'proses', 300);
    return null;
  } finally { lock.releaseLock(); }
}

// items: [{item, kategori, tipe, jalur, pic, estimasi, deadline, actual?, tanggal_bayar?}], status: Draft | Siap Ajukan | Diajukan.
// Baris dengan Actual terisi = pengeluaran yang sudah terjadi: dicatat langsung Selesai (seperti "data lama").
function handleTambahBanyak(data) {
  var items = Array.isArray(data.items) ? data.items : [];
  if (!items.length) return jsonResponse({ ok: false, error: 'Tidak ada baris untuk disimpan.' });
  if (items.length > MASSAL_MAKS) return jsonResponse({ ok: false, error: 'Maksimal ' + MASSAL_MAKS + ' baris sekali unggah.' });
  var status = data.status || 'Diajukan';
  if (['Draft', 'Siap Ajukan', 'Diajukan'].indexOf(status) === -1) return jsonResponse({ ok: false, error: 'Status harus Draft, Siap Ajukan, atau Diajukan.' });
  var hasil = [], rows = [];
  items.forEach(function (it, i) {
    it = it && typeof it === 'object' ? it : {};
    var salah = '';
    if (!String(it.item || '').trim()) salah = 'Item kosong.';
    else if (TIPE_LIST.indexOf(it.tipe) === -1) salah = 'Tipe harus Capex atau Opex.';
    else if (!(Number(it.actual) > 0) && ['Fixed', 'Pengajuan'].indexOf(it.jalur) === -1) salah = 'Jalur harus Fixed atau Pengajuan.';
    else if (!it.pic || !isKnownPic_(it.pic)) salah = 'PIC tidak dikenali.';
    else if (!(Number(it.estimasi) > 0) && !(Number(it.actual) > 0)) salah = 'Estimasi harus angka lebih dari 0.';
    else if (it.deadline && isNaN(new Date(it.deadline).getTime())) salah = 'Deadline tidak valid.';
    if (salah) { hasil.push({ i: i, ok: false, error: salah }); return; }
    var d = { item: it.item, kategori: it.kategori, tipe: it.tipe, jalur: it.jalur || 'Pengajuan', pic: it.pic, estimasi: it.estimasi, deadline: it.deadline || '', status: status };
    if (Number(it.actual) > 0) Object.assign(d, { arsip: true, actual: Number(it.actual), tglTransfer: it.tanggal_bayar || '', jalur: it.jalur || '' });
    var cache = CacheService.getScriptCache(), kunci = kunciUnggah_(it), lama = pesanUnggah_(kunci);
    if (lama && lama.row) { hasil.push({ i: i, ok: true, sudah: true, row: lama.row }); return; }
    if (lama) { hasil.push({ i: i, ok: false, error: 'Masih diproses dari unggahan sebelumnya. Tunggu sebentar lalu Simpan lagi.' }); return; }
    var res;
    try { res = hasilHandler_(handleAddKegiatan(d)); } catch (e) { cache.remove(kunci); throw e; }
    if (res.ok && res.row) cache.put(kunci, String(SpreadsheetApp.getActiveSpreadsheet().getSheetByName('kegiatan').getRange(res.row, COL.ID).getValue()), 21600);
    else cache.remove(kunci);
    hasil.push({ i: i, ok: !!res.ok, error: res.ok ? undefined : res.error, row: res.row });
    if (res.ok && res.row) rows.push(res.row);
  });
  var berhasil = hasil.filter(function (h) { return h.ok; }).length;
  return jsonResponse({ ok: berhasil > 0, berhasil: berhasil, sudah: berhasil - rows.length, gagal: hasil.length - berhasil, hasil: hasil, rows_baru: rows,
    error: berhasil ? undefined : 'Tidak ada baris yang tersimpan: ' + ((hasil[0] || {}).error || '') });
}

// jenis: approve | revisi | tolak (sama dengan update_status) · ajukan (Draft/Siap Ajukan/Revisi -> Diajukan) · batalkan
//        · transfer (yang sudah Approved / jalur Fixed: dicatat lunas sebesar sisanya, lewat handleMarkTransferred).
function handleAksiMassal(data) {
  var rows = Array.isArray(data.rows) ? data.rows.map(Number).filter(function (x, i, a) { return x > HEADER_ROW && a.indexOf(x) === i; }) : [];
  if (!rows.length) return jsonResponse({ ok: false, error: 'Belum ada kegiatan yang dipilih.' });
  if (rows.length > MASSAL_MAKS) return jsonResponse({ ok: false, error: 'Maksimal ' + MASSAL_MAKS + ' kegiatan sekali jalan.' });
  var keputusan = { approve: 'Approved', revisi: 'Revisi', tolak: 'Ditolak' }[data.jenis];
  if (!keputusan && ['ajukan', 'batalkan', 'transfer'].indexOf(data.jenis) === -1) return jsonResponse({ ok: false, error: 'Aksi massal tidak dikenal.' });
  var picTf = '';
  if (data.jenis === 'transfer') {
    picTf = normalizePic_(data.picTransaksi || (CURRENT_WHO_ ? CURRENT_WHO_.uid : ''));
    if (!picTf) return jsonResponse({ ok: false, error: 'PIC Transaksi tidak dikenali.' });
    if (data.tglTransfer && isNaN(new Date(data.tglTransfer).getTime())) return jsonResponse({ ok: false, error: 'Tanggal transfer tidak valid.' });
  }
  if (keputusan) { var dn = checkDecider_(); if (dn) return jsonResponse({ ok: false, error: dn }); }
  var hasil = rows.map(function (row) {
    var res;
    if (keputusan) res = hasilHandler_(handleUpdateStatus({ row: row, status: keputusan }));
    else if (data.jenis === 'batalkan') res = hasilHandler_(handleCancelKegiatan({ row: row, alasan: data.alasan || 'dibatalkan massal' }));
    else if (data.jenis === 'transfer') res = transferBaris_(row, picTf, data.tglTransfer);
    else res = ajukanBaris_(row);
    return { row: row, ok: !!res.ok, error: res.ok ? undefined : res.error };
  });
  var berhasil = hasil.filter(function (h) { return h.ok; }).length;
  return jsonResponse({ ok: berhasil > 0, berhasil: berhasil, gagal: hasil.length - berhasil, hasil: hasil, status: keputusan || ({ ajukan: 'Diajukan', transfer: 'Ditransfer' }[data.jenis] || STATUS_BATAL),
    error: berhasil ? undefined : ((hasil[0] || {}).error || 'Tidak ada yang berubah.') });
}

// Transfer massal: hanya yang sudah diputuskan (Approved) atau jalur Fixed; yang belum di-approve tetap lewat tombol satuannya.
// Nominal = sisa (estimasi − yang sudah ditransfer): Lunas, atau Pelunasan kalau sebelumnya sudah ada DP / termin.
function transferBaris_(row, picTf, tgl) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('kegiatan');
  if (!row || row > lastKegiatanRow_()) return { ok: false, error: 'Baris tidak valid.' };
  var st = String(sh.getRange(row, COL.STATUS).getValue() || ''), jalur = String(sh.getRange(row, COL.JALUR).getValue() || '');
  if (st !== 'Approved' && !(jalur === 'Fixed' && ['Draft', 'Siap Ajukan', 'Diajukan', 'Revisi', ''].indexOf(st) !== -1)) return { ok: false, error: 'Statusnya "' + (st || 'Draft') + '", belum di-approve.' };
  var sudah = Number(sh.getRange(row, COL.NOMINAL_TRANSFER).getValue()) || 0, sisa = (Number(sh.getRange(row, COL.ESTIMASI).getValue()) || 0) - sudah;
  if (!(sisa > 0)) return { ok: false, error: 'Estimasinya kosong atau sudah lunas ditransfer.' };
  return hasilHandler_(handleMarkTransferred({ row: row, nominalTransfer: sisa, picTransaksi: picTf, tglTransfer: tgl || '', keterangan: sudah > 0 ? 'Pelunasan' : 'Lunas' }));
}

function ajukanBaris_(row) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { ok: false, error: 'Server sedang sibuk, coba lagi sebentar.' };
  try {
    var ld = loadEditableRow_(row);
    if (ld.error) return { ok: false, error: ld.error };
    if (['Draft', 'Siap Ajukan', 'Revisi', ''].indexOf(ld.status || '') === -1) return { ok: false, error: 'Statusnya "' + ld.status + '", bukan Draft / Siap Ajukan / Revisi.' };
    var pe = checkCanEditRow_(ld.sheet.getRange(row, COL.PIC).getValue(), ld.status);
    if (pe) return { ok: false, error: pe };
    ld.sheet.getRange(row, COL.STATUS).setValue('Diajukan');
    appendCatatan_(ld.sheet, row, 'Diajukan dari "' + (ld.status || 'Draft') + '" (' + stampNow_() + ')');
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function stampNow_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd-MMM-yy');
}

function appendCatatan_(sheet, row, text) {
  var cell = sheet.getRange(row, COL.CATATAN);
  var old = cell.getValue();
  cell.setValue(old ? (old + ' | ' + text) : text);
}

function fmtRp_(n) {
  return 'Rp' + String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function fmtCell_(v, kind) {
  if (v === '' || v === null || v === undefined) return '(kosong)';
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'dd-MMM-yy');
  if (kind === 'rp') return fmtRp_(v);
  return String(v);
}

function dateKey_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(v || '');
}

// Cek baris kegiatan. Return {error} atau {sheet, status}.
function loadEditableRow_(row) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('kegiatan');
  if (!sheet) return { error: 'Tab kegiatan tidak ditemukan.' };
  if (!row || row < HEADER_ROW + 1 || row > lastKegiatanRow_()) return { error: 'Baris tidak valid.' };
  return { sheet: sheet, status: String(sheet.getRange(row, COL.STATUS).getValue() || '') };
}

function handleEditKegiatan(data) {
  var row = Number(data.row);
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return jsonResponse({ ok: false, error: 'Server sedang sibuk, coba lagi sebentar.' });
  try {
    var ld = loadEditableRow_(row);
    if (ld.error) return jsonResponse({ ok: false, error: ld.error });
    var sheet = ld.sheet, status = ld.status;
    if (status === STATUS_BATAL) return jsonResponse({ ok: false, error: 'Kegiatan ini sudah dibatalkan. Pulihkan dulu kalau mau diedit.' });
    var pe = checkCanEditRow_(sheet.getRange(row, COL.PIC).getValue(), status);
    if (pe) return jsonResponse({ ok: false, error: pe });
    var danaLinked = String(sheet.getRange(row, COL.DANA).getValue() || '').trim() !== '';
    var sudahTf = status === 'Ditransfer' || status === 'Selesai';
    var has = function (k) { return Object.prototype.hasOwnProperty.call(data, k); };

    // Validasi semua dulu, tulis belakangan (tolak = tidak ada yang berubah).
    var writes = [];   // {col, value, fmt, label, kind, old}
    var add = function (col, value, fmt, label, kind) {
      var old = sheet.getRange(row, col).getValue();
      var same = (value instanceof Date || old instanceof Date) ? dateKey_(value) === dateKey_(old)
        : (typeof value === 'number' ? Number(old || 0) === value && old !== '' : String(old || '') === String(value));
      if (!same) writes.push({ col: col, value: value, fmt: fmt, label: label, kind: kind, old: old });
    };

    if (has('item')) {
      var item = cleanText_(data.item, 200);
      if (!item) return jsonResponse({ ok: false, error: 'Item kegiatan wajib diisi.' });
      add(COL.ITEM, safeText_(item), null, 'Item', 'txt');
    }
    if (has('kategori')) {
      var kat = cleanKategori_(data.kategori);
      if (!kat) return jsonResponse({ ok: false, error: 'Kategori wajib diisi.' });
      add(COL.KATEGORI, resolveKategori_(kat), null, 'Kategori', 'txt');
    }
    if (has('tipe')) {
      if (TIPE_LIST.indexOf(data.tipe) === -1) return jsonResponse({ ok: false, error: 'Tipe tidak dikenali.' });
      add(COL.TIPE, data.tipe, null, 'Tipe', 'txt');
    }
    if (has('pic')) {
      if (!isKnownPic_(data.pic)) return jsonResponse({ ok: false, error: 'PIC tidak dikenali.' });
      add(COL.PIC, normalizePic_(data.pic), null, 'PIC', 'txt');
    }
    if (has('estimasi')) {
      var est = Number(data.estimasi);
      if (!est || est <= 0) return jsonResponse({ ok: false, error: 'Estimasi harus angka lebih dari 0.' });
      add(COL.ESTIMASI, est, CURR_FORMAT, 'Estimasi', 'rp');
    }
    if (has('deadline')) {
      if (data.deadline) {
        var dl = new Date(data.deadline);
        if (isNaN(dl.getTime())) return jsonResponse({ ok: false, error: 'Deadline tidak valid.' });
        add(COL.DEADLINE, dl, DATE_FORMAT, 'Deadline', 'date');
      } else {
        add(COL.DEADLINE, '', null, 'Deadline', 'date');
      }
    }
    if (has('nominalTransfer')) {
      if (!sudahTf) return jsonResponse({ ok: false, error: 'Nominal transfer baru bisa diubah setelah status Ditransfer.' });
      if (danaLinked) return jsonResponse({ ok: false, error: 'Baris ini dibayar dari dana, tidak punya nominal transfer sendiri.' });
      var nt = Number(data.nominalTransfer);
      if (!nt || nt <= 0) return jsonResponse({ ok: false, error: 'Nominal transfer harus angka lebih dari 0.' });
      add(COL.NOMINAL_TRANSFER, nt, CURR_FORMAT, 'Nominal transfer', 'rp');
    }
    if (has('picTransaksi')) {
      if (!sudahTf) return jsonResponse({ ok: false, error: 'PIC transaksi baru bisa diubah setelah status Ditransfer.' });
      if (!isKnownPic_(data.picTransaksi)) return jsonResponse({ ok: false, error: 'PIC Transaksi tidak dikenali.' });
      add(COL.PIC_TRANSAKSI, normalizePic_(data.picTransaksi), null, 'PIC transaksi', 'txt');
    }
    if (has('tglTransfer')) {
      if (!sudahTf) return jsonResponse({ ok: false, error: 'Tanggal transfer baru bisa diubah setelah status Ditransfer.' });
      var tt = new Date(data.tglTransfer);
      if (!data.tglTransfer || isNaN(tt.getTime())) return jsonResponse({ ok: false, error: 'Tanggal transfer tidak valid.' });
      add(COL.TGL_TRANSFER, tt, DATE_FORMAT, 'Tgl transfer', 'date');
    }
    if (has('actual')) {
      if (status !== 'Selesai') return jsonResponse({ ok: false, error: 'Actual baru bisa diubah setelah status Selesai.' });
      var ac = Number(data.actual);
      if (!ac || ac <= 0) return jsonResponse({ ok: false, error: 'Actual harus angka lebih dari 0.' });
      add(COL.ACTUAL, ac, CURR_FORMAT, 'Actual', 'rp');
    }
    if (has('nota')) {
      if (status !== 'Selesai') return jsonResponse({ ok: false, error: 'Link nota baru bisa diubah setelah status Selesai.' });
      var nota = String(data.nota || '').trim();
      if (nota && !/^https?:\/\/\S+$/i.test(nota)) return jsonResponse({ ok: false, error: 'Link nota harus diawali http:// atau https://' });
      add(COL.NOTA, nota, null, 'Nota', 'txt');
    }

    // Foto nota baru: diunggah ke Drive setelah semua validasi lolos; linknya menggantikan nota.
    if (data.photoBase64) {
      if (status !== 'Selesai') return jsonResponse({ ok: false, error: 'Foto nota baru bisa diunggah setelah status Selesai.' });
      writes = writes.filter(function (w) { return w.col !== COL.NOTA; });
      var url = saveNotaPhoto_(sheet.getRange(row, COL.ITEM).getValue(), data.photoBase64, data.photoMime);
      writes.push({ col: COL.NOTA, value: url, fmt: null, label: 'Nota', kind: 'txt', old: sheet.getRange(row, COL.NOTA).getValue() });
    }

    if (!writes.length) return jsonResponse({ ok: true, row: row, unchanged: true, foto: data.photoBase64 ? 'diterima tapi tidak diproses' : undefined });

    var parts = [];
    writes.forEach(function (w) {
      var cell = sheet.getRange(row, w.col);
      cell.setValue(w.value);
      if (w.fmt) cell.setNumberFormat(w.fmt);
      parts.push(w.label + ' ' + fmtCell_(w.old, w.kind) + ' → ' + fmtCell_(w.value, w.kind));
    });
    appendCatatan_(sheet, row, 'Diedit ' + stampNow_() + ': ' + parts.join('; '));
    return jsonResponse({ ok: true, row: row, changed: writes.length, nota: data.photoBase64 ? url : undefined,
      foto: data.photoBase64 ? ('diterima ' + Math.round(String(data.photoBase64).length / 1024) + ' KB, ' + (url ? 'tersimpan' : 'TIDAK tersimpan')) : undefined });
  } finally {
    lock.releaseLock();
  }
}

// Tempel / ganti invoice kegiatan yang sudah ada (status apa pun kecuali Dibatalkan):
// PIC kegiatan, approver, atau admin. Sama seperti "Tambah invoice" di Budget WBA.
function handleInvoiceKegiatan(data) {
  var row = Number(data.row);
  if (!data.photoBase64) return jsonResponse({ ok: false, error: 'Foto / PDF invoicenya tidak ikut. Kirim lagi filenya.' });
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return jsonResponse({ ok: false, error: 'Server sedang sibuk, coba lagi sebentar.' });
  try {
    var ld = loadEditableRow_(row);
    if (ld.error) return jsonResponse({ ok: false, error: ld.error });
    var sheet = ld.sheet;
    if (ld.status === STATUS_BATAL) return jsonResponse({ ok: false, error: 'Kegiatan ini sudah dibatalkan.' });
    if (!CURRENT_WHO_) return jsonResponse({ ok: false, error: 'Masuk lewat Hub dulu supaya kami tahu siapa kamu.' });
    if (!whoCanDecide_() && ownerIds_(sheet.getRange(row, COL.PIC).getValue()).indexOf(CURRENT_WHO_.uid) === -1) {
      return jsonResponse({ ok: false, error: 'Hanya PIC kegiatan ini, approver, atau admin yang boleh menambah invoice.' });
    }
    ensureInvoiceColumn_(sheet);
    // Satu kegiatan boleh punya beberapa invoice (DP, pelunasan, …): yang baru DITAMBAHKAN.
    // ganti = true mengganti invoice berketerangan sama (atau semuanya kalau keterangannya tidak disebut).
    var daftar = invoiceList_(sheet.getRange(row, COL.INVOICE).getValue());
    var ket = invoiceKet_(data.keterangan, daftar.length ? 'Invoice ' + (daftar.length + 1) : 'Invoice');
    var item = String(sheet.getRange(row, COL.ITEM).getValue() || '');
    var link = saveNotaPhoto_(item + ' - ' + ket, data.photoBase64, data.photoMime, 'Invoice');
    var diganti = false;
    if (data.ganti === true) {
      var sisa = daftar.filter(function (x) { return data.keterangan ? x.ket.toLowerCase() !== ket.toLowerCase() : false; });
      diganti = sisa.length !== daftar.length;
      daftar = sisa;
    }
    daftar.push({ ket: ket, url: link });
    sheet.getRange(row, COL.INVOICE).setValue(daftar.map(function (x) { return x.ket + ': ' + x.url; }).join('\n'));
    return jsonResponse({ ok: true, row: row, invoice: link, jumlah: daftar.length, pesan: '📎 Invoice ' + ket + ' "' + item + '" ' + (diganti ? 'diganti' : 'tersimpan') + (daftar.length > 1 ? ' (' + daftar.length + ' invoice)' : '') });
  } finally {
    lock.releaseLock();
  }
}

// Ganti keterangan (mis. DP -> Pelunasan) atau hapus satu invoice. Invoice dipilih lewat url (dari web) atau keterangan lama (dari bot).
// Hak sama dengan menambah invoice: PIC kegiatan, approver, atau admin. File di Drive tidak dihapus (tetap ada sebagai arsip).
function handleUbahInvoice(data) {
  var row = Number(data.row);
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return jsonResponse({ ok: false, error: 'Server sedang sibuk, coba lagi sebentar.' });
  try {
    var ld = loadEditableRow_(row);
    if (ld.error) return jsonResponse({ ok: false, error: ld.error });
    var sheet = ld.sheet;
    if (!CURRENT_WHO_) return jsonResponse({ ok: false, error: 'Masuk lewat Hub dulu supaya kami tahu siapa kamu.' });
    if (!whoCanDecide_() && ownerIds_(sheet.getRange(row, COL.PIC).getValue()).indexOf(CURRENT_WHO_.uid) === -1) {
      return jsonResponse({ ok: false, error: 'Hanya PIC kegiatan ini, approver, atau admin yang boleh mengubah invoice.' });
    }
    var daftar = sheet.getLastColumn() >= COL.INVOICE ? invoiceList_(sheet.getRange(row, COL.INVOICE).getValue()) : [];
    var cari = String(data.url || ''), lama = String(data.keterangan || '').trim().toLowerCase();
    var i = -1;
    var idFile = function (u) { var m = /\/d\/([\w-]{10,})/.exec(String(u || '')) || /[?&]id=([\w-]{10,})/.exec(String(u || '')); return m ? m[1] : String(u || ''); };
    daftar.forEach(function (x, k) { if (i < 0 && ((cari && idFile(x.url) === idFile(cari)) || (!cari && lama && x.ket.toLowerCase() === lama))) i = k; });
    if (i < 0 && lama) daftar.forEach(function (x, k) { if (i < 0 && x.ket.toLowerCase() === lama) i = k; });   // cadangan: cocokkan keterangannya
    if (i < 0) return jsonResponse({ ok: false, error: 'Invoice itu tidak ditemukan di kegiatan ini.' });
    var item = String(sheet.getRange(row, COL.ITEM).getValue() || ''), ketLama = daftar[i].ket, pesan;
    if (data.hapus === true) {
      daftar.splice(i, 1);
      pesan = '🗑 Invoice ' + ketLama + ' "' + item + '" dihapus dari daftar';
    } else {
      var baru = invoiceKet_(data.keterangan_baru, '');
      if (!baru) return jsonResponse({ ok: false, error: 'Keterangan baru belum diisi.' });
      daftar[i].ket = baru;
      pesan = '✎ Invoice ' + ketLama + ' → ' + baru + ' ("' + item + '")';
    }
    sheet.getRange(row, COL.INVOICE).setValue(daftar.map(function (x) { return x.ket + ': ' + x.url; }).join('\n'));
    return jsonResponse({ ok: true, row: row, pesan: pesan });
  } finally {
    lock.releaseLock();
  }
}

function handleCancelKegiatan(data) {
  var row = Number(data.row);
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return jsonResponse({ ok: false, error: 'Server sedang sibuk, coba lagi sebentar.' });
  try {
    var ld = loadEditableRow_(row);
    if (ld.error) return jsonResponse({ ok: false, error: ld.error });
    if (ld.status === STATUS_BATAL) return jsonResponse({ ok: false, error: 'Kegiatan ini sudah dibatalkan.' });
    var pe = checkCanEditRow_(ld.sheet.getRange(row, COL.PIC).getValue(), ld.status);
    if (pe) return jsonResponse({ ok: false, error: pe });
    var alasan = cleanText_(data.alasan, 150).replace(/"/g, "'");
    ld.sheet.getRange(row, COL.STATUS).setValue(STATUS_BATAL);
    appendCatatan_(ld.sheet, row, 'Dibatalkan dari "' + (ld.status || 'Draft') + '" (' + stampNow_() + ')' + (alasan ? ': ' + alasan : ''));
    return jsonResponse({ ok: true, row: row, status: STATUS_BATAL });
  } finally {
    lock.releaseLock();
  }
}

function handleRestoreKegiatan(data) {
  var row = Number(data.row);
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return jsonResponse({ ok: false, error: 'Server sedang sibuk, coba lagi sebentar.' });
  try {
    var ld = loadEditableRow_(row);
    if (ld.error) return jsonResponse({ ok: false, error: ld.error });
    if (ld.status !== STATUS_BATAL) return jsonResponse({ ok: false, error: 'Kegiatan ini tidak sedang dibatalkan.' });
    var catatan = String(ld.sheet.getRange(row, COL.CATATAN).getValue() || '');
    var target = 'Draft', m, re = /Dibatalkan dari "([^"]+)"/g;
    while ((m = re.exec(catatan)) !== null) {
      if (STATUS_LIST.indexOf(m[1]) !== -1 && m[1] !== STATUS_BATAL) target = m[1];
    }
    var pe = checkCanEditRow_(ld.sheet.getRange(row, COL.PIC).getValue(), target);
    if (pe) return jsonResponse({ ok: false, error: pe });
    ld.sheet.getRange(row, COL.STATUS).setValue(target);
    appendCatatan_(ld.sheet, row, 'Dipulihkan ke "' + target + '" (' + stampNow_() + ')');
    return jsonResponse({ ok: true, row: row, status: target });
  } finally {
    lock.releaseLock();
  }
}

// Edit dana: nama (unik; kegiatan tertaut ikut diganti namanya), nominal, tanggal, PIC, catatan.
// Hanya approver/admin kalau sudah ada kegiatan yang tertaut ke dana itu.
function handleEditDana(data) {
  var row = Number(data.row);
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return jsonResponse({ ok: false, error: 'Server sedang sibuk, coba lagi sebentar.' });
  try {
    ensureDanaColumn_();
    var dsheet = ensureDanaTab_();
    var cur = readDana_().filter(function (d) { return d._row === row; })[0];
    if (!cur) return jsonResponse({ ok: false, error: 'Dana tidak ditemukan.' });
    var oldName = cur['Nama Dana'];

    var nama = cleanText_(data.nama, 80);
    if (!nama) return jsonResponse({ ok: false, error: 'Nama dana wajib diisi.' });
    var nominal = Number(data.nominal);
    if (!nominal || nominal <= 0) return jsonResponse({ ok: false, error: 'Nominal dana harus angka lebih dari 0.' });
    var picTrans = normalizePic_(data.picTransaksi);
    if (!picTrans) return jsonResponse({ ok: false, error: 'PIC Transaksi tidak dikenali.' });
    var tgl = data.tglTransfer ? new Date(data.tglTransfer) : null;
    if (!tgl || isNaN(tgl.getTime())) return jsonResponse({ ok: false, error: 'Tanggal transfer tidak valid.' });
    var catatan = cleanText_(data.catatan, 200);

    var other = findDana_(nama);
    if (other && other._row !== row) return jsonResponse({ ok: false, error: 'Sudah ada dana dengan nama itu. Pakai nama lain.' });

    var ksheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('kegiatan');
    var linkedRows = [];
    var last = ksheet ? lastKegiatanRow_() : 0;
    if (last > HEADER_ROW) {
      ksheet.getRange(HEADER_ROW + 1, COL.DANA, last - HEADER_ROW, 1).getValues().forEach(function (v, i) {
        if (String(v[0] || '').trim().toLowerCase() === oldName.toLowerCase()) linkedRows.push(HEADER_ROW + 1 + i);
      });
    }
    if (linkedRows.length) {
      var pe = checkDecider_();
      if (pe) return jsonResponse({ ok: false, error: pe });
    }

    dsheet.getRange(row, 1).setValue(safeText_(nama));
    dsheet.getRange(row, 2).setValue(nominal).setNumberFormat(CURR_FORMAT);
    dsheet.getRange(row, 3).setValue(tgl).setNumberFormat(DATE_FORMAT);
    dsheet.getRange(row, 4).setValue(picTrans);
    dsheet.getRange(row, 5).setValue(safeText_(catatan));
    if (nama !== oldName) {
      linkedRows.forEach(function (r) { ksheet.getRange(r, COL.DANA).setValue(nama); });
    }
    refreshDanaDropdown_();
    return jsonResponse({ ok: true, row: row, nama: nama, linked: linkedRows.length });
  } finally {
    lock.releaseLock();
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function sheetToObjects(sheet) {
  if (!sheet) return [];
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= HEADER_ROW) return [];

  var headers = sheet.getRange(HEADER_ROW, 1, 1, lastCol).getValues()[0];
  var numRows = lastRow - HEADER_ROW;
  var rows = sheet.getRange(HEADER_ROW + 1, 1, numRows, lastCol).getValues();
  var tz = Session.getScriptTimeZone();

  var result = [];
  for (var r = 0; r < rows.length; r++) {
    var row = rows[r];
    var obj = {};
    var hasData = false;
    for (var c = 0; c < headers.length; c++) {
      var key = String(headers[c] || '').trim();
      if (!key) continue;
      var val = row[c];
      if (val instanceof Date) val = Utilities.formatDate(val, tz, 'yyyy-MM-dd');
      if (val === '' || val === null) {
        val = null;
      } else {
        hasData = true;
      }
      obj[key] = val;
    }
    if (hasData) {
      obj['_row'] = HEADER_ROW + 1 + r; // nomor baris asli di Sheet, dipakai buat approve/reject
      result.push(obj);
    }
  }
  return result;
}
