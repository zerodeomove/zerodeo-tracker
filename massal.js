// Massal: centang banyak kegiatan lalu satu aksi (seperti atur massal di e-commerce), dan unggah kegiatan dari Excel.
// Server tetap memeriksa tiap baris dengan aturan yang sama seperti aksi satu per satu; yang tidak boleh dilewati dan dilaporkan.
// Dimuat setelah tracker.js.

// ---------- centang banyak ----------
const terpilih = new Set();   // nomor baris (_row)

function barisDipilih() {
  return kegiatanData.filter((r) => terpilih.has(Number(r['_row'])));
}
function centangBaris(row, on) {
  row = Number(row);
  if (on) terpilih.add(row); else terpilih.delete(row);
  renderMassalBar();
  sinkronPilihSemua();
}
// "Pilih semua" = semua kegiatan yang sedang tampil (mengikuti filter & pencarian).
function barisTampil() {
  return Array.from(document.querySelectorAll('#tableBody input.pilih')).map((c) => Number(c.dataset.row));
}
function pilihSemua(on) {
  barisTampil().forEach((row) => { if (on) terpilih.add(row); else terpilih.delete(row); });
  document.querySelectorAll('#tableBody input.pilih').forEach((c) => { c.checked = on; });
  renderMassalBar();
}
function sinkronPilihSemua() {
  const cb = $('pilihSemua'); if (!cb) return;
  const tampil = barisTampil();
  const n = tampil.filter((r) => terpilih.has(r)).length;
  cb.checked = tampil.length > 0 && n === tampil.length;
  cb.indeterminate = n > 0 && n < tampil.length;
}
function kosongkanPilihan() {
  terpilih.clear();
  document.querySelectorAll('#tableBody input.pilih').forEach((c) => { c.checked = false; });
  renderMassalBar(); sinkronPilihSemua();
}
function centangHtml(r) {
  const row = Number(r['_row']);
  return `<input type="checkbox" class="pilih" data-row="${row}" ${terpilih.has(row) ? 'checked' : ''} onclick="event.stopPropagation()" onchange="centangBaris(${row}, this.checked)" aria-label="Pilih ${zEsc(r['Item Kegiatan'] || 'kegiatan')}">`;
}

// Aksi yang tersedia untuk pilihan saat ini: tiap aksi hanya menghitung kegiatan yang memang boleh.
function aksiMassal(rows) {
  const diajukan = rows.filter((r) => r['Status'] === 'Diajukan' && canDecide(r));
  const bisaAjukan = rows.filter((r) => ['Draft', 'Siap Ajukan', 'Revisi'].indexOf(r['Status'] || 'Draft') !== -1 && canEditRow(r));
  const bisaBatal = rows.filter((r) => r['Status'] !== 'Dibatalkan' && canEditRow(r));
  // tandai ditransfer: yang sudah di-approve (atau jalur Fixed), bukan dari dana, masih ada sisa
  const bisaTf = rows.filter((r) => !r['Dana'] && tfSisa(r) > 0 && (r['Status'] === 'Approved' || (r['Jalur'] === 'Fixed' && ['Draft', 'Siap Ajukan', 'Diajukan', 'Revisi'].indexOf(r['Status'] || 'Draft') !== -1)));
  return [
    { jenis: 'approve', label: 'Approve', rows: diajukan, kelas: 'approve', status: 'Approved' },
    { jenis: 'revisi', label: 'Revisi', rows: diajukan, kelas: '', status: 'Revisi' },
    { jenis: 'tolak', label: 'Tolak', rows: diajukan, kelas: 'reject', status: 'Ditolak' },
    { jenis: 'transfer', label: 'Tandai ditransfer', rows: bisaTf, kelas: 'approve', status: 'Ditransfer', sisa: true },
    { jenis: 'selesaikan', label: 'Selesaikan', rows: rows.filter((r) => r['Status'] === 'Ditransfer'), kelas: 'approve', status: 'Selesai' },
    { jenis: 'ajukan', label: 'Ajukan', rows: bisaAjukan, kelas: 'approve', status: 'Diajukan' },
    { jenis: 'batalkan', label: 'Batalkan', rows: bisaBatal, kelas: 'reject', status: 'Dibatalkan' },
  ].filter((a) => a.rows.length);
}

