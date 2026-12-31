/**
 * Antrean.gs — antrean usulan strategi dari Claude (FILE TERPISAH, tidak mengubah Code.gs / Marketing.gs / Hub.gs)
 * ---------------------------------------------------------------------
 * Di project Apps Script Zerodeo: tombol "+" di sebelah Files -> Script -> beri nama "Antrean"
 * -> paste seluruh isi file ini. Lalu jalankan sekali fungsi `antreanPasang` dari editor.
 *
 * Alurnya:
 *   1. Claude menulis usulan strategi ke tab "usulan_claude" lewat koneksi Google Sheets.
 *      Claude TIDAK menulis ke tab "strategi" dan tidak memegang secret apa pun.
 *   2. Kamu (atau approver) mencentang kolom "Setuju" di baris yang mau dipakai.
 *   3. `antreanProses` (pemicu tiap 5 menit, atau menu Antrean Claude -> Proses sekarang)
 *      memasukkan baris yang dicentang lewat jalur yang SAMA dengan form web (`add_strategi` di
 *      Marketing.gs): validasi, ID strategi, log aktivitas, sinkron jadi tugas Tracker, dan kabar Telegram.
 *   4. Hasilnya ditulis di baris itu: "Masuk" + ID strategi, atau "Gagal" + alasannya.
 *      Baris yang gagal centangnya dilepas, supaya tidak dicoba terus; perbaiki lalu centang lagi.
 *
 * Batasan sengaja:
 *   - PIC harus ada di tab Tim (id atau nama). Satu saja tidak dikenal, barisnya ditolak.
 *   - Lane dan Channel harus yang sudah ada (dan tidak disembunyikan). Antrean tidak membuat label baru,
 *     supaya salah ketik tidak menambah lane/channel.
 *   - Antrean tidak menautkan pengeluaran Budgeting (kolom Kegiatan). Uang tetap diatur dari web.
 *   - Log aktivitas mencatat pelakunya sebagai "antrean-claude".
 */

var ANTREAN_TAB = 'usulan_claude';
var ANTREAN_HEADERS = ['Setuju', 'Status Antrean', 'Pesan Sistem', 'ID Strategi', 'Diproses Pada',
  'Nama Strategi', 'Pesan Inti', 'Lane', 'Channel', 'Mulai', 'Selesai', 'PIC', 'Status', 'Kalender', 'Catatan Claude', 'Diusulkan Pada'];
var ANTREAN_PELAKU = { uid: 'antrean-claude', peran: 'anggota' };
var ANTREAN_MAKS_PER_JALAN = 20;   // batas baris per sekali jalan, supaya tidak kena batas waktu Apps Script
var ANTREAN_MENIT = 5;

// ============================================================
// PASANG (jalankan sekali dari editor: pilih antreanPasang -> Run)
// ============================================================
// Membuat tab usulan_claude, pemicu tiap 5 menit, dan menu "Antrean Claude" saat Sheet dibuka.
// Aman dijalankan ulang: pemicu lama milik antrean dihapus dulu, tidak dobel.
function antreanPasang() {
  antreanSiapkanTab_();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var f = t.getHandlerFunction();
    if (f === 'antreanProses' || f === 'antreanMenu') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('antreanProses').timeBased().everyMinutes(ANTREAN_MENIT).create();
  ScriptApp.newTrigger('antreanMenu').forSpreadsheet(ss).onOpen().create();
  return 'Antrean terpasang: tab ' + ANTREAN_TAB + ', pemicu tiap ' + ANTREAN_MENIT + ' menit, dan menu Antrean Claude.';
}

// Mematikan antrean (tab dan isinya tetap).
function antreanLepas() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var f = t.getHandlerFunction();
    if (f === 'antreanProses' || f === 'antreanMenu') ScriptApp.deleteTrigger(t);
  });
}

// Menu tambahan (dipasang lewat pemicu onOpen, jadi onOpen di Code.gs tidak perlu diubah).
function antreanMenu() {
  SpreadsheetApp.getUi()
    .createMenu('Antrean Claude')
    .addItem('Proses sekarang', 'antreanProsesMenu')
    .addItem('Pasang ulang pemicu', 'antreanPasang')
    .addToUi();
}

function antreanProsesMenu() {
  var h = antreanProses();
  SpreadsheetApp.getUi().alert('Antrean Claude: ' + h.masuk + ' masuk, ' + h.gagal + ' gagal.' + (h.sisa ? ' Sisa ' + h.sisa + ' baris diproses di putaran berikutnya.' : ''));
}

// ============================================================
// TAB
// ============================================================
function antreanSiapkanTab_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(ANTREAN_TAB);
  if (sheet) {
    // tab lama: judul yang kurang ditambah di ujung kanan, data lama tidak disentuh
    var lastCol = Math.max(sheet.getLastColumn(), 1);
    var punya = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); });
    var kurang = ANTREAN_HEADERS.filter(function (h) { return punya.indexOf(h) === -1; });
    if (kurang.length) {
      var mulai = punya.filter(function (h) { return h; }).length + 1;
      sheet.getRange(1, mulai, 1, kurang.length).setValues([kurang]).setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#1F4E5F');
    }
    return sheet;
  }
  sheet = ss.insertSheet(ANTREAN_TAB);
  sheet.getRange(1, 1, 1, ANTREAN_HEADERS.length).setValues([ANTREAN_HEADERS])
    .setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#1F4E5F');
  sheet.setFrozenRows(1);
  try {
    sheet.getRange(2, 1, 500, 1).insertCheckboxes();   // kolom Setuju
    // Mulai / Selesai sebagai teks (2027-01-05), supaya tidak diubah format tanggal lokal
    sheet.getRange(2, ANTREAN_HEADERS.indexOf('Mulai') + 1, 500, 2).setNumberFormat('@');
  } catch (err) { /* format hanya tampilan */ }
  return sheet;
}

// ============================================================
// PROSES
// ============================================================
// Memasukkan baris yang dicentang Setuju dan belum "Masuk". Mengembalikan {masuk, gagal, sisa}.
function antreanProses() {
  var hasil = { masuk: 0, gagal: 0, sisa: 0 };
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(ANTREAN_TAB);
  if (!sheet || sheet.getLastRow() < 2) return hasil;

  // Kunci dokumen (bukan kunci script yang dipakai mkt_handlePost), supaya pemicu dan menu tidak memproses baris yang sama berbarengan.
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(5000)) return hasil;
  try {
    var values = sheet.getDataRange().getValues();
    var head = values[0].map(function (h) { return String(h).trim(); });
    var col = function (judul) { return head.indexOf(judul); };
    var wajib = ['Setuju', 'Status Antrean', 'Pesan Sistem', 'ID Strategi', 'Diproses Pada', 'Nama Strategi'];
    if (wajib.some(function (h) { return col(h) === -1; })) { antreanSiapkanTab_(); return hasil; }

    var antri = [];
    for (var r = 1; r < values.length; r++) {
      var row = values[r];
      if (!antreanCentang_(row[col('Setuju')])) continue;
      if (String(row[col('Status Antrean')] || '').trim() === 'Masuk') continue;
      if (!String(row[col('Nama Strategi')] || '').trim()) continue;
      antri.push(r);
    }
    if (!antri.length) return hasil;
    hasil.sisa = Math.max(0, antri.length - ANTREAN_MAKS_PER_JALAN);
    antri = antri.slice(0, ANTREAN_MAKS_PER_JALAN);

    mkt_ensureTabs_();
    CURRENT_WHO_ = { uid: ANTREAN_PELAKU.uid, peran: ANTREAN_PELAKU.peran };
    TIM_MEMO_ = null;
    var lanes = antreanDaftar_('lane', 'Lane'), channels = antreanDaftar_('channel', 'Channel');

    antri.forEach(function (r) {
      var row = values[r];
      var ambil = function (judul) { var i = col(judul); return i === -1 ? '' : row[i]; };
      var res;
      try {
        var cek = antreanCekLabel_(ambil('Lane'), lanes, 'Lane');
        var cekCh = antreanCekLabel_(ambil('Channel'), channels, 'Channel');
        var cekPic = antreanCekPic_(ambil('PIC'));
        if (cek.error || cekCh.error || cekPic.error) {
          res = { ok: false, error: [cek.error, cekCh.error, cekPic.error].filter(Boolean).join(' ') };
        } else {
          var data = {
            action: 'add_strategi',
            nama: String(ambil('Nama Strategi') || ''),
            pesan: String(ambil('Pesan Inti') || ''),
            lane: cek.labels,
            channel: cekCh.labels,
            mulai: antreanTanggal_(ambil('Mulai')),
            selesai: antreanTanggal_(ambil('Selesai')),
            pic: cekPic.ids.join(', '),
            status: String(ambil('Status') || '').trim() || 'Ide',
            kalender: String(ambil('Kalender') || '').trim().toLowerCase() !== 'tidak',
            via: 'antrean'
          };
          res = mkt_handlePost(data) || { ok: false, error: 'Aksi tidak dikenali.' };
          if (res.ok) {
            try { logAktivitas_(data, jsonResponse(res)); } catch (err) { /* log gagal: strategi tetap masuk */ }
          }
        }
      } catch (err) {
        res = { ok: false, error: String(err && err.message || err) };
      }
      var baris = r + 1;
      if (res.ok) {
        hasil.masuk++;
        sheet.getRange(baris, col('Status Antrean') + 1).setValue('Masuk');
        sheet.getRange(baris, col('Pesan Sistem') + 1).setValue('');
        sheet.getRange(baris, col('ID Strategi') + 1).setValue(res.id || '');
      } else {
        hasil.gagal++;
        sheet.getRange(baris, col('Status Antrean') + 1).setValue('Gagal');
        sheet.getRange(baris, col('Pesan Sistem') + 1).setValue(mkt_text_(res.error || 'Gagal.', 300));
        sheet.getRange(baris, col('Setuju') + 1).setValue(false);   // tidak dicoba terus; perbaiki lalu centang lagi
      }
      sheet.getRange(baris, col('Diproses Pada') + 1).setValue(new Date());
    });

    if (hasil.masuk) {
      try { cacheClear_(); } catch (err) { /* abaikan */ }
      // kabar Telegram + sinkron ke Tracker yang diantre oleh logAktivitas_ dikirim sekarang (di web ini dipicu "kirim_kabar")
      try { if (typeof zKabarKirimAntre_ === 'function') zKabarKirimAntre_(); } catch (err) { /* abaikan */ }
    }
    return hasil;
  } finally {
    CURRENT_WHO_ = null;
    lock.releaseLock();
  }
}

// ============================================================
// HELPER
// ============================================================
function antreanCentang_(v) {
  if (v === true) return true;
  var s = String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  return s === 'true' || s === 'ya' || s === 'y' || s === '1' || s === 'setuju';
}

// Daftar label yang tampil (tidak disembunyikan), dikunci huruf kecil -> nama aslinya.
function antreanDaftar_(tab, header) {
  var map = {};
  mkt_readList_(tab, header).forEach(function (n) { map[String(n).toLowerCase()] = n; });
  return map;
}

// "Vital Fresh, Daily Active" -> ['Vital Fresh', 'Daily Active'] kalau semuanya sudah ada; selain itu error.
function antreanCekLabel_(v, map, nama) {
  var bagian = String(v === undefined || v === null ? '' : v).split(',').map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  if (!bagian.length) return { error: 'Pilih minimal satu ' + nama.toLowerCase() + '.' };
  var labels = [], asing = [];
  bagian.forEach(function (b) {
    var k = b.toLowerCase();
    if (map[k]) { if (labels.indexOf(map[k]) === -1) labels.push(map[k]); } else asing.push(b);
  });
  if (asing.length) return { error: nama + ' belum ada di daftar: ' + asing.join(', ') + '. Tambah dulu dari web, atau pakai yang sudah ada.' };
  return { labels: labels };
}

// "Lenno, yanuar" -> ['lenno', 'yanuar'] kalau semuanya ada di tab Tim; selain itu error (form web melewatkan nama asing diam-diam).
function antreanCekPic_(v) {
  var bagian = String(v === undefined || v === null ? '' : v).split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  if (!bagian.length) return { error: 'PIC wajib diisi.' };
  var ids = [], asing = [];
  bagian.forEach(function (b) {
    var id = normalizePic_(b);
    if (!id) asing.push(b); else if (ids.indexOf(id) === -1) ids.push(id);
  });
  if (asing.length) return { error: 'PIC tidak ada di tab Tim: ' + asing.join(', ') + '. Pakai id atau nama persis seperti di tab Tim.' };
  return { ids: ids };
}

// Sel tanggal -> "yyyy-MM-dd" (sel bisa berisi Date atau teks).
function antreanTanggal_(v) {
  if (v instanceof Date && !isNaN(v.getTime())) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(v === undefined || v === null ? '' : v).trim();
}
