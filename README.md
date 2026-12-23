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
- Perintah Windows lokal: "buka kalkulator", "buka notepad", "buka explorer", "buka paint", "buka taskmanager", "buka settings", "buka vscode".
- Kontrol sistem: "volume naik", "volume turun", "mute", "next", "back", "pause", "screenshot", "kunci layar".
- Ctrl+Shift+Z atau klik ikon tray untuk memunculkan. Auto-start bisa dimatikan dari menu tray.

## Validasi
- `npm run verify` menjalankan pemeriksaan sintaks dan tes regresi.
- GitHub Actions menjalankan validasi yang sama pada push dan pull request.
- Perintah aplikasi Windows hanya memakai daftar aplikasi yang diizinkan; Rey tidak mengeksekusi perintah shell bebas dari teks pengguna.

## Penting
- Web Speech Recognition tidak berfungsi di Electron, jadi ucapan ditranskripsi oleh Gemini. Artinya **setiap suara yang cukup keras dikirim ke Google, termasuk saat standby**, dan memakai kuota API. Tekan Mute untuk menghentikannya.
- "tutup mata" mematikan screenshot untuk AI dan pembacaan judul jendela.
- Judul jendela aktif (dan screenshot bila kamu bertanya soal layar) dikirim ke Gemini.
- Ingatan disimpan di `%APPDATA%/Rey Desktop/memory.json`.
- Mikrofon terlalu peka atau kurang peka: ubah angka `.02` di `renderer.js`.
