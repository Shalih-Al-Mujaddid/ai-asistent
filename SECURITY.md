# Keamanan dan kredensial

- Jangan commit `.env`, token, API key, OAuth secret, atau file kredensial. Simpan hanya di file lokal yang diabaikan Git atau secret manager.
- `.env` sudah masuk ke riwayat Git repository ini. Menghapus file pada commit terbaru tidak menghapus salinan dari riwayat. Rotasi/revoke semua kredensial yang pernah berada di file tersebut. Jika riwayat harus dibersihkan, lakukan koordinasi sebelum force-push karena dapat mengganggu clone dan pull request.
- Sebelum menarik perubahan yang menghapus file `.env` yang sebelumnya terlacak, salin konfigurasi lokal ke lokasi aman di luar repository. Setelah itu buat ulang `.env` dari `.env.example` dan masukkan kredensial yang sudah dirotasi.
- Jangan pernah menaruh API key di prompt AI, log, screenshot, issue, atau output pengujian.
- Kunci Supabase publishable/anon memang digunakan oleh klien; keamanan data tetap bergantung pada Row Level Security dan kebijakan database. Jangan menggantinya dengan service-role key di aplikasi desktop.

## Respons insiden

1. Cabut/rotasi key yang mungkin terekspos dari dashboard penyedia.
2. Periksa pemakaian, kuota, dan aktivitas tidak dikenal.
3. Hapus file kredensial dari branch aktif dan cegah commit berikutnya melalui `.gitignore`.
4. Bila diperlukan, bersihkan riwayat Git dengan prosedur terencana dan verifikasi ulang semua branch/tag.
