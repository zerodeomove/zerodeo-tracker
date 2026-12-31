# Zerodeo — Tracker Kegiatan & Budgeting

Internal tool buat tim Zerodeo mencatat kegiatan dan budgeting launch, plus proses
approve/reject oleh approver (Lemon). Ada juga modul marketing (strategi, lane, channel,
hasil event).

## Masuk dan peran (login sekali lewat Hub)

Zerodeo **tidak punya form login sendiri**. Masuk lewat **Hub Pinggiran**: login sekali di Hub, klik kartu
Zerodeo, dan Hub menyerahkan token bertanda tangan lewat fragment URL (`#t=...`). Halaman membacanya,
menyimpannya di perangkat, lalu langsung menghapusnya dari alamat. Kalau dibuka tanpa token (atau token
habis, 12 jam), muncul layar **"Masuk lewat Hub"** dengan tautan ke Hub.

Daftar orang dan peran dikelola di Hub (menu Tim). Peran di Zerodeo:

| Peran | Boleh |
|---|---|
| **anggota** | mencatat kegiatan, tandai ditransfer, catat dana, lengkapi + nota; mengubah/membatalkan kegiatan yang **belum** diputuskan |
| **approver** (Lemon) | semua di atas + **Approve/Reject**, dan mengubah/membatalkan/memulihkan kegiatan yang uangnya sudah diputuskan (Approved/Ditransfer/Selesai) dan dana yang sudah dipakai |
| **admin** | sama dengan approver (cadangan) |

Tidak ada PIN approve lagi. Aturan: **tidak ada yang boleh memutuskan kegiatannya sendiri** (kegiatan Lemon
diputuskan admin, dan sebaliknya); Approve/Reject meminta konfirmasi yang menyebut item dan nominal; dan
semua aksi tulis dicatat otomatis di tab **`log_aktivitas`** (siapa, peran, aksi, ID kegiatan). Hak ini
diperiksa di **server** (Apps Script), bukan hanya disembunyikan di tampilan. Catatan: Google Sheets tidak bisa
membuat tab benar-benar tak bisa diubah; siapa pun yang punya akses edit ke Sheet tetap bisa mengubah log.

PIC disimpan sebagai **ID anggota** (`ricko`) dan ditampilkan sebagai nama. Data lama yang berisi nama
("Ricko") tetap dikenali. Daftar anggota ada di tab **`Tim`**, disinkron dari Hub (menu *Zerodeo Tools ->
Sinkron Tim dari Hub*, plus *Pasang Sinkron Harian*).

## Alur status kegiatan

- **Jalur Pengajuan:** Draft -> Siap Ajukan -> Diajukan -> (tombol Approve/Reject,
  hanya approver/admin) -> Approved -> (tombol "Tandai Ditransfer" di dashboard, isi PIC
  Transaksi + Nominal Transfer + Tgl Transfer) -> Ditransfer -> (tombol "Lengkapi"
  di dashboard, buka popup, isi Actual + foto nota) -> Selesai.
- **Jalur Fixed:** lompat approve. Begitu statusnya belum Ditransfer/Selesai, tombol
  "Tandai Ditransfer" langsung muncul di dashboard (boleh semua anggota).
- **Data lama** (kegiatan yang sudah selesai sebelum dashboard dipakai): di popup
  "Kebutuhan baru" centang **Data lama**. Yang wajib hanya Actual; Nominal transfer,
  PIC Transaksi, Tanggal (kapan dibayar), dan link nota opsional (kosong = Nominal sama
  dengan Actual, PIC Transaksi sama dengan PIC). Langsung tersimpan berstatus **Selesai**,
  dengan catatan "Data lama" di kolom Catatan. Opsi ini hanya muncul kalau Apps Script
  sudah versi terbaru.
- **Urgent:** kartu **Perlu Ditransfer** di atas tabel menghitung kegiatan berstatus
  Approved yang belum ditransfer. Kartu menyala kuning kalau ada isinya; diklik, muncul
  daftarnya (urut deadline) dengan tombol Tandai Ditransfer di tiap baris.

## Setelah menyimpan (simpan di background)

