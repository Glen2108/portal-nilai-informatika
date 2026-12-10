// ============================================================================
// DATA AWAL, KONFIGURASI KKM, & PENGATURAN AKSES PERAN (SISWA VS ADMIN GURU)
// SMA Negeri 4 Manado — Semester Ganjil (Juli - November 2026) TA 2026/2027
// ============================================================================

window.KKM_BY_CLASS = {
  "X-2": 75,
  "XI-2": 80,
  "XII-5": 80,
};

window.ADMIN_PASSWORD = "Glendy2108";

// Konfigurasi pembeda alur masuk antara Akses Siswa dan Akses Admin Guru:
// - Siswa: wajib mengisi Nama Lengkap dan Pilihan Kelas.
// - Admin Guru: cukup mengisi Password saja (tidak wajib mengisi Nama Lengkap maupun Pilihan Kelas).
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

window.INITIAL_STUDENT_GRADES = [
  // Kelas X-2 (KKM 75)
  { id: "x2-01", nama: "Gabriella Rondonuwu", kelas: "X-2", formatif: 86, pts: 82, pas: 88 },
  { id: "x2-02", nama: "Kevin Mangundap", kelas: "X-2", formatif: 74, pts: 70, pas: 72 },
  { id: "x2-03", nama: "Natasha Lumowa", kelas: "X-2", formatif: 90, pts: 87, pas: 91 },
  { id: "x2-04", nama: "Rafael Sumampouw", kelas: "X-2", formatif: 78, pts: 76, pas: 80 },

  // Kelas XI-2 (KKM 80)
  { id: "xi2-01", nama: "Christania Palit", kelas: "XI-2", formatif: 88, pts: 85, pas: 86 },
  { id: "xi2-02", nama: "Jeremy Tambajong", kelas: "XI-2", formatif: 79, pts: 78, pas: 80 },
  { id: "xi2-03", nama: "Angeline Worang", kelas: "XI-2", formatif: 92, pts: 89, pas: 94 },
  { id: "xi2-04", nama: "Bryan Kalangi", kelas: "XI-2", formatif: 81, pts: 80, pas: 82 },

  // Kelas XII-5 (KKM 80)
  { id: "xii5-01", nama: "Samuel Mamahit", kelas: "XII-5", formatif: 89, pts: 86, pas: 90 },
  { id: "xii5-02", nama: "Clarissa Tumbelaka", kelas: "XII-5", formatif: 78, pts: 77, pas: 79 },
  { id: "xii5-03", nama: "Timothy Sondakh", kelas: "XII-5", formatif: 93, pts: 91, pas: 95 },
  { id: "xii5-04", nama: "Vania Rorimpandey", kelas: "XII-5", formatif: 84, pts: 82, pas: 85 },
];

window.calculateFinalScore = function calculateFinalScore(formatif, pts, pas) {
  const f = Number(formatif) || 0;
  const m = Number(pts) || 0;
  const a = Number(pas) || 0;
  return Math.round(f * 0.4 + m * 0.3 + a * 0.3);
};

window.getGradePredicate = function getGradePredicate(score) {
  if (score >= 90) return "A (Sangat Baik)";
  if (score >= 80) return "B (Baik)";
  if (score >= 75) return "C (Cukup)";
  return "D (Perlu Bimbingan)";
};
