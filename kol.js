// Tab Marketing → Seeding → KOL: kreator yang sudah Deal, dibaca langsung dari Sheet List Affiliate setiap tab dibuka (Kol.gs).
// Hanya untuk dilihat: tidak menyentuh seeding sampel, tidak disimpan di perangkat, tidak ada aksi simpan.
let isiSeeding = 'sampel';   // 'sampel' | 'kol'
let kolData = null;          // null = belum pernah terbaca
let kolKurang = [];
let kolError = '';
let kolMemuat = false;
let kolFilter = 'semua';
let kolWaktu = '';

function setIsiSeeding(v) {
  isiSeeding = v === 'kol' ? 'kol' : 'sampel';
  $('sgSampel').classList.toggle('on', isiSeeding === 'sampel');
  $('sgKol').classList.toggle('on', isiSeeding === 'kol');
  $('isiSampel').hidden = isiSeeding !== 'sampel';
  $('isiKol').hidden = isiSeeding !== 'kol';
  bukaTabKol();
}
// dipanggil showView('seeding') dan pilihan Sampel | KOL
function bukaTabKol() { if (isiSeeding === 'kol') muatKol(); }

async function muatKol() {
  if (kolMemuat) return;
  kolMemuat = true; kolError = '';
  renderKol();
  try {
    // menumpang aksi tugas_tracker: Apps Script lama menjawabnya tanpa daftar kol (aksi baru akan dianggap tambah kegiatan)
    const r = await zApi.post({ action: 'tugas_tracker', baca: 'kol' });
    if (r && r.ok && Array.isArray(r.kol)) {
      kolData = r.kol; kolKurang = r.kurang || [];
      kolWaktu = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    } else kolError = r && r.kol_error ? r.error : r && r.error === 'unauthorized' ? 'Sesi tidak dikenali. Buka lagi dari Hub.' : 'Apps Script Zerodeo belum mengenal tab KOL. Pasang Kol.gs, Marketing.gs, dan Hub.gs terbaru.';
  } catch (e) { kolError = 'Gagal membaca List Affiliate: ' + (e.message || e); }
  kolMemuat = false;
  renderKol();
}

const kolAngka = (n) => (n === null || n === undefined ? '–' : Number(n).toLocaleString('id-ID'));
const kolBadge = (k) => `<span class="badge ${k.link.length ? 'selesai' : 'diajukan'}">${k.link.length ? 'Sudah upload' : 'Belum upload'}</span>`;
const kolTgl = (t) => { const d = /^\d{4}-\d{2}-\d{2}$/.test(t || '') ? new Date(t + 'T00:00:00') : null; return d ? d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; };
function kolAkun(k) {
  const satu = (nm, akun, f) => (akun || f !== null ? zEsc(nm + (akun ? ' @' + akun : '') + (f !== null ? ' · ' + kolAngka(f) : '')) : '');
  return [satu('IG', k.ig, k.ig_followers), satu('TikTok', k.tt, k.tt_followers)].filter(Boolean).join('<br>') || 'Akun belum diisi';
}

