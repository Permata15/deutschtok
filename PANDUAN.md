# DeutschTok — Panduan

Aplikasi video pendek mirip TikTok, khusus siswa SMA Santa Laurensia, **wajib bahasa Jerman**.

## Alamat
| | |
|---|---|
| 🌐 Website | https://permata15.github.io/deutschtok/ |
| 🤖 APK Android (anti screenshot) | https://permata15.github.io/deutschtok/DeutschTok.apk |
| 🗄️ Database | Supabase, organisasi **Deutsch32**, project **DeutschTok** (`evqhwpisqtsowxpfjiez`) |
| 🔑 Login Google | Google Cloud, project "My First Project", OAuth client "Web client 1" (Internal: hanya akun sekolah) |
| 💻 Kode | GitHub `Permata15/deutschtok` — setiap perubahan otomatis membangun ulang website + APK |
| 👩‍🏫 Guru pertama | rahli.permata@santa-laurensia.sch.id |

## Mulai pakai (guru)
1. Buka website → **Masuk dengan akun sekolah**.
2. Menu **Guru → Filter kata → 📚 Pasang / perbarui kamus Jerman** (sekali saja, ±1 menit). **Wajib** — tanpa kamus semua teks ditolak.
3. Menu **Guru → Siswa** → tempel dari Excel 3 kolom `email | nama | kelas` → **Kirim undangan**.
4. Bagikan alamat website atau link APK ke siswa.

## Siswa memasang APK
1. Buka link APK di HP Android → unduh `DeutschTok.apk`.
2. Izinkan "Instal dari sumber tidak dikenal" untuk Chrome/File Manager bila diminta.
3. Buka DeutschTok → **Masuk dengan akun sekolah** → pilih akun @santa-laurensia.sch.id.
4. Di APK, screenshot dan rekam layar **benar-benar diblokir** (layar hitam).

iPhone / laptop: pakai website, lalu "Tambahkan ke Layar Utama".

## Cara kerja fitur
| Fitur | Cara kerjanya |
|---|---|
| Hanya siswa diundang | Database menolak akun yang bukan `@santa-laurensia.sch.id` atau tidak ada di daftar undangan. Cabut undangan → akun langsung nonaktif. |
| Wajib bahasa Jerman | Setiap kata caption & komentar dicek ke kamus ±140 rb kata Jerman (termasuk kata majemuk). Kata Indonesia/Inggris ditolak. Pemeriksaan di database — tidak bisa diakali. |
| Kata kasar & bullying | ±140 kata/frasa terlarang (Jerman + Indonesia + Inggris). Guru bisa menambah dari **Filter kata**. |
| Video bahasa Jerman | Video berstatus *menunggu* sampai guru menonton & menekan **Setujui**. |
| Leaderboard | "Video terbanyak" & "Skor keaktifan", semua waktu / 7 hari. |
| Skor | Video disetujui +10 · komentar +3 (maks 10/hari) · like +1 (maks 30/hari) · menonton +1 (maks 30/hari) · videomu di-like +1. |
| Rekap nilai | **Guru → Rekap nilai → Unduh CSV** (buka di Excel). |
| Musik latar | Dibuat oleh aplikasi (tanpa file MP3). Otomatis diam saat video bersuara. |
| Editor video | Setelah merekam/memilih video: ✂️ potong & tempo, 🎨 10 filter, ✨ 11 efek (Konfetti, Herzen, Schnee, Flagge, VHS…), 🖼️ 10 latar, 🎵 8 musik bebas hak cipta + musik dari guru, 😀 stiker emoji & kata Jerman, 🔤 teks (wajib Jerman). |
| Musik dari guru | **Guru → Musik**: unggah MP3/M4A (maks. 20 MB) yang boleh dipakai; siswa memilihnya di editor. |

## Mengubah sesuatu
- Batas durasi/ukuran video: `web/config.js` (`MAKS_DURASI_DETIK`, `MAKS_UKURAN_MB`).
- Nilai poin: `supabase/01_skema.sql`, cari `beri_poin(`.
- Simpan perubahan di GitHub → website + APK otomatis diperbarui (±3 menit).

## Batasan
- **Website**: screenshot tidak bisa diblokir 100% (aturan browser) — diganti watermark nama penonton + layar buram saat ditinggal. **APK**: diblokir penuh.
- **Filter bahasa** tidak sempurna: kata yang sama di Inggris & Jerman (mis. "so cool") lolos. Kata Jerman yang tertolak muncul di "Kata yang sering ditolak" → klik **Izinkan**.
- **Kuota Supabase gratis**: penyimpanan 1 GB, transfer ±5 GB/bulan. Pakai "Rekam di aplikasi" (hemat). Jika penuh: hapus video lama atau upgrade.
- **APK versi baru**: tanda tangan APK berubah tiap build. Jika suatu saat ada APK baru, hapus yang lama dulu. (Jarang perlu — isi aplikasi otomatis mengikuti website.)
