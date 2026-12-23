# Rey Desktop

1. Pasang Node.js LTS, lalu `npm install`.
2. Salin `.env.example` menjadi `.env`, isi `GEMINI_API_KEY`.
3. Taruh satu atau banyak file `.vrm` di `assets/` (urut nama). Tanpa file, muncul avatar sederhana.
4. `npm start`.

## Pakai
- Panggil "uy", lalu bebas bicara selama 5 menit. Kotak teks tidak perlu "uy".
- Suara: "suara imut", "suara dewasa" / "berat" / "tante", "suara normal".
- "ganti baju", "gedein", "kecilin", "ukuran normal", "sembunyi dulu", "muncul".
- "next", "back", "pause", "volume naik", "screenshot", "kunci layar", "buka chrome", "puterin lagu ...", "set timer 5 menit".
- Ctrl+Shift+Z atau klik ikon tray untuk memunculkan. Auto-start bisa dimatikan dari menu tray.

## Penting
- Web Speech Recognition tidak berfungsi di Electron, jadi ucapan ditranskripsi oleh Gemini. Artinya **setiap suara yang cukup keras dikirim ke Google, termasuk saat standby**, dan memakai kuota API. Tekan Mute untuk menghentikannya.
- "tutup mata" mematikan screenshot untuk AI dan pembacaan judul jendela.
- Judul jendela aktif (dan screenshot bila kamu bertanya soal layar) dikirim ke Gemini.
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
