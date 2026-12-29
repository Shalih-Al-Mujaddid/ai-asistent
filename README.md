# Rey Desktop

1. Pasang Node.js LTS, lalu `npm install`.
2. Salin `.env.example` menjadi `.env`, isi `GROQ_API_KEY` dan gunakan `AI_PROVIDER=groq`. Model default `openai/gpt-oss-20b` mendukung tool calling; model dapat diganti melalui `GROQ_MODEL`. `GROQ_STT_MODEL` mengatur transkripsi suara (default `whisper-large-v3-turbo`, deteksi bahasa otomatis). Isi `GEMINI_API_KEY` jika ingin analisis PDF/gambar; dokumen teks diringkas oleh provider AI yang dipilih.
3. Taruh satu atau banyak file `.vrm` di `assets/` (urut nama). Tanpa file, muncul avatar sederhana.
4. `npm start`.

## Pakai
- Mikrofon aktif otomatis saat aplikasi dimulai (setelah izin Windows diberikan); pengguna dapat berbicara langsung tanpa kata pemicu. Audio yang terdeteksi sebagai ucapan dikirim ke Groq untuk transkripsi jika `GROQ_API_KEY` tersedia; jika tidak, sistem lama memakai Gemini. Pastikan pengguna memahami bahwa ini adalah pemrosesan audio melalui layanan cloud.
- Suara: "suara imut", "suara dewasa" / "berat" / "tante", "suara normal".
- "ganti baju", "gedein", "kecilin", "ukuran normal", "sembunyi dulu", "muncul".
- "next", "back", "pause", "volume naik", "screenshot", "kunci layar", "buka chrome", "puterin lagu ...", "set timer 5 menit".
- Ctrl+Shift+Z atau klik ikon tray untuk memunculkan. Auto-start bisa dimatikan dari menu tray.

## Penting
- Rey memakai Groq sebagai otak percakapan dan Whisper melalui Groq untuk transkripsi ketika `GROQ_API_KEY` tersedia. Mikrofon tetap memantau suara secara lokal saat aplikasi berjalan; segmen yang lolos deteksi suara dikirim ke layanan transkripsi cloud. Jika Groq tidak dikonfigurasi, transkripsi lama memakai Gemini. Untuk analisis dokumen, `GEMINI_API_KEY` masih diperlukan.
- Perintah "tutup mata" menonaktifkan pembacaan judul jendela aktif. Rey tidak mengirim screenshot ke model AI; perintah screenshot yang diminta secara eksplisit menyimpan gambar secara lokal di folder Pictures.
- Jika pengguna meminta bantuan tentang aplikasi yang sedang terbuka, Rey dapat meminta izin lisan untuk membaca judul jendela aktif. Isi layar tidak dibaca otomatis.
- Ingatan disimpan di `%APPDATA%/Rey Desktop/memory.json`.
- Mikrofon terlalu peka atau kurang peka: ubah angka `.02` di `renderer.js`.

## Kontrol desktop dan produktivitas
Perintah lokal berikut tidak memerlukan Gemini:
- Aplikasi: `buka notepad`, `buka kalkulator`, `buka file explorer`, `buka chrome`, `buka edge`, `buka brave`, `buka pengaturan`, `buka task manager`, `buka paint`.
- Media dan Windows: `volume naik`, `volume turun`, `mute`, `pause`, `next`, `back`, `screenshot`, `kunci layar`.
- File: `cari file laporan` membuka pencarian file Windows.
- Pengingat: `ingatkan aku cek tugas 30 menit lagi`, `set timer 5 menit`, `daftar pengingat`. Pengingat disimpan dan dijadwalkan ulang ketika aplikasi dibuka lagi.
- Dokumen: klik **Baca File** untuk memilih PDF, TXT, Markdown, HTML, CSV, JSON, atau gambar PNG/JPG/WEBP. Batas PDF/gambar 8 MB; dokumen teks maksimal 150 KB. Ringkasan disimpan di memori Rey.

## Pemeriksaan
Jalankan `npm run verify` untuk pemeriksaan sintaks dan regression tests sebelum menggunakan build terbaru.


## Pengembangan mandiri Rey

Rey memiliki fondasi pengembangan fitur yang dibatasi dan tidak mengeksekusi kode proposal:

1. `draft_feature_proposal` menyimpan rancangan ke direktori terpisah di data aplikasi.
2. `start_background_feature_check` memasukkan pemeriksaan sintaks JavaScript/JSON ke proses worker terpisah.
3. `get_background_job_status` dan `list_background_jobs` menampilkan progres serta riwayat pekerjaan. Riwayat disimpan di direktori data aplikasi dan pekerjaan antrean dapat dilanjutkan setelah aplikasi dibuka kembali.
4. `install_feature_proposal` hanya memasang file ke direktori `installed-features/features/` setelah persetujuan. Installer membuat backup dan menyediakan rollback.
5. JSON manifest yang dipasang tetap tidak aktif sampai `activate_installed_feature` disetujui. Manifest hanya mengorkestrasi kemampuan tepercaya yang sudah ada; file JavaScript tetap inert. `deactivate_installed_feature` dan `reload_installed_features` juga meminta persetujuan.

Jalankan `npm run verify` sebelum menggunakan perubahan. GitHub Actions juga memeriksa branch fitur dan pull request di cloud; workflow dapat dijalankan manual melalui tab Actions. Pemeriksaan cloud ini memverifikasi kode repository, bukan proposal lokal yang belum dikirim ke GitHub.

Lihat [SELF_DEVELOPMENT.md](SELF_DEVELOPMENT.md) untuk batas kemampuan, alur kerja, dan panduan keamanan. Lihat [SECURITY.md](SECURITY.md) untuk penanganan kredensial. Sebelum mengambil perubahan yang menghapus `.env` lama yang pernah terlacak Git, simpan salinan lokal di luar repository dan buat ulang dari `.env.example` dengan API key yang sudah dirotasi.
