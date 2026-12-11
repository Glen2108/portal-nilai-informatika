// ============================================================================
// KONFIGURASI KKM, & PENGATURAN AKSES PERAN (SISWA VS ADMIN GURU)
// SMA Negeri 4 Manado — Semester Ganjil (Juli - November 2026) TA 2026/2027
// ============================================================================

window.KKM_BY_CLASS = {
  "X-2": 75,
  "XI-2": 80,
  "XII-5": 80,
};

window.ADMIN_PASSWORD = "Glendy2108";

window.ROLE_ACCESS_CONFIG = {
  student: {
    label: "Akses Siswa",
    defaultDisplayName: "Siswa",
    requireName: true,
    requireClass: true,
    requirePassword: false,
  },
  admin: {
    label: "Akses Admin Guru",
    defaultDisplayName: "Glendy A. Taawoeda,S.Pd",
    defaultClassScope: "Semua Kelas",
    requireName: false,
    requireClass: false,
    requirePassword: true,
  },
};

window.STORAGE_KEYS = {
  GRADES: "sman4_inf_2026_1_grades_v1",
  LOGO: "sman4_inf_2026_1_logo_v1",
  THEME: "sman4_inf_2026_1_theme_v1",
};

window.calculateFinalScore = function calculateFinalScore(
  tugasKuis = 0,
  catatan = 0,
  tugasKelompok = 0,
  ujianPraktek = 0,
  nilaiAkhirSemester = 0
) {
  const nums = [
    tugasKuis,
    catatan,
    tugasKelompok,
    ujianPraktek,
    nilaiAkhirSemester,
  ].map((v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  });

  const avg = nums.reduce((acc, val) => acc + val, 0) / 5;
  return Math.round(avg * 10) / 10;
};

window.INITIAL_STUDENT_GRADES = [];

window.getGradePredicate = function getGradePredicate(score) {
  if (score >= 90) return "A (Sangat Baik)";
  if (score >= 80) return "B (Baik)";
  if (score >= 75) return "C (Cukup)";
  return "D (Perlu Bimbingan)";
};
```[cite: 15]

### `validation.js`
```javascript
// ============================================================================
// VALIDASI NAMA LENGKAP & PENCEGAHAN DUPLIKAT (HURUF / ANGKA / SIMBOL)
// ============================================================================

window.normalizeNameKey = function normalizeNameKey(rawName) {
  return String(rawName || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
};

window.validateStudentNameInput = function validateStudentNameInput(rawName, existingRecords = [], options = {}) {
  const { ignoreId = null, allowExistingStudent = false } = options;
  const trimmed = String(rawName || "").trim();

  if (!trimmed) {
    return { valid: false, message: "Nama lengkap wajib diisi sebelum melanjutkan." };
  }

  if (trimmed.length < 3) {
    return { valid: false, message: "Nama lengkap minimal terdiri dari 3 karakter." };
  }

  // Cegah angka maupun karakter non-huruf (kecuali spasi, apostrof, dan titik)
  if (/[0-9]/.test(trimmed)) {
    return {
      valid: false,
      message: "Nama lengkap tidak boleh mengandung angka (0-9). Masukkan nama huruf saja.",
    };
  }

  if (!/^[A-Za-zÀ-ÖØ-öø-ÿ\s'.-]+$/.test(trimmed)) {
    return {
      valid: false,
      message: "Nama lengkap hanya boleh menggunakan huruf, spasi, titik (.), atau apostrof (').",
    };
  }

  const candidateKey = window.normalizeNameKey(trimmed);
  if (!candidateKey || candidateKey.length < 3) {
    return { valid: false, message: "Format nama kurang valid. Pastikan menggunakan huruf alfabet." };
  }

  // Cek duplikat berdasarkan normalisasi huruf/kata yang sudah ada
  const duplicate = existingRecords.find((item) => {
    if (!item || !item.nama) return false;
    if (ignoreId && item.id === ignoreId) return false;
    const existingKey = window.normalizeNameKey(item.nama);
    if (!existingKey) return false;

    if (existingKey === candidateKey) return true;

    // Cegah duplikat variasi imbuhan eksplisit di akhir nama (misal: "budi bagian a" atau "budi no 1")
    const strippedCandidate = candidateKey.replace(/\s+(ke|no|nomor|bagian|part)\s+[a-z0-9]+$/i, "").trim();
    const strippedExisting = existingKey.replace(/\s+(ke|no|nomor|bagian|part)\s+[a-z0-9]+$/i, "").trim();
    return strippedCandidate.length >= 4 && strippedCandidate === strippedExisting;
  });

  if (duplicate && !allowExistingStudent) {
    return {
      valid: false,
      isDuplicate: true,
      matchedRecord: duplicate,
      message: `Nama "${trimmed}" terdeteksi duplikat dengan data yang sudah terdaftar (${duplicate.nama} — Kelas ${duplicate.kelas}).`,
    };
  }

  return {
    valid: true,
    duplicateRecord: duplicate || null,
    cleanName: trimmed.replace(/\s+/g, " "),
  };
};