Simpan di popup mana pun (Kebutuhan, Dana, Lengkapi, Tandai Ditransfer, Bayar dari dana,
Edit, Approve/Reject, Strategi, Hasil Event) **tidak menunggu**: popup langsung menutup dan
simpan jalan di belakang layar lewat antrean, berurutan, sehingga formulir berikutnya bisa
langsung diisi. Statusnya tampil di bar tipis di paling atas layar:

- **Menyimpan…** (berputar) atau **Antre**, lalu **✓ Tersimpan**. Setelah antrean habis, data
  dimuat ulang **satu kali** otomatis.
- Baris tabel yang sedang disimpan menampilkan *menyimpan…* sebagai ganti tombol aksi.
- Kalau gagal, bar berwarna merah dengan **Coba lagi** (kirim ulang isi yang sama) dan
  **Ubah** (membuka lagi popup dengan semua isian semula). Kalau ditolak karena peran
  (bukan approver/admin) atau belum masuk lewat Hub, hanya **Ubah** yang ada.
- Menutup/me-refresh halaman saat masih ada simpan yang belum selesai memunculkan peringatan.
- Pengecualian: popup yang melaporkan hasil per baris (**Isi Actual sekaligus**, **Bayar semua
  dari dana**) tetap menunggu di depan layar supaya alasan baris yang dilewati terbaca.

Di popup **Kebutuhan baru** ada tombol **Simpan & tambah lagi**: yang tadi masuk antrean,
formulir dikosongkan (item, jumlah, nota; isian yang biasanya sama dipertahankan) untuk
data berikutnya.

Tabel kegiatan diurutkan dari yang **terbaru** di atas, dan di bawah nama item tertulis *dicatat <tanggal>* (dari kolom Tanggal Dicatat di Sheet).

**Foto atau PDF nota:** di popup Lengkapi, Data lama, dan Edit (baris Selesai) cukup pilih foto atau PDF (foto otomatis dikecilkan; PDF maksimal 3 MB) dan disimpan ke folder Drive "Zerodeo - Nota Bukti", lalu linknya terisi sendiri di kolom Nota. Link manual tetap boleh; kalau keduanya diisi, foto yang dipakai. Fitur foto di Data lama/Edit baru muncul setelah Apps Script versi terbaru di-deploy.

**Folder nota buatan sendiri (opsional):** buat folder di Drive, salin ID-nya (bagian akhir alamat folder), lalu isi di Script Property `NOTA_FOLDER_ID` (repo ini public, jadi ID tidak ditulis di kode). Kalau kosong, folder "Zerodeo - Nota Bukti" dibuat otomatis. Nota yang sudah ada tampil sebagai ikon 📎 di tabel, dan bar simpan memberi tautan "Buka nota". Kalau server menjawab sukses tapi file tidak terunggah, bar menampilkan galat.

**Isi Actual sekaligus** juga menerima foto/PDF per baris (maksimal 10 dan total ±3,4 MB sekali kirim, karena batas kiriman Vercel). Baris yang foto-nya gagal diunggah dilewati dengan alasan; baris lain tetap tersimpan.

## Rekap, filter, dan kenyamanan

