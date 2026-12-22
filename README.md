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

- **Admin DLH:**
  - Dashboard eksekutif (4 KPI utama, pantauan *Alur Perjalanan Armada Live*, grafik tren tonase harian, dan ringkasan tabungan warga).
  - Manajemen log pengangkutan (tambah, edit, hapus, filter) & master driver/armada termasuk aktivasi/nonaktivasi (`NONAKTIF` memblokir operasional driver).
  - Manajemen peta & kapasitas fasilitas (TPA, TPS 3R, Bank Sampah) dengan indikator status **Aman / Waspada / Kritis / OVERLOAD (`>100%`)**, sisa daya tampung, dan sinkronisasi beban otomatis.
  - Verifikasi setoran sampah warga, persetujuan penarikan saldo (`TUNAI` / `TRANSFER`), pengaturan tarif harga sampah per kilogram, serta ekspor CSV & cetak laporan berkop surat resmi DLH Kabupaten Demak.
- **Sopir Truk (`DRIVER`):**
  - Alur perjalanan ritase live 4 tahap (*Menuju Lokasi → Memuat Sampah → Menuju TPA → Selesai*) yang tampil real-time di Admin & Warga serta ter-reset otomatis tiap pukul `07:00 WIB`.
  - Kartu armada & rute aktif, form input cepat tonase timbangan dengan peringatan fasilitas penuh/overload, serta riwayat ritase pribadi (status `NONAKTIF` memblokir input operasional sambil tetap membuka riwayat).
- **Warga / Mitra Pengepul (`CITIZEN`):**
  - Direktori & peta lokasi TPA/TPS 3R/Bank Sampah lengkap dengan sisa kapasitas tersedia serta pantauan armada angkut sampah live (tanpa menampilkan data pribadi sopir).
  - Form setor sampah daur ulang dengan kalkulasi estimasi tabungan otomatis berdasarkan tarif aktif, pengajuan penarikan saldo terverifikasi, riwayat mutasi saldo, dan edukasi pemilahan 3R.

## 🛠️ Teknologi yang Digunakan

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Recharts, Leaflet (peta interaktif), Lucide React
- **Backend / Server:** Node.js, Express 5, TypeScript, WebSocket (`ws`) untuk sinkronisasi real-time (`server/`)
- **Basis Data:** MySQL (`mysql2/promise`, Laragon) dengan inisialisasi skema & data awal otomatis (`server/db.ts`)
- **Keamanan & Autentikasi:** JWT (`jsonwebtoken`), `bcryptjs`, Google OAuth 2.0 (`VITE_GOOGLE_CLIENT_ID`), validasi `zod`, `helmet`, dan `express-rate-limit`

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
   - Sesuaikan koneksi MySQL (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=simpah_demak`) dan isi `JWT_SECRET` dengan string acak yang kuat.
   - *(Opsional)* Isi `VITE_GOOGLE_CLIENT_ID` dari Google Cloud Console untuk fitur login Google.

4. **Jalankan server development (Frontend + Backend):**
   ```bash
   npm run dev
   ```
   - Frontend (Vite): `http://localhost:5173`
   - Backend API (Express): `http://localhost:3001` (database `simpah_demak` dan 8 tabelnya dibuat & di-seed otomatis saat server pertama kali jalan).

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
├── server/            # Backend Express API & inisialisasi skema MySQL (db.ts, index.ts)
├── src/               # Kode sumber frontend (components, context, types, App.tsx)
├── dist/              # Hasil build produksi (npm run build)
├── .env.example       # Contoh konfigurasi environment
├── index.html
├── package.json
└── vite.config.ts
```

## 📊 Dokumentasi Diagram Sistem

- `docs/diagrams/diagram_usecase.png` — Use Case Diagram Multi-Role (RBAC)
- `docs/diagrams/diagram_erd.png` — Entity Relationship Diagram (8 tabel MySQL)
- `docs/diagrams/diagram_activity_pengangkutan.png` — Activity Diagram Pengangkutan Sampah & Monitoring Overload TPA
- `docs/diagrams/diagram_activity_bank_sampah.png` — Activity Diagram Setoran Sampah & Penarikan Saldo Warga

Catatan: Proyek ini dikembangkan untuk keperluan Capstone Project dan demonstrasi sistem.
