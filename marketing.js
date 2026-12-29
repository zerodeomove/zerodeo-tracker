// Tab Marketing: strategi + hasil event, beserta popup input masing-masing.

const MKT_STATUS = ['Ide', 'Jalan', 'Selesai'];
const MKT_RANK = { Jalan: 0, Ide: 1, Selesai: 2 };
let M = { ada: false, strategi: [], lane: [], channel: [], hasil_event: [] };

function splitList(s) { return s ? String(s).split(',').map((x) => x.trim()).filter(Boolean) : []; }

function mktDate(s) {
  if (!s) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s));
  if (!m) return zEsc(s);
  return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: '2-digit' });
}

// Kalau Apps Script belum punya modul marketing, aksi marketing akan jatuh ke
// handler kegiatan dan membuat baris sampah. Jadi popup/aksi ditahan dulu.
function mktReady() {
  if (M.ada) return true;
  toast('Modul marketing belum aktif di Apps Script (Deploy → New version).', 'err');
  return false;
}

// ---------- hasil event ↔ kegiatan Budgeting (bukan untuk peran marketing: tanpa data uang) ----------
const idsKegiatan = (e) => splitList(e && e.Kegiatan);
function biayaKegiatan(k) {
  if (!k || k.Status === 'Dibatalkan') return { rp: 0, est: false };
  const actual = Number(k['Actual (Rp)']) || 0;
  return actual > 0 ? { rp: actual, est: false } : { rp: Number(k['Estimasi (Rp)']) || 0, est: true };
}
// Total biaya event dari kegiatan yang ditautkan. est = ada yang masih memakai Estimasi.
function biayaEvent(e) { return biayaIds(idsKegiatan(e)); }
function biayaIds(ids) {
  let rp = 0, est = false, n = 0;
  ids.forEach((id) => { const k = kegiatanData.find((x) => String(x.ID) === id); if (!k) return; const b = biayaKegiatan(k); rp += b.rp; est = est || (b.est && b.rp > 0); n++; });
  return { rp, est, n, ada: ids.length > 0 };
}
// Biaya strategi = pengeluaran yang dicentang di strategi + di hasil event-nya; tiap pengeluaran dihitung sekali.
function biayaStrategi(r) {
  const ids = new Set(idsKegiatan(r)), kunci = String(r['Nama Strategi'] || '').trim().toLowerCase();
  M.hasil_event.forEach((e) => { if (kunci && String(e.Strategi || '').trim().toLowerCase() === kunci) idsKegiatan(e).forEach((x) => ids.add(x)); });
  return biayaIds(Array.from(ids));
}
// Apps Script sudah punya kolom Kegiatan di tab strategi? (kalau belum, bagian pengeluaran tidak ditampilkan supaya tidak terkesan tersimpan)
const strategiBisaBiaya = () => !isMarketingOnly() && kegiatanData.length > 0 && M.strategi.some((r) => 'Kegiatan' in r);
const rpEvent = (b) => (b.ada ? (b.est ? '<span class="biaya-est">≈</span>' : '') + fmtRupiah(b.rp) : '<span class="sub">-</span>');
const perOrang = (rp, n, est) => (rp > 0 && n > 0 ? (est ? '<span class="biaya-est">≈</span>' : '') + fmtRupiah(rp / n) : '-');

// Daftar kegiatan untuk dipilih: yang tidak dibatalkan, terdekat dengan tanggal event di atas; yang sudah dipilih selalu tampil.
function pilihanKegiatan(tanggal, terpilih, cari) {
  const t = tanggal ? new Date(tanggal + 'T00:00:00').getTime() : Date.now();
  const q = String(cari || '').trim().toLowerCase();
  return kegiatanData.filter((k) => k.ID && (terpilih.has(String(k.ID)) || k.Status !== 'Dibatalkan'))
    .filter((k) => !q || ((k['Item Kegiatan'] || '') + ' ' + (k['Project/Brand'] || '')).toLowerCase().includes(q))
    .map((k) => ({ k, jarak: k['Deadline Kegiatan'] ? Math.abs(new Date(k['Deadline Kegiatan']).getTime() - t) : 9e15 }))
    .sort((a, b) => (terpilih.has(String(b.k.ID)) - terpilih.has(String(a.k.ID))) || a.jarak - b.jarak)
    .slice(0, Math.max(40, terpilih.size + 20)).map((x) => x.k);
}
function renderPilihanKegiatan(wadahId, tanggal, terpilih, cari) {
  const list = pilihanKegiatan(tanggal, terpilih, cari);
  $(wadahId).innerHTML = list.map((k) => {
    const b = biayaKegiatan(k), on = terpilih.has(String(k.ID));
    return `<label class="chip ${on ? 'on' : ''}"><input type="checkbox" data-keg="${zEsc(k.ID)}" ${on ? 'checked' : ''}>
      <span><b>${zEsc(k['Item Kegiatan'] || '(tanpa nama)')}</b><span class="sub">${[k['Project/Brand'] ? zEsc(k['Project/Brand']) : '', k['Deadline Kegiatan'] ? mktDate(k['Deadline Kegiatan']) : '', (b.est ? '≈' : '') + fmtRupiah(b.rp), zEsc(k.Status || '')].filter(Boolean).join(' · ')}</span></span></label>`;
  }).join('') || '<span class="sub">Tidak ada kegiatan yang cocok.</span>';
}
function totalPilihan(totalId, terpilih) {
  const b = biayaIds(Array.from(terpilih));
  $(totalId).textContent = terpilih.size ? terpilih.size + ' dipilih · ' + (b.est ? '≈' : '') + (b.rp ? fmtRupiah(b.rp) : 'Rp0') : 'Belum ada yang dipilih.';
}
function pasangPemilih(wadahId, cariId, ambilTanggal, terpilih, totalId) {
  $(wadahId).addEventListener('change', (e) => {
    const id = e.target && e.target.dataset && e.target.dataset.keg;
    if (!id) return;
    if (e.target.checked) terpilih.add(id); else terpilih.delete(id);
    e.target.closest('.chip').classList.toggle('on', e.target.checked);
    if (totalId) totalPilihan(totalId, terpilih);
  });
  $(cariId).addEventListener('input', () => renderPilihanKegiatan(wadahId, ambilTanggal(), terpilih, $(cariId).value));
}
const eKeg = new Set();
pasangPemilih('e-kegChips', 'e-kegCari', () => $('e-tanggal').value, eKeg);
$('e-tanggal').addEventListener('change', () => { if (!$('e-kegWrap').hidden) renderPilihanKegiatan('e-kegChips', $('e-tanggal').value, eKeg, $('e-kegCari').value); });

