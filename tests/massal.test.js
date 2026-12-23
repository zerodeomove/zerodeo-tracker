// Tes unggah banyak kegiatan (tambah_banyak) dan aksi massal (aksi_massal) + kabar ringkas + bot massal_kegiatan.
// Jalankan: node tests/massal.test.js
const assert = require('assert');
const { makeEnv, makeSheet, hubToken } = require('./fake-google');
let n = 0; const ok = (m) => { n++; console.log('ok  ' + m); };
const SECRET = 'rahasia-zerodeo-yang-panjang-0123456789', SHARED = 'shared-secret-panjang-abcdef';
const e = makeEnv({ SHARED_SECRET: SHARED, SECRET_ZERODEO: SECRET, HUB_URL: 'https://script.google.com/macros/s/HUB/exec' });
e.sheets.kegiatan = makeSheet('kegiatan', [[], [], [], ['No', 'Tanggal Dicatat', 'Deadline Kegiatan', 'Project/Brand', 'Item Kegiatan', 'Kategori', 'Tipe', 'Jalur', 'PIC', 'Estimasi (Rp)', 'Status', 'PIC Transaksi', 'Nominal Transfer (Rp)', 'Tgl Transfer', 'Actual (Rp)', 'Selisih (Rp)', 'Nota/Bukti', 'Catatan', 'Dana', 'ID']]);
e.sheets.Tim = makeSheet('Tim', [['id', 'nama', 'peran', 'disinkron'], ['lenno', 'Lenno', 'admin', 'x'], ['yanuar', 'Yanuar', 'anggota', 'x'], ['lemon', 'Lemon', 'approver', 'x'], ['ricko', 'Ricko', 'approver', 'x'], ['vendor', 'Vendor', 'marketing', 'x']]);
e.props.TIM_SYNC_AT = String(Date.now());
e.ctx.SpreadsheetApp.newDataValidation = () => { const v = { requireValueInList: () => v, setAllowInvalid: () => v, build: () => ({}) }; return v; };
Object.values(e.sheets).forEach((sh) => { sh.getMaxRows = sh.getMaxRows || (() => 1000); });
const rangeAsli = e.sheets.kegiatan.getRange; e.sheets.kegiatan.getRange = function () { const r = rangeAsli.apply(this, arguments); ['setDataValidation', 'setNumberFormat', 'setNumberFormats'].forEach((f) => { if (!r[f]) r[f] = () => r; }); return r; };
const kabar = [];
e.ctx.UrlFetchApp = { fetch: (url, o) => { const b = JSON.parse(o.payload); if (b.action === 'kabarApp') kabar.push(b); return { getContentText: () => JSON.stringify({ ok: true, terkirim: 1 }) }; } };
const postMentah = (body, uid, peran) => JSON.parse(e.ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ secret: SHARED, hub: { uid, peran } }, body)) } }).text);
const post = (body, uid, peran) => { const r = postMentah(body, uid, peran); postMentah({ action: 'kirim_kabar' }, uid, peran); return r; };
const svc = (body) => JSON.parse(e.ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ token: hubToken(SECRET, { uid: 'hub-service', peran: 'service' }) }, body)) } }).text);
const statusRow = (row) => e.sheets.kegiatan.rows[row - 1][10];

// ----- unggah banyak
const items = [
  { item: 'Banner A', kategori: 'Promosi', tipe: 'Opex', jalur: 'Pengajuan', pic: 'yanuar', estimasi: 100000 },
  { item: 'Rak B', kategori: 'Peralatan/Kulak', tipe: 'Capex', jalur: 'Fixed', pic: 'yanuar', estimasi: 250000, deadline: '2026-12-20' },
  { item: 'Bensin lama', kategori: 'Ongkos Kirim/Logistik', tipe: 'Opex', jalur: '', pic: 'yanuar', estimasi: '', actual: 50000, tanggal_bayar: '2026-12-01' },
  { item: '', tipe: 'Opex', jalur: 'Pengajuan', pic: 'yanuar', estimasi: 1 },
  { item: 'PIC ngawur', tipe: 'Opex', jalur: 'Pengajuan', pic: 'siapa', estimasi: 1000 },
];
let r = post({ action: 'tambah_banyak', items, status: 'Diajukan' }, 'yanuar', 'anggota');
assert.strictEqual(r.ok, true, r.error); assert.strictEqual(r.berhasil, 3); assert.strictEqual(r.gagal, 2);
assert.strictEqual(r.hasil[3].ok, false); assert(/Item kosong/.test(r.hasil[3].error)); assert(/PIC/.test(r.hasil[4].error)); ok('tambah_banyak: 3 tersimpan, baris salah dilaporkan per baris (tidak membatalkan yang lain)');
const rows = r.rows_baru; assert.strictEqual(rows.length, 3);
assert.strictEqual(statusRow(rows[0]), 'Diajukan'); assert.strictEqual(statusRow(rows[2]), 'Selesai'); assert.strictEqual(e.sheets.kegiatan.rows[rows[2] - 1][14], 50000); ok('tambah_banyak: Actual terisi = pengeluaran yang sudah terjadi (langsung Selesai)');
const ka = kabar.filter((k) => k.kabar === 'massal');
assert.strictEqual(ka.length, 1); assert.strictEqual(ka[0].data.jumlah, 2); assert.strictEqual(ka[0].data.total, 350000); assert.deepStrictEqual(ka[0].ke.sort(), ['lemon', 'ricko']);
assert(!kabar.some((k) => k.kabar === 'perlu_acc')); ok('tambah_banyak: satu kabar ringkas ke approver (2 pengajuan, total), bukan satu per kegiatan');
assert.strictEqual(post({ action: 'tambah_banyak', items: Array(101).fill(items[0]), status: 'Diajukan' }, 'yanuar', 'anggota').ok, false); ok('maksimal 100 baris sekali unggah');
assert.strictEqual(post({ action: 'tambah_banyak', items, status: 'Approved' }, 'yanuar', 'anggota').ok, false); ok('status unggahan tidak bisa langsung Approved');
assert.strictEqual(post({ action: 'tambah_banyak', items }, 'vendor', 'marketing').ok, false); ok('peran marketing tidak bisa mengunggah kegiatan');