function renderMassalBar() {
  // pilihan yang barisnya sudah tidak ada (dimuat ulang) dibuang
  const ada = new Set(kegiatanData.map((r) => Number(r['_row'])));
  Array.from(terpilih).forEach((row) => { if (!ada.has(row)) terpilih.delete(row); });
  let bar = $('massalBar');
  if (!bar) { bar = document.createElement('div'); bar.id = 'massalBar'; bar.className = 'massal-bar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Aksi untuk kegiatan terpilih'); document.body.appendChild(bar); }
  const rows = barisDipilih();
  document.body.classList.toggle('massal-on', rows.length > 0);
  if (!rows.length) { bar.classList.remove('show'); return; }
  const total = rows.reduce((s, r) => s + (Number(r['Estimasi (Rp)']) || 0), 0);
  const aksi = aksiMassal(rows);
  bar.innerHTML = `<span class="mb-info"><b>${rows.length}</b> dipilih · ${fmtRupiah(total)}</span>
    <span class="mb-aksi">${aksi.map((a) => `<button type="button" class="aksi-btn ${a.kelas}" onclick="jalankanMassal('${a.jenis}')">${a.label}${a.rows.length !== rows.length ? ' (' + a.rows.length + ')' : ''}</button>`).join('')}
    <button type="button" class="aksi-btn" onclick="unduhTerpilih()">Unduh Excel</button>
    <button type="button" class="aksi-btn" onclick="kosongkanPilihan()" title="Lepas semua centang">✕</button></span>` +
    (!aksi.length ? '<span class="mb-catatan">Tidak ada aksi yang bisa kamu lakukan untuk semua pilihan ini.</span>' : '');
  bar.classList.add('show');
}

// Sekali ketuk dari kartu "Menunggu Approve": semua yang boleh kamu putuskan, dengan Urungkan beberapa detik.
function approveSemua() {
  const rows = kegiatanData.filter((r) => r['Status'] === 'Diajukan' && canDecide(r));
  if (!rows.length) return;
  terpilih.clear(); rows.forEach((r) => terpilih.add(Number(r['_row'])));
  jalankanMassal('approve');
}

