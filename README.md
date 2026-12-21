# SIMPAH — Sistem Informasi Manajemen Pengelolaan Sampah

**Dinas Lingkungan Hidup (DLH) Kabupaten Demak — Capstone Project**

SIMPAH adalah aplikasi manajemen pengelolaan sampah yang dirancang dengan konsep **Multi-Role (RBAC)** dalam satu sistem untuk mendukung kebutuhan operasional DLH Kabupaten Demak.

## 👥 Anggota Tim (5 Orang)

1. **Mohammad Choirul Anam** — NIM `13182420091`
2. **Arif Nugroho** — NIM `13182420080`
3. **Ishoom Mu'afi Nur Amin** — NIM `13182420073`
4. **[Nama Anggota 4]** — NIM `[NIM]`
5. **[Nama Anggota 5]** — NIM `[NIM]`

## ✨ Fitur Utama per Peran (RBAC)

- **Admin DLH:** Dashboard eksekutif & grafik statistik sampah, manajemen data master & pengangkutan, pemantauan fasilitas TPA & TPS 3R, serta rekap/laporan.
- **Driver Truk:** Info armada & status rute aktif, form input cepat tonase & jenis sampah, serta riwayat ritase harian.
- **Pengepul / Warga:** Informasi lokasi TPA/TPS 3R/Bank Sampah di Kabupaten Demak, form setor sampah daur ulang, dan edukasi pemilahan 3R.

## 🛠️ Teknologi yang Digunakan

- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Backend / Server:** Node.js / Express (folder `server/`)
- **Autentikasi:** Google OAuth 2.0 (`VITE_GOOGLE_CLIENT_ID`) & Email/Password
- **Mobile Wrapper (Opsional):** Capacitor (Android)

## 🚀 Cara Menjalankan Proyek secara Lokal

1. **Clone repositori ini:**
   ```bash
   git clone [https://github.com/ChoirulAnam27-hub/PengaduanSampah.Dlh-Demak.git](https://github.com/ChoirulAnam27-hub/PengaduanSampah.Dlh-Demak.git)
   cd PengaduanSampah.Dlh-Demak
   Install dependensi:
   npm install
   Konfigurasi Environment:
   Salin file .env.example menjadi .env.
   Isi VITE_GOOGLE_CLIENT_ID dengan OAuth Client ID dari Google Cloud Console.
   Jalankan server development:
   npm run dev
   📁 Struktur Folder
   ├── src/          # Kode sumber frontend (komponen, context, pages)
   ├── server/       # Kode backend / API
   ├── dist/         # Hasil build produksi
   ├── .env.example  # Contoh konfigurasi environment
   ├── index.html
   ├── package.json
   └── vite.config.ts
   ```

Catatan: Proyek ini dikembangkan untuk keperluan Capstone Project dan demonstrasi sistem.
