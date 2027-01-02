# SIMPAH — Sistem Informasi Manajemen Pengelolaan Sampah

**Dinas Lingkungan Hidup (DLH) Kabupaten Demak — Capstone Project**

SIMPAH adalah aplikasi manajemen pengelolaan sampah berbasis web yang dirancang dengan konsep **Multi-Role (RBAC)** dan sinkronisasi **real-time** (WebSocket) untuk mendukung operasional DLH Kabupaten Demak, Sopir Armada, dan Warga/Mitra Pengepul Bank Sampah.

## 👥 Anggota Tim (5 Orang)

1. **Mohammad Choirul Anam** — NIM `13182420091`
2. **Arif Nugroho** — NIM `13182420080`
3. **Ishoom Mu'afi Nur Amin** — NIM `13182420073`
4. **[Nama Anggota 4]** — NIM `[NIM]`
5. **[Nama Anggota 5]** — NIM `[NIM]`

## ✨ Fitur Utama per Peran (RBAC)

- **Admin DLH:**
  - **Dashboard Eksekutif:** 4 kartu KPI utama, pantauan *Alur Perjalanan Armada Live*, grafik tren pengangkutan harian & total keseluruhan dengan filter rentang (`1 Hari`, `7 Hari`, `1 Bulan`, `Semua`) serta mode *Area/Batang*, dan ringkasan saldo bersih tabungan warga.
  - **Pengangkutan & Master Driver:** Manajemen log ritase (tambah, edit, hapus, filter, pratinjau foto bukti timbangan) & master driver/armada beserta akun loginnya, lengkap dengan badge permintaan reset password driver serta aktivasi/nonaktivasi armada (dengan dialog konfirmasi).
  - **Peta & Fasilitas 3R:** Manajemen lokasi TPA, TPS 3R, dan Bank Sampah dengan **pemilih pin peta interaktif** (cari desa/alamat, tempel link Google Maps, GPS, dan pilihan 14 Kecamatan Kab. Demak), indikator **Aman / Waspada / Kritis / OVERLOAD (`>100%`)**, serta sinkronisasi beban otomatis.
  - **Setoran & Saldo Warga:** Verifikasi setoran warga (*audit trail*: setoran tidak dapat dihapus permanen, gunakan status `Ditolak` bila tidak valid), sub-menu **Permintaan Penarikan** saldo (`TUNAI` / `TRANSFER`), rekap saldo per warga, dan ekspor CSV.
  - **Manajemen Akun:** Menu tersendiri sejajar Dashboard untuk meninjau **Permintaan Reset Password** (Sopir & Warga) lengkap dengan pencarian/filter status, generator & salin password sementara, daftar **Manajemen Akun Warga / Pengepul**, serta kontrol aktivasi/nonaktivasi akun warga.
  - **Harga Sampah & Log Aktivitas:** Pengaturan tarif beli sampah per kilogram (`waste_types`) dan pantauan menyeluruh riwayat aktivitas sistem (`audit_logs`) termasuk operasi driver, fasilitas, pengangkutan, setoran, penarikan, serta reset password.
  - **Rekapitulasi & Laporan Resmi:** Filter rentang tanggal dengan tombol cepat, **Export Excel (`.xls`)** berformat tabel & kop resmi, **CSV**, serta **Cetak / Simpan PDF** berkop surat resmi DLH Kabupaten Demak untuk laporan pengangkutan, setoran warga, dan penarikan saldo.
- **Sopir Truk (`DRIVER`) — *Mobile-Friendly*:**
  - Navigasi bottom bar khusus perangkat seluler serta tombol aksi cepat 1-ketuk di lapangan dengan indikator loading anti klik ganda.
  - Alur perjalanan ritase live 4 tahap (*Menuju Lokasi → Memuat Sampah → Menuju TPA → Selesai*) yang tersinkron real-time ke Admin & Warga serta ter-reset otomatis tiap pukul `07:00 WIB`.
  - Kartu armada dengan tombol navigasi Google Maps, form input cepat tonase timbangan + unggah foto bukti (`capture="environment"`), peringatan fasilitas penuh/overload, serta riwayat ritase pribadi (lengkap dengan catatan lapangan & pratinjau foto bukti).
- **Warga / Mitra Pengepul (`CITIZEN`) — *Mobile-Friendly*:**
  - Navigasi bottom bar mobile dan switcher tampilan **Peta Interaktif ↔ Daftar Lokasi** untuk mencari TPA/TPS 3R/Bank Sampah beserta kapasitas tersedia (dilengkapi indikator fallback saat peta offline) dan pantauan armada angkut live (tanpa data pribadi sopir).
  - Form setor sampah daur ulang dengan kalkulasi estimasi tabungan otomatis sesuai tarif aktif (dihitung ulang dan divalidasi di backend berdasarkan `waste_types`).
  - Halaman **Tabungan & Penarikan Saldo** bergaya dompet warga dengan pengajuan pencairan (`TUNAI` / `TRANSFER`), nominal cepat, serta filter riwayat mutasi masuk/keluar.
  - Panduan edukasi pemilahan sampah 3R interaktif (*Organik*, *Anorganik*, *Limbah B3*).