// Seperti approve satu per satu: tampilan langsung berubah + Urungkan beberapa detik, baru dikirim ke server.
let tundaMassal = null;
function jalankanMassal(jenis) {
  const a = aksiMassal(barisDipilih()).find((x) => x.jenis === jenis);
  if (!a) return;
  // Selesaikan: isi actual (terisi = nominal transfer) + nota per kegiatan di popup Isi Actual sekaligus
  if (jenis === 'selesaikan') { openSettle('', a.rows.map((r) => Number(r['_row']))); return; }
  if (tundaMassal) kirimMassal();   // aksi massal sebelumnya langsung dikirim
  const rows = a.rows.map((r) => Number(r['_row']));
  const total = a.rows.reduce((s, r) => s + (a.sisa ? tfSisa(r) : (Number(r['Estimasi (Rp)']) || 0)), 0);
  const lewat = barisDipilih().length - rows.length;
  const job = {
    label: a.label + ' ' + rows.length + ' kegiatan',
    // transfer: dicatat atas nama yang menekan, tanggal hari ini (bisa dibetulkan per kegiatan lewat Edit)
    payload: Object.assign({ action: 'aksi_massal', jenis: jenis, rows: rows }, a.sisa ? { picTransaksi: myUid(), tglTransfer: (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })() } : {}),
    rows: rows, restore: null,
    lokal: () => { const lama = {}; kegiatanData.forEach((x) => { const n = Number(x['_row']); if (rows.indexOf(n) !== -1) { lama[n] = { s: x.Status, t: x['Nominal Transfer (Rp)'] }; x.Status = a.status; if (a.sisa) x['Nominal Transfer (Rp)'] = tfSudah(x) + tfSisa(x); } }); return lama; },
    balik: (lama) => { kegiatanData.forEach((x) => { const n = Number(x['_row']); if (lama && lama[n] !== undefined) { x.Status = lama[n].s; x['Nominal Transfer (Rp)'] = lama[n].t; } }); },
    sesudah: (json) => {
      const gagal = (json.hasil || []).filter((h) => !h.ok);
      if (!gagal.length) { toast(a.label + ': ' + json.berhasil + ' kegiatan selesai.'); return; }
      const contoh = gagal.slice(0, 2).map((h) => (namaBaris(h.row) || 'baris ' + h.row) + ': ' + h.error).join(' · ');
      toast(a.label + ': ' + json.berhasil + ' berhasil, ' + gagal.length + ' dilewati. ' + contoh, 'err');
    },
  };
  // tampil dulu, kirim setelah jeda Urungkan
  zTerapLokal(job); job.lokal = null;
  tundaMassal = { job: job, timer: setTimeout(kirimMassal, KEPUTUSAN_TUNDA_MS) };
  rows.forEach((n) => terpilih.delete(n));
  renderMassalBar(); sinkronPilihSemua();
  zUrungkan(a.label + ' ' + rows.length + ' kegiatan (' + fmtRupiah(total) + ')' + (lewat > 0 ? ', ' + lewat + ' tidak ikut' : ''), batalMassal, KEPUTUSAN_TUNDA_MS);
}
function kirimMassal() {
  const t = tundaMassal; if (!t) return;
  clearTimeout(t.timer); tundaMassal = null;
  // tampilan sudah diubah; enqueueSave tidak mengubahnya lagi, tapi tetap bisa membalik kalau server menolak semuanya
  t.job.lokal = () => t.job.snap;
  enqueueSave(t.job);
}
function batalMassal() {
  const t = tundaMassal; if (!t) return;
  clearTimeout(t.timer); tundaMassal = null;
  try { t.job.balik(t.job.snap); } catch (e) { /* muat ulang membetulkan */ }
  t.job.rows.forEach((n) => terpilih.add(n));
  zTampilUlang(); renderMassalBar();
  toast('Dibatalkan, belum ada yang berubah.');
}
window.addEventListener('pagehide', () => {
  const t = tundaMassal; if (!t) return;
  clearTimeout(t.timer); tundaMassal = null;
  try { zApi.kirimSaatTutup(t.job.payload); } catch (e) { /* abaikan */ }
});

async function unduhTerpilih() {
  const rows = barisDipilih();
  if (!rows.length) return;
  try {
    await loadXlsx();
    const aoa = [['Item', 'Kategori', 'Tipe', 'Jalur', 'PIC', 'Status', 'Tanggal dicatat', 'Deadline', 'Estimasi (Rp)', 'Nominal transfer (Rp)', 'Actual (Rp)', 'Nota']]
      .concat(rows.map((r) => [r['Item Kegiatan'] || '', r['Kategori'] || '', r['Tipe'] || '', r['Jalur'] || '', picNama(r['PIC']) || '', r['Status'] || 'Draft',
        xlDate(r['Tanggal Dicatat']), xlDate(r['Deadline Kegiatan']), Number(r['Estimasi (Rp)']) || 0, Number(r['Nominal Transfer (Rp)']) || '', Number(r['Actual (Rp)']) || '', r['Nota/Bukti'] || '']));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, xlSheet(aoa, [8, 9, 10], [34, 18, 8, 10, 16, 12, 12, 12, 14, 14, 14, 40]), 'Kegiatan');
    XLSX.writeFile(wb, 'Zerodeo-kegiatan-terpilih-' + new Date().toISOString().slice(0, 10) + '.xlsx');
  } catch (e) { toast(e.message || 'Gagal membuat Excel.', 'err'); }
}

// ---------- unggah dari Excel ----------
// Template: template-pengeluaran.xlsx (kolom: Item, Kategori, Tipe, Jalur, PIC, Estimasi, Deadline, Actual, Tanggal bayar).
// Isi dibaca di browser; sebelum disimpan tampil pratinjau. Kolom pilihan bisa dibetulkan langsung di pratinjau.
let unggahBaris = [];

function openUnggah() {
  unggahBaris = [];
  $('ug-file').value = '';
  $('ug-status').value = 'Diajukan';
  setMsg($('ug-msg'), '', '');
  renderUnggah();
  openModal('m-unggah');
}