// ----- aksi massal
kabar.length = 0;
r = post({ action: 'aksi_massal', jenis: 'approve', rows: [rows[0], rows[1]] }, 'yanuar', 'anggota');
assert.strictEqual(r.ok, false); assert.strictEqual(statusRow(rows[0]), 'Diajukan'); ok('anggota tidak bisa approve massal');
const rowLemon = post({ action: 'tambah_banyak', items: [{ item: 'Sound', tipe: 'Opex', jalur: 'Pengajuan', pic: 'lemon', estimasi: 500000 }], status: 'Diajukan' }, 'lemon', 'approver').rows_baru[0];
kabar.length = 0;
r = post({ action: 'aksi_massal', jenis: 'approve', rows: [rows[0], rows[1], rowLemon, rows[2]] }, 'lemon', 'approver');
assert.strictEqual(r.ok, true, r.error); assert.strictEqual(r.berhasil, 2); assert.strictEqual(r.gagal, 2);
assert.strictEqual(statusRow(rows[0]), 'Approved'); assert.strictEqual(statusRow(rowLemon), 'Diajukan'); assert(/sendiri/.test(r.hasil[2].error)); ok('approve massal: milik sendiri & yang bukan Diajukan dilewati, sisanya di-approve');
const kd = kabar.filter((k) => k.kabar === 'massal'); assert.strictEqual(kd.length, 1); assert.deepStrictEqual(kd[0].ke, ['yanuar']); assert.strictEqual(kd[0].data.aksi, 'Approved'); assert.strictEqual(kd[0].data.jumlah, 2); ok('approve massal: PIC dapat satu kabar ringkas');
// draft -> ajukan massal, lalu batalkan massal
const draft = post({ action: 'tambah_banyak', items: [Object.assign({ ke: 9 }, items[0]), Object.assign({ ke: 9 }, items[1])], status: 'Draft' }, 'yanuar', 'anggota').rows_baru;
assert.strictEqual(statusRow(draft[0]), 'Draft');
r = post({ action: 'aksi_massal', jenis: 'ajukan', rows: draft }, 'ricko', 'approver'); assert.strictEqual(r.ok, true, JSON.stringify(r));
assert.strictEqual(statusRow(draft[1]), 'Diajukan'); ok('ajukan massal: Draft -> Diajukan');
r = post({ action: 'aksi_massal', jenis: 'batalkan', rows: draft }, 'yanuar', 'anggota');
assert.strictEqual(r.berhasil, 2); assert.strictEqual(statusRow(draft[0]), 'Dibatalkan'); ok('batalkan massal oleh PIC-nya');
r = post({ action: 'aksi_massal', jenis: 'batalkan', rows: [rows[0]] }, 'yanuar', 'anggota');
assert.strictEqual(r.ok, false); assert.strictEqual(statusRow(rows[0]), 'Approved'); ok('yang sudah di-approve tidak bisa dibatalkan anggota (sama dengan satu per satu)');