- **Rekap** (tombol di sebelah + Kebutuhan): ringkasan per periode (bulan) per kategori dan per dana, plus **Unduh Excel** dengan lembar Ringkasan, Per Bulan, Per Kategori, Per Dana, dan Detail (link nota bisa diklik). Kegiatan Dibatalkan tidak dihitung; periode menurut Tanggal Dicatat (data lama = tanggal bayar). Pembuat Excel (SheetJS dari cdnjs) baru dimuat saat tombol ditekan.
- **Filter periode** (bulan) di toolbar. Pilihan filter tidak lagi kembali ke "Semua" setelah data dimuat ulang.
- **Selesai tanpa nota:** kartu "Sudah Cair, Belum Ada Nota" menampilkan jumlah kegiatan Selesai yang belum punya nota; klik untuk menyaring tabel (lepas lewat tanda × di toolbar).
- **Catat reimburse:** kartu dana yang minus ("Perlu reimburse") punya tombol **Catat reimburse**. Nominalnya masuk ke kolom **Reimburse (Rp)** (I) di tab `dana`, saldo = Nominal + Reimburse − Terpakai, dan riwayatnya dicatat di Catatan dana.
- **HP:** di layar sempit, tabel kegiatan tampil sebagai kartu per kegiatan.
- **Cepat dan selalu baru:** Apps Script menyimpan data dashboard di cache (maks 5 menit). Cache dihapus setiap ada simpan dari dashboard dan setiap ada ketikan langsung di Sheet (`onEdit`), jadi data tidak basi. Tombol **Refresh** selalu mengambil langsung. Dashboard juga memuat ulang sendiri saat tab dibuka lagi (kalau terakhir dimuat lebih dari 30 detik lalu dan tidak sedang mengisi popup).
- **Versi Apps Script:** baris "Terakhir ambil data" menampilkan versi Apps Script yang sedang melayani; kalau tidak sama dengan yang diharapkan dashboard, muncul banner kuning. Setiap kali `Code.gs` diubah, naikkan `KODE_VERSI` (Code.gs) dan `EXPECTED_VERSI` (app.js) bersamaan, lalu Deploy → Manage deployments → pensil → **New version**.

## Edit, Batalkan, Pulihkan

Tombol **Edit** ada di setiap baris tabel dan di setiap kartu dana. Tidak ada hapus
permanen; yang salah **dibatalkan** dan bisa **dipulihkan**.

- **Edit kegiatan:** item, kategori, tipe, PIC, estimasi, deadline selalu bisa diubah.
  Nominal transfer, PIC transaksi, dan tgl transfer bisa diubah kalau statusnya Ditransfer/
  Selesai (nominal tidak untuk yang dibayar dari dana); Actual dan link nota kalau Selesai.
  Status Draft/Siap Ajukan/Diajukan/Revisi/Ditolak bebas diubah; status
  **Approved/Ditransfer/Selesai hanya boleh oleh approver/admin** (untuk anggota, popup
  menampilkan penjelasan dan form terkunci). Tiap perubahan dicatat di kolom Catatan, mis.
  `Diedit 05-Okt-26: Estimasi Rp1.000.000 → Rp1.200.000`.
- **Batalkan:** di popup Edit, dua klik (alasan opsional). Status jadi **Dibatalkan** (hanya
  approver/admin kalau sebelumnya Approved/Ditransfer/Selesai). Kegiatan yang dibatalkan **tidak
  dihitung** di kartu, saldo dana, `ringkasan`, dan Perlu Ditransfer; di tabel disembunyikan
  kecuali filter Status = Dibatalkan (ada petunjuk jumlahnya).
- **Pulihkan:** buka Edit pada baris Dibatalkan, klik Pulihkan. Status kembali ke status
  sebelum dibatalkan (dibaca dari Catatan; kalau tak ada jejaknya, Draft). Hanya approver/admin
  kalau status asalnya Approved/Ditransfer/Selesai.
- **Edit dana:** nama (harus unik; kegiatan yang tertaut ikut diganti namanya), nominal,
  tanggal, PIC, catatan. Hanya approver/admin yang boleh mengubah dana yang sudah dipakai kegiatan.

## Dana (transfer bulk)

Untuk kasus satu transfer besar yang dipakai membayar banyak kebutuhan (misalnya modal
Rp11.280.000 yang dibelanjakan satu-satu, ada yang lebih murah atau lebih mahal dari
rencana):

1. Catat transfernya sekali lewat **+ Dana** (nama, nominal, tanggal, PIC penerima).
2. Di popup **Kebutuhan baru** pilih **Dibayar dari dana**. Kebutuhan itu tidak perlu
   approve/transfer sendiri (uangnya sudah ada), jadi langsung berstatus **Ditransfer**
   dengan jalur **Dana**, tinggal **Lengkapi** dengan Actual dan nota. Kebutuhan dari dana
   tidak punya Nominal Transfer sendiri supaya tidak terhitung dua kali.
