# DeutschTok — Panduan Pasang

Aplikasi video pendek mirip TikTok, khusus siswa SMA Santa Laurensia, **wajib bahasa Jerman**.

## Isi folder
```
deutschtok/
├── supabase/01_skema.sql   ← database lengkap (tempel di SQL Editor)
└── app/                     ← website yang diunggah ke Netlify
    ├── config.js            ← SATU-SATUNYA file yang perlu kamu ubah
    ├── index.html, app.js, style.css, musik.js
    ├── kamus.txt            ← ±140.000 kata Jerman untuk filter
    └── sw.js, manifest.webmanifest, icon-*.png  ← supaya bisa dipasang di HP
```

## Cara menjalankan

### 1. Buat project Supabase (akun email baru)
1. Masuk ke https://supabase.com dengan email baru → **New project**.
2. Nama: `DeutschTok`, Region: **Southeast Asia (Singapore)**, buat password database (simpan baik-baik).
3. Tunggu ±2 menit sampai project siap.

### 2. Pasang database
1. Buka file `supabase/01_skema.sql`, cari bagian **11. GURU PERTAMA** di paling bawah.
2. Ganti `guru@santa-laurensia.sch.id` dengan **email sekolah kamu**.
3. Di Supabase: **SQL Editor → New query** → tempel seluruh isi file → **Run**.
   Harus muncul "Success. No rows returned".

### 3. Aktifkan login Google
1. Buka https://console.cloud.google.com → buat project "DeutschTok".
2. **APIs & Services → OAuth consent screen**:
   - Jika project dibuat dengan akun Google sekolah, pilih **Internal** → otomatis hanya akun @santa-laurensia.sch.id yang bisa login (paling aman).
   - Jika memakai Gmail pribadi, pilih **External** lalu **Publish app**. (Database tetap menolak akun non-sekolah.)
3. **Credentials → Create credentials → OAuth client ID → Web application**.
   - *Authorized redirect URIs*: `https://<kode-project>.supabase.co/auth/v1/callback`
     (lihat di Supabase: Authentication → Sign In / Providers → Google, ada "Callback URL").
4. Salin **Client ID** dan **Client Secret** → tempel di Supabase: **Authentication → Sign In / Providers → Google → Enable**.
5. Di bagian **Email** provider, matikan *Allow new users to sign up* (supaya hanya lewat Google).

### 4. Sambungkan website ke database
1. Supabase: **Project Settings → API Keys**, salin **Project URL** dan **Publishable key** (`sb_publishable_…`).
2. Buka `app/config.js`, isi:
   ```js
   SUPABASE_URL: 'https://xxxx.supabase.co',
   SUPABASE_KEY: 'sb_publishable_xxxx',
   ```
   ⚠️ Jangan pernah memakai key `service_role`/`secret` di sini.

### 5. Online-kan di Netlify
1. Buka https://app.netlify.com/drop → seret **folder `app`** ke halaman itu.
2. Catat alamatnya, mis. `https://deutschtok-sanlau.netlify.app` (bisa diganti di *Site configuration → Change site name*).
3. Kembali ke Supabase: **Authentication → URL Configuration**
   - *Site URL*: alamat Netlify tadi
   - *Redirect URLs*: tambahkan alamat yang sama.

### 6. Persiapan pertama sebagai guru
1. Buka alamat Netlify → **Masuk dengan akun sekolah** (email yang tadi ditulis di SQL).
2. Menu **Guru → Filter kata → 📚 Pasang kamus Jerman** (±1 menit, cukup sekali). **Wajib**, tanpa kamus semua teks akan ditolak.
3. Menu **Guru → Siswa** → tempel dari Excel 3 kolom: `email | nama | kelas` → **Kirim undangan**.
4. Bagikan alamat aplikasi ke siswa. Di HP: buka di Chrome → menu ⋮ → **Tambahkan ke layar utama** (atau tombol "Pasang aplikasi" di Profil).

## Cara kerja fitur
| Fitur | Cara kerjanya |
|---|---|
| Hanya siswa diundang | Database menolak akun yang bukan `@santa-laurensia.sch.id` atau tidak ada di daftar undangan. Cabut undangan → akun langsung nonaktif. |
| Wajib bahasa Jerman | Setiap kata di caption & komentar dicek ke kamus ±140 rb kata Jerman (termasuk kata majemuk). Kata Indonesia/Inggris ditolak. Pemeriksaan terjadi di database, jadi tidak bisa diakali. |
| Kata kasar & bullying | ±150 kata/frasa terlarang (Jerman + Indonesia + Inggris). Guru bisa menambah dari menu **Filter kata**. |
| Video bahasa Jerman | Video berstatus *menunggu* sampai guru menonton dan menekan **Setujui**. |
| Leaderboard | "Video terbanyak" (video disetujui) dan "Skor keaktifan", bisa semua waktu / 7 hari. |
| Skor | Video disetujui +10 · komentar +3 (maks 10/hari) · like +1 (maks 30/hari) · menonton +1 (maks 30/hari) · videomu di-like +1. Unlike = poin ditarik. |
| Rekap nilai | Menu **Guru → Rekap nilai → Unduh CSV** (bisa dibuka di Excel). |
| Musik latar | Musik lembut dibuat oleh aplikasi (tanpa file MP3, aman hak cipta). Otomatis diam saat video bersuara. Bisa dimatikan. |

## Yang bisa kamu ubah
- **Batas durasi/ukuran video**: `config.js` → `MAKS_DURASI_DETIK`, `MAKS_UKURAN_MB`.
- **Nilai poin**: di `01_skema.sql`, cari `beri_poin(` (angka ke-3 = poin, ke-5 = batas harian).
- **Batas unggah per hari** (default 5): cari `>= 5` di fungsi `video_sebelum_insert`.
- **Warna**: bagian `:root` di `style.css`.

## Batasan yang perlu diketahui
- **Screenshot tidak bisa diblokir 100% di website** (aturan browser, termasuk Android & iPhone). Yang dipasang: watermark nama + email penonton di setiap video (pelaku mudah dilacak), layar diburamkan saat aplikasi ditinggal / tombol PrintScreen, dan menu unduh video dimatikan. Blokir penuh hanya bisa di aplikasi Android (APK) — bisa dibuat nanti.
- **Filter bahasa tidak sempurna**: kata Inggris yang juga kata Jerman (mis. "so cool", "smart") tetap lolos. Kata Jerman langka/slang bisa tertolak → muncul di "Kata yang sering ditolak", tinggal klik **Izinkan**.
- **Kuota Supabase gratis**: penyimpanan 1 GB dan transfer ±5 GB/bulan. Pakai tombol **"Rekam di aplikasi"** (720p hemat, ±8 MB per menit). Jika kelas sangat aktif, transfer bisa habis → upgrade Supabase Pro (US$25/bulan) atau hapus video lama.