const UG_KOLOM = {   // judul kolom (huruf kecil, tanpa simbol) -> field
  item: 'item', itemkegiatan: 'item', kegiatan: 'item', keperluan: 'item', pengeluaran: 'item', nama: 'item',
  kategori: 'kategori', tipe: 'tipe', jalur: 'jalur', pic: 'pic',
  estimasi: 'estimasi', estimasirp: 'estimasi', nominal: 'estimasi', harga: 'estimasi', biaya: 'estimasi',
  deadline: 'deadline', deadlinekegiatan: 'deadline', tanggalkegiatan: 'deadline',
  actual: 'actual', actualrp: 'actual', realisasi: 'actual', sudahdibayar: 'actual',
  tanggalbayar: 'tanggal_bayar', tglbayar: 'tanggal_bayar', tanggaldibayar: 'tanggal_bayar',
};
function ugKunci(h) { return String(h || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z]/g, ''); }
function ugAngka(v) {
  if (typeof v === 'number') return Math.round(v);
  const s = String(v || '').replace(/rp/ig, '').replace(/\s/g, '');
  if (!s) return '';
  // 1.250.000 / 1,250,000 / 1250000
  const n = Number(s.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.'));
  return isNaN(n) ? '' : Math.round(n);
}
function ugTanggal(v) {
  if (v instanceof Date && !isNaN(v)) return v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0');
  const s = String(v || '').trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
  m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/.exec(s);   // dd/mm/yyyy (format Indonesia)
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'); }
  return s ? 'salah' : '';
}
function ugCocok(v, daftar) {
  const s = String(v || '').trim().toLowerCase();
  if (!s) return '';
  return daftar.find((x) => x.toLowerCase() === s) || daftar.find((x) => x.toLowerCase().startsWith(s) || s.startsWith(x.toLowerCase())) || '';
}
function ugPic(v) {
  const s = String(v || '').trim().toLowerCase();
  if (!s) return '';
  const t = TIM.find((x) => x.id === s || x.nama.toLowerCase() === s) || TIM.find((x) => x.nama.toLowerCase().split(' ')[0] === s.split(' ')[0]);
  return t ? t.id : '';
}

async function bacaUnggah(input) {
  const f = input.files && input.files[0];
  if (!f) return;
  ugKe = {};
  setMsg($('ug-msg'), 'Membaca file…', '');
  try {
    await loadXlsx();
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: true });
    // lembar pertama yang punya kolom "Item"
    let aoa = null;
    for (const nama of wb.SheetNames) {
      const a = XLSX.utils.sheet_to_json(wb.Sheets[nama], { header: 1, defval: '', raw: true });
      const hi = a.findIndex((row) => row.some((c) => UG_KOLOM[ugKunci(c)] === 'item'));
      if (hi !== -1) { aoa = a.slice(hi); break; }
    }
    if (!aoa) throw new Error('Kolom "Item" tidak ditemukan. Pakai template dari tombol "Unduh template".');
    const kolom = aoa[0].map((h) => UG_KOLOM[ugKunci(h)] || null);
    unggahBaris = aoa.slice(1).map((row) => {
      const o = {};
      kolom.forEach((k, i) => { if (k && o[k] === undefined) o[k] = row[i]; });
      return o;
    }).filter((o) => String(o.item || '').trim() && !/^contoh/i.test(String(o.item).trim()))
      .map((o) => ({
        item: String(o.item).trim().slice(0, 200),
        kategori: ugCocok(o.kategori, kategoriList),
        kategoriAsli: String(o.kategori || '').trim(),
        tipe: ugCocok(o.tipe, ['Capex', 'Opex']),
        jalur: ugCocok(o.jalur, ['Fixed', 'Pengajuan']) || (o.jalur || ugAngka(o.actual) > 0 ? '' : 'Pengajuan'),
        pic: ugPic(o.pic), picAsli: String(o.pic || '').trim(),
        estimasi: ugAngka(o.estimasi), actual: ugAngka(o.actual),
        deadline: ugTanggal(o.deadline), tanggal_bayar: ugTanggal(o.tanggal_bayar),
      }));
    if (unggahBaris.length > 100) { unggahBaris = unggahBaris.slice(0, 100); setMsg($('ug-msg'), 'Hanya 100 baris pertama yang dibaca. Sisanya unggah terpisah.', 'err'); }
    else setMsg($('ug-msg'), '', '');
    if (!unggahBaris.length) setMsg($('ug-msg'), 'Tidak ada baris berisi di file ini.', 'err');
  } catch (e) {
    unggahBaris = [];
    setMsg($('ug-msg'), e.message || 'File tidak bisa dibaca.', 'err');
  }
  renderUnggah();
}

