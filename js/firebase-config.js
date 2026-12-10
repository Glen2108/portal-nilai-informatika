// ============================================================================
// KONFIGURASI FIREBASE REALTIME DATABASE
// Ganti nilai di bawah ini dengan kredensial proyek Firebase Anda sendiri.
// Jika apiKey masih placeholder ("ISI_API_KEY_ANDA"), aplikasi otomatis memakai
// Mode Lokal (localStorage) agar tetap berjalan lancar tanpa error.
// ============================================================================

window.FIREBASE_CONFIG = {
  apiKey: "ISI_API_KEY_ANDA",
  authDomain: "portal-nilai-sman4-manado.firebaseapp.com",
  databaseURL: "https://portal-nilai-sman4-manado-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "portal-nilai-sman4-manado",
  storageBucket: "portal-nilai-sman4-manado.appspot.com",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:000000000000000000"
};

window.FIREBASE_DB_PATH = "sman4_manado/informatika_2026_2027_ganjil/nilai_siswa";
window.FIREBASE_LOGO_PATH = "sman4_manado/informatika_2026_2027_ganjil/school_logo";