3. Kartu dana menampilkan: dana, **terpakai** (total Actual kebutuhan tertaut), **saldo**
   (dana dikurangi terpakai), serta **rencana belum jalan** (estimasi kebutuhan yang belum
   selesai) dan **sisa bebas** (saldo dikurangi rencana). Pengeluaran yang lebih mahal atau
   tak terduga otomatis mengurangi saldo; kalau melebihi dana, tampil **Perlu reimburse** merah (selisih yang ditalangi dulu).
   Klik kartu dana untuk menyaring tabel ke kebutuhan dari dana itu.
4. Kartu **Sudah Cair, Belum Ada Nota** ikut menghitung saldo dana.
5. **Pengajuan yang sudah ada** (sudah Approved, lalu uangnya ternyata datang sebagai
   dana bulk): klik **Bayar dari dana** di barisnya (di tabel atau di daftar Perlu
   Ditransfer) dan pilih dananya. Barisnya tertaut ke dana dan langsung berstatus
   Ditransfer tanpa nominal sendiri, tinggal Lengkapi. Berlaku juga untuk jalur Fixed
   yang belum ditransfer. Dana tidak menautkan pengajuan sendiri secara otomatis.

6. **Bayar semua sekaligus:** di popup Perlu Ditransfer ada bar "Bayar semua dari dana".
   Pilih dana, lalu klik dua kali (klik pertama meminta konfirmasi) untuk menautkan semua
   pengajuan Approved yang belum tertaut. Total estimasi dan sisa bebas dana ditampilkan
   dulu. Baris yang tidak memenuhi syarat dilewati dan dilaporkan beserta alasannya.
7. **Isi Actual sekaligus:** tombol di kartu dana membuka tabel semua kebutuhan dari dana
   itu yang menunggu Actual. Isi Actual (link nota opsional) per baris atau pakai "Samakan
   dengan estimasi", lalu Simpan semua. Baris yang dikosongkan tetap Ditransfer, jadi
   bisa di-Lengkapi sendiri dengan foto nota (foto tidak lewat tabel ini).

**Alur khas (pengajuan Rp12 juta, ditransfer bulk, diberesin belakangan):** ajukan tiap
item -> Lemon approve -> catat transfernya lewat + Dana -> Bayar semua dari dana ->
setelah dibelanjakan, Isi Actual sekaligus -> saldo dana menunjukkan sisanya.

**Penjaga anti-dobel:** baris yang tertaut ke dana tidak bisa lagi di-Tandai Ditransfer
(ditolak di Apps Script), tidak masuk kartu Perlu Ditransfer, dan nominal transfer di
barisnya (kalau terisi manual di Sheet) diabaikan di hitungan dashboard, karena uangnya
sudah dihitung lewat dana. Jangan mencatat bulk sebagai dana LALU juga men-Tandai
Ditransfer pengajuan yang sama satu-satu; pakai Bayar dari dana.

Data lama juga bisa ditautkan ke dana: centang **Data lama** lalu pilih dananya. Isian
**Tanggal** di mode Data lama menjadi Tanggal Dicatat di Sheet.

Di Sheet: tab **`dana`** (satu baris per transfer, kolom Terpakai dan Saldo berformula) dan
kolom **Dana** (S) di tab `kegiatan`, dibuat otomatis. Nama dana harus unik; jangan ubah
nama di tab `dana` kalau sudah ada kebutuhan yang tertaut (tautannya memakai nama).
Catatan: tab `ringkasan` belum menghitung dana.

## Kategori

Daftar kategori disimpan di tab **`kategori`** di Sheet (dibuat otomatis, isi awal 6
kategori bawaan). Di popup "Kebutuhan baru" pilih dari daftar, atau tulis kategori
baru di kolom di bawahnya. Kategori baru otomatis masuk ke tab `kategori` dan ke
dropdown di tab `kegiatan`; huruf besar/kecil dan spasi berlebih disamakan. Bisa juga
ditambah/diubah langsung di tab `kategori`. Setup / Reset Tracker tidak menghapus tab ini.
Catatan: tab `plafon_fixed` dan scorecard Marketing/Ops di tab `ringkasan` masih memakai
6 kategori bawaan, jadi kategori tambahan belum masuk ke dua tempat itu.

## Arsitektur