// Pengeluaran di form strategi
const sKeg = new Set();
pasangPemilih('s-kegChips', 's-kegCari', () => $('s-mulai').value, sKeg, 's-kegTotal');
function tampilKegStrategi() {
  $('s-kegWrap').hidden = !strategiBisaBiaya();
  if ($('s-kegWrap').hidden) return;
  renderPilihanKegiatan('s-kegChips', $('s-mulai').value, sKeg, $('s-kegCari').value);
  totalPilihan('s-kegTotal', sKeg);
}
$('s-mulai').addEventListener('change', tampilKegStrategi);

// Hubungkan event / strategi yang sudah tercatat (popup yang sama)
const ekKeg = new Set();
let ekEvent = null, ekStrategi = null;
pasangPemilih('ek-chips', 'ek-cari', () => (ekStrategi ? ekStrategi.Mulai : ekEvent ? ekEvent['Tanggal Event'] : ''), ekKeg, 'ek-total');
function bukaHubungkan(id) {
  if (!mktReady()) return;
  ekEvent = M.hasil_event.find((e) => String(e.ID) === String(id));
  if (!ekEvent) return;
  ekStrategi = null;
  ekKeg.clear(); idsKegiatan(ekEvent).forEach((x) => ekKeg.add(x));
  $('ek-judul').textContent = 'Kegiatan untuk "' + (ekEvent['Nama Event'] || '') + '"';
  $('ek-hint').textContent = 'Pilih kegiatan Budgeting yang membiayai event ini. Biaya memakai Actual; kalau belum ada, memakai Estimasi (ditandai ≈).';
  $('ek-cari').value = '';
  renderPilihanKegiatan('ek-chips', ekEvent['Tanggal Event'], ekKeg, '');
  totalPilihan('ek-total', ekKeg);
  openModal('m-eventKeg');
}
function bukaBiayaStrategi(id) {
  if (!mktReady()) return;
  const r = M.strategi.find((x) => String(x.ID) === String(id));
  if (!r) return;
  ekStrategi = r; ekEvent = null;
  ekKeg.clear(); idsKegiatan(r).forEach((x) => ekKeg.add(x));
  const total = biayaStrategi(r).n, sendiri = biayaIds(idsKegiatan(r)).n;
  $('ek-judul').textContent = 'Pengeluaran "' + (r['Nama Strategi'] || '') + '"';
  $('ek-hint').textContent = 'Centang semua pengeluaran strategi ini, mis. satu per KOL. Biaya memakai Actual; kalau belum ada, memakai Estimasi (ditandai ≈).' +
    (total > sendiri ? ' ' + (total - sendiri) + ' pengeluaran lain sudah terhitung lewat hasil event-nya, tidak perlu dicentang lagi.' : '');
  $('ek-cari').value = '';
  renderPilihanKegiatan('ek-chips', r.Mulai, ekKeg, '');
  totalPilihan('ek-total', ekKeg);
  openModal('m-eventKeg');
}
$('ek-simpan').addEventListener('click', () => {
  if (ekStrategi) {
    const id = ekStrategi.ID, nama = ekStrategi['Nama Strategi'], pilih = Array.from(ekKeg);
    const cari = () => M.strategi.find((x) => String(x.ID) === String(id));
    enqueueSave({
      label: 'Pengeluaran strategi: ' + nama,
      payload: { action: 'update_strategi', id, kegiatan: pilih },
      okMsg: 'Pengeluaran "' + nama + '" tersimpan.',
      lokal: () => { const r = cari(), lama = r ? r.Kegiatan : null; if (r) r.Kegiatan = pilih.join(', '); return { lama }; },
      balik: (x) => { const r = cari(); if (r && x) r.Kegiatan = x.lama; }
    });
    closeModal('m-eventKeg');
    return;
  }
  if (!ekEvent) return;
  const ev = ekEvent, ids = Array.from(ekKeg);
  enqueueSave({
    label: 'Kegiatan event: ' + ev['Nama Event'],
    payload: { action: 'update_hasil_event_kegiatan', id: ev.ID, kegiatan: ids },
    okMsg: 'Kegiatan untuk "' + ev['Nama Event'] + '" tersimpan.',
    restore: () => bukaHubungkan(ev.ID)
  });
  closeModal('m-eventKeg');
});

// ---------- pengingat untuk PIC strategi (aturan sama dengan mkt_pengingatKeys_ di Marketing.gs) ----------
function pengingatMkt(uid) {
  if (!uid) return [];
  const tgl = (ms) => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const hariIni = todayStr(), batasHasil = tgl(Date.now() - 2 * 86400000);
  const chEvent = new Set(), punyaHasil = new Set();
  M.hasil_event.forEach((e) => {
    splitList(e.Channel).forEach((c) => chEvent.add(c.toLowerCase()));
    if (e.Strategi) punyaHasil.add(String(e.Strategi).trim().toLowerCase());
  });
  const out = [];
  M.strategi.forEach((r) => {
    const selesai = String(r.Selesai || '');
    if (!r.ID || !/^\d{4}-\d{2}-\d{2}$/.test(selesai)) return;
    if (!String(r.PIC || '').split(',').some((p) => picKey(p) === uid)) return;
    if (r.Status === 'Jalan' && selesai < hariIni) out.push({ jenis: 'selesai', r });
    const isEvent = splitList(r.Channel).some((c) => { c = c.toLowerCase(); return c.indexOf('komunitas') === 0 || chEvent.has(c); });
    if (r.Status !== 'Ide' && isEvent && selesai <= batasHasil && !punyaHasil.has(String(r['Nama Strategi'] || '').trim().toLowerCase())) out.push({ jenis: 'hasil', r });
  });
  return out;
}
function renderPengingat() {
  const list = pengingatMkt(myUid());
  const box = $('mktIngat');
  box.hidden = !list.length;
  if (!list.length) { box.innerHTML = ''; return; }
  box.innerHTML = '<b>Pengingat untukmu</b>' + list.map((x) => {
    const nama = zEsc(x.r['Nama Strategi'] || ''), id = zEsc(x.r.ID);
    return x.jenis === 'selesai'
      ? `<div class="ingat-baris"><span>Strategi <b>${nama}</b> sudah lewat tanggal selesai (${mktDate(x.r.Selesai)}) tapi masih <i>Jalan</i>.</span>
          <button type="button" class="btn" data-id="${id}" onclick="setStrategiStatus(this.dataset.id, 'Selesai')">Tandai Selesai</button></div>`
      : `<div class="ingat-baris"><span>Strategi <b>${nama}</b> selesai ${mktDate(x.r.Selesai)}, hasil event-nya belum diisi.</span>
          <button type="button" class="btn green" data-nama="${nama}" onclick="isiHasilUntuk(this.dataset.nama)">Isi hasil event</button></div>`;
  }).join('');
}
function isiHasilUntuk(namaStrategi) {
  showView('event');
  openEvent();
  $('e-strategi').value = namaStrategi;
}