- **Autentikasi & Pemulihan Akun:**
  - Modal **Lupa Password?** di layar login untuk pengajuan reset password ke Admin DLH bagi akun lokal Sopir & Warga (akun Admin DLH dikecualikan demi keamanan), lengkap dengan tombol salin pesan konfirmasi.

## 🛠️ Teknologi yang Digunakan

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Recharts, Leaflet (OpenStreetMap + Nominatim Geocoding), Lucide React
- **Backend / Server:** Node.js, Express 5, TypeScript (`tsx`), WebSocket (`ws`) untuk sinkronisasi real-time (`/ws`)
- **Basis Data:** MySQL (`mysql2/promise`, Laragon) dengan inisialisasi otomatis 10 tabel, migrasi Foreign Key eksplisit (`ON DELETE RESTRICT` untuk histori transaksi), transaksi SQL (`withTransaction` + `FOR UPDATE`), & data awal (`server/db.ts`)
- **Keamanan & Autentikasi:** JWT (`jsonwebtoken`) dengan invalidasi sesi (`token_version` & status akun `AKTIF`/`NONAKTIF`), `bcryptjs`, Google OAuth 2.0 (`VITE_GOOGLE_CLIENT_ID`), validasi terpusat `zod` (`server/schemas.ts`), `helmet`, `cors`, dan `express-rate-limit` (fitur ganti password mandiri tersedia untuk akun lokal Driver & Warga; dinonaktifkan untuk Admin)

## 🚀 Cara Menjalankan Proyek secara Lokal

1. **Pastikan prasyarat terpasang dan berjalan:**
   - Node.js (v20+ direkomendasikan) & npm
   - MySQL Server (misalnya melalui **Laragon** pada port `3306`)

2. **Clone repositori ini & install dependensi:**
   ```bash
   git clone https://github.com/ChoirulAnam27-hub/PengaduanSampah.Dlh-Demak.git
   cd PengaduanSampah.Dlh-Demak
   npm install
   ```

3. **Konfigurasi Environment:**
   - Salin file `.env.example` menjadi `.env`.
   - Sesuaikan koneksi MySQL (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=simpah_demak`) dan isi `JWT_SECRET` (minimal 16 karakter acak yang kuat).
   - *(Opsional)* Isi `VITE_GOOGLE_CLIENT_ID` dari Google Cloud Console untuk fitur login Google khusus Warga.

4. **Jalankan server development (Frontend + Backend):**
   ```bash
   npm run dev
   ```
   - Frontend (Vite): `http://localhost:5173`
   - Backend API & WebSocket (Express): `http://localhost:3001` (database `simpah_demak` dan 10 tabelnya dibuat & di-seed otomatis saat server pertama kali dijalankan).

5. **Pengujian, Pemeriksaan Tipe TypeScript & Build Produksi:**
   ```bash
   npm test
   npm run typecheck
   npm run build
   ```

### Akun Demo Bawaan

| Peran | Email | Password |
| :--- | :--- | :--- |
| **Admin DLH** | `admin@dlh.demakkab.go.id` | `admin123` |
| **Sopir Truk** | `bambang.herman@dlh.demakkab.go.id` | `driver123` |
| **Warga** | `siti.aminah@warga.demak.id` | `warga123` |

## 📁 Struktur Folder

```text
├── docs/
│   └── diagrams/      # Diagram sistem (Use Case, ERD, Activity Pengangkutan & Bank Sampah)
├── server/            # Backend Express API, WebSocket, skema MySQL, Zod schemas & automated tests (db.ts, index.ts, schemas.ts, backend.test.ts)
├── src/
│   ├── components/    # Komponen modul Admin, Driver, Citizen, Peta Leaflet & Pin Picker
│   ├── context/       # State global, API client & listener WebSocket (SimpahContext.tsx)
│   ├── types/         # Definisi tipe TypeScript (index.ts)
│   ├── App.tsx        # Shell aplikasi, navigasi desktop/mobile & notifikasi
│   └── index.css      # Tailwind CSS v4 & aturan cetak PDF (@media print)
├── dist/              # Hasil build produksi (npm run build)
├── .env.example       # Contoh konfigurasi environment
├── index.html
├── package.json
└── vite.config.ts
```

## 📊 Dokumentasi Diagram Sistem

- `docs/diagrams/diagram_usecase.png` — Use Case Diagram Multi-Role (RBAC)
- `docs/diagrams/diagram_erd.png` — Entity Relationship Diagram (basis data MySQL)
- `docs/diagrams/diagram_activity_pengangkutan.png` — Activity Diagram Pengangkutan Sampah & Monitoring Overload TPA
- `docs/diagrams/diagram_activity_bank_sampah.png` — Activity Diagram Setoran Sampah & Penarikan Saldo Warga

Catatan: Proyek ini dikembangkan untuk keperluan Capstone Project dan demonstrasi sistem.