```
Browser (halaman statis di Vercel)
  └── common.js            zApi.get() / zApi.post(), baca token Hub dari #t=..., kirim di header x-hub-token
        └── /api/proxy     Vercel Function (api/proxy.js)
              ├── verifikasi token Hub (HMAC-SHA256 dengan env SECRET_ZERODEO, app, masa berlaku)
              ├── tambahkan SHARED_SECRET dan identitas terverifikasi (body.hub = {uid, peran})
              └── Apps Script Web App (URL dari env APPS_SCRIPT_URL, TIDAK ada di repo)
                    └── Google Sheet ("Tracker Zerodeo") = database

Project Apps Script (HIDUP DI GOOGLE, BUKAN DI REPO INI) berisi 3 file terpisah:
  Code.gs       setupTracker(), doGet(), doPost() — tracker kegiatan + approve/reject
  Marketing.gs  modul marketing (strategi/lane/channel/hasil_event) + cek secret
  Hub.gs        identitas dari Hub, tab Tim, aturan approve, titik merah (pending), log aktivitas

Hub Pinggiran juga memanggil Apps Script ini langsung (server ke server) untuk titik merah ("pending"),
dibuktikan token servis bertanda tangan SECRET_ZERODEO, bukan SHARED_SECRET.
```

Halaman tidak pernah memanggil Apps Script langsung, jadi URL-nya tidak perlu (dan
tidak boleh) ditulis di repo ini karena repo ini public. Tidak ada backend lain —
Google Sheet itu sendiri yang jadi database.

## File di repo ini

Satu halaman (`index.html`) dengan tab di atas. Data tracker dan marketing ditarik
sekali lewat satu panggilan, semua form berupa popup:

- Tab **Budgeting**: 4 kartu ringkas (Menunggu Approve, Perlu Ditransfer, Sudah Cair
  Belum Ada Nota, Deadline Terdekat) + tabel kegiatan. Popup: Kebutuhan baru (Tipe
  Capex/Opex, kategori, mode Data lama, dibayar dari dana), Dana baru, Perlu ditransfer,
  Tandai Ditransfer, Lengkapi
  (Actual + foto nota, dikompres di browser max 1600px JPEG sebelum dikirim).
- Tab **Marketing**, sub-tab **Strategi** dan **Hasil Event**. Popup: Strategi baru
  (lane + channel boleh lebih dari satu) dan Hasil Event (diisi H+1 sampai H+3
  setelah event).

File:
- `index.html` — kerangka halaman: tab, panel, dan semua popup
- `style.css` — satu stylesheet untuk semuanya
- `app.js` — helper bersama, tab/routing, popup, dan pemuatan data
- `tracker.js` — logika tab Budgeting (kartu, tabel, approve/reject, ditransfer, input, lengkapi)
- `marketing.js` — logika tab Marketing (strategi, hasil event, popup inputnya)
- `common.js` — token dari Hub, layar "Masuk lewat Hub", `zApi.get/post` ke `/api/proxy`, dan `zEsc()`
  (wajib dipakai untuk semua teks dari data yang masuk ke innerHTML)
- `input.html`, `complete.html`, `marketing.html`, `strategi-input.html`,
  `hasil-event.html` — **alamat lama saja**, isinya pengalih otomatis ke `index.html`
  (misalnya `input.html` membuka popup Kebutuhan baru) supaya bookmark tim tidak putus.
  Aman dihapus kalau sudah tidak ada yang memakai alamat lama.

Link langsung ke bagian tertentu: `/#tracker`, `/#strategi`, `/#event`,
`/#tambah-kegiatan`, `/#tambah-strategi`, `/#tambah-event`, `/#lengkapi=<nomor baris>`.

Vercel Function:
- `api/proxy.js` — perantara browser -> Apps Script. Tanpa package.json, tanpa build step.

Apps Script (**salinan referensi saja**, di-paste manual ke editor Apps Script, bukan
di-deploy lewat Vercel/GitHub; repo cuma nyimpen biar ada version history-nya):
- `Code.gs` — tracker kegiatan. Bergantung pada `Marketing.gs`
  (`isAuthorized_`, `mkt_getData`, `mkt_handlePost`), jadi keduanya harus ada.
