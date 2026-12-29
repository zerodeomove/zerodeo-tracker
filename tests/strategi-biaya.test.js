// Tes pengeluaran Budgeting yang ditautkan ke strategi (satu strategi KOL = banyak pengeluaran).
// Jalankan: node tests/strategi-biaya.test.js
const assert = require('assert');
const { makeEnv, makeSheet, hubToken } = require('./fake-google');
let n = 0; const ok = (m) => { n++; console.log('ok  ' + m); };
const SECRET = 'rahasia-zerodeo-yang-panjang-0123456789', SHARED = 'shared-secret-panjang-abcdef';
const e = makeEnv({ SHARED_SECRET: SHARED, SECRET_ZERODEO: SECRET });
const H = ['No', 'Tanggal Dicatat', 'Deadline Kegiatan', 'Project/Brand', 'Item Kegiatan', 'Kategori', 'Tipe', 'Jalur', 'PIC', 'Estimasi (Rp)', 'Status', 'PIC Transaksi', 'Nominal Transfer (Rp)', 'Tgl Transfer', 'Actual (Rp)', 'Selisih (Rp)', 'Nota/Bukti', 'Catatan', 'Dana', 'ID'];
const keg = (i, item, est, act, st, id) => [i, '2026-12-24', '', 'Zerodeo', item, 'Promosi', 'Opex', 'Pengajuan', 'yanuar', est, st, '', act || '', '', act || '', '', '', '', '', id];
const banyak = Array.from({ length: 60 }, (_, i) => keg(10 + i, 'Isi ' + i, 1000, 1000, 'Selesai', 'k-x' + i));
e.sheets.kegiatan = makeSheet('kegiatan', [[], [], [], H, keg(1, 'Kol A', 250000, 250000, 'Selesai', 'k-a'), keg(2, 'Kol B', 700000, 700000, 'Selesai', 'k-b'),
  keg(3, 'Kol C', 300000, 0, 'Approved', 'k-c'), keg(4, 'Kol A dobel', 250000, 250000, 'Dibatalkan', 'k-d')].concat(banyak));
e.sheets.Tim = makeSheet('Tim', [['id', 'nama', 'peran'], ['lenno', 'Lenno', 'admin'], ['yanuar', 'Yanuar', 'anggota'], ['vendor', 'Vendor', 'marketing']]);
// tab strategi lama: belum ada kolom Kalender / Kegiatan, dan punya kolom tambahan buatan user
e.sheets.strategi = makeSheet('strategi', [['ID', 'Nama Strategi', 'Lane', 'Pesan Inti', 'Channel', 'Mulai', 'Selesai', 'PIC', 'Status', 'Dicatat Pada', 'Kalender', 'Catatan Tim'],
  ['S-lama', 'Strategi lama', 'Vital Fresh', 'x', 'TikTok', '2026-12-01', '', 'yanuar', 'Jalan', '', 'ya', 'jangan hilang']]);
const post = (b, uid, peran) => JSON.parse(e.ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ secret: SHARED, hub: { uid, peran } }, b)) } }).text);
const svc = (b) => JSON.parse(e.ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ token: hubToken(SECRET, { uid: 'hub-service', peran: 'service' }) }, b)) } }).text);
const strat = (id, uid, peran) => post({ action: 'get_data', fresh: true }, uid || 'yanuar', peran || 'anggota').strategi.find((x) => x.ID === id);
const baca = (peran, uid) => svc({ action: 'bot_baca', for_uid: uid || 'yanuar', for_peran: peran || 'anggota', q: { jenis: 'strategi' } });

