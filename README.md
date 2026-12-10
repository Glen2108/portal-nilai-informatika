# Portal Hasil Nilai Ujian Informatika — SMA Negeri 4 Manado

Aplikasi web untuk menampilkan hasil nilai ujian mata pelajaran **Informatika** Semester Ganjil (**Juli–November 2026**) Tahun Ajaran **2026/2027** di **SMA Negeri 4 Manado** (Kelas **X-2** KKM 75, **XI-2** KKM 78, **XII-5** KKM 80).

## Struktur Folder & File
- `index.html` — Struktur halaman utama, kop resmi sekolah, navigasi responsif, footer, dan popup awal transparan.
- `styles.css` — Gaya tambahan & navigasi aktif.
- `assets/logo-sman4.svg` — Logo bawaan sekolah (dapat diganti langsung lewat tombol **Upload Logo Sekolah** di header).
- `js/firebase-config.js` — Konfigurasi Firebase Realtime Database (otomatis memakai `localStorage` bila belum diisi kredensial Firebase).
- `js/data.js` — Data awal contoh nilai siswa, bobot nilai akhir, dan standar KKM tiap kelas.
- `js/validation.js` — Validasi nama lengkap, pencegahan angka/simbol terlarang, dan deteksi duplikat nama.
- `js/app.js` — Logika utama aplikasi, popup gerbang masuk, mode Admin (`Glendy2108`), dark/light mode, dan SweetAlert2.
- `vercel.json` — Konfigurasi deployment statis di Vercel.

## Cara Upload ke GitHub & Deploy ke Vercel
1. Ekstrak file ZIP ini ke folder lokal di komputer Anda.
2. Buat repositori baru di **GitHub**, lalu upload seluruh isi folder proyek ke repositori tersebut.
3. Buka **Vercel** (`vercel.com`), klik **Add New → Project**, pilih repositori GitHub Anda, lalu klik **Deploy** (tidak perlu build command khusus karena berbasis HTML/CSS/JS statis).
4. *(Opsional)* Untuk sinkronisasi realtime lintas perangkat, buat proyek di **Firebase Console**, aktifkan **Realtime Database**, dan salin konfigurasi proyek ke `js/firebase-config.js`.