- `Marketing.gs` — file TERPISAH di project Apps Script (tombol "+" di sebelah Files ->
  Script -> beri nama "Marketing"), jangan digabung ke Code.gs. Tab `strategi`, `lane`,
  `channel`, `hasil_event` dibuat otomatis saat pertama kali dipanggil.
- `Antrean.gs` — file TERPISAH (opsional): antrean usulan strategi dari Claude di tab
  `usulan_claude`. Lihat bagian "Antrean usulan Claude" di bawah.

## KOL (Marketing > Seeding > KOL)

`Kol.gs` (file TERPISAH bernama "Kol") membaca langsung tab `KOL` di Sheet List Affiliate setiap tab KOL dibuka:
hanya baris dengan Respon "Deal", tanpa kontak, alamat, rate card, harga, dan pembayaran. Tidak ada pemicu, salinan, atau
penulisan. Isi Script Property `KOL_SHEET_ID` (ID Sheet-nya **jangan** ditulis di repo ini), jalankan `kolCek` sekali dari
editor, lalu Deploy New version. Bot membacanya lewat `baca_zerodeo` jenis `kol`.

## Antrean usulan Claude

Claude menulis usulan strategi ke tab `usulan_claude` lewat koneksi Google Sheets (tidak menyentuh
tab `strategi` dan tidak memegang secret). Baris yang dicentang **Setuju** dimasukkan oleh
`antreanProses` (pemicu tiap 5 menit, atau menu **Antrean Claude -> Proses sekarang**) lewat
`add_strategi` yang sama dengan form web: validasi, ID, log aktivitas (pelaku `antrean-claude`),
sinkron ke Tracker, dan kabar Telegram. Hasilnya ditulis di baris itu (`Masuk` + ID strategi, atau
`Gagal` + alasannya; centang baris gagal dilepas). Lane, Channel, dan PIC harus yang sudah ada, dan antrean
tidak menautkan pengeluaran Budgeting.

Pasang: tambah file `Antrean` di project Apps Script, paste `Antrean.gs`, Save, lalu jalankan
fungsi `antreanPasang` sekali dari editor (izinkan akses saat diminta). Tidak perlu deploy ulang
web app untuk antrean, karena berjalan dari pemicu. Matikan dengan `antreanLepas`.

## Environment variable Vercel

Project Settings -> Environment Variables. Nilainya diisi sendiri di dashboard Vercel,
**jangan ditulis di repo, commit, atau chat**. Setelah env diubah wajib Redeploy.

| Nama | Isi |
|---|---|
| `SECRET_ZERODEO` | kunci tanda tangan token dari Hub. **SAMA PERSIS** dengan `SECRET_ZERODEO` di Script Properties Hub dan di Script Properties Apps Script Zerodeo |
| `APPS_SCRIPT_URL` | URL web app Apps Script (berakhiran `/exec`) |
| `SHARED_SECRET` | string acak panjang, harus SAMA PERSIS dengan Script Property `SHARED_SECRET` di Apps Script |
| `TEAM_CODE` | **sementara, opsional.** Kode tim lama untuk masa transisi: selama ada, yang belum masuk lewat Hub masih bisa membaca dan mencatat, tetapi **tanpa identitas** (tidak bisa approve/mengubah keputusan). **Hapus** setelah semua orang masuk lewat Hub. |

## Script Properties Apps Script

Project Settings -> Script Properties (nilainya tidak ditulis di file mana pun di repo):

- `SHARED_SECRET` — sama persis dengan env Vercel. **Wajib diisi: kalau kosong, semua
  panggilan ditolak** (tertutup bawaan; sebelumnya kosong = terbuka). Perbandingannya aman
  dari serangan waktu.
- `BLOCK_GET` — isi `1` untuk mematikan jalur GET (pembacaan data lewat URL). Proxy sekarang
  membaca data lewat POST (`action: get_data`), jadi isi ini setelah proxy versi baru live.