function ugMasalah(b) {
  const m = [];
  if (!b.item) m.push('item kosong');
  if (b.kategoriAsli && !b.kategori) m.push('kategori "' + b.kategoriAsli + '" belum ada, pilih dari daftar');
  if (!b.tipe) m.push('pilih tipe');
  if (!(Number(b.actual) > 0) && !b.jalur) m.push('pilih jalur');
  if (!b.pic) m.push(b.picAsli ? 'PIC "' + b.picAsli + '" tidak dikenal' : 'pilih PIC');
  if (!(Number(b.estimasi) > 0) && !(Number(b.actual) > 0)) m.push('estimasi kosong');
  if (b.deadline === 'salah') m.push('deadline tidak terbaca');
  if (b.tanggal_bayar === 'salah') m.push('tanggal bayar tidak terbaca');
  return m;
}
function ugSelect(i, field, daftar, nilai, label, wajib) {
  return `<select onchange="ugUbah(${i}, '${field}', this.value)" class="${nilai || !wajib ? '' : 'kosong'}"><option value="">${label}</option>` +
    daftar.map((d) => `<option value="${zEsc(d.v)}" ${d.v === nilai ? 'selected' : ''}>${zEsc(d.t)}</option>`).join('') + '</select>';
}
function ugUbah(i, field, v) {
  if (!unggahBaris[i]) return;
  unggahBaris[i][field] = field === 'estimasi' || field === 'actual' ? ugAngka(v) : v;
  renderUnggah();
}
function ugHapus(i) { unggahBaris.splice(i, 1); renderUnggah(); }

function renderUnggah() {
  const body = $('ug-body');
  const kat = kategoriList.map((k) => ({ v: k, t: k })), tipe = ['Capex', 'Opex'].map((k) => ({ v: k, t: k })), jalur = ['Fixed', 'Pengajuan'].map((k) => ({ v: k, t: k }));
  const pic = TIM.filter((t) => t.peran !== 'marketing').map((t) => ({ v: t.id, t: t.nama }));
  $('ug-tabel').hidden = !unggahBaris.length;
  body.innerHTML = unggahBaris.map((b, i) => {
    const m = ugMasalah(b);
    return `<tr class="${m.length ? 'ug-salah' : ''}">
      <td><input type="text" value="${zEsc(b.item)}" onchange="ugUbah(${i}, 'item', this.value.trim())">${m.length ? `<div class="ug-err">${zEsc(m.join(', '))}</div>` : (Number(b.actual) > 0 ? '<div class="sub">sudah dibayar: dicatat Selesai</div>' : '')}</td>
      <td>${ugSelect(i, 'kategori', kat, b.kategori, b.kategoriAsli && !b.kategori ? '"' + b.kategoriAsli + '"?' : '—', !!b.kategoriAsli)}</td>
      <td>${ugSelect(i, 'tipe', tipe, b.tipe, 'Tipe…', true)}</td>
      <td>${ugSelect(i, 'jalur', jalur, b.jalur, 'Jalur…', !(Number(b.actual) > 0))}</td>
      <td>${ugSelect(i, 'pic', pic, b.pic, 'PIC…', true)}</td>
      <td><input type="number" class="ug-num" value="${b.estimasi === '' ? '' : b.estimasi}" min="0" step="1000" onchange="ugUbah(${i}, 'estimasi', this.value)"></td>
      <td><input type="number" class="ug-num" value="${b.actual === '' ? '' : b.actual}" min="0" step="1000" onchange="ugUbah(${i}, 'actual', this.value)" placeholder="—"></td>
      <td><button type="button" class="aksi-btn" onclick="ugHapus(${i})" title="Buang baris ini">✕</button></td>
    </tr>`;
  }).join('');
  const salah = unggahBaris.filter((b) => ugMasalah(b).length).length;
  const total = unggahBaris.reduce((s, b) => s + (Number(b.estimasi) || Number(b.actual) || 0), 0);
  $('ug-ringkas').textContent = unggahBaris.length ? unggahBaris.length + ' baris · total ' + fmtRupiah(total) + (salah ? ' · ' + salah + ' perlu dibetulkan (merah)' : '') : '';
  const btn = $('ug-submit');
  btn.disabled = !unggahBaris.length || salah > 0;
  btn.textContent = unggahBaris.length ? 'Simpan ' + unggahBaris.length + ' kegiatan' : 'Simpan';
}

