# TourKuy

**TourKuy** adalah aplikasi web mobile-first *Collaborative Trip & Staycation Planner* untuk rombongan dengan akses cepat tanpa wajib login menggunakan Magic Link (`/trip/[shareCode]`).

Dibangun dengan **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Lucide Icons**, dan **Supabase** (PostgreSQL + Realtime).

## Fitur Utama

1. **Landing & Buat Trip Baru (`/`)**
   - Buat trip baru dengan Nama Trip, Destinasi, Tanggal Mulai & Selesai, serta daftar peserta.
   - Otomatis menghasilkan `share_code` unik 6 karakter dan mengarahkan ke `/trip/[shareCode]`.
   - Quick-join bagi peserta yang sudah menerima kode 6 karakter.

2. **Halaman Detail Trip (`/trip/[shareCode]`)**
   - Header trip dengan judul, destinasi, rentang tanggal, indikator **Live Sync**, dan tombol **Salin Link Undangan**.
   - **Tab Rundown**: Jadwal kegiatan dikelompokkan per hari (`day_number`), jam, tombol buka Google Maps, catatan, checkbox selesai, serta modal tambah & edit kegiatan.
   - **Tab Patungan (Split Bill)**: Kartu ringkasan **Penyelesaian Patungan** otomatis dengan algoritma penyederhanaan transaksi minimal (`lib/splitBill.ts`), rincian saldo per peserta, tombol salin ringkasan untuk WhatsApp, riwayat pengeluaran, dan form tambah/edit pengeluaran dengan pemilih peserta yang ikut patungan.
   - **Tab Peserta & Info**: Daftar peserta dengan catatan pembagian kamar/kendaraan (`allocation_note`) yang bisa diedit inline, tambah peserta baru, serta **Checklist Perlengkapan Bersama** yang dapat dicentang dan ditugaskan ke peserta tertentu.

3. **Sinkronisasi Real-Time**
   - Perubahan pada tabel `trips`, `participants`, `itineraries`, `expenses`, dan `checklists` langsung tersinkron ke perangkat semua peserta melalui Supabase Realtime.

## Cara Setup & Menjalankan

### 1. Siapkan Database Supabase
1. Buat project baru di [Supabase](https://supabase.com).
2. Buka **SQL Editor** di dashboard Supabase.
3. Jalankan seluruh isi file [`supabase/schema.sql`](./supabase/schema.sql) untuk membuat tabel, indeks, RLS policy kolaboratif, dan mengaktifkan publikasi **Supabase Realtime**.

### 2. Konfigurasi Environment Variable
Salin `.env.example` menjadi `.env.local`:

```bash
cp .env.example .env.local
```

Isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` dari **Project Settings → API** di Supabase.

### 3. Install & Jalankan Aplikasi

```bash
npm install
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000) di browser.
