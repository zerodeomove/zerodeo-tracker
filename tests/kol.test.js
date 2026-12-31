// Tes Kol.gs: KOL berstatus Deal dibaca langsung dari Sheet lain, tanpa kolom rahasia. Semua data di sini palsu.
// Jalankan: node tests/kol.test.js
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const { makeEnv, makeSheet, hubToken } = require('./fake-google');
let n = 0; const ok = (m) => { n++; console.log('ok  ' + m); };
const SECRET = 'rahasia-zerodeo-yang-panjang-0123456789', SHARED = 'shared-secret-panjang-abcdef';
const e = makeEnv({ SHARED_SECRET: SHARED, SECRET_ZERODEO: SECRET });
const J1 = ['Nama Kreator', 'Instagram', '', '', '', '', 'TikTok', '', '', '', '', 'Respon', 'Kontak Person', 'Alamat', 'Kirim Product', 'Deal', '', 'Permbayaran', '', '', '', 'Hasil Upload', '', 'Report H+7 - TikTok', '', '', '', '', 'Report H+14', '', '', '', ''];
const J2 = ['', 'Username', 'Followers', 'Jenis Konten', 'Rate Card', 'CPV', 'Username', 'Followers', 'Jenis Konten', 'Rate Card', 'CPV', '', '', '', '', 'SOW', 'Harga', 'Metode', 'No Rek', 'Status Payment', 'Nominal Payment', 'Tanggal', 'Link', 'Views', 'Komen', 'Like', 'Simpan', 'Share', 'Views', 'Komen', 'Like', 'Simpan', 'Share'];
const kosong = () => J1.map(() => '');
const baris = (o) => { const r = kosong(); Object.keys(o).forEach((k) => { r[k] = o[k]; }); return r; };
// kolom terlarang: E F J K M N Q R S T U
const RAHASIA = { 4: 'R-RATE', 5: 'R-CPV', 9: 'R-RATE', 10: 'R-CPV', 12: 'R-KONTAK', 13: 'R-ALAMAT', 16: 'R-HARGA', 17: 'R-METODE', 18: 'R-REK', 19: 'R-STATUS', 20: 'R-NOMINAL' };
const sumber = makeSheet('KOL', [J1, J2,
  baris({ ...RAHASIA, 0: ' Kreator A', 1: '@contoh.a \n\n', 2: '21,800', 3: 'VT MIRROR REELS', 6: 'https://www.tiktok.com/@contoh_a?x=1', 7: 49100, 11: 'Deal', 14: '- - 1 Zerodeo Crystal Glow\n- 1 Daily Active', 15: '- 1 Reels\r\n-1 Story',
    21: new Date('2026-12-23T17:00:00Z'), 22: '- IG: https://www.instagram.com/reel/AAA/?x=1 \n- https://vt.tiktok.com/BBB/ , https://vt.tiktok.com/BBB/\n(Kurang 1 VT) javascript:alert(1)', 23: '10,200', 24: 0, 26: '1.5k' }),
  baris({ ...RAHASIA, 0: 'Kreator B', 11: ' deal ', 15: 'Dusun Contoh, Rt01/Rw 16, kode pos 00000' }),
  baris({ ...RAHASIA, 0: 'Kreator Hold', 11: 'HOLD', 15: '1 Reels', 22: 'https://www.instagram.com/reel/HOLD/' }),
  baris({ ...RAHASIA, 0: 'Kreator Hubungi', 11: 'Menghubungi' }),
  baris({ ...RAHASIA, 0: 'Kreator C', 11: 'Deal', 14: 'kirim ke 0812-3456-7890', 15: '- 6x tiktok + instagram + threads\n- Owning 2 bulan', 21: '12/25/2026', 22: 'menyusul' }),
  baris({ 11: 'Deal' }), kosong()]);
const terbaca = [];
const asli = sumber.getRange;
sumber.getRange = (r, c, nr, nc) => { const g = asli(r, c, nr, nc); if (r + (nr || 1) - 1 > 2) for (let i = 0; i < (nc || 1); i++) terbaca.push(c + i);
  g.setValue = g.setValues = () => { throw new Error('sumber tidak boleh ditulis'); }; return g; };