assert('Kegiatan' in strat('S-lama') && strat('S-lama')['Catatan Tim'] === 'jangan hilang'); ok('tab lama: kolom Kegiatan ditambah di ujung, kolom buatan user tetap');
const isi = { nama: 'Seeding KOL Desember', pesan: 'Review', lane: ['Vital Fresh'], channel: ['TikTok'], mulai: '2026-12-20', pic: 'yanuar', status: 'Selesai' };
let r = post(Object.assign({ action: 'add_strategi', kegiatan: ['k-a', 'k-b', 'k-a'] }, isi), 'yanuar', 'anggota');
assert.strictEqual(r.ok, true, r.error); const S = r.id;
assert.strictEqual(strat(S).Kegiatan, 'k-a, k-b'); assert(!strat(S)['Catatan Tim']); ok('strategi baru + beberapa pengeluaran masuk kolom yang benar (dobel dibuang)');
r = post({ action: 'update_strategi', id: S, kegiatan: ['k-a', 'k-b', 'k-c', 'k-d'] }, 'yanuar', 'anggota');
assert.strictEqual(r.ok, true, r.error); assert.strictEqual(strat(S).Kegiatan, 'k-a, k-b, k-c, k-d'); ok('pengeluaran ditambah belakangan');
r = post({ action: 'update_strategi', id: S, pesan: 'Pesan baru' }, 'yanuar', 'anggota');
assert.strictEqual(strat(S).Kegiatan, 'k-a, k-b, k-c, k-d'); ok('ubah isi lain: tautan tidak hilang');
r = post({ action: 'update_strategi', id: S, nama: 'GANTI', kegiatan: ['k-a', 'k-tidak-ada'] }, 'yanuar', 'anggota');
assert.strictEqual(r.ok, false); assert.strictEqual(strat(S)['Nama Strategi'], isi.nama); ok('ID tidak dikenal ditolak, tidak ada yang berubah setengah');
assert.strictEqual(post({ action: 'update_strategi', id: 'S-lama', kegiatan: banyak.slice(0, 50).map((x) => x[19]) }, 'yanuar', 'anggota').ok, true);
r = post({ action: 'update_strategi', id: 'S-lama', kegiatan: banyak.slice(0, 51).map((x) => x[19]) }, 'yanuar', 'anggota');
assert(!r.ok && /Maksimal 50 kegiatan per strategi/.test(r.error)); ok('50 boleh, 51 ditolak');
r = post({ action: 'add_hasil_event', nama: 'E', tanggal: '2026-12-21', channel: 'TikTok', pic: 'yanuar', kegiatan: banyak.slice(0, 11).map((x) => x[19]) }, 'yanuar', 'anggota');
assert(!r.ok && /Maksimal 10 kegiatan per event/.test(r.error)); ok('batas hasil event tetap 10');
r = post({ action: 'add_hasil_event', nama: 'E', tanggal: '2026-12-21', channel: 'TikTok', pic: 'yanuar', strategi: isi.nama, kegiatan: ['k-a', 'k-x1'] }, 'yanuar', 'anggota'); assert(r.ok, r.error);
let b = baca().hasil.data.find((x) => x.id === S);
assert.strictEqual(b.biaya, 250000 + 700000 + 300000 + 1000); assert.strictEqual(b.biaya_perkiraan, true); assert.deepStrictEqual(b.kegiatan_id, ['k-a', 'k-b', 'k-c', 'k-d']); ok('bot: biaya = strategi + hasil event, tidak dobel, yang Dibatalkan tidak dihitung');
r = svc({ action: 'bot_aksi', for_uid: 'yanuar', for_peran: 'anggota', aksi: { jenis: 'ubah_strategi', id: S, kegiatan: ['k-a'] } });
assert.strictEqual(r.ok, true, r.error); assert.strictEqual(strat(S).Kegiatan, 'k-a'); ok('bot: ubah tautan pengeluaran');
// peran marketing
assert(!('Kegiatan' in strat(S, 'vendor', 'marketing'))); ok('marketing: tidak menerima tautan pengeluaran');
b = baca('marketing', 'vendor').hasil.data.find((x) => x.id === S); assert(!('biaya' in b) && !('kegiatan_id' in b) && !('pengeluaran' in b)); ok('bot marketing: tanpa biaya');
assert.strictEqual(post({ action: 'update_strategi', id: S, kegiatan: [] }, 'vendor', 'marketing').ok, false); assert.strictEqual(strat(S).Kegiatan, 'k-a');
assert.strictEqual(post({ action: 'update_strategi', id: S, pesan: 'Dari vendor' }, 'vendor', 'marketing').ok, true); assert.strictEqual(strat(S).Kegiatan, 'k-a'); ok('marketing: tidak bisa mengubah tautan; edit isi lain tidak menghapusnya');
r = post({ action: 'update_strategi', id: S, kegiatan: [] }, 'yanuar', 'anggota'); assert(r.ok && !strat(S).Kegiatan); ok('semua tautan bisa dilepas');
console.log('\n' + n + ' tes lolos');
