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