sumber.appendRow = sumber.deleteRow = sumber.clear = () => { throw new Error('sumber tidak boleh ditulis'); };
let dibuka = 0;
e.ctx.SpreadsheetApp.openById = (id) => { dibuka++; if (id !== 'sheet-palsu') throw new Error('no access'); return { getSheetByName: (x) => (x === 'KOL' ? sumber : null), getSpreadsheetTimeZone: () => 'Asia/Bangkok' }; };
e.sheets.Tim = makeSheet('Tim', [['id', 'nama', 'peran'], ['yanuar', 'Yanuar', 'anggota'], ['vendor', 'Vendor', 'marketing']]);
const post = (b, uid, peran) => JSON.parse(e.ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ secret: SHARED, hub: { uid: uid || 'yanuar', peran: peran || 'anggota' } }, b)) } }).text);
const bot = (q, peran) => JSON.parse(e.ctx.doPost({ postData: { contents: JSON.stringify({ token: hubToken(SECRET, { uid: 'hub-service', peran: 'service' }), action: 'bot_baca', for_uid: 'yanuar', for_peran: peran || 'anggota', q: Object.assign({ jenis: 'kol' }, q) }) } }).text);

let r = post({ action: 'tugas_tracker', baca: 'kol' }); assert(!r.ok && r.kol_error && /File Kol belum dipasang/.test(r.error)); assert(/File Kol belum/.test(bot({}).error)); ok('Kol.gs belum dipasang: pesannya jelas');
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'Kol.gs'), 'utf8'), e.ctx, { filename: 'Kol.gs' });
r = post({ action: 'tugas_tracker', baca: 'kol' }); assert(/KOL_SHEET_ID belum diisi/.test(r.error)); ok('Script Property kosong: pesannya jelas');
e.props.KOL_SHEET_ID = 'salah'; assert(/tidak bisa dibuka/.test(post({ action: 'tugas_tracker', baca: 'kol' }).error)); ok('tidak punya akses: pesannya jelas');
e.props.KOL_SHEET_ID = 'sheet-palsu';
const tabAwal = Object.keys(e.sheets).sort().join(), logAwal = JSON.stringify(e.sheets.log_aktivitas || null);
r = post({ action: 'tugas_tracker', baca: 'kol' }); assert.strictEqual(r.ok, true, r.error);
assert.deepStrictEqual(r.kol.map((k) => k.nama), ['Kreator A', 'Kreator B', 'Kreator C']); assert.deepStrictEqual(r.kurang, []); ok('hanya Respon = Deal (HOLD / Menghubungi / baris kosong tidak ikut)');
const A = r.kol[0];
assert.strictEqual(A.ig, 'contoh.a'); assert.strictEqual(A.tt, 'contoh_a'); assert.strictEqual(A.ig_followers, 21800); assert.strictEqual(A.tt_followers, 49100);
assert.strictEqual(A.sow, '1 Reels\n1 Story'); assert.strictEqual(A.produk, '1 Zerodeo Crystal Glow\n1 Daily Active'); assert.strictEqual(A.tanggal, '2026-12-24'); assert.strictEqual(A.ig_jenis, 'VT MIRROR REELS'); ok('akun, followers, SOW, produk, tanggal dirapikan');
assert.deepStrictEqual(A.link, [{ situs: 'Instagram', url: 'https://www.instagram.com/reel/AAA/?x=1' }, { situs: 'TikTok', url: 'https://vt.tiktok.com/BBB/' }]); ok('link diambil dari teks bebas, tanpa dobel, hanya http(s)');
assert.deepStrictEqual(A.h7, { views: 10200, komen: 0, like: null, simpan: 1500, share: null }); assert.strictEqual(A.h14, null); ok('angka hasil: 0 dibedakan dari kosong');
const B = r.kol[1], C = r.kol[2];
assert(B.sow === '' && B.nyasar); assert(C.produk === '' && C.nyasar && /Owning 2 bulan/.test(C.sow)); ok('alamat / nomor HP nyasar di SOW atau produk dikosongkan');
assert.strictEqual(C.tanggal, '2026-12-25'); assert.deepStrictEqual(C.link, []); ok('tanggal teks bulan/hari/tahun; teks tanpa link = belum upload');
['1 Reels Miror VT', '1x IG Reels + mirror TikTok\nOwning 2 bulan terhitung dari tanggal posting', '1 VT + BC + Kerkun', '3 VT jalan-jalan'].forEach((t) => assert(!e.ctx.kolNyasar_(t), t));
['Jl. Contoh 5', 'jl contoh no 5', 'Rp 500.000', '1234567890', 'Kec. Contoh', 'RT 03 RW 02'].forEach((t) => assert(e.ctx.kolNyasar_(t), t)); ok('SOW wajar tidak ikut tersaring; alamat, rekening, harga tersaring');
assert(!/R-[A-Z]/.test(JSON.stringify(r)));
[5, 6, 10, 11, 13, 14, 17, 18, 19, 20, 21].forEach((c) => assert(terbaca.indexOf(c) === -1, 'kolom ' + c)); ok('kolom kontak, alamat, harga, pembayaran tidak pernah dibaca isinya');
assert.strictEqual(Object.keys(e.sheets).sort().join(), tabAwal); assert.strictEqual(JSON.stringify(e.sheets.log_aktivitas || null), logAwal); ok('tidak menulis apa pun (tanpa salinan, tanpa baris log)');
assert.strictEqual(post({ action: 'tugas_tracker', baca: 'kol' }, 'vendor', 'marketing').kol.length, 3); ok('peran marketing boleh melihat');
assert.strictEqual(JSON.parse(e.ctx.doPost({ postData: { contents: JSON.stringify({ secret: 'salah', action: 'tugas_tracker', baca: 'kol' }) } }).text).ok, false); ok('tanpa secret ditolak');
let b = bot({}); assert.strictEqual(b.ok, true, b.error); assert.deepStrictEqual([b.hasil.total_deal, b.hasil.sudah_upload, b.hasil.belum_upload], [3, 1, 2]); assert(!/R-[A-Z]/.test(JSON.stringify(b)));
assert.deepStrictEqual(bot({ status: 'belum upload' }).hasil.data.map((k) => k.nama), ['Kreator B', 'Kreator C']); assert.strictEqual(bot({ teks: '@contoh.a' }, 'marketing').hasil.total, 1); ok('bot: jumlah, saring status, cari akun, peran marketing');
// urutan kolom berubah: tetap ketemu lewat judul
const tukar = (row) => ['X-BARU'].concat(row);
sumber.rows = sumber.rows.map(tukar); terbaca.length = 0; r = post({ action: 'tugas_tracker', baca: 'kol' }); assert.strictEqual(r.kol[0].nama, 'Kreator A'); assert(!/R-[A-Z]/.test(JSON.stringify(r))); ok('kolom bergeser: tetap benar, rahasia tetap tidak ikut');
sumber.rows[0][29] = 'Lain'; r = post({ action: 'tugas_tracker', baca: 'kol' }); assert(r.ok && r.kurang.indexOf('h14 views') !== -1); ok('judul opsional hilang: tetap jalan dan diberi tahu');
sumber.rows[0][12] = 'Status'; r = post({ action: 'tugas_tracker', baca: 'kol' }); assert(!r.ok && /Judul kolom.*respon/.test(r.error)); ok('judul Respon hilang: berhenti, tidak menebak');
assert(dibuka > 0); assert(!/[\w-]{40,}/.test(fs.readFileSync(path.join(__dirname, '..', 'Kol.gs'), 'utf8').replace(/[=\-*]{5,}/g, ''))); ok('ID Sheet tidak tertulis di Kol.gs');
// Apps Script lama (Marketing.gs tanpa jalur KOL): membuka tab KOL tidak boleh menambah kegiatan
const lama = makeEnv({ SHARED_SECRET: SHARED });
const src = fs.readFileSync(path.join(__dirname, '..', 'Marketing.gs'), 'utf8'), tanpa = src.split('\n').filter((l) => !/data\.baca === 'kol'/.test(l)).join('\n');
assert.notStrictEqual(src, tanpa); vm.runInContext(tanpa, lama.ctx);
lama.sheets.Tim = makeSheet('Tim', [['id', 'nama', 'peran'], ['yanuar', 'Yanuar', 'anggota']]); lama.sheets.kegiatan = makeSheet('kegiatan', [[], [], [], ['No', 'Item Kegiatan']]);
const permintaan = /zApi\.post\((\{[^}]*\})\)/.exec(fs.readFileSync(path.join(__dirname, '..', 'kol.js'), 'utf8'))[1];
const j = JSON.parse(lama.ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ secret: SHARED, hub: { uid: 'yanuar', peran: 'anggota' } }, vm.runInNewContext('(' + permintaan + ')'))) } }).text);
assert(!('kol' in j)); assert.strictEqual(lama.sheets.kegiatan.rows.length, 4); ok('Apps Script lama: membuka tab KOL tidak menambah kegiatan');
console.log('\n' + n + ' tes lolos');