// ---------- render ----------
function renderMarketing() {
  const note = $('mktNote');
  if (M.ada) {
    note.style.display = 'none';
  } else {
    note.textContent = 'Apps Script belum punya modul marketing (hook di Code.gs belum dipasang atau belum redeploy).';
    note.style.display = 'block';
  }
  fillMktFilters();
  renderPengingat();
  renderStrategi();
  renderEvents();
  if (typeof renderSeeding === 'function') renderSeeding();
}

function fillMktFilters() {
  const fill = (id, all, list) => {
    const cur = $(id).value;
    $(id).innerHTML = '<option value="">' + all + '</option>' + list.map((x) => '<option>' + zEsc(x) + '</option>').join('');
    if (list.indexOf(cur) !== -1) $(id).value = cur;
  };
  fill('fLane', 'Semua Lane', M.lane);
  fill('fChannel', 'Semua Channel', M.channel);
}

function renderStrategi() {
  const fl = $('fLane').value, fc = $('fChannel').value, fs = $('fStatus').value;
  const q = $('fSearch').value.trim().toLowerCase();
  const rows = M.strategi.filter((r) => {
    if (fl && splitList(r.Lane).indexOf(fl) === -1) return false;
    if (fc && splitList(r.Channel).indexOf(fc) === -1) return false;
    if (fs && r.Status !== fs) return false;
    if (q && !((r['Nama Strategi'] || '') + ' ' + (r['Pesan Inti'] || '')).toLowerCase().includes(q)) return false;
    return true;
  }).sort((a, b) => String(b.Mulai || '').localeCompare(String(a.Mulai || '')) || String(b['Dicatat Pada'] || '').localeCompare(String(a['Dicatat Pada'] || '')));   // terbaru di atas

  $('countS').textContent = rows.length + ' strategi';
  muatTugasTracker();
  if ($('btnSinkronSemua')) $('btnSinkronSemua').hidden = !isDecider();
  renderTimeline(rows.slice().sort((a, b) => String(a.Mulai || '').localeCompare(String(b.Mulai || ''))));   // garis waktu tetap urut kalender
  const biaya = strategiBisaBiaya();
  $('theadS').innerHTML = '<tr><th>Strategi</th><th>Lane</th><th>Channel</th><th>Periode</th><th>PIC</th>' + (biaya ? '<th>Biaya</th>' : '') + '<th>Status</th></tr>';
  if (!rows.length) { $('bodyS').innerHTML = '<tr><td colspan="7" class="empty">Belum ada strategi yang cocok.</td></tr>'; return; }
  $('bodyS').innerHTML = rows.map((r) => `<tr>
    <td style="max-width:300px"><b>${zEsc(r['Nama Strategi'])}</b> <button type="button" class="tgl-ubah" title="Ubah strategi" onclick="openStrategi('${zEsc(r.ID)}')">✎</button><div class="sub">${zEsc(r['Pesan Inti'])}</div></td>
    <td>${splitList(r.Lane).map((x) => `<span class="pill">${zEsc(x)}</span>`).join('')}</td>
    <td>${splitList(r.Channel).map((x) => `<span class="pill alt">${zEsc(x)}</span>`).join('')}</td>
    <td style="white-space:nowrap" id="stg-${zEsc(r.ID)}">${mktDate(r.Mulai)}${r.Selesai ? ' – ' + mktDate(r.Selesai) : ' →'} ${String(r.Kalender || '') === 'ya' ? ' <span title="Masuk Kalender Tim">📅</span>' : ''} <button type="button" class="tgl-ubah" title="Ubah tanggal / Kalender Tim (ikut ke Tracker)" onclick="ubahTanggalStrategi('${zEsc(r.ID)}')">✎</button></td>
    <td>${zEsc(picIdList(r.PIC).map((x) => picNama(x)).join(', ') || picNama(r.PIC))}</td>
    ${biaya ? selBiayaStrategi(r) : ''}<td><select data-id="${zEsc(r.ID)}" onchange="setStrategiStatus(this.dataset.id, this.value)">${MKT_STATUS.map((s) => `<option ${s === r.Status ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
  </tr>`).join('');
}

function selBiayaStrategi(r) {
  const b = biayaStrategi(r);
  return `<td style="white-space:nowrap">${b.n ? `<b>${rpEvent(b)}</b><br>` : ''}<button type="button" class="link-keg" data-id="${zEsc(r.ID)}" onclick="bukaBiayaStrategi(this.dataset.id)">${b.n ? '🔗 ' + b.n + ' pengeluaran' : '🔗 Hubungkan'}</button></td>`;
}

// ---------- garis waktu strategi ----------
let tampilanS = 'tabel';
try { if (localStorage.getItem('zerodeo_tampilan_strategi') === 'waktu') tampilanS = 'waktu'; } catch (e) { /* abaikan */ }
function setTampilanS(v) {
  tampilanS = v;
  try { localStorage.setItem('zerodeo_tampilan_strategi', v); } catch (e) { /* abaikan */ }
  terapkanTampilanS();
  if (v === 'waktu') { tlSudahGeser = false; geserKeHariIni(); }
}
function terapkanTampilanS() {
  $('wrapTabelS').hidden = tampilanS !== 'tabel';
  $('wrapWaktuS').hidden = tampilanS !== 'waktu';
  $('vsTabel').classList.toggle('on', tampilanS === 'tabel');
  $('vsWaktu').classList.toggle('on', tampilanS === 'waktu');
}
const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const hariKe = (s) => Math.round(new Date(s + 'T00:00:00Z').getTime() / 86400000);
const okTgl = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
function renderTimeline(rows) {
  terapkanTampilanS();
  const el = $('timelineS');
  const data = rows.filter((r) => okTgl(r.Mulai));
  if (!data.length) { el.innerHTML = '<div class="empty">Belum ada strategi dengan tanggal mulai.</div>'; return; }
  const today = hariKe(todayStr());
  const evBy = {};
  M.hasil_event.forEach((e) => { const k = String(e.Strategi || '').trim().toLowerCase(); if (k && okTgl(e['Tanggal Event'])) (evBy[k] = evBy[k] || []).push(e); });
  let a = Infinity, b = -Infinity;
  data.forEach((r) => {
    const m = hariKe(r.Mulai), s = okTgl(r.Selesai) ? hariKe(r.Selesai) : Math.max(m, today);
    a = Math.min(a, m); b = Math.max(b, s);
    (evBy[String(r['Nama Strategi'] || '').trim().toLowerCase()] || []).forEach((e) => { const d = hariKe(e['Tanggal Event']); a = Math.min(a, d); b = Math.max(b, d); });
  });
  a = Math.min(a, today); b = Math.max(b, today);
  // mulai dari awal bulan, akhiri di akhir bulan, minimal 2 bulan
  const awal = new Date(a * 86400000); a = hariKe(new Date(Date.UTC(awal.getUTCFullYear(), awal.getUTCMonth(), 1)).toISOString().slice(0, 10));
  const akh = new Date(b * 86400000); b = hariKe(new Date(Date.UTC(akh.getUTCFullYear(), akh.getUTCMonth() + 1, 1)).toISOString().slice(0, 10));
  if (b - a < 60) b = a + 60;
  const span = b - a, pct = (d) => ((d - a) / span * 100).toFixed(2) + '%';
  let bulan = '';
  for (let d = new Date(a * 86400000); hariKe(d.toISOString().slice(0, 10)) < b; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
    const x = hariKe(d.toISOString().slice(0, 10));
    bulan += `<span class="tl-bulan" style="left:${pct(x)}">${BULAN_PENDEK[d.getUTCMonth()]}${d.getUTCMonth() === 0 ? ' ' + d.getUTCFullYear() : ''}</span>`;
  }
  const garisHari = `<i class="tl-hari" style="left:${pct(today)}"></i>`;
  el.innerHTML = `<div class="tl-row tl-head"><div class="tl-nama"></div><div class="tl-track">${bulan}${garisHari}</div></div>` + data.map((r) => {
    const m = hariKe(r.Mulai), adaS = okTgl(r.Selesai), s = adaS ? hariKe(r.Selesai) : Math.max(m, today);
    const evs = evBy[String(r['Nama Strategi'] || '').trim().toLowerCase()] || [];
    const kelas = r.Status === 'Selesai' ? 'selesai' : r.Status === 'Jalan' ? 'jalan' : 'ide';
    const telat = r.Status === 'Jalan' && adaS && s < today;
    const hadir = evs.reduce((t, e) => t + (+e.Hadir || 0), 0), order = evs.reduce((t, e) => t + (+e['Order via Kode'] || 0), 0);
    const dots = evs.map((e) => `<i class="tl-ev" style="left:${pct(hariKe(e['Tanggal Event']))}" title="${zEsc(e['Nama Event'] || '')} · ${mktDate(e['Tanggal Event'])} · hadir ${+e.Hadir || 0}, order ${+e['Order via Kode'] || 0}"></i>`).join('');
    return `<div class="tl-row" onclick="this.classList.toggle('buka')">
      <div class="tl-nama"><b>${zEsc(r['Nama Strategi'] || '')}</b><span class="sub">${zEsc(picIdList(r.PIC).map((x) => picNama(x)).join(', ') || picNama(r.PIC))}</span></div>
      <div class="tl-track">${garisHari}
        <div class="tl-bar ${kelas}${adaS ? '' : ' terbuka'}${telat ? ' telat' : ''}" style="left:${pct(m)};width:max(6px, calc(${pct(s + 1)} - ${pct(m)}))"></div>${dots}
      </div>
      <div class="tl-info">${mktDate(r.Mulai)} – ${adaS ? mktDate(r.Selesai) : 'belum ditentukan'} · ${zEsc(r.Status || '')}${telat ? ' (lewat tanggal selesai)' : ''} ·
        ${evs.length ? evs.length + ' hasil event, hadir ' + hadir + ', order ' + order : 'belum ada hasil event'}</div>
    </div>`;
  }).join('');
  geserKeHariIni();
}
// Di layar sempit, geser garis waktu supaya garis "hari ini" terlihat (sekali per buka tampilan, tidak melawan geseran pengguna).
let tlSudahGeser = false;
function geserKeHariIni() {
  if (tlSudahGeser || tampilanS !== 'waktu') return;
  const wadah = document.querySelector('.tl-scroll'), garis = document.querySelector('#timelineS .tl-head .tl-hari');
  if (!wadah || !garis || !wadah.clientWidth || wadah.scrollWidth <= wadah.clientWidth) return;
  const x = garis.getBoundingClientRect().left - wadah.getBoundingClientRect().left + wadah.scrollLeft;
  wadah.scrollLeft = Math.max(0, x - wadah.clientWidth * 0.6);
  tlSudahGeser = true;
}

// ubah tanggal strategi di tempat (tugas Tracker-nya ikut)
function ubahTanggalStrategi(id) {
  const r = M.strategi.find((x) => String(x.ID) === String(id)), td = $('stg-' + id);
  if (!r || !td || td.querySelector('input')) return;
  const kalNow = String(r.Kalender || '') === 'ya';
  td.innerHTML = `<input type="date" value="${zEsc(r.Mulai || '')}" style="width:auto"> – <input type="date" value="${zEsc(r.Selesai || '')}" style="width:auto"> <label class="cek-kal" style="display:inline-flex"><input type="checkbox" ${kalNow ? 'checked' : ''}> Kalender Tim</label> <button type="button" class="btn green">Simpan</button>`;
  const [m, s] = td.querySelectorAll('input[type=date]'), kal = td.querySelector('input[type=checkbox]');
  td.querySelector('button').onclick = () => {
    if (!m.value) { toast('Tanggal mulai wajib diisi.', 'err'); return; }
    if (s.value && s.value < m.value) { toast('Tanggal selesai tidak boleh sebelum mulai.', 'err'); return; }
    const lama = { Mulai: r.Mulai, Selesai: r.Selesai, Kalender: r.Kalender };
    const payload = { action: 'update_strategi_tanggal', id, mulai: m.value, selesai: s.value || '' };
    if (kal.checked !== kalNow) payload.kalender = kal.checked;
    enqueueSave({ label: 'Tanggal strategi: ' + r['Nama Strategi'], payload,
      okMsg: '"' + r['Nama Strategi'] + '" diperbarui (Tracker ikut).',
      lokal: () => { r.Mulai = m.value; r.Selesai = s.value || ''; r.Kalender = kal.checked ? 'ya' : 'tidak'; return lama; }, balik: (x) => { Object.assign(r, x); } });
  };
  m.focus();
}
async function setStrategiStatus(id, status) {
  try {
    const j = await zApi.post({ action: 'update_strategi_status', id: id, status: status });
    if (!j.ok) throw new Error(j.error || 'Gagal');
    zApi.post({ action: 'kirim_kabar' }).catch(() => {});   // tugas Tracker-nya ikut berubah (di belakang)
    load();
  } catch (e) {
    toast('Gagal ubah status: ' + e.message, 'err');
    load();
  }
}

function renderEvents() {
  const ev = M.hasil_event;
  const uang = !isMarketingOnly();   // peran marketing tidak melihat biaya
  $('theadSum').innerHTML = '<tr><th>Channel</th><th>Event</th><th>Hadir</th><th>Coba</th><th>Tanya beli</th><th>Order</th><th>UGC</th><th>Order / Hadir</th>' +
    (uang ? '<th>Biaya</th><th>Biaya / order</th>' : '') + '</tr>';
  $('theadE').innerHTML = '<tr><th>Tanggal</th><th>Event</th><th>Channel</th><th>Komunitas</th><th>Kode</th><th>Hadir</th><th>Coba</th><th>Tanya</th><th>Order</th><th>UGC</th>' +
    (uang ? '<th>Biaya</th><th>Biaya / hadir</th><th>Biaya / order</th><th></th>' : '') + '</tr>';
  $('secStrat').hidden = !uang || !ev.length;
  if (!ev.length) {
    $('bodySum').innerHTML = '<tr><td colspan="10" class="empty">Belum ada hasil event.</td></tr>';
    $('bodyE').innerHTML = '<tr><td colspan="14" class="empty">Belum ada hasil event.</td></tr>';
    return;
  }
  const g = {}, gs = {};
  ev.forEach((e) => {
    const b = uang ? biayaEvent(e) : { rp: 0, est: false, ada: false };
    const k = e.Channel || '(tanpa channel)';
    const a = g[k] || (g[k] = { n: 0, h: 0, c: 0, t: 0, o: 0, u: 0, rp: 0, est: false, oBiaya: 0 });
    a.n++; a.h += +e.Hadir || 0; a.c += +e['Coba Produk'] || 0;
    a.t += +e['Tanya Beli Di Mana'] || 0; a.o += +e['Order via Kode'] || 0; a.u += +e['Konten UGC'] || 0;
    if (b.ada) { a.rp += b.rp; a.est = a.est || b.est; a.oBiaya += +e['Order via Kode'] || 0; }
    const sk = e.Strategi || '(tanpa strategi)';
    const s2 = gs[sk] || (gs[sk] = { n: 0, h: 0, o: 0, rp: 0, est: false, hBiaya: 0, oBiaya: 0 });
    s2.n++; s2.h += +e.Hadir || 0; s2.o += +e['Order via Kode'] || 0;
    if (b.ada) { s2.rp += b.rp; s2.est = s2.est || b.est; s2.hBiaya += +e.Hadir || 0; s2.oBiaya += +e['Order via Kode'] || 0; }
  });
  $('bodySum').innerHTML = Object.keys(g).sort((x, y) => g[y].o - g[x].o).map((k) => {
    const a = g[k];
    return `<tr><td><b>${zEsc(k)}</b></td><td class="num">${a.n}</td><td class="num">${a.h}</td><td class="num">${a.c}</td>
      <td class="num">${a.t}</td><td class="num">${a.o}</td><td class="num">${a.u}</td>
      <td class="num">${a.h ? (a.o / a.h * 100).toFixed(1) + '%' : '-'}</td>` +
      (uang ? `<td class="num">${a.rp ? (a.est ? '<span class="biaya-est">≈</span>' : '') + fmtRupiah(a.rp) : '-'}</td><td class="num">${perOrang(a.rp, a.oBiaya, a.est)}</td>` : '') + '</tr>';
  }).join('');
  if (uang) {
    // biaya per hadir/order hanya dari event yang biayanya diketahui (sudah ditautkan ke kegiatan)
    $('bodyStrat').innerHTML = Object.keys(gs).sort((x, y) => gs[y].o - gs[x].o).map((k) => {
      const a = gs[k];
      return `<tr><td><b>${zEsc(k)}</b></td><td class="num">${a.n}</td><td class="num">${a.h}</td><td class="num">${a.o}</td>
        <td class="num">${a.rp ? (a.est ? '<span class="biaya-est">≈</span>' : '') + fmtRupiah(a.rp) : '-'}</td>
        <td class="num">${perOrang(a.rp, a.hBiaya, a.est)}</td><td class="num">${perOrang(a.rp, a.oBiaya, a.est)}</td></tr>`;
    }).join('');
  }

  $('bodyE').innerHTML = ev.slice().sort((a, b) => String(b['Tanggal Event'] || '').localeCompare(String(a['Tanggal Event'] || ''))).map((e) => {
    const b = uang ? biayaEvent(e) : null;
    return `<tr>
    <td style="white-space:nowrap">${mktDate(e['Tanggal Event'])}</td><td>${zEsc(e['Nama Event'])}</td><td>${zEsc(e.Channel)}</td>
    <td>${zEsc(e['Nama Komunitas'])}</td><td>${zEsc(e['Kode Voucher'])}</td>
    <td class="num">${+e.Hadir || 0}</td><td class="num">${+e['Coba Produk'] || 0}</td>
    <td class="num">${+e['Tanya Beli Di Mana'] || 0}</td><td class="num">${+e['Order via Kode'] || 0}</td>
    <td class="num">${+e['Konten UGC'] || 0}</td>` +
    (uang ? `<td class="num">${rpEvent(b)}</td><td class="num">${b.ada ? perOrang(b.rp, +e.Hadir || 0, b.est) : '-'}</td>
    <td class="num">${b.ada ? perOrang(b.rp, +e['Order via Kode'] || 0, b.est) : '-'}</td>
    <td><button type="button" class="link-keg" data-id="${zEsc(e.ID)}" onclick="bukaHubungkan(this.dataset.id)">${b.ada ? '🔗 ' + b.n + ' kegiatan' : '🔗 Hubungkan'}</button></td>` : '') + '</tr>';
  }).join('');
}

// ---------- popup: strategi baru ----------
const sOpts = { lane: [], channel: [] };
const sSel = { lane: new Set(), channel: new Set() };

function cleanLabel(s) { return String(s || '').replace(/,/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60); }

function renderChips(kind) {
  $('s-' + kind + 'Chips').innerHTML = sOpts[kind].map((o, i) =>
    `<label class="chip ${sSel[kind].has(o) ? 'on' : ''}"><input type="checkbox" data-kind="${kind}" data-i="${i}" ${sSel[kind].has(o) ? 'checked' : ''}>${zEsc(o)}</label>`
  ).join('') || '<span class="sub">Belum ada pilihan, tambah di bawah.</span>';
}

$('m-strategi').addEventListener('change', (e) => {
  const t = e.target;
  if (t.matches && t.matches('input[data-kind]')) {
    const k = t.dataset.kind, o = sOpts[k][+t.dataset.i];
    if (t.checked) sSel[k].add(o); else sSel[k].delete(o);
    renderChips(k);
  }
});

function addNewLabel(kind) {
  const inp = $('s-' + kind + 'New'), c = cleanLabel(inp.value);
  if (!c) return;
  const ex = sOpts[kind].find((o) => o.toLowerCase() === c.toLowerCase());
  const use = ex || c;
  if (!ex) sOpts[kind].push(c);
  sSel[kind].add(use);
  inp.value = '';
  renderChips(kind);
}
$('m-strategi').querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => addNewLabel(b.dataset.add)));
['lane', 'channel'].forEach((k) => $('s-' + k + 'New').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); addNewLabel(k); }
}));

let sEdit = null;   // id strategi yang sedang diubah (null = baru)
function openStrategi(editId) {
  if (!mktReady()) return;
  const r = editId ? M.strategi.find((x) => String(x.ID) === String(editId)) : null;
  sEdit = r ? r.ID : null;
  $('strategiForm').reset();
  clearErrors($('strategiForm'));
  setMsg($('s-msg'), '', '');
  sOpts.lane = M.lane.slice();
  sOpts.channel = M.channel.slice();
  sSel.lane.clear(); sSel.channel.clear();
  $('s-mulai').value = todayStr();
  sKeg.clear();
  $('s-kalender').checked = true; $('s-tugas').value = ''; $('s-dariTracker').hidden = true;
  const me = myUid(); picChips('s-pic', me && TIM.some((t) => t.id === me) ? [me] : []);
  if (r) {
    $('s-nama').value = r['Nama Strategi'] || ''; $('s-pesan').value = r['Pesan Inti'] || '';
    $('s-mulai').value = r.Mulai || ''; $('s-selesai').value = r.Selesai || ''; $('s-status').value = r.Status || 'Ide';
    $('s-kalender').checked = String(r.Kalender || '') === 'ya';
    splitList(r.Lane).forEach((x) => { if (sOpts.lane.indexOf(x) === -1) sOpts.lane.push(x); sSel.lane.add(x); });
    splitList(r.Channel).forEach((x) => { if (sOpts.channel.indexOf(x) === -1) sOpts.channel.push(x); sSel.channel.add(x); });
    picChips('s-pic', picIdList(r.PIC));
    idsKegiatan(r).forEach((x) => sKeg.add(x));
  }
  tampilKegStrategi();
  $('m-strategi').querySelector('h3').textContent = r ? 'Ubah strategi' : 'Strategi baru';
  $('s-submit').textContent = r ? 'Simpan perubahan' : 'Simpan strategi';
  renderChips('lane'); renderChips('channel');
  openModal('m-strategi');
}
// ---------- tugas Tracker di project Zerodeo: tampil di sini, bisa "dijadikan strategi" untuk didetailkan ----------
let tugasTracker = [], tugasTrackerAt = 0;
async function muatTugasTracker() {
  if (Date.now() - tugasTrackerAt < 60000) return renderDariTracker();
  tugasTrackerAt = Date.now();
  try { const r = await zApi.post({ action: 'tugas_tracker' }); tugasTracker = (r && r.ok && Array.isArray(r.tugas)) ? r.tugas : []; } catch (e) { tugasTracker = []; }
  renderDariTracker();
}
function renderDariTracker() {
  const el = $('dariTracker'); if (!el) return;
  const terpakai = new Set();   // tugas yang sudah jadi strategi tidak dikirim lagi oleh Hub, jadi cukup tampilkan semuanya
  const list = tugasTracker.filter((t) => !terpakai.has(t.id));
  el.hidden = !list.length;
  if (!list.length) return;
  el.innerHTML = '<h4>📋 Tugas dari Tracker untuk Marketing · ' + list.length + '</h4>' + list.slice(0, 8).map((t) => `<div class="dt"><span><b>${zEsc(t.judul)}</b><span class="sub"> · ${zEsc(t.pic_nama || '')} · ${mktDate(t.mulai)}${t.deadline !== t.mulai ? ' – ' + mktDate(t.deadline) : ''} · ${zEsc(t.status)}</span></span>
    <span class="dt-aksi"><button type="button" onclick="jadikanStrategi('${zEsc(t.id)}')">Jadikan strategi</button><button type="button" class="dt-x" title="Bukan untuk Marketing (tugasnya tetap di Tracker)" onclick="tolakTugasTracker('${zEsc(t.id)}')">✕</button></span></div>`).join('') + (list.length > 8 ? `<div class="sub">…dan ${list.length - 8} lagi</div>` : '');
}
// sekali jalan: strategi & seeding aktif yang dibuat sebelum ada sinkron ikut masuk Tracker (tidak masuk Kalender Tim)
async function sinkronSemua(btn) {
  if (btn.dataset.y !== '1') { btn.dataset.y = '1'; btn.textContent = 'Yakin? Kirim semua yang aktif'; setTimeout(() => { if (btn.dataset.y === '1') { btn.dataset.y = ''; btn.textContent = '⟳ Sinkronkan ke Tracker'; } }, 5000); return; }
  btn.dataset.y = ''; btn.disabled = true; btn.textContent = '⏳ Mengirim ke Tracker…';
  try {
    const r = await zApi.post({ action: 'sinkron_semua' });
    if (!r.ok) throw new Error(r.error || 'Gagal');
    toast(r.message || 'Terkirim ke Tracker.');
    load();
  } catch (e) { toast('Gagal sinkron: ' + e.message, 'err'); }
  btn.disabled = false; btn.textContent = '⟳ Sinkronkan ke Tracker';
}
// ✕: siapa pun boleh menolak (tugasnya tetap di Tracker; bisa dicentang lagi di sana)
async function tolakTugasTracker(id) {
  const t = tugasTracker.find((x) => x.id === id); if (!t) return;
  tugasTracker = tugasTracker.filter((x) => x.id !== id); renderDariTracker();
  try {
    const r = await zApi.post({ action: 'tolak_tugas_tracker', id });
    if (!r.ok) throw new Error(r.error || 'Gagal');
    toast(r.message || 'Disembunyikan dari Marketing.');
  } catch (e) { tugasTracker.push(t); renderDariTracker(); toast('Gagal: ' + e.message, 'err'); }
}
function jadikanStrategi(id) {
  const t = tugasTracker.find((x) => x.id === id); if (!t) return;
  openStrategi();
  $('s-nama').value = t.judul; $('s-mulai').value = t.mulai; $('s-selesai').value = t.deadline !== t.mulai ? t.deadline : '';
  picChips('s-pic', t.pic || []);
  $('s-status').value = t.status === 'Jalan' || t.status === 'Review' ? 'Jalan' : 'Ide';
  $('s-kalender').checked = t.kalender !== false; $('s-tugas').value = t.id;
  $('s-dariTracker').hidden = false; $('s-dariTracker').textContent = 'Dari tugas Tracker "' + t.judul + '": lengkapi pesan inti, lane, dan channel. Tugasnya di Tracker ikut tertaut (tidak dobel).';
  $('s-pesan').focus();
}

$('strategiForm').addEventListener('submit', (e) => {
  e.preventDefault();
  setMsg($('s-msg'), '', '');
  clearErrors($('strategiForm'));
  const v = {
    nama: $('s-nama').value.trim(), pesan: $('s-pesan').value.trim(),
    mulai: $('s-mulai').value, selesai: $('s-selesai').value, pic: ambilPics('s-pic'), status: $('s-status').value
  };
  let ok = true;
  const bad = (id) => { $(id).classList.add('show'); ok = false; };
  if (!v.nama) bad('err-s-nama');
  if (!v.pesan) bad('err-s-pesan');
  if (!sSel.lane.size) bad('err-s-lane');
  if (!sSel.channel.size) bad('err-s-channel');
  if (!v.mulai) bad('err-s-mulai');
  if (v.selesai && v.mulai && v.selesai < v.mulai) bad('err-s-selesai');
  if (!v.pic.length) bad('err-s-pic');
  if (!ok) return;

  const lane = Array.from(sSel.lane), channel = Array.from(sSel.channel);
  const keg = $('s-kegWrap').hidden ? null : Array.from(sKeg);   // null = tidak dikirim (tautan lama tidak disentuh)
  const snap = snapshotForm($('strategiForm'));
  if (sEdit) {
    const id = sEdit, r = M.strategi.find((x) => String(x.ID) === String(id)) || {};
    const payload = { action: 'update_strategi', id, nama: v.nama, pesan: v.pesan, lane, channel, mulai: v.mulai, selesai: v.selesai || '', pic: v.pic, status: v.status, kalender: $('s-kalender').checked };
    if (keg && keg.join(', ') !== idsKegiatan(r).join(', ')) payload.kegiatan = keg;
    const lama = Object.assign({}, r);
    enqueueSave({ label: 'Ubah strategi: ' + v.nama, payload, okMsg: 'Strategi "' + v.nama + '" diperbarui (tugas Tracker ikut).',
      lokal: () => { Object.assign(r, { 'Nama Strategi': v.nama, 'Pesan Inti': v.pesan, Lane: lane.join(', '), Channel: channel.join(', '), Mulai: v.mulai, Selesai: v.selesai || '', PIC: v.pic.join(', '), Status: v.status, Kalender: $('s-kalender').checked ? 'ya' : 'tidak' }); if (payload.kegiatan) r.Kegiatan = keg.join(', '); return lama; },
      balik: (x) => { Object.keys(r).forEach((k) => delete r[k]); Object.assign(r, x); } });
    sEdit = null; $('strategiForm').reset(); sSel.lane.clear(); sSel.channel.clear();
    closeModal('m-strategi');
    return;
  }
  const tugasId = $('s-tugas').value;
  if (tugasId) { tugasTracker = tugasTracker.filter((t) => t.id !== tugasId); renderDariTracker(); }
  enqueueSave({
    label: 'Strategi: ' + v.nama,
    payload: { action: 'add_strategi', nama: v.nama, pesan: v.pesan, lane: lane, channel: channel,
      mulai: v.mulai, selesai: v.selesai || null, pic: v.pic, status: v.status, kalender: $('s-kalender').checked, tugas_id: tugasId || undefined, kegiatan: keg && keg.length ? keg : undefined },
    okMsg: 'Strategi "' + v.nama + '" tersimpan. Lane/channel baru otomatis masuk daftar untuk semua orang.',
    restore: () => {
      openStrategi(); restoreForm(snap);
      lane.forEach((x) => { if (sOpts.lane.indexOf(x) === -1) sOpts.lane.push(x); sSel.lane.add(x); });
      channel.forEach((x) => { if (sOpts.channel.indexOf(x) === -1) sOpts.channel.push(x); sSel.channel.add(x); });
      renderChips('lane'); renderChips('channel');
      (keg || []).forEach((x) => sKeg.add(x)); tampilKegStrategi();
    }
  });
  $('strategiForm').reset(); sSel.lane.clear(); sSel.channel.clear();
  closeModal('m-strategi');
});

// ---------- popup: hasil event ----------
function openEvent() {
  if (!mktReady()) return;
  $('eventForm').reset();
  clearErrors($('eventForm'));
  setMsg($('e-msg'), '', '');
  $('e-tanggal').value = todayStr();
  $('e-channel').innerHTML = '<option value="">Pilih channel…</option>' + M.channel.map((c) => '<option>' + zEsc(c) + '</option>').join('');
  $('e-strategi').innerHTML = '<option value="">-</option>' + M.strategi.map((s) => '<option>' + zEsc(s['Nama Strategi']) + '</option>').join('');
  eKeg.clear();
  $('e-kegCari').value = '';
  $('e-kegWrap').hidden = isMarketingOnly() || !kegiatanData.length;
  if (!$('e-kegWrap').hidden) renderPilihanKegiatan('e-kegChips', $('e-tanggal').value, eKeg, '');
  openModal('m-event');
}

$('eventForm').addEventListener('submit', (e) => {
  e.preventDefault();
  setMsg($('e-msg'), '', '');
  clearErrors($('eventForm'));
  const channel = $('e-channelNew').value.trim() || $('e-channel').value;
  let ok = true;
  const bad = (id) => { $(id).classList.add('show'); ok = false; };
  if (!$('e-nama').value.trim()) bad('err-e-nama');
  if (!$('e-tanggal').value) bad('err-e-tanggal');
  if (!$('e-pic').value) bad('err-e-pic');
  if (!channel) bad('err-e-channel');
  if (!ok) return;

  const namaEvent = $('e-nama').value.trim();
  const snap = snapshotForm($('eventForm'));
  enqueueSave({
    label: 'Hasil event: ' + namaEvent,
    payload: {
      action: 'add_hasil_event', nama: namaEvent, tanggal: $('e-tanggal').value, channel: channel,
      komunitas: $('e-komunitas').value.trim(), kode: $('e-kode').value.trim(),
      hadir: $('e-hadir').value, coba: $('e-coba').value, tanya: $('e-tanya').value, order: $('e-order').value, ugc: $('e-ugc').value,
      strategi: $('e-strategi').value, pic: $('e-pic').value,
      kegiatan: isMarketingOnly() ? [] : Array.from(eKeg)
    },
    okMsg: 'Hasil event "' + namaEvent + '" tersimpan.',
    restore: () => { openEvent(); restoreForm(snap); }
  });
  $('eventForm').reset();
  closeModal('m-event');
});

// ---------- Lane & channel: tambah / ganti nama / sembunyikan (tanpa harus membuat strategi) ----------
function openLabel() {
  if (!mktReady()) return;
  renderLabel();
  openModal('m-label');
}
function renderLabel() {
  const boleh = isDecider();
  const sem = M.labelSembunyi || { lane: [], channel: [] };
  const bagian = (jenis, judul, list, hidden) => `<h4 style="margin:14px 0 6px">${judul}</h4>
    <div class="lbl-list">${list.map((x) => `<div class="lbl-row"><span>${zEsc(x)}</span>${boleh ? `<span><button type="button" onclick="lblGanti('${jenis}', ${zEsc(JSON.stringify(x))})">✎ Ganti nama</button><button type="button" onclick="lblKirim('${jenis}','sembunyi',${zEsc(JSON.stringify(x))})">Sembunyikan</button></span>` : ''}</div>`).join('') || '<div class="sub">Belum ada.</div>'}
    ${hidden.length ? `<div class="sub" style="margin-top:6px">Disembunyikan: ${hidden.map((x) => boleh ? `<button type="button" class="lbl-chip" onclick="lblKirim('${jenis}','tampil',${zEsc(JSON.stringify(x))})">${zEsc(x)} ↺</button>` : zEsc(x)).join(' ')}</div>` : ''}</div>
    <div class="lbl-add"><input type="text" id="lbl-baru-${jenis}" placeholder="${jenis === 'lane' ? 'Lane baru, mis. Kids Fresh' : 'Channel baru, mis. YouTube'}" maxlength="60"><button type="button" class="btn green" onclick="lblTambah('${jenis}')">+ Tambah</button></div>`;
  $('lbl-isi').innerHTML = bagian('lane', 'Lane', M.lane, sem.lane || []) + bagian('channel', 'Channel', M.channel, sem.channel || []) +
    (boleh ? '' : '<div class="sub" style="margin-top:10px">Ganti nama dan sembunyikan hanya untuk approver / admin.</div>');
}
function lblKirim(jenis, op, nama, baru) {
  const label = jenis === 'lane' ? 'Lane' : 'Channel';
  enqueueSave({ label: label + ': ' + nama, payload: { action: 'atur_label', jenis, op, nama, baru: baru || '' },
    okMsg: label + ' "' + nama + '" ' + ({ tambah: 'ditambahkan', sembunyi: 'disembunyikan', tampil: 'ditampilkan lagi', ganti: '→ "' + baru + '"' }[op]) + '.' });
  closeModal('m-label');
}
function lblTambah(jenis) {
  const v = $('lbl-baru-' + jenis).value.replace(/,/g, ' ').trim();
  if (!v) { toast('Tulis dulu namanya.', 'err'); return; }
  lblKirim(jenis, 'tambah', v);
}
function lblGanti(jenis, nama) {
  const baru = (window.prompt('Ganti nama "' + nama + '" jadi:', nama) || '').replace(/,/g, ' ').trim();
  if (!baru || baru === nama) return;
  lblKirim(jenis, 'ganti', nama, baru);
}
