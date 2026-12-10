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

window.INITIAL_STUDENT_GRADES = [
  // Kelas X-2 (KKM 75)
  {
    id: "x2-01",
    nama: "Gabriella Rondonuwu",
    kelas: "X-2",
    tugasKuis: 86,
    catatan: 84,
    tugasKelompok: 85,
    ujianPraktek: 82,
    nilaiAkhirSemester: 88,
    rataRata: 85.0,
  },
  {
    id: "x2-02",
    nama: "Kevin Mangundap",
    kelas: "X-2",
    tugasKuis: 74,
    catatan: 72,
    tugasKelompok: 70,
    ujianPraktek: 73,
    nilaiAkhirSemester: 71,
    rataRata: 72.0,
  },
  {
    id: "x2-03",
    nama: "Natasha Lumowa",
    kelas: "X-2",
    tugasKuis: 90,
    catatan: 88,
    tugasKelompok: 87,
    ujianPraktek: 91,
    nilaiAkhirSemester: 89,
    rataRata: 89.0,
  },
  {
    id: "x2-04",
    nama: "Rafael Sumampouw",
    kelas: "X-2",
    tugasKuis: 78,
    catatan: 80,
    tugasKelompok: 76,
    ujianPraktek: 79,
    nilaiAkhirSemester: 77,
    rataRata: 78.0,
  },

  // Kelas XI-2 (KKM 80)
  {
    id: "xi2-01",
    nama: "Christania Palit",
    kelas: "XI-2",
    tugasKuis: 88,
    catatan: 85,
    tugasKelompok: 86,
    ujianPraktek: 87,
    nilaiAkhirSemester: 89,
    rataRata: 87.0,
  },
  {
    id: "xi2-02",
    nama: "Jeremy Tambajong",
    kelas: "XI-2",
    tugasKuis: 79,
    catatan: 81,
    tugasKelompok: 78,
    ujianPraktek: 80,
    nilaiAkhirSemester: 77,
    rataRata: 79.0,
  },
  {
    id: "xi2-03",
    nama: "Angeline Worang",
    kelas: "XI-2",
    tugasKuis: 92,
    catatan: 90,
    tugasKelompok: 89,
    ujianPraktek: 91,
    nilaiAkhirSemester: 93,
    rataRata: 91.0,
  },
  {
    id: "xi2-04",
    nama: "Bryan Kalangi",
    kelas: "XI-2",
    tugasKuis: 81,
    catatan: 82,
    tugasKelompok: 80,
    ujianPraktek: 83,
    nilaiAkhirSemester: 79,
    rataRata: 81.0,
  },

  // Kelas XII-5 (KKM 80)
  {
    id: "xii5-01",
    nama: "Samuel Mamahit",
    kelas: "XII-5",
    tugasKuis: 89,
    catatan: 87,
    tugasKelompok: 86,
    ujianPraktek: 88,
    nilaiAkhirSemester: 90,
    rataRata: 88.0,
  },
  {
    id: "xii5-02",
    nama: "Clarissa Tumbelaka",
    kelas: "XII-5",
    tugasKuis: 78,
    catatan: 80,
    tugasKelompok: 77,
    ujianPraktek: 79,
    nilaiAkhirSemester: 76,
    rataRata: 78.0,
  },
  {
    id: "xii5-03",
    nama: "Timothy Sondakh",
    kelas: "XII-5",
    tugasKuis: 93,
    catatan: 92,
    tugasKelompok: 91,
    ujianPraktek: 94,
    nilaiAkhirSemester: 91,
    rataRata: 92.2,
  },
  {
    id: "xii5-04",
    nama: "Vania Rorimpandey",
    kelas: "XII-5",
    tugasKuis: 84,
    catatan: 85,
    tugasKelompok: 82,
    ujianPraktek: 86,
    nilaiAkhirSemester: 83,
    rataRata: 84.0,
  },
];

window.getGradePredicate = function getGradePredicate(score) {
  if (score >= 90) return "A (Sangat Baik)";
  if (score >= 80) return "B (Baik)";
  if (score >= 75) return "C (Cukup)";
  return "D (Perlu Bimbingan)";
};