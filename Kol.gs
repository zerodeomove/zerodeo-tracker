/**
 * Kol.gs — daftar KOL yang sudah Deal, untuk Marketing > Seeding > KOL (FILE TERPISAH, HANYA MEMBACA)
 * ---------------------------------------------------------------------
 * Di project Apps Script Zerodeo: tombol "+" di sebelah Files -> Script -> beri nama "Kol" -> paste seluruh isi file ini.
 *
 * Isi Script Property KOL_SHEET_ID = ID Sheet "List Affiliate" (bagian antara /d/ dan /edit di alamatnya).
 * ID itu sengaja TIDAK ditulis di kode: repo ini public, sedangkan Sheet itu memuat alamat dan rekening kreator.
 * Lalu jalankan sekali fungsi `kolCek` dari editor (izinkan akses kalau diminta).
 *
 * Aturannya:
 *   - Sheet sumber dibaca langsung setiap tab KOL dibuka. Tidak ada pemicu, tidak ada salinan, tidak pernah ditulis.
 *   - Hanya baris dengan Respon = "Deal".
 *   - Kolom dicari dari judulnya (2 baris). Kolom di luar KOL_KOLOM (kontak, alamat, rate card, CPV, harga, metode,
 *     rekening, status / nominal bayar) tidak dibaca sama sekali, hanya judulnya.
 *   - Teks bebas yang tampak memuat alamat, nomor HP / rekening, atau harga dikosongkan (kolNyasar_).
 */

var KOL_SHEET_ID_KEY = 'KOL_SHEET_ID';
var KOL_TAB = 'KOL';
var KOL_JUDUL = 2;   // jumlah baris judul
// [kunci, judul atas, judul bawah ('' = judulnya cuma di atas), wajib]
var KOL_KOLOM = [
  ['nama', /^nama/, '', true],
  ['ig', /^instagram/, 'username', false], ['ig_followers', /^instagram/, 'followers', false], ['ig_jenis', /^instagram/, 'jenis konten', false],
  ['tt', /^tiktok/, 'username', false], ['tt_followers', /^tiktok/, 'followers', false], ['tt_jenis', /^tiktok/, 'jenis konten', false],
  ['respon', /^respon/, '', true],
  ['produk', /^kirim produ/, '', false],
  ['sow', /^deal/, 'sow', true],
  ['tanggal', /^hasil upload/, 'tanggal', false], ['link', /^hasil upload/, 'link', true]
].concat(kolHasil_('h7', /^report h\+7\b/), kolHasil_('h14', /^report h\+14\b/));

function kolHasil_(awal, atas) {
  return ['views', 'komen', 'like', 'simpan', 'share'].map(function (j) { return [awal + '_' + j, atas, j, false]; });
}

// Jalankan dari editor setelah mengisi KOL_SHEET_ID: memastikan Sheet-nya terbaca (sekaligus memunculkan izin Google).
function kolCek() {
  var h = kol_baca_();
  var pesan = h.ok ? 'Beres: ' + h.kol.length + ' KOL berstatus Deal terbaca.' + (h.kurang.length ? ' Kolom yang tidak ketemu: ' + h.kurang.join(', ') + '.' : '') : 'Belum bisa: ' + h.error;
  try { Logger.log(pesan); } catch (e) { /* abaikan */ }
  return pesan;
}

// {ok, kol: [...], kurang: [judul yang tidak ketemu], dibaca} atau {ok: false, error, kol_error: true}
function kol_baca_() {
  var gagal = function (m) { return { ok: false, kol_error: true, error: m }; };
  var id = String(PropertiesService.getScriptProperties().getProperty(KOL_SHEET_ID_KEY) || '').trim();
  if (!id) return gagal('Script Property KOL_SHEET_ID belum diisi di Apps Script Zerodeo.');
  var ss;
  try { ss = SpreadsheetApp.openById(id); } catch (e) { return gagal('Sheet List Affiliate tidak bisa dibuka. Pastikan akun pemilik Apps Script punya akses dan izinnya sudah diberikan (jalankan kolCek).'); }
  var sheet = ss.getSheetByName(KOL_TAB);
  if (!sheet) return gagal('Tab "' + KOL_TAB + '" tidak ada di Sheet List Affiliate.');

  var letak = kolLetak_(sheet.getRange(1, 1, KOL_JUDUL, Math.max(sheet.getLastColumn(), 1)).getValues());
  if (letak.wajib.length) return gagal('Judul kolom di Sheet List Affiliate berubah. Tidak ketemu: ' + letak.wajib.join(', ') + '.');
  var out = { ok: true, kol: [], kurang: letak.kurang, dibaca: new Date().toISOString() };
  var n = sheet.getLastRow() - KOL_JUDUL;
  if (n < 1) return out;

  // baca per kelompok kolom yang bersebelahan; kolom terlarang di antaranya tidak ikut terambil
  var kolom = Object.keys(letak.kolom).map(function (k) { return letak.kolom[k]; }).sort(function (a, b) { return a - b; });
  var isi = {};
  for (var i = 0; i < kolom.length;) {
    var j = i;
    while (j + 1 < kolom.length && kolom[j + 1] === kolom[j] + 1) j++;
    var blok = sheet.getRange(KOL_JUDUL + 1, kolom[i], n, j - i + 1).getValues();
    for (var c = i; c <= j; c++) isi[kolom[c]] = blok.map(function (r) { return r[c - i]; });
    i = j + 1;
  }
  var tz = ss.getSpreadsheetTimeZone();
  for (var b = 0; b < n; b++) {
    var ambil = function (k) { return letak.kolom[k] ? isi[letak.kolom[k]][b] : ''; };
    if (String(ambil('respon')).trim().toLowerCase() !== 'deal') continue;
    var o = {
      nama: kolTeks_(ambil('nama'), 80), ig: kolAkun_(ambil('ig')), ig_followers: kolAngka_(ambil('ig_followers')), ig_jenis: kolBebas_(ambil('ig_jenis')).teks,
      tt: kolAkun_(ambil('tt')), tt_followers: kolAngka_(ambil('tt_followers')), tt_jenis: kolBebas_(ambil('tt_jenis')).teks,
      tanggal: kolTanggal_(ambil('tanggal'), tz), link: kolLink_(ambil('link')), h7: kolBlok_(ambil, 'h7'), h14: kolBlok_(ambil, 'h14')
    };
    if (!o.nama && !o.ig && !o.tt) continue;
    var sow = kolBebas_(ambil('sow')), produk = kolBebas_(ambil('produk'));
    o.sow = sow.teks; o.produk = produk.teks;
    if (sow.nyasar || produk.nyasar) o.nyasar = true;   // isinya bukan SOW / produk: web memberi tahu supaya dirapikan di Sheet
    out.kol.push(o);
  }
  return out;
}

// Judul 2 baris -> {kolom: {kunci: nomor kolom}, kurang: [judul], wajib: [judul wajib yang tidak ada]}.
// Judul atas berlaku untuk kolom kosong di kanannya ("Instagram" menaungi Username, Followers, ...).
function kolLetak_(judul) {
  var rapi = function (v) { return String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim().toLowerCase(); };
  var out = { kolom: {}, kurang: [], wajib: [] }, atas = '';
  var daftar = judul[0].map(function (v, i) {
    var a = rapi(v); if (a) atas = a;
    return { sendiri: a, atas: atas, bawah: rapi(judul[1][i]) };
  });
  KOL_KOLOM.forEach(function (k) {
    for (var i = 0; i < daftar.length; i++) {
      var d = daftar[i];
      if (k[2] ? (k[1].test(d.atas) && d.bawah === k[2]) : (k[1].test(d.sendiri) && !d.bawah)) { out.kolom[k[0]] = i + 1; return; }
    }
    var nama = k[0].replace(/_/g, ' ');
    out.kurang.push(nama); if (k[3]) out.wajib.push(nama);
  });
  return out;
}

function kolTeks_(v, maks) {
  if (v === undefined || v === null || v instanceof Date) return '';
  return String(v).replace(/\r/g, '').split('\n').map(function (s) { return s.replace(/[ \t]+/g, ' ').replace(/^\s*(?:-\s*)+/, '').trim(); }).filter(Boolean).join('\n').slice(0, maks || 400);
}
// Teks bebas (SOW, produk, jenis konten): dikosongkan kalau tampak memuat alamat, nomor HP / rekening, atau harga.
function kolBebas_(v) {
  var t = kolTeks_(v, 5000);
  return kolNyasar_(t) ? { teks: '', nyasar: true } : { teks: t.slice(0, 400), nyasar: false };
}
function kolNyasar_(t) {
  return /\br[tw]\s*[.:\/]?\s*\d/i.test(t) || /\bkode\s*pos\b/i.test(t) || /\b(?:kabupaten|kecamatan|kelurahan|dusun|perumahan|komplek|jalan raya)\b/i.test(t) ||
    /\b(?:jl|jln|kab|kec|kel|gg)\b\s*\./i.test(t) || /\bjln?\s+[a-z]/i.test(t) || /\d(?:[ .\-]?\d){8,}/.test(t) || /\brp\.?\s*\d/i.test(t);
}
function kolAkun_(v) {
  var t = kolTeks_(v, 200).split('\n')[0] || '';
  var m = /(?:instagram|tiktok)\.com\/@?([^\/?#\s]+)/i.exec(t);
  return (m ? m[1] : t).replace(/^@+/, '').trim().slice(0, 60);
}
// 21,800 / 21.800 / 21800 / "12,5rb" / "1.2k" -> angka; kosong / bukan angka -> null (beda dengan 0)
function kolAngka_(v) {
  if (typeof v === 'number') return isFinite(v) ? Math.round(v) : null;
  var m = /^([\d.,]+)\s*(k|rb|ribu|jt|juta|m)?$/i.exec(String(v === undefined || v === null ? '' : v).trim());
  if (!m || !/\d/.test(m[1])) return null;
  var satuan = { k: 1e3, rb: 1e3, ribu: 1e3, jt: 1e6, juta: 1e6, m: 1e6 }[String(m[2] || '').toLowerCase()];
  var x = satuan ? parseFloat(m[1].replace(',', '.')) * satuan : Number(m[1].replace(/[.,]/g, ''));
  return isFinite(x) ? Math.round(x) : null;
}
function kolBlok_(ambil, awal) {
  var o = {}, ada = false;
  ['views', 'komen', 'like', 'simpan', 'share'].forEach(function (k) { o[k] = kolAngka_(ambil(awal + '_' + k)); if (o[k] !== null) ada = true; });
  return ada ? o : null;
}
// Sel tanggal, atau teks bulan/hari/tahun (format Sheet sumber) -> yyyy-MM-dd
function kolTanggal_(v, tz) {
  if (Object.prototype.toString.call(v) === '[object Date]') return isNaN(v.getTime()) ? '' : Utilities.formatDate(v, tz || Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var t = String(v === undefined || v === null ? '' : v).trim(), m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return Number(m[1]) <= 12 && Number(m[2]) <= 31 ? m[3] + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2) : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : '';
}
// Semua link http(s) di dalam sel (tulisan lain diabaikan) -> [{situs, url}], tanpa dobel
function kolLink_(v) {
  var out = [], ada = {};
  (String(v === undefined || v === null ? '' : v).match(/https?:\/\/[^\s<>"']+/gi) || []).forEach(function (u) {
    u = u.replace(/[),.;]+$/, '');
    if (ada[u] || out.length >= 20) return;
    ada[u] = 1;
    var h = (/^https?:\/\/([^\/?#:]+)/i.exec(u) || [])[1] || '';
    h = h.toLowerCase();
    var situs = /(^|\.)instagram\.com$/.test(h) ? 'Instagram' : /(^|\.)tiktok\.com$/.test(h) ? 'TikTok' : /(^|\.)threads\.(com|net)$/.test(h) ? 'Threads' :
      /(^|\.)(facebook\.com|fb\.watch)$/.test(h) ? 'Facebook' : /(^|\.)(shopee\.co\.id|shp\.ee)$/.test(h) ? 'Shopee' : /(^|\.)(youtube\.com|youtu\.be)$/.test(h) ? 'YouTube' : h.replace(/^www\./, '');
    out.push({ situs: situs, url: u });
  });
  return out;
}

// Untuk bot Telegram (botBaca_ jenis "kol"): isi yang sama dengan web. status: "sudah upload" / "belum upload".
function kol_bot_(q, maks) {
  var h = kol_baca_();
  if (!h.ok) throw new Error(h.error);
  var teks = String(q.teks || '').trim().toLowerCase().replace(/^@/, ''), st = String(q.status || '').toLowerCase();
  var list = h.kol.filter(function (k) {
    if (/sudah/.test(st) && !k.link.length) return false;
    if (/belum/.test(st) && k.link.length) return false;
    return !teks || (k.nama + ' ' + k.ig + ' ' + k.tt).toLowerCase().indexOf(teks) !== -1;
  });
  var sudah = h.kol.filter(function (k) { return k.link.length; }).length;
  return { total_deal: h.kol.length, sudah_upload: sudah, belum_upload: h.kol.length - sudah, total: list.length, data: list.slice(0, maks), dipotong: list.length > maks };
}