// ----- unggah diulang tidak dobel, kabar per potongan digabung
{
  const isi = (ke, x) => Object.assign({ item: 'Tisu', tipe: 'Opex', jalur: 'Pengajuan', pic: 'yanuar', estimasi: 7000, ke }, x);
  const jml = () => e.sheets.kegiatan.rows.filter((x) => x[4] === 'Tisu').length;
  kabar.length = 0;
  postMentah({ action: 'tambah_banyak', status: 'Diajukan', items: [isi(1), isi(2)] }, 'yanuar', 'anggota');   // dua baris kembar di file yang sama = dua kegiatan
  assert.strictEqual(jml(), 2);
  let u = postMentah({ action: 'tambah_banyak', status: 'Diajukan', items: [isi(1), isi(2), isi(1, { estimasi: 8000 })] }, 'yanuar', 'anggota');
  assert.strictEqual(jml(), 3); assert.strictEqual(u.berhasil, 3); assert.strictEqual(u.sudah, 2); assert.strictEqual(u.rows_baru.length, 1); ok('unggah diulang: baris yang sudah masuk dilewati, baris baru tetap masuk');
  assert.strictEqual(postMentah({ action: 'tambah_banyak', status: 'Diajukan', items: [isi(1)] }, 'ricko', 'approver').sudah, 0); ok('baris yang sama dari orang lain bukan dobel');
  const br = u.hasil[0].row; postMentah({ action: 'cancel_kegiatan', row: br }, 'lemon', 'approver');
  assert.strictEqual(postMentah({ action: 'tambah_banyak', status: 'Diajukan', items: [isi(1)] }, 'yanuar', 'anggota').sudah, 0); ok('kegiatan yang sudah dibatalkan boleh diunggah lagi');
  postMentah({ action: 'kirim_kabar' }, 'yanuar', 'anggota');
  const km = kabar.filter((k) => k.kabar === 'massal' && k.data.oleh === 'Yanuar'); assert.strictEqual(km.length, 1); assert.strictEqual(km[0].data.jumlah, 4); ok('unggahan per potongan: tetap satu kabar gabungan');
}

// ----- transfer massal
{
  const tf = post({ action: 'tambah_banyak', items: [
    { item: 'Kaos', tipe: 'Opex', jalur: 'Pengajuan', pic: 'yanuar', estimasi: 300000 },
    { item: 'Topi', tipe: 'Opex', jalur: 'Pengajuan', pic: 'yanuar', estimasi: 200000 },
    { item: 'Belum acc', tipe: 'Opex', jalur: 'Pengajuan', pic: 'yanuar', estimasi: 100000 }], status: 'Diajukan' }, 'yanuar', 'anggota').rows_baru;
  post({ action: 'aksi_massal', jenis: 'approve', rows: [tf[0], tf[1]] }, 'lemon', 'approver');
  post({ action: 'mark_transferred', row: tf[1], nominalTransfer: 50000, picTransaksi: 'lemon', keterangan: 'DP' }, 'lemon', 'approver');
  kabar.length = 0;
  r = post({ action: 'aksi_massal', jenis: 'transfer', rows: tf, tglTransfer: '2026-12-10' }, 'ricko', 'approver');
  assert.strictEqual(r.berhasil, 2, JSON.stringify(r)); assert(/belum di-approve/.test(r.hasil[2].error)); ok('transfer massal: yang Approved dicatat, yang belum di-approve dilewati');
  const kr = (row) => e.sheets.kegiatan.rows[row - 1];
  assert.strictEqual(kr(tf[0])[12], 300000); assert.strictEqual(kr(tf[0])[10], 'Ditransfer'); assert.strictEqual(kr(tf[0])[11], 'ricko');
  assert.strictEqual(kr(tf[1])[12], 200000); assert.strictEqual(kr(tf[1])[10], 'Ditransfer'); ok('transfer massal: nominal = sisa (DP sebelumnya diperhitungkan, jadi pelunasan), PIC transaksi = yang menekan');
  const km = kabar.filter((k) => k.kabar === 'massal'); assert.strictEqual(km.length, 1); assert.strictEqual(km[0].data.aksi, 'Ditransfer'); assert.deepStrictEqual(km[0].ke, ['yanuar']); ok('transfer massal: PIC dapat satu kabar ringkas');
}

// ----- bot
const idB = e.sheets.kegiatan.rows[rowLemon - 1][19];
r = svc({ action: 'bot_aksi', for_uid: 'ricko', for_peran: 'approver', aksi: { jenis: 'massal_kegiatan', ids: [idB, 'ZZZ-tidak-ada'], aksi: 'tolak', alasan: 'kemahalan' } });
assert.strictEqual(r.ok, true, r.error); assert.strictEqual(statusRow(rowLemon), 'Ditolak'); ok('bot massal_kegiatan: tolak lewat ID dengan peran yang sama');
r = svc({ action: 'bot_aksi', for_uid: 'yanuar', for_peran: 'anggota', aksi: { jenis: 'massal_kegiatan', ids: [idB], aksi: 'approve' } });
assert.strictEqual(r.ok, false); ok('bot: anggota tetap tidak bisa approve massal');
console.log('\n' + n + ' tes lolos');
