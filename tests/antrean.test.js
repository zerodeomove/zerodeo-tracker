// Tes antrean usulan strategi dari Claude (Antrean.gs).
// Jalankan: node tests/antrean.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { makeEnv, makeSheet } = require('./fake-google');
let n = 0; const ok = (m) => { n++; console.log('ok  ' + m); };
const SHARED = 'shared-secret-panjang-abcdef';
const e = makeEnv({ SHARED_SECRET: SHARED });
e.ctx.LockService.getDocumentLock = () => ({ tryLock: () => true, releaseLock() {} });
const pemicu = [];
e.ctx.ScriptApp = {
  getProjectTriggers: () => pemicu.slice(),
  deleteTrigger: (t) => { pemicu.splice(pemicu.indexOf(t), 1); },
  newTrigger: (f) => { const b = { timeBased() { return b; }, everyMinutes(m) { b.m = m; return b; }, forSpreadsheet() { return b; }, onOpen() { b.open = true; return b; },
    create() { pemicu.push({ getHandlerFunction: () => f, m: b.m, open: b.open }); } }; return b; },
};
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'Antrean.gs'), 'utf8'), e.ctx, { filename: 'Antrean.gs' });

e.sheets.Tim = makeSheet('Tim', [['id', 'nama', 'peran'], ['lenno', 'Lenno', 'admin'], ['yanuar', 'Yanuar', 'anggota']]);
e.sheets.strategi = makeSheet('strategi', [['ID', 'Nama Strategi', 'Lane', 'Pesan Inti', 'Channel', 'Mulai', 'Selesai', 'PIC', 'Status', 'Dicatat Pada', 'Kalender', 'Kegiatan'],
  ['S-lama', 'Strategi lama', 'Vital Fresh', 'x', 'TikTok', '2026-12-01', '', 'yanuar', 'Jalan', '', 'ya', '']]);
e.ctx.mkt_ensureTabs_();   // lane & channel terisi bawaan
e.sheets.channel.rows.push(['Channel Lama', true]);   // disembunyikan

// pasang
let pesan = e.ctx.antreanPasang();
assert(/terpasang/.test(pesan)); assert(e.sheets.usulan_claude);
assert.deepStrictEqual(Array.from(e.sheets.usulan_claude.rows[0]), Array.from(e.ctx.ANTREAN_HEADERS));
assert.strictEqual(pemicu.length, 2); assert.strictEqual(pemicu.find((t) => t.getHandlerFunction() === 'antreanProses').m, 5);
e.ctx.antreanPasang(); assert.strictEqual(pemicu.length, 2); ok('pasang: tab dibuat, pemicu 5 menit + menu, dijalankan ulang tidak dobel');

const H = Array.from(e.ctx.ANTREAN_HEADERS);
const baris = (o) => H.map((h) => (h in o ? o[h] : ''));
const U = e.sheets.usulan_claude;
const sel = (r, h) => U.rows[r - 1][H.indexOf(h)];
const isi = { 'Nama Strategi': 'Tes kemeja putih 8 jam', 'Pesan Inti': 'Spray tahan seharian', Lane: 'vital fresh, Daily Active', Channel: 'TikTok', Mulai: '2027-01-05', Selesai: '2027-01-31', PIC: 'Lenno, yanuar', Status: 'Ide' };
U.rows.push(baris(Object.assign({ Setuju: true }, isi)));                                     // 2: masuk
U.rows.push(baris(Object.assign({ Setuju: false }, isi, { 'Nama Strategi': 'Belum dicentang' })));  // 3: tunggu
U.rows.push(baris(Object.assign({ Setuju: true }, isi, { Lane: 'Vital Fres' })));               // 4: lane salah ketik
U.rows.push(baris(Object.assign({ Setuju: 'TRUE' }, isi, { Channel: 'Channel Lama' })));        // 5: channel tersembunyi
U.rows.push(baris(Object.assign({ Setuju: true }, isi, { PIC: 'orang-asing' })));               // 6: PIC tidak dikenal
U.rows.push(baris(Object.assign({ Setuju: true }, isi, { 'Pesan Inti': '' })));                  // 7: validasi web
U.rows.push(baris(Object.assign({ Setuju: true }, isi, { 'Nama Strategi': '=HYPERLINK("x")', Kalender: 'tidak' })));   // 8: formula dijinakkan