// Disimpan per 10 baris supaya tidak kehabisan waktu. "ke" = urutan baris kembar (isi persis sama) di file ini; dengan itu server
// mengenali baris yang sudah masuk, jadi menekan Simpan lagi setelah koneksi putus tidak membuat dobel.
const UG_POTONG = 10;
let ugKe = {};
function ugIsi(b) {
  const x = { item: b.item, kategori: b.kategori, tipe: b.tipe, jalur: b.jalur, pic: b.pic, estimasi: b.estimasi || '', deadline: b.deadline || '', actual: b.actual || '', tanggal_bayar: b.tanggal_bayar || '' };
  const sig = JSON.stringify(x);
  if (b._sig !== sig) { b._sig = sig; b._ke = ugKe[sig] = (ugKe[sig] || 0) + 1; }
  return Object.assign(x, { ke: b._ke });
}
async function submitUnggah() {
  if (!unggahBaris.length || unggahBaris.some((b) => ugMasalah(b).length)) return;
  const btn = $('ug-submit'), status = $('ug-status').value, semua = unggahBaris.slice(), gagal = [];
  semua.forEach(ugIsi);
  btn.disabled = true; btn.textContent = 'Menyimpan…';
  let masuk = 0, sudah = 0, putus = '', i = 0;
  for (; i < semua.length; i += UG_POTONG) {
    const bagian = semua.slice(i, i + UG_POTONG);
    setMsg($('ug-msg'), 'Menyimpan ' + Math.min(i + bagian.length, semua.length) + ' dari ' + semua.length + '… jangan tutup dulu.', '');
    try {
      const json = await zApi.post({ action: 'tambah_banyak', items: bagian.map(ugIsi), status: status });
      if (!json.hasil || !json.hasil.length) throw new Error(json.error || 'Gagal menyimpan.');
      json.hasil.forEach((h) => { if (!h.ok) gagal.push(Object.assign(bagian[h.i], { gagal: h.error })); else if (h.sudah) sudah++; else masuk++; });
    } catch (e) { putus = /failed to fetch|load failed|network/i.test(e.message || '') ? 'koneksi terputus.' : String(e.message || e).replace(/\.?$/, '.'); break; }
  }
  const sisa = gagal.concat(putus ? semua.slice(i) : []);
  const ringkas = masuk + ' kegiatan tersimpan' + (sudah ? ', ' + sudah + ' dilewati karena sudah pernah masuk' : '') + '.';
  if (!sisa.length) {
    unggahBaris = [];
    closeModal('m-unggah');
    toast(ringkas);
  } else {
    // yang belum masuk tetap di pratinjau supaya bisa dibetulkan / disimpan lagi
    unggahBaris = sisa;
    renderUnggah();
    setMsg($('ug-msg'), ringkas + (putus ? ' Berhenti di tengah: ' + putus + ' Tekan Simpan lagi untuk ' + sisa.length + ' sisanya, yang sudah masuk tidak akan dobel.'
      : ' ' + sisa.length + ' gagal: ' + sisa.slice(0, 3).map((b) => b.item + ' (' + b.gagal + ')').join('; ')), 'err');
  }
  if (masuk) { zApi.post({ action: 'kirim_kabar' }).catch(() => {}); load(true); }
}