function renderKol() {
  $('kolMuat').disabled = kolMemuat;
  $('kolWaktu').textContent = kolMemuat ? 'Membaca…' : kolWaktu ? 'Dibaca ' + kolWaktu : '';
  const catatan = kolError || (kolKurang.length ? 'Kolom ini tidak ketemu di List Affiliate: ' + kolKurang.join(', ') + '.' : '');
  $('kolNote').hidden = !catatan;
  $('kolNote').textContent = kolError && kolData ? kolError + ' Yang tampil data terakhir.' : catatan;
  if (!kolData) {
    $('kolFilter').innerHTML = '';
    $('kolList').innerHTML = kolMemuat ? '<div class="empty">Membaca List Affiliate…</div>' : '';
    return;
  }
  const sudah = kolData.filter((k) => k.link.length).length;
  $('kolFilter').innerHTML = [['semua', 'Semua deal', kolData.length], ['belum', 'Belum upload', kolData.length - sudah], ['sudah', 'Sudah upload', sudah]]
    .map((x) => `<button type="button" class="${kolFilter === x[0] ? 'on' : ''}" onclick="kolFilter='${x[0]}';renderKol()">${x[1]} (${x[2]})</button>`).join('');
  const cari = $('kolCari').value.trim().toLowerCase().replace(/^@/, '');
  const list = kolData.map((k, i) => ({ k, i })).filter(({ k }) => (kolFilter === 'semua' || (kolFilter === 'sudah') === !!k.link.length) &&
    (!cari || (k.nama + ' ' + k.ig + ' ' + k.tt).toLowerCase().includes(cari)));
  $('kolList').innerHTML = list.map(({ k, i }) => {
    const h = k.h14 && k.h14.views !== null ? ['H+14', k.h14.views] : k.h7 && k.h7.views !== null ? ['H+7', k.h7.views] : null;
    return `<button type="button" class="sd-card" onclick="bukaKol(${i})">
      <div class="t"><span>${zEsc(k.nama || '@' + (k.ig || k.tt))}</span>${kolBadge(k)}</div>
      <div class="m">${kolAkun(k)}</div>
      <div class="kol-sow">${k.sow ? zEsc(k.sow.replace(/\n/g, ', ')) : '<span class="sub">SOW belum diisi</span>'}</div>
      ${k.link.length ? `<div class="sd-angka">${k.tanggal ? `<span>Upload ${kolTgl(k.tanggal)}</span>` : ''}<span>${k.link.length} link</span>${h ? `<span><b>${kolAngka(h[1])}</b> views ${h[0]}</span>` : ''}</div>` : ''}
    </button>`;
  }).join('') || `<div class="empty">${kolData.length ? 'Tidak ada KOL yang cocok.' : 'Belum ada KOL dengan Respon "Deal" di List Affiliate.'}</div>`;
}

function bukaKol(i) {
  const k = kolData && kolData[i];
  if (!k) return;
  const sek = (j, isi) => `<div class="kol-sek"><div class="j">${j}</div><div class="isi">${isi || '<span class="sub">Belum diisi</span>'}</div></div>`;
  const jenis = [k.ig_jenis && 'IG: ' + k.ig_jenis, k.tt_jenis && 'TikTok: ' + k.tt_jenis].filter(Boolean);
  const hitung = {}, total = {};
  k.link.forEach((l) => { total[l.situs] = (total[l.situs] || 0) + 1; });
  const link = k.link.map((l) => { hitung[l.situs] = (hitung[l.situs] || 0) + 1;
    return `<a class="btn ghost" href="${zEsc(l.url)}" target="_blank" rel="noopener noreferrer">${zEsc(l.situs)}${total[l.situs] > 1 ? ' ' + hitung[l.situs] : ''} ↗</a>`; }).join('');
  const baris = (nm, h) => `<tr><td>${nm}</td>${['views', 'komen', 'like', 'simpan', 'share'].map((x) => `<td>${kolAngka(h ? h[x] : null)}</td>`).join('')}</tr>`;
  $('kd-judul').innerHTML = zEsc(k.nama || '@' + (k.ig || k.tt)) + ' ' + kolBadge(k);
  $('kd-isi').innerHTML = `<div class="sub kol-akun">${kolAkun(k)}</div>` +
    (k.nyasar ? '<div class="note">SOW atau produknya disembunyikan karena isinya tampak seperti alamat, nomor, atau harga. Rapikan di List Affiliate.</div>' : '') +
    sek('SOW', zEsc(k.sow)) + sek('Jenis konten', zEsc(jenis.join('\n'))) + sek('Produk yang dikirim', zEsc(k.produk)) +
    `<div class="kol-sek"><div class="j">Link upload${k.tanggal ? ' · ' + kolTgl(k.tanggal) : ''}</div>${link ? `<div class="kol-link">${link}</div>` : '<span class="sub">Belum ada</span>'}</div>` +
    `<div class="kol-sek"><div class="j">Hasil</div><table class="kol-angka"><thead><tr><th></th><th>Views</th><th>Komen</th><th>Like</th><th>Simpan</th><th>Share</th></tr></thead><tbody>${baris('H+7', k.h7)}${baris('H+14', k.h14)}</tbody></table></div>`;
  openModal('m-kol');
  $('m-kol').querySelector('.modal-box').scrollTop = 0;
}