- `NOTA_FOLDER_ID` — ID folder Drive untuk foto nota (tidak lagi ditulis di `Code.gs`).
- `SECRET_ZERODEO` — kunci tanda tangan token; sama persis dengan Hub dan env Vercel. Dipakai
  memverifikasi token servis dari Hub (titik merah) dan membuat token servis ke Hub (sinkron tim).
- `HUB_URL` — URL web app Apps Script **Hub** (berakhiran `/exec`), untuk sinkron daftar tim.
- `APPROVAL_PIN` — **sudah tidak dipakai**; hapus properti ini kalau masih ada.

## Urutan rollout (jangan dibalik)

1. Paste `Code.gs`, `Marketing.gs`, dan `Hub.gs` ke project Apps Script, masing-masing sebagai
   file sendiri. Save.
2. Isi Script Properties: `SECRET_ZERODEO` (nilai dari Script Properties Hub), `HUB_URL`, dan
   pastikan `SHARED_SECRET` terisi. Jalankan **Zerodeo Tools -> Sinkron Tim dari Hub** dan
   **Pasang Sinkron Harian** (tab `Tim` terisi).
3. Deploy -> Manage deployments -> edit -> New version. Klik Allow / Izinkan kalau
   Google minta izin (akses Drive untuk foto nota, dan akses eksternal untuk sinkron tim).
4. Isi env di Vercel: `SECRET_ZERODEO`, `APPS_SCRIPT_URL`, `SHARED_SECRET`. **Biarkan `TEAM_CODE` dulu**
   (masa transisi).
5. Merge ke `main` (Vercel otomatis deploy), atau Redeploy.
6. Tes dari Hub: klik kartu Zerodeo -> terbuka tanpa login lagi. Coba Approve dengan akun approver.
   Tanpa token -> layar "Masuk lewat Hub".
7. Setelah semua orang bisa masuk lewat Hub: **hapus env `TEAM_CODE`** di Vercel dan Redeploy. Sejak itu hanya
   token Hub yang diterima. Hapus juga Script Property `APPROVAL_PIN`.
8. Di Hub: isi Script Property `ZERODEO_URL` (URL Apps Script Zerodeo, bukan alamat Vercel) supaya titik merah
   di kartu Zerodeo menyala.

Catatan: riwayat git lama masih memuat URL Apps Script dan PIN lama, karena riwayat
tidak ditulis ulang. Pengamannya: kunci dengan secret, matikan jalur GET (`BLOCK_GET`),
arsipkan semua deployment Apps Script lama, dan hapus PIN lama (sudah tidak dipakai). Urutan aman dan langkah rincinya
ada di [`KEAMANAN.md`](KEAMANAN.md). Repo ini public: jangan pernah menulis secret, PIN,
URL Apps Script, atau ID folder/Sheet di kode.

## ID kegiatan

Tab `kegiatan` punya kolom **ID** (kolom T, paling kanan). Tiap kegiatan baru diberi ID
otomatis (`k-xxxxxxxxxx`), dan baris lama diisi sekali saat data dimuat atau lewat menu
Zerodeo Tools -> Isi ID Kegiatan. ID tidak berubah walau baris diurutkan atau bergeser.
Jangan diubah atau dihapus. (Dashboard masih memakai nomor baris untuk aksi; ID dipakai
sebagai pengenal stabil, misalnya untuk penanda "menunggu tindakan" di Hub Pinggiran.)

## Tes

```
node tests/p0.test.js
node tests/sso.test.js
node tests/antrean.test.js
```

Menguji pengecekan secret, jalur GET/POST, proxy, pengisian ID, dan (`tests/sso.test.js`) token Hub, peran, approve tanpa PIN, PIC sebagai ID, sinkron tim, titik merah, dan log aktivitas (dengan Google API palsu).

## Yang HARUS dilakukan manual di luar repo (tidak bisa lewat git push)

1. Google Sheet "Tracker Zerodeo" harus sudah ada tab kegiatan/plafon_fixed/ringkasan
   (dibuat lewat menu Zerodeo Tools -> Setup/Reset Tracker setelah paste Code.gs).
2. Apps Script harus di-deploy sebagai Web App (Deploy -> Manage deployments),
   access level "Anyone with the link", supaya Vercel Function bisa memanggilnya
   tanpa login Google. Akses sebenarnya dikunci lewat `SHARED_SECRET`.