const jumlahLaneAwal = e.sheets.lane.rows.length;
let h = e.ctx.antreanProses();
assert.deepStrictEqual({ masuk: h.masuk, gagal: h.gagal }, { masuk: 2, gagal: 4 });
assert.strictEqual(sel(2, 'Status Antrean'), 'Masuk'); assert(/^S/.test(sel(2, 'ID Strategi')));
const S = e.sheets.strategi.rows.find((r) => r[0] === sel(2, 'ID Strategi'));
assert(S, 'strategi masuk'); assert.strictEqual(S[2], 'Vital Fresh, Daily Active'); assert.strictEqual(S[7], 'lenno, yanuar'); assert.strictEqual(S[8], 'Ide'); assert.strictEqual(S[10], 'ya');
ok('baris yang dicentang masuk ke tab strategi lewat add_strategi (label & PIC dinormalkan)');
assert.strictEqual(sel(3, 'Status Antrean'), ''); ok('baris belum dicentang tidak disentuh');
assert.strictEqual(sel(4, 'Status Antrean'), 'Gagal'); assert(/Lane belum ada di daftar: Vital Fres/.test(sel(4, 'Pesan Sistem'))); assert.strictEqual(sel(4, 'Setuju'), false);
assert.strictEqual(e.sheets.lane.rows.length, jumlahLaneAwal); ok('lane salah ketik ditolak, tidak membuat lane baru, centang dilepas');
assert(/Channel belum ada/.test(sel(5, 'Pesan Sistem'))); ok('channel yang disembunyikan tidak boleh dipakai');
assert(/PIC tidak ada di tab Tim: orang-asing/.test(sel(6, 'Pesan Sistem'))); ok('PIC tidak dikenal ditolak');
const cekPic = (v) => JSON.parse(JSON.stringify(e.ctx.antreanCekPic_(v)));
assert(/PIC tidak ada di tab Tim: Yanuarr\./.test(cekPic('Lenno, Yanuarr').error)); assert.deepStrictEqual(cekPic('Lenno, yanuar, lenno'), { ids: ['lenno', 'yanuar'] }); assert(/wajib/.test(cekPic(' ').error)); ok('dua PIC, satu salah tulis: ditolak dan disebut namanya');
assert(/Pesan inti wajib/.test(sel(7, 'Pesan Sistem'))); ok('pesan inti kosong ditolak oleh validasi web');
const S8 = e.sheets.strategi.rows.find((r) => r[0] === sel(8, 'ID Strategi'));
assert(S8 && /^ =/.test(S8[1]) && S8[10] === 'tidak'); ok('teks berawalan = disimpan sebagai teks; isian Kalender "tidak" diikuti');
const log = e.sheets.log_aktivitas.rows.filter((r) => r[3] === 'add_strategi');
assert.strictEqual(log.length, 2); assert.strictEqual(log[0][1], 'antrean-claude'); ok('log aktivitas mencatat pelaku antrean-claude');
assert.strictEqual(e.ctx.CURRENT_WHO_, null); ok('identitas dikosongkan lagi setelah selesai');

const jumlahStrategi = e.sheets.strategi.rows.length;
h = e.ctx.antreanProses(); assert.deepStrictEqual({ masuk: h.masuk, gagal: h.gagal }, { masuk: 0, gagal: 0 });
assert.strictEqual(e.sheets.strategi.rows.length, jumlahStrategi); ok('dijalankan lagi: yang sudah Masuk tidak dobel, yang gagal tidak dicoba terus');

U.rows[3][H.indexOf('Lane')] = 'Vital Fresh'; U.rows[3][H.indexOf('Setuju')] = true;
h = e.ctx.antreanProses(); assert.strictEqual(h.masuk, 1); assert.strictEqual(sel(4, 'Status Antrean'), 'Masuk'); assert.strictEqual(sel(4, 'Pesan Sistem'), '');
ok('baris gagal diperbaiki lalu dicentang lagi: masuk');

const tgl = vm.runInContext('new Date(2027, 0, 9)', e.ctx);
assert.strictEqual(e.ctx.antreanTanggal_(tgl), '2027-01-09'); ok('sel tanggal (Date) dibaca jadi yyyy-MM-dd');

// banyak baris: maksimal 20 per jalan
for (let i = 0; i < 25; i++) U.rows.push(baris(Object.assign({ Setuju: true }, isi, { 'Nama Strategi': 'Massal ' + i })));
h = e.ctx.antreanProses(); assert.strictEqual(h.masuk, 20); assert.strictEqual(h.sisa, 5);
h = e.ctx.antreanProses(); assert.strictEqual(h.masuk, 5); assert.strictEqual(h.sisa, 0); ok('maksimal 20 baris per jalan, sisanya putaran berikutnya');

e.ctx.antreanLepas(); assert.strictEqual(pemicu.length, 0); ok('antreanLepas menghapus pemicu');
console.log('\n' + n + ' tes lolos');