3. Atur siapa yang jadi approver/admin/anggota Zerodeo di **Hub** (menu Tim), bukan di sini. Tidak ada
   PIN yang perlu diatur atau dibagikan.
4. Kalau Code.gs atau Marketing.gs diedit, WAJIB redeploy versi baru (Deploy ->
   Manage deployments -> edit -> New version) — edit di editor Apps Script saja
   tidak otomatis update URL yang sudah jadi.
5. Fitur foto nota pakai Google Drive (folder "Zerodeo - Nota Bukti", dibuat
   otomatis). Pertama kali Code.gs versi ini di-deploy, Google minta izin akses
   Drive tambahan — klik Allow / Izinkan. Foto nota di-share "anyone with the
   link" (view only).
6. Kolom tab `kegiatan` bertambah (kolom Tipe di G, kolom di kanannya geser satu),
   dan "Ditransfer ke" diganti nama jadi "PIC Transaksi". Sheet lama harus
   dijalankan ulang lewat Zerodeo Tools -> Setup / Reset Tracker (mengosongkan
   isi tab), atau kolomnya digeser manual sesuai urutan header di Code.gs.
7. Versi dengan tab `kategori`, mode Data lama, kartu Perlu Ditransfer, dan Dana: cukup
   paste Code.gs terbaru lalu Deploy -> New version. **Tidak perlu Setup / Reset.** Tab
   `kategori` dan `dana` serta header kolom **Dana** (S) di tab `kegiatan` dibuat otomatis
   saat halaman dibuka pertama kali. (Setup / Reset Tracker tidak menghapus tab `kategori`
   dan `dana`, tapi tetap mengosongkan tab `kegiatan`.)
8. **Tidak ada batas jumlah kegiatan.** Template tab `kegiatan` disiapkan sampai baris 500
   (rumus No/Selisih, format, dropdown); lewat dari itu, dashboard menambah baris beserta
   rumusnya sendiri. Sheet yang dibuat versi lama (template cuma sampai baris 60) sebaiknya
   dijalankan sekali: menu **Zerodeo Tools -> Perluas Tabel**. Menu ini menyiapkan baris
   sampai 500, membangun ulang tab `ringkasan` (isinya rumus semua), dan memperbarui rumus
   "Terpakai" di `plafon_fixed` tanpa menyentuh angka Plafon yang diisi manual. **Data tidak
   dihapus** (beda dengan Setup / Reset), dan aman dijalankan berulang. Tanpa menu ini pun
   dashboard tetap menerima kegiatan di atas baris 60; yang belum ikut hanya rumus di
   `ringkasan` dan `plafon_fixed` (masih sampai baris 60) serta rumus No/Selisih untuk baris
   yang diketik manual (Selisih di dashboard dihitung sendiri kalau kosong).

9. Versi dengan Edit / Batalkan / Pulihkan / Edit dana: paste Code.gs terbaru lalu Deploy -> New
   version, lalu jalankan **sekali** menu **Zerodeo Tools -> Perluas Tabel** supaya rumus
   `ringkasan` dan kolom Terpakai di tab `dana` mengabaikan kegiatan Dibatalkan. Tombol Edit di
   dashboard baru muncul kalau Apps Script sudah versi ini.

## Deploy target

- GitHub organization: `zerodeomove`
- Hosting: Vercel. Halaman = plain static HTML/JS/CSS di root (bukan React/Node),
  ditambah satu Vercel Function di `api/proxy.js`. Tidak butuh build step.

## Status saat ini (2 Okt 2026)

Baru tahap testing internal, dipakai tim 4 orang. Belum ada data kegiatan
sungguhan, masih 1 baris contoh. Modul Marketing sekarang jadi tab di halaman utama
(strategi, lane, channel, hasil event); Ops sengaja belum jadi tab/halaman
terpisah — sekarang cukup difilter dari tabel kegiatan yang sama di dashboard.
Dashboard khusus buat Pak Budianto (ringkas, tanpa detail internal) belum dibuat —
direncanakan terpisah nanti.
