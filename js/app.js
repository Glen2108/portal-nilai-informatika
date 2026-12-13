// ============================================================================
// APLIKASI UTAMA PORTAL NILAI INFORMATIKA — SMA NEGERI 4 MANADO
// Login Admin Murni Firebase Auth saat Firebase Aktif + Realtime Database (Per Kelas) + SweetAlert2
// Format 6 Komponen Nilai + Rata-Rata Otomatis + Auto-Fokus Nama Siswa Setelah Simpan
// Saran Nama Terdaftar + Pilihan Kelas Otomatis + Notifikasi Nama Belum Terdaftar
// ============================================================================

(function () {
  const AVAILABLE_CLASSES = ["X-2", "XI-2", "XII-5"];
  const REMEMBERED_STUDENT_KEY = "sman4_inf_2026_1_remembered_student_v1";

  const state = {
    grades: [],
    activePage: "beranda",
    role: "student", // "student" | "admin"
    currentUserName: "",
    currentUserClass: "",
    isVerified: false,
    firebaseReady: false,
    authReady: false,
    auth: null,
    dbRef: null,
    logoRef: null,
    rekapSortOrder: "NONE", // "NONE" | "ASC" | "DESC"
    rekapPage: 1,
    rekapPageSize: 10,
    adminPage: 1,
    adminPageSize: 10,
    adminClassFilter: "ALL",
    adminSearchQuery: "",
    adminSortOrder: "NONE", // "NONE" | "ASC" | "DESC"
    adminLastSelectedClass: "X-2",
  };

  let authInitResolved = false;
  const classListeners = [];

  const notify = {
    toast(icon, title) {
      if (!window.Swal) return;
      Swal.fire({
        toast: true,
        position: "top-end",
        icon,
        title,
        showConfirmButton: false,
        timer: 2400,
        timerProgressBar: true,
      });
    },
    error(title, text) {
      if (!window.Swal) return alert(`${title}: ${text}`);
      Swal.fire({
        icon: "error",
        title,
        text,
        confirmButtonColor: "#1d4ed8",
      });
    },
    success(title, text) {
      if (!window.Swal) return alert(`${title}: ${text}`);
      Swal.fire({
        icon: "success",
        title,
        text,
        confirmButtonColor: "#1d4ed8",
      });
    },
  };

  function getStorageKeys() {
    return (
      window.STORAGE_KEYS || {
        GRADES: "sman4_inf_2026_1_grades_v1",
        LOGO: "sman4_inf_2026_1_logo_v1",
        THEME: "sman4_inf_2026_1_theme_v1",
      }
    );
  }

  function getKkmMap() {
    return (
      window.KKM_BY_CLASS || {
        "X-2": 75,
        "XI-2": 80,
        "XII-5": 80,
      }
    );
  }

  function normalizeNameKeySafe(rawName) {
    if (typeof window.normalizeNameKey === "function") {
      return window.normalizeNameKey(rawName);
    }
    return String(rawName || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z\s]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function validateStudentNameSafe(rawName, existingRecords = [], options = {}) {
    if (typeof window.validateStudentNameInput === "function") {
      return window.validateStudentNameInput(rawName, existingRecords, options);
    }
    const clean = String(rawName || "").trim().replace(/\s+/g, " ");
    if (!clean) return { valid: false, message: "Nama lengkap wajib diisi." };
    return { valid: true, cleanName: clean };
  }

  function saveRememberedStudent(name, className, verified = true) {
    const cleanName = String(name || "").trim().replace(/\s+/g, " ");
    const cleanClass = String(className || "").trim();
    if (!cleanName || !cleanClass) return;
    try {
      localStorage.setItem(
        REMEMBERED_STUDENT_KEY,
        JSON.stringify({
          nama: cleanName,
          kelas: cleanClass,
          verified: Boolean(verified),
        })
      );
    } catch (_) {}
  }

  function loadRememberedStudent() {
    try {
      const raw = localStorage.getItem(REMEMBERED_STUDENT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.nama && parsed.kelas) {
        return {
          nama: String(parsed.nama).trim().replace(/\s+/g, " "),
          kelas: String(parsed.kelas).trim(),
          verified: Boolean(parsed.verified),
        };
      }
    } catch (_) {}
    return null;
  }

  function hasRememberedStudentIdentity() {
    const kkmMap = getKkmMap();
    return Boolean(state.currentUserName && state.currentUserClass && kkmMap[state.currentUserClass]);
  }

  function pickElement(...ids) {
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) return el;
    }
    return null;
  }

  const dom = {
    gatekeeperOverlay: pickElement("gatekeeper-overlay"),
    gatekeeperForm: pickElement("gatekeeper-form"),
    gatekeeperDescription: pickElement("gatekeeper-description"),
    studentFieldsWrapper: pickElement("student-fields-wrapper"),
    gatekeeperName: pickElement("gatekeeper-name"),
    studentNameSuggestions: pickElement("student-name-suggestions"),
    gatekeeperClass: pickElement("gatekeeper-class"),
    gatekeeperPassword: pickElement("gatekeeper-password"),
    adminPasswordWrapper: pickElement("admin-password-wrapper"),
    roleBtnStudent: pickElement("role-btn-student"),
    roleBtnAdmin: pickElement("role-btn-admin"),
    syncBadge: pickElement("sync-status-badge"),
    sessionPill: pickElement("active-session-pill"),
    navAdminBtn: pickElement("nav-admin-btn"),
    mobileNavAdminBtn: pickElement("mobile-nav-admin-btn"),
    themeToggleBtn: pickElement("theme-toggle-btn"),
    themeSun: pickElement("theme-icon-sun"),
    themeMoon: pickElement("theme-icon-moon"),
    reopenGatekeeperBtn: pickElement("reopen-gatekeeper-btn"),
    quickLogoutBtn: pickElement("quick-logout-btn"),
    mobileQuickLogoutBtn: pickElement("mobile-quick-logout-btn"),
    mobileReopenGatekeeperBtn: pickElement("mobile-reopen-gatekeeper-btn"),
    footerGatekeeperBtn: pickElement("footer-gatekeeper-btn"),
    mobileMenuBtn: pickElement("mobile-menu-btn"),
    mobileDrawer: pickElement("mobile-drawer"),
    mobileDrawerBackdrop: pickElement("mobile-drawer-backdrop"),
    mobileDrawerClose: pickElement("mobile-drawer-close"),
    logoUploadInput: pickElement("logo-upload-input"),
    schoolLogoImg: pickElement("school-logo-img"),
    gatekeeperLogoPreview: pickElement("gatekeeper-logo-preview"),
    studentResultContainer: pickElement("student-result-container"),
    rekapClassFilter: pickElement("rekap-class-filter"),
    rekapSearchInput: pickElement("rekap-search-input"),
    rekapPageSizeSelect: pickElement("rekap-page-size"),
    rekapStatsGrid: pickElement("rekap-stats-grid"),
    rekapTableBody: pickElement("rekap-table-body"),
    rekapPaginationContainer: pickElement("rekap-pagination"),
    adminForm: pickElement("admin-grade-form"),
    adminEditId: pickElement("admin-edit-id"),
    adminName: pickElement("admin-student-name"),
    adminClass: pickElement("admin-student-class"),
    adminTugasKuis: pickElement(
      "admin-score-tugas-kuis",
      "admin-score-tugas",
      "admin-score-formatif"
    ),
    adminCatatan: pickElement("admin-score-catatan"),
    adminTugasKelompok: pickElement(
      "admin-score-tugas-kelompok",
      "admin-score-kelompok",
      "admin-score-pts"
    ),
    adminUjianPraktek: pickElement(
      "admin-score-ujian-praktek",
      "admin-score-praktek"
    ),
    adminKehadiran: pickElement(
      "admin-score-kehadiran",
      "admin-score-absensi",
      "admin-score-presensi"
    ),
    adminNilaiAkhirSemester: pickElement(
      "admin-score-nilai-akhir-semester",
      "admin-score-uas",
      "admin-score-pas"
    ),
    adminAutoAveragePreview: pickElement(
      "admin-auto-average",
      "admin-average-preview",
      "admin-rata-rata"
    ),
    adminSaveBtn: pickElement("admin-save-btn"),
    adminCancelEditBtn: pickElement("admin-cancel-edit-btn"),
    adminSearchInput: pickElement("admin-search-input"),
    adminClassFilter: pickElement("admin-class-filter"),
    adminPageSizeSelect: pickElement("admin-page-size"),
    adminTableBody: pickElement("admin-table-body"),
    adminPaginationContainer: pickElement("admin-pagination"),
    resetDemoDataBtn: pickElement("reset-demo-data-btn"),
  };

  function getStickyAdminClass() {
    if (AVAILABLE_CLASSES.includes(state.adminLastSelectedClass)) {
      return state.adminLastSelectedClass;
    }
    if (dom.adminClass && AVAILABLE_CLASSES.includes(dom.adminClass.value)) {
      state.adminLastSelectedClass = dom.adminClass.value;
      return dom.adminClass.value;
    }
    return "X-2";
  }

  function setStickyAdminClass(className, syncSelect = true) {
    if (!AVAILABLE_CLASSES.includes(className)) return;
    state.adminLastSelectedClass = className;
    if (syncSelect && dom.adminClass) {
      dom.adminClass.value = className;
    }
  }

  function sortStudentsByName(list, sortOrder = "NONE") {
    if (sortOrder !== "ASC" && sortOrder !== "DESC") return list;
    const dir = sortOrder === "ASC" ? 1 : -1;
    return [...list].sort((a, b) => {
      const nameA = String((a && a.nama) || "").trim();
      const nameB = String((b && b.nama) || "").trim();
      const cmp = nameA.localeCompare(nameB, "id", { sensitivity: "base" });
      if (cmp !== 0) return cmp * dir;
      return String((a && a.kelas) || "").localeCompare(String((b && b.kelas) || ""), "id", {
        sensitivity: "base",
      });
    });
  }

  function getSortLabelText(sortOrder) {
    if (sortOrder === "ASC") return "Sort: A–Z";
    if (sortOrder === "DESC") return "Sort: Z–A";
    return "Sort: A–Z";
  }

  function nextSortOrder(currentOrder) {
    if (currentOrder === "ASC") return "DESC";
    if (currentOrder === "DESC") return "NONE";
    return "ASC";
  }

  function toNumberOrZero(val) {
    if (val === "" || val === null || val === undefined) return 0;
    const num = Number(val);
    return Number.isFinite(num) ? num : 0;
  }

  function roundOneDecimal(val) {
    return Math.round(Number(val || 0) * 10) / 10;
  }

  function normalizeGradeComponents(item = {}) {
    const tugasKuis = toNumberOrZero(
      item.tugasKuis !== undefined
        ? item.tugasKuis
        : item.tugas_kuis !== undefined
          ? item.tugas_kuis
          : item.formatif
    );
    const catatan = toNumberOrZero(
      item.catatan !== undefined ? item.catatan : item.scoreCatatan
    );
    const tugasKelompok = toNumberOrZero(
      item.tugasKelompok !== undefined
        ? item.tugasKelompok
        : item.tugas_kelompok !== undefined
          ? item.tugas_kelompok
          : item.pts
    );
    const ujianPraktek = toNumberOrZero(
      item.ujianPraktek !== undefined
        ? item.ujianPraktek
        : item.ujian_praktek !== undefined
          ? item.ujian_praktek
          : item.praktek
    );
    const kehadiran = toNumberOrZero(
      item.kehadiran !== undefined
        ? item.kehadiran
        : item.absensi !== undefined
          ? item.absensi
          : item.presensi
    );
    const nilaiAkhirSemester = toNumberOrZero(
      item.nilaiAkhirSemester !== undefined
        ? item.nilaiAkhirSemester
        : item.nilai_akhir_semester !== undefined
          ? item.nilai_akhir_semester
          : item.uas !== undefined
            ? item.uas
            : item.pas
    );

    return {
      tugasKuis,
      catatan,
      tugasKelompok,
      ujianPraktek,
      kehadiran,
      nilaiAkhirSemester,
    };
  }

  function calculateAverageScore(itemOrScores) {
    const c =
      itemOrScores && typeof itemOrScores === "object" && !Array.isArray(itemOrScores)
        ? normalizeGradeComponents(itemOrScores)
        : normalizeGradeComponents({
            tugasKuis: arguments[0],
            catatan: arguments[1],
            tugasKelompok: arguments[2],
            ujianPraktek: arguments[3],
            kehadiran: arguments[4],
            nilaiAkhirSemester: arguments[5],
          });

    const avg =
      (c.tugasKuis +
        c.catatan +
        c.tugasKelompok +
        c.ujianPraktek +
        c.kehadiran +
        c.nilaiAkhirSemester) /
      6;
    return roundOneDecimal(avg);
  }

  function getGradePredicate(score) {
    if (typeof window.getGradePredicate === "function") {
      return window.getGradePredicate(score);
    }
    if (score >= 90) return "A (Sangat Baik)";
    if (score >= 80) return "B (Baik)";
    if (score >= 75) return "C (Cukup)";
    return "D (Perlu Bimbingan)";
  }

  function updateAdminAutoAveragePreview() {
    if (!dom.adminAutoAveragePreview) return;

    const rawInputs = [
      dom.adminTugasKuis ? dom.adminTugasKuis.value : "",
      dom.adminCatatan ? dom.adminCatatan.value : "",
      dom.adminTugasKelompok ? dom.adminTugasKelompok.value : "",
      dom.adminUjianPraktek ? dom.adminUjianPraktek.value : "",
      dom.adminKehadiran ? dom.adminKehadiran.value : "",
      dom.adminNilaiAkhirSemester ? dom.adminNilaiAkhirSemester.value : "",
    ];

    const hasAnyInput = rawInputs.some((v) => String(v || "").trim() !== "");
    if (!hasAnyInput) {
      dom.adminAutoAveragePreview.textContent = "0.0";
      return;
    }

    const avg = calculateAverageScore({
      tugasKuis: toNumberOrZero(rawInputs[0]),
      catatan: toNumberOrZero(rawInputs[1]),
      tugasKelompok: toNumberOrZero(rawInputs[2]),
      ujianPraktek: toNumberOrZero(rawInputs[3]),
      kehadiran: toNumberOrZero(rawInputs[4]),
      nilaiAkhirSemester: toNumberOrZero(rawInputs[5]),
    });

    dom.adminAutoAveragePreview.textContent = avg.toFixed(1);
  }

  function getRoleConfig(roleKey) {
    const map = window.ROLE_ACCESS_CONFIG || {};
    if (roleKey === "admin") {
      return {
        requireName: false,
        requireClass: false,
        requirePassword: true,
        defaultDisplayName: "Glendy A. Taawoeda,S.Pd",
        defaultClassScope: "Semua Kelas",
        ...(map.admin || {}),
      };
    }
    return {
      requireName: true,
      requireClass: true,
      requirePassword: false,
      defaultDisplayName: "Siswa",
      ...(map.student || {}),
    };
  }

  function isLockedStudentSession() {
    return state.role === "student" && state.isVerified && Boolean(state.currentUserClass);
  }

  function syncRekapClassLock() {
    if (!dom.rekapClassFilter) return;

    const locked = isLockedStudentSession();
    const options = Array.from(dom.rekapClassFilter.options);

    if (locked) {
      dom.rekapClassFilter.value = state.currentUserClass;
      dom.rekapClassFilter.disabled = true;
      options.forEach((opt) => {
        const isAllowed = opt.value === state.currentUserClass;
        opt.disabled = !isAllowed;
        opt.hidden = !isAllowed;
      });
    } else {
      dom.rekapClassFilter.disabled = false;
      options.forEach((opt) => {
        opt.disabled = false;
        opt.hidden = false;
      });
    }
  }

  const PERIOD_STORAGE_KEY = "portal_nilai_active_period_id_v1";
  const PERIOD_LIST_STORAGE_KEY = "portal_nilai_periods_list_v1";

  const DEFAULT_PERIODS = [
    {
      id: "2026_2027_ganjil",
      label: "Semester Ganjil TA 2026/2027",
      dbPath: "portal_nilai_informatika/periods/2026_2027_ganjil/grades",
      logoPath: "portal_nilai_informatika/periods/2026_2027_ganjil/logo",
    },
    {
      id: "2026_2027_genap",
      label: "Semester Genap TA 2026/2027",
      dbPath: "portal_nilai_informatika/periods/2026_2027_genap/grades",
      logoPath: "portal_nilai_informatika/periods/2026_2027_genap/logo",
    },
    {
      id: "2027_2028_ganjil",
      label: "Semester Ganjil TA 2027/2028",
      dbPath: "portal_nilai_informatika/periods/2027_2028_ganjil/grades",
      logoPath: "portal_nilai_informatika/periods/2027_2028_ganjil/logo",
    },
  ];

  function sanitizePeriodId(raw) {
    return String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_")
      .replace(/^_+|_+$/g, "");
  }

  function loadPeriodsCatalog() {
    try {
      const raw = localStorage.getItem(PERIOD_LIST_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.filter((p) => p && p.id && p.label && p.dbPath);
        }
      }
    } catch (_) {}
    localStorage.setItem(PERIOD_LIST_STORAGE_KEY, JSON.stringify(DEFAULT_PERIODS));
    return [...DEFAULT_PERIODS];
  }

  function savePeriodsCatalog(list) {
    localStorage.setItem(PERIOD_LIST_STORAGE_KEY, JSON.stringify(list));
  }

  function getActivePeriod() {
    const catalog = loadPeriodsCatalog();
    const savedId = localStorage.getItem(PERIOD_STORAGE_KEY) || "2026_2027_ganjil";
    return catalog.find((p) => p.id === savedId) || catalog[0] || DEFAULT_PERIODS[0];
  }

  function getPeriodGradesStorageKey(periodId) {
    const keys = getStorageKeys();
    const baseKey = keys.GRADES || "portal_nilai_grades_v1";
    return `${baseKey}__${periodId}`;
  }

  function getActiveDbBasePath() {
    const period = getActivePeriod();
    if (period && period.dbPath) return String(period.dbPath).replace(/\/+$/, "");
    return String(window.FIREBASE_DB_PATH || "portal_nilai_informatika/grades").replace(/\/+$/, "");
  }

  function getActiveLogoPath() {
    const period = getActivePeriod();
    if (period && period.logoPath) return String(period.logoPath).replace(/\/+$/, "");
    return String(window.FIREBASE_LOGO_PATH || "portal_nilai_informatika/logo").replace(/\/+$/, "");
  }

  function switchActivePeriod(nextPeriodId, options = {}) {
    const catalog = loadPeriodsCatalog();
    const target = catalog.find((p) => p.id === nextPeriodId);
    if (!target) return;

    const keys = getStorageKeys();
    localStorage.setItem(PERIOD_STORAGE_KEY, target.id);
    if (state.firebaseReady && typeof window.firebase !== "undefined") {
      const db = window.firebase.database();
      state.dbRef = db.ref(getActiveDbBasePath());
      if (state.logoRef && typeof state.logoRef.off === "function") {
        state.logoRef.off("value");
      }
      state.logoRef = db.ref(getActiveLogoPath());
      state.logoRef.on("value", (snapshot) => {
        const logoData = snapshot.val();
        if (typeof logoData === "string" && logoData.startsWith("data:image/")) {
          applyLogoImage(logoData);
          localStorage.setItem(keys.LOGO, logoData);
        }
      });
      attachGradesListeners();
    } else {
      state.grades = loadLocalGrades();
      renderAllViews();
    }

    renderPeriodManagerBar();
    renderRekapKelas();
    renderAdminTable();
    if (!options.silent) {
      notify.toast("info", `Periode aktif: ${target.label}`);
    }
  }

  function downloadCsvTemplate() {
    if (state.role !== "admin" || !state.isVerified) {
      notify.error("Akses Ditolak", "Hanya Admin Guru yang dapat mengunduh template CSV.");
      return;
    }
    const headers = [
      "Nama Siswa",
      "Kelas",
      "Tugas/Kuis",
      "Catatan",
      "Tugas Kelompok",
      "Ujian Praktek",
      "Kehadiran",
      "Nilai Akhir Semester",
    ];
    const sampleRows = [
      ["Contoh Siswa Satu", "X-2", 85, 84, 86, 88, 95, 87],
      ["Contoh Siswa Dua", "XI-2", 80, 82, 79, 85, 90, 84],
    ];
    const csvLines = [
      headers.map(escapeCsvCell).join(","),
      ...sampleRows.map((r) => r.map(escapeCsvCell).join(",")),
    ];
    const filename = "template-impor-nilai-informatika.csv";
    triggerFileDownload(filename, "\uFEFF" + csvLines.join("\n"), "text/csv;charset=utf-8;");
    notify.success("Template CSV Diunduh", `File ${filename} siap diisi dan diimpor kembali.`);
  }

  function printStudentGradeCard() {
    window.print();
  }

  function renderPeriodManagerBar() {
    if (!dom.adminTableBody) return;
    const tableEl = dom.adminTableBody.closest("table");
    const wrapperEl = tableEl ? tableEl.parentElement : null;
    if (!wrapperEl || !wrapperEl.parentElement) return;
    const hostEl = wrapperEl.parentElement;

    let bar = document.getElementById("admin-period-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "admin-period-bar";
      bar.className =
        "mb-4 p-3.5 rounded-2xl bg-blue-50/70 dark:bg-slate-800/70 border border-blue-200/80 dark:border-slate-700 flex flex-col lg:flex-row lg:items-center justify-between gap-3";
      const toolbar = document.getElementById("admin-table-toolbar");
      if (toolbar && toolbar.parentElement === hostEl) {
        hostEl.insertBefore(bar, toolbar);
      } else {
        hostEl.insertBefore(bar, wrapperEl);
      }
    }

    const catalog = loadPeriodsCatalog();
    const activePeriod = getActivePeriod();

    bar.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <span class="text-xs font-extrabold uppercase tracking-wide text-blue-800 dark:text-blue-300">
          Periode Aktif:
        </span>
        <select
          id="admin-period-select"
          class="px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold bg-white dark:bg-slate-900 border border-blue-200 dark:border-slate-600 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          ${catalog
            .map(
              (p) =>
                `<option value="${escapeHtml(p.id)}" ${p.id === activePeriod.id ? "selected" : ""}>${escapeHtml(p.label)}</option>`
            )
            .join("")}
        </select>
        <span class="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-xs" title="${escapeHtml(getActiveDbBasePath())}">
          Path: ${escapeHtml(getActiveDbBasePath())}
        </span>
      </div>
      <div class="flex items-center flex-wrap gap-2">
        <button
          type="button"
          id="admin-download-template-btn"
          class="px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
        >
          Unduh Template CSV
        </button>
        <button
          type="button"
          id="admin-add-period-btn"
          class="px-3 py-1.5 rounded-xl text-xs font-bold bg-blue-700 hover:bg-blue-800 text-white transition"
        >
          + Tambah Semester / TA Baru
        </button>
      </div>
    `;

    const selectEl = document.getElementById("admin-period-select");
    if (selectEl) {
      selectEl.onchange = () => {
        state.adminPage = 1;
        switchActivePeriod(selectEl.value);
      };
    }

    const tplBtn = document.getElementById("admin-download-template-btn");
    if (tplBtn) {
      tplBtn.onclick = downloadCsvTemplate;
    }
    const addBtn = document.getElementById("admin-add-period-btn");
    if (addBtn) {
      addBtn.onclick = () => {
        if (!window.Swal) return;
        Swal.fire({
          title: "Tambah Periode Semester / TA Baru",
          html: `
            <div class="text-left space-y-3 mt-2">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Label Periode</label>
                <input id="swal-period-label" type="text" placeholder="Contoh: Semester Genap TA 2027/2028" class="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900" />
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1">Kode Path (huruf kecil, angka, underscore)</label>
                <input id="swal-period-code" type="text" placeholder="Contoh: 2027_2028_genap" class="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900" />
              </div>
            </div>
          `,
          showCancelButton: true,
          confirmButtonColor: "#1d4ed8",
          confirmButtonText: "Simpan & Aktifkan",
          cancelButtonText: "Batal",
          preConfirm: () => {
            const labelVal = String(document.getElementById("swal-period-label")?.value || "").trim();
            const rawCode = String(document.getElementById("swal-period-code")?.value || "").trim();
            const codeVal = sanitizePeriodId(rawCode || labelVal);
            if (!labelVal) {
              Swal.showValidationMessage("Label periode wajib diisi.");
              return false;
            }
            if (!codeVal) {
              Swal.showValidationMessage("Kode path periode tidak valid.");
              return false;
            }
            return { label: labelVal, id: codeVal };
          },
        }).then((res) => {
          if (!res.isConfirmed || !res.value) return;
          const currentList = loadPeriodsCatalog();
          const exists = currentList.find((item) => item.id === res.value.id);
          const newPeriod = exists || {
            id: res.value.id,
            label: res.value.label,
            dbPath: `portal_nilai_informatika/periods/${res.value.id}/grades`,
            logoPath: `portal_nilai_informatika/periods/${res.value.id}/logo`,
          };
          if (!exists) {
            currentList.push(newPeriod);
            savePeriodsCatalog(currentList);
          }
          state.adminPage = 1;
          switchActivePeriod(newPeriod.id);
          notify.success("Periode Aktif Diperbarui", `Data kini terpisah di periode: ${newPeriod.label}`);
        });
      };
    }
  }

  function getClassGradesRef(className) {
    const db = window.firebase.database();
    const basePath = getActiveDbBasePath();
    return db.ref(`${basePath}/${className}`);
  }

  function detachClassListeners() {
    while (classListeners.length > 0) {
      const { ref, cb } = classListeners.pop();
      ref.off("value", cb);
    }
  }

  function attachGradesListeners() {
    if (!state.firebaseReady || typeof window.firebase === "undefined") return;
    detachClassListeners();

    const locked = isLockedStudentSession();
    const targetClasses = locked ? [state.currentUserClass] : AVAILABLE_CLASSES;
    const buckets = {};

    const rebuildFromBuckets = () => {
      const merged = [];
      targetClasses.forEach((cls) => {
        const items = buckets[cls] || [];
        items.forEach((item) => merged.push({ ...item, kelas: cls }));
      });
      state.grades = merged;
      saveLocalGrades(merged);
      renderAllViews();
      if (state.role === "student" && !state.isVerified && dom.gatekeeperName) {
        renderStudentNameSuggestions(dom.gatekeeperName.value);
      }
    };

    targetClasses.forEach((cls) => {
      const ref = getClassGradesRef(cls);
      const cb = (snapshot) => {
        const val = snapshot.val();
        buckets[cls] =
          val && typeof val === "object"
            ? Object.entries(val)
                .map(([key, item]) => ({
                  id: (item && item.id) || key,
                  ...(item || {}),
                  kelas: cls,
                }))
                .filter((x) => x && x.nama)
            : [];
        rebuildFromBuckets();
      };
      ref.on("value", cb);
      classListeners.push({ ref, cb });
    });
  }

  function syncGradesToFirebaseByClass(nextGrades, targetClasses = AVAILABLE_CLASSES) {
    const promises = targetClasses.map((cls) => {
      const payload = {};
      nextGrades
        .filter((item) => item.kelas === cls)
        .forEach((item) => {
          payload[item.id] = { ...item, kelas: cls };
        });
      return getClassGradesRef(cls).set(payload);
    });
    return Promise.all(promises);
  }

  function performQuickLogout(showNotice = true) {
    const remembered =
      state.role === "student" && state.currentUserName && state.currentUserClass
        ? { nama: state.currentUserName, kelas: state.currentUserClass }
        : loadRememberedStudent();

    if (remembered) {
      saveRememberedStudent(remembered.nama, remembered.kelas, false);
    }

    const finishLogout = () => {
      state.isVerified = false;
      state.role = "student";
      state.currentUserName = remembered ? remembered.nama : "";
      state.currentUserClass = remembered ? remembered.kelas : "";
      updateAdminVisibility(false);
      updateSessionUI();
      syncRekapClassLock();
      attachGradesListeners();
      resetAdminForm(false);
      navigateTo("beranda");
      renderAllViews();
      openGatekeeper();
      if (showNotice) {
        notify.toast(
          "info",
          remembered
            ? "Sesi diakhiri. Identitas siswa tetap tersimpan dan terkunci."
            : "Sesi diakhiri. Silakan verifikasi ulang."
        );
      }
    };

    if (state.authReady && state.auth && state.auth.currentUser) {
      state.auth
        .signOut()
        .catch(() => {})
        .finally(finishLogout);
      return;
    }

    finishLogout();
  }

  function initTheme() {
    const keys = getStorageKeys();
    const saved = localStorage.getItem(keys.THEME);
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const isDark = saved ? saved === "dark" : prefersDark;
    applyTheme(isDark);
  }

  function applyTheme(isDark) {
    const keys = getStorageKeys();
    document.documentElement.classList.toggle("dark", isDark);
    localStorage.setItem(keys.THEME, isDark ? "dark" : "light");
    if (dom.themeSun && dom.themeMoon) {
      dom.themeSun.classList.toggle("hidden", !isDark);
      dom.themeMoon.classList.toggle("hidden", isDark);
    }
  }

  function saveLocalGrades(list) {
    const period = getActivePeriod();
    const key = getPeriodGradesStorageKey(period.id);
    localStorage.setItem(key, JSON.stringify(list));
  }

  function loadLocalGrades() {
    const keys = getStorageKeys();
    const period = getActivePeriod();
    const key = getPeriodGradesStorageKey(period.id);
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) {}
    if (period.id === "2026_2027_ganjil") {
      try {
        const legacyRaw = localStorage.getItem(keys.GRADES);
        if (legacyRaw !== null) {
          const parsedLegacy = JSON.parse(legacyRaw);
          if (Array.isArray(parsedLegacy)) {
            localStorage.setItem(key, JSON.stringify(parsedLegacy));
            return parsedLegacy;
          }
        }
      } catch (_) {}
      const seeded = Array.isArray(window.INITIAL_STUDENT_GRADES)
        ? [...window.INITIAL_STUDENT_GRADES]
        : [];
      saveLocalGrades(seeded);
      return seeded;
    }
    saveLocalGrades([]);
    return [];
  }

  function persistGrades(
    nextGrades,
    actionLabel = "Data diperbarui",
    affectedClasses = AVAILABLE_CLASSES,
    afterSaveCallback = null
  ) {
    state.grades = nextGrades;
    saveLocalGrades(nextGrades);

    if (state.firebaseReady) {
      syncGradesToFirebaseByClass(nextGrades, affectedClasses)
        .then(() => {
          renderAllViews();
          if (typeof afterSaveCallback === "function") afterSaveCallback();
          notify.toast("success", `${actionLabel} (Realtime Firebase)`);
        })
        .catch((err) => {
          renderAllViews();
          if (typeof afterSaveCallback === "function") afterSaveCallback();
          const code = err && err.code ? err.code : "";
          const msg =
            code === "PERMISSION_DENIED"
              ? `${actionLabel} secara lokal (Sesi Firebase Auth admin tidak memiliki izin tulis)`
              : `${actionLabel} (Tersimpan Lokal${code ? ": " + code : ""})`;
          notify.toast("warning", msg);
        });
    } else {
      renderAllViews();
      if (typeof afterSaveCallback === "function") afterSaveCallback();
      notify.toast("success", `${actionLabel} (Mode Lokal)`);
    }
  }

  function setSyncBadge(isRealtime) {
    if (!dom.syncBadge) return;
    if (isRealtime) {
      dom.syncBadge.className =
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300";
      dom.syncBadge.innerHTML =
        '<span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>Firebase Realtime';
    } else {
      dom.syncBadge.className =
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300";
      dom.syncBadge.innerHTML = '<span class="w-2 h-2 rounded-full bg-amber-500"></span>Mode Lokal';
    }
  }

  function syncAdminSessionFromAuthUser(user) {
    const roleCfg = getRoleConfig("admin");
    const expectedEmail = String(window.FIREBASE_ADMIN_EMAIL || "").trim().toLowerCase();
    const userEmail = String((user && user.email) || "").trim().toLowerCase();

    const isAuthorizedAdmin = Boolean(user && (!expectedEmail || userEmail === expectedEmail));

    if (isAuthorizedAdmin) {
      state.role = "admin";
      state.currentUserName = roleCfg.defaultDisplayName || "Glendy A. Taawoeda,S.Pd";
      state.currentUserClass = roleCfg.defaultClassScope || "Semua Kelas";
      state.isVerified = true;
      updateAdminVisibility(true);
      updateSessionUI();
      syncRekapClassLock();
      attachGradesListeners();
      closeGatekeeper();
      navigateTo("kelola-admin");
      renderAllViews();
    } else if (state.role === "admin" && state.isVerified) {
      const remembered = loadRememberedStudent();
      state.isVerified = false;
      state.role = "student";
      state.currentUserName = remembered ? remembered.nama : "";
      state.currentUserClass = remembered ? remembered.kelas : "";
      updateAdminVisibility(false);
      updateSessionUI();
      syncRekapClassLock();
      attachGradesListeners();
      navigateTo("beranda");
      renderAllViews();
      openGatekeeper();
    }
  }

  function initDataSync() {
    const keys = getStorageKeys();
    const rememberedInit = loadRememberedStudent();
    if (rememberedInit && rememberedInit.verified && state.role !== "admin") {
      state.role = "student";
      state.currentUserName = rememberedInit.nama;
      state.currentUserClass = rememberedInit.kelas;
      state.isVerified = true;
      updateAdminVisibility(false);
      updateSessionUI();
      syncRekapClassLock();
    } else if (rememberedInit && !state.isVerified && state.role !== "admin") {
      state.currentUserName = rememberedInit.nama;
      state.currentUserClass = rememberedInit.kelas;
    }

    state.grades = loadLocalGrades();

    const savedLogo = localStorage.getItem(keys.LOGO);
    if (savedLogo) applyLogoImage(savedLogo);

    const cfg = window.FIREBASE_CONFIG;
    const hasFirebaseLib =
      typeof window.firebase !== "undefined" && cfg && cfg.apiKey && !cfg.apiKey.includes("ISI_API_KEY");

    if (!hasFirebaseLib) {
      setSyncBadge(false);
      renderAllViews();
      if (!state.isVerified) openGatekeeper();
      return;
    }

    try {
      if (!window.firebase.apps.length) {
        window.firebase.initializeApp(cfg);
      }

      const db = window.firebase.database();
      state.dbRef = db.ref(getActiveDbBasePath());
      state.logoRef = db.ref(getActiveLogoPath());
      state.firebaseReady = true;
      setSyncBadge(true);

      attachGradesListeners();

      state.logoRef.on("value", (snapshot) => {
        const logoData = snapshot.val();
        if (typeof logoData === "string" && logoData.startsWith("data:image/")) {
          applyLogoImage(logoData);
          localStorage.setItem(keys.LOGO, logoData);
        }
      });

      if (typeof window.firebase.auth === "function") {
        state.auth = window.firebase.auth();
        state.authReady = true;
        state.auth.onAuthStateChanged((user) => {
          syncAdminSessionFromAuthUser(user);
          if (!authInitResolved) {
            authInitResolved = true;
            if (!user && !state.isVerified) {
              openGatekeeper();
            }
          }
        });
      } else if (!state.isVerified) {
        openGatekeeper();
      }
    } catch (_) {
      setSyncBadge(false);
      renderAllViews();
      if (!state.isVerified) openGatekeeper();
    }
  }

  function applyLogoImage(dataUrl) {
    if (dom.schoolLogoImg) dom.schoolLogoImg.src = dataUrl;
    if (dom.gatekeeperLogoPreview) dom.gatekeeperLogoPreview.src = dataUrl;
  }

  function handleLogoUpload(event) {
    const keys = getStorageKeys();
    if (state.role !== "admin" || !state.isVerified) {
      if (event && event.target) event.target.value = "";
      notify.error("Akses Ditolak", "Hanya Admin Guru yang dapat mengubah logo sekolah.");
      return;
    }

    const file = event.target.files && event.target.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      notify.error("Format File Tidak Didukung", "Silakan pilih file gambar (PNG, JPG, atau SVG).");
      return;
    }

    if (file.size > 1.5 * 1024 * 1024) {
      notify.error("Ukuran File Terlalu Besar", "Ukuran logo maksimal 1,5 MB agar cepat dimuat.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const base64 = String(reader.result || "");
      applyLogoImage(base64);
      localStorage.setItem(keys.LOGO, base64);
      if (state.firebaseReady && state.logoRef) {
        state.logoRef.set(base64).catch(() => {});
      }
      notify.success("Logo Sekolah Diperbarui", "Logo SMA Negeri 4 Manado telah dipasang pada Kop/Header.");
    };
    reader.readAsDataURL(file);
  }

  function isStudentSessionLocked() {
    return (
      state.role === "student" &&
      state.isVerified &&
      Boolean(state.currentUserName) &&
      Boolean(state.currentUserClass)
    );
  }

  let autoFilledClassLocked = false;

  function syncStudentClassFieldLock() {
    if (!dom.gatekeeperClass) return;
    const lockedByIdentity = state.role === "student" && hasRememberedStudentIdentity();
    const shouldLockClass =
      lockedByIdentity || (autoFilledClassLocked && Boolean(dom.gatekeeperClass.value));
    dom.gatekeeperClass.disabled = shouldLockClass;
    dom.gatekeeperClass.classList.toggle("opacity-75", shouldLockClass);
    dom.gatekeeperClass.classList.toggle("cursor-not-allowed", shouldLockClass);
    dom.gatekeeperClass.classList.toggle("bg-slate-100", shouldLockClass);
    dom.gatekeeperClass.classList.toggle("dark:bg-slate-800/60", shouldLockClass);
  }

  function syncStudentGatekeeperLock() {
    const lockedByIdentity = state.role === "student" && hasRememberedStudentIdentity();
    if (dom.gatekeeperName) {
      dom.gatekeeperName.readOnly = lockedByIdentity;
      dom.gatekeeperName.classList.toggle("opacity-75", lockedByIdentity);
      dom.gatekeeperName.classList.toggle("cursor-not-allowed", lockedByIdentity);
      dom.gatekeeperName.classList.toggle("bg-slate-100", lockedByIdentity);
    }
    syncStudentClassFieldLock();
    if (lockedByIdentity) {
      hideStudentNameSuggestions();
    }
  }

  function findMatchedRegisteredStudent(rawName, preferredClass = "") {
    const cleanKey = normalizeNameKeySafe(rawName);
    const rawTrimmedLower = String(rawName || "").trim().toLowerCase().replace(/\s+/g, " ");
    if (!cleanKey && !rawTrimmedLower) return null;

    const directMatches = state.grades.filter((item) => {
      if (!item || !item.nama) return false;
      const itemLower = String(item.nama || "").trim().toLowerCase().replace(/\s+/g, " ");
      const itemKey = normalizeNameKeySafe(item.nama);
      return (
        (cleanKey && itemKey === cleanKey) ||
        (rawTrimmedLower && itemLower === rawTrimmedLower)
      );
    });

    if (preferredClass) {
      return directMatches.find((item) => item.kelas === preferredClass) || null;
    }

    return directMatches[0] || null;
  }

  function autoSelectClassFromName(rawName) {
    if (!dom.gatekeeperClass || isStudentSessionLocked() || hasRememberedStudentIdentity()) {
      return null;
    }
    const trimmed = String(rawName || "").trim();
    const matched = findMatchedRegisteredStudent(trimmed);
    if (matched && matched.kelas) {
      dom.gatekeeperClass.value = matched.kelas;
      autoFilledClassLocked = true;
      syncStudentClassFieldLock();
      return matched;
    }
    autoFilledClassLocked = false;
    dom.gatekeeperClass.value = "";
    syncStudentClassFieldLock();
    return null;
  }

  function hideStudentNameSuggestions() {
    if (!dom.studentNameSuggestions) return;
    dom.studentNameSuggestions.classList.add("hidden");
  }

  function renderStudentNameSuggestions(rawQuery = "") {
    if (!dom.studentNameSuggestions || state.role !== "student") return;
    if (isStudentSessionLocked() || hasRememberedStudentIdentity()) {
      hideStudentNameSuggestions();
      return;
    }

    const queryText = String(rawQuery || "").trim().toLowerCase().replace(/\s+/g, " ");
    const queryKey = normalizeNameKeySafe(rawQuery);
    const letterCount = queryKey.replace(/[^a-z]/g, "").length;

    if (letterCount < 3 || queryText.length < 3) {
      hideStudentNameSuggestions();
      return;
    }

    const uniqueByName = [];
    const seenKeys = new Set();

    state.grades.forEach((item) => {
      if (!item || !item.nama) return;
      const key = `${normalizeNameKeySafe(item.nama)}::${item.kelas || ""}`;
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      uniqueByName.push(item);
    });

    const matches = uniqueByName
      .filter((item) => {
        const itemLower = String(item.nama || "").toLowerCase();
        const itemKey = normalizeNameKeySafe(item.nama);
        return (
          (queryText && itemLower.includes(queryText)) ||
          (queryKey && itemKey.includes(queryKey))
        );
      })
      .slice(0, 6);

    if (matches.length === 0) {
      const emptyMsg = `Nama tidak ditemukan pada data admin. Hubungi guru mapel <strong>Glendy A. Taawoeda,S.Pd</strong> (WA: 085242917488).`;
      dom.studentNameSuggestions.innerHTML = `
        <div class="px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/30">
          ${emptyMsg}
        </div>
      `;
      dom.studentNameSuggestions.classList.remove("hidden");
      return;
    }

    dom.studentNameSuggestions.innerHTML = matches
      .map(
        (item) => `
        <button
          type="button"
          data-suggest-name="${escapeHtml(item.nama)}"
          data-suggest-class="${escapeHtml(item.kelas)}"
          class="student-name-suggestion-btn w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-blue-50 dark:hover:bg-slate-700/80 transition"
        >
          <span class="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">${escapeHtml(item.nama)}</span>
          <span class="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300 shrink-0">
            ${escapeHtml(item.kelas)}
          </span>
        </button>
      `
      )
      .join("");

    dom.studentNameSuggestions.classList.remove("hidden");

    dom.studentNameSuggestions.querySelectorAll(".student-name-suggestion-btn").forEach((btn) => {
      btn.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        const chosenName = btn.dataset.suggestName || "";
        const chosenClass = btn.dataset.suggestClass || "";
        if (dom.gatekeeperName) dom.gatekeeperName.value = chosenName;
        if (dom.gatekeeperClass && chosenClass) {
          dom.gatekeeperClass.value = chosenClass;
          autoFilledClassLocked = true;
          syncStudentClassFieldLock();
        }
        hideStudentNameSuggestions();
      });
    });
  }

  function switchGatekeeperRole(nextRole) {
    state.role = nextRole;
    const isAdmin = nextRole === "admin";
    const roleCfg = getRoleConfig(nextRole);

    if (!isAdmin) {
      const remembered = loadRememberedStudent();
      if (remembered && (!state.currentUserName || !state.currentUserClass)) {
        state.currentUserName = remembered.nama;
        state.currentUserClass = remembered.kelas;
      }
      if (dom.gatekeeperName && state.currentUserName) {
        dom.gatekeeperName.value = state.currentUserName;
      }
      if (dom.gatekeeperClass && state.currentUserClass) {
        dom.gatekeeperClass.value = state.currentUserClass;
        autoFilledClassLocked = true;
      }
    }

    if (dom.roleBtnStudent) {
      dom.roleBtnStudent.className = isAdmin
        ? "role-tab py-2.5 px-3 rounded-xl text-sm font-bold transition-all text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
        : "role-tab py-2.5 px-3 rounded-xl text-sm font-bold transition-all bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-300 shadow-sm";
    }

    if (dom.roleBtnAdmin) {
      dom.roleBtnAdmin.className = isAdmin
        ? "role-tab py-2.5 px-3 rounded-xl text-sm font-bold transition-all bg-white dark:bg-slate-700 text-amber-700 dark:text-amber-300 shadow-sm"
        : "role-tab py-2.5 px-3 rounded-xl text-sm font-bold transition-all text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white";
    }

    if (dom.studentFieldsWrapper) {
      dom.studentFieldsWrapper.classList.toggle(
        "hidden",
        isAdmin || (!roleCfg.requireName && !roleCfg.requireClass)
      );
    }
    if (dom.adminPasswordWrapper) {
      dom.adminPasswordWrapper.classList.toggle("hidden", !isAdmin && !roleCfg.requirePassword);
    }

    if (isAdmin) {
      hideStudentNameSuggestions();
    }

    syncStudentGatekeeperLock();
    const studentLocked = !isAdmin && (isStudentSessionLocked() || hasRememberedStudentIdentity());

    if (dom.gatekeeperDescription) {
      dom.gatekeeperDescription.innerHTML = isAdmin
        ? "Masuk sebagai <strong class='text-amber-700 dark:text-amber-400'>Admin Guru</strong> cukup dengan mengisi <strong class='text-slate-900 dark:text-white'>Password</strong> saja (tanpa Nama Lengkap dan Pilihan Kelas)."
        : studentLocked
          ? `Identitas siswa tersimpan dan terkunci pada <strong class='text-slate-900 dark:text-white'>${escapeHtml(state.currentUserName)} (${escapeHtml(state.currentUserClass)})</strong>. Nama dan kelas tidak dapat diubah; klik <strong>Masuk ke Portal Nilai</strong> untuk melanjutkan.`
          : "Ketik atau pilih <strong class='text-slate-900 dark:text-white'>Nama Lengkap</strong> yang sudah diinput admin agar <strong class='text-slate-900 dark:text-white'>Pilihan Kelas</strong> terisi otomatis, lalu klik masuk.";
    }

    if (isAdmin && dom.gatekeeperPassword) {
      setTimeout(() => dom.gatekeeperPassword.focus(), 50);
    } else if (!studentLocked && dom.gatekeeperName) {
      setTimeout(() => {
        dom.gatekeeperName.focus();
        renderStudentNameSuggestions(dom.gatekeeperName.value);
      }, 50);
    }
  }

  function openGatekeeper() {
    if (!dom.gatekeeperOverlay) return;
    dom.gatekeeperOverlay.classList.remove("hidden");
    const remembered = loadRememberedStudent();
    const targetName =
      state.role === "admin"
        ? ""
        : state.currentUserName || (remembered ? remembered.nama : "");
    const targetClass =
      state.role === "admin"
        ? ""
        : state.currentUserClass || (remembered ? remembered.kelas : "");

    if (state.role !== "admin" && targetName && targetClass) {
      state.currentUserName = targetName;
      state.currentUserClass = targetClass;
    }

    if (dom.gatekeeperName) dom.gatekeeperName.value = targetName;
    if (dom.gatekeeperClass) dom.gatekeeperClass.value = targetClass;
    autoFilledClassLocked = Boolean(targetClass);
    if (dom.gatekeeperPassword) dom.gatekeeperPassword.value = "";
    switchGatekeeperRole(state.role || "student");
  }

  function closeGatekeeper() {
    hideStudentNameSuggestions();
    if (dom.gatekeeperOverlay) dom.gatekeeperOverlay.classList.add("hidden");
  }

  function completeAdminLogin(displayName, classScope) {
    state.currentUserName = displayName;
    state.currentUserClass = classScope;
    state.isVerified = true;
    updateAdminVisibility(true);
    updateSessionUI();
    syncRekapClassLock();
    attachGradesListeners();
    closeGatekeeper();
    navigateTo("kelola-admin");
    renderAllViews();
    notify.success("Login Admin Berhasil", `Selamat datang, ${state.currentUserName} (Admin Informatika).`);
  }

  function mapFirebaseAuthError(code) {
    switch (code) {
      case "auth/invalid-credential":
      case "auth/wrong-password":
      case "auth/user-not-found":
        return "Password Admin Guru tidak sesuai dengan akun di Firebase Authentication.";
      case "auth/invalid-email":
        return "Format email pada window.FIREBASE_ADMIN_EMAIL tidak valid.";
      case "auth/too-many-requests":
        return "Terlalu banyak percobaan login gagal. Coba lagi beberapa saat.";
      case "auth/network-request-failed":
        return "Koneksi jaringan terputus saat menghubungi Firebase Authentication.";
      default:
        return "Gagal melakukan autentikasi Admin Guru melalui Firebase Authentication.";
    }
  }

  function handleGatekeeperSubmit(e) {
    e.preventDefault();
    const roleCfg = getRoleConfig(state.role);
    const kkmMap = getKkmMap();

    if (state.role === "admin") {
      const passwordInput = dom.gatekeeperPassword ? dom.gatekeeperPassword.value.trim() : "";
      if (!passwordInput) {
        notify.error("Password Wajib Diisi", "Silakan masukkan password Admin Guru untuk melanjutkan.");
        return;
      }

      const displayName = roleCfg.defaultDisplayName || "Glendy A. Taawoeda,S.Pd";
      const classScope = roleCfg.defaultClassScope || "Semua Kelas";

      if (state.firebaseReady) {
        if (!state.authReady || !state.auth) {
          notify.error(
            "Firebase Auth Belum Siap",
            "Pastikan SDK Firebase Authentication dimuat dan diinisialisasi dengan benar."
          );
          return;
        }

        const adminEmail = String(window.FIREBASE_ADMIN_EMAIL || "").trim();
        if (!adminEmail) {
          notify.error(
            "Email Admin Belum Diatur",
            "Isi window.FIREBASE_ADMIN_EMAIL pada js/firebase-config.js agar login password terhubung ke Firebase Auth."
          );
          return;
        }

        state.auth
          .signInWithEmailAndPassword(adminEmail, passwordInput)
          .then(() => {
            completeAdminLogin(displayName, classScope);
          })
          .catch((err) => {
            notify.error("Autentikasi Admin Gagal", mapFirebaseAuthError(err && err.code));
          });
        return;
      }

      if (passwordInput !== window.ADMIN_PASSWORD) {
        notify.error("Password Admin Salah", "Password yang Anda masukkan tidak sesuai untuk akses Admin Guru.");
        return;
      }

      completeAdminLogin(displayName, classScope);
      return;
    }

    const remembered = loadRememberedStudent();
    const lockedName = state.currentUserName || (remembered ? remembered.nama : "");
    const lockedClass = state.currentUserClass || (remembered ? remembered.kelas : "");

    if (lockedName && lockedClass) {
      state.currentUserName = lockedName;
      state.currentUserClass = lockedClass;
      state.isVerified = true;
      saveRememberedStudent(lockedName, lockedClass, true);
      if (dom.gatekeeperName) dom.gatekeeperName.value = lockedName;
      if (dom.gatekeeperClass) dom.gatekeeperClass.value = lockedClass;
      syncStudentGatekeeperLock();
      updateAdminVisibility(false);
      updateSessionUI();
      syncRekapClassLock();
      attachGradesListeners();
      closeGatekeeper();
      navigateTo("beranda");
      renderAllViews();
      notify.toast("info", `Masuk sebagai ${lockedName} (${lockedClass}).`);
      return;
    }

    const rawName = dom.gatekeeperName ? dom.gatekeeperName.value : "";
    const selectedClass = dom.gatekeeperClass ? dom.gatekeeperClass.value : "";

    const validation = validateStudentNameSafe(rawName, state.grades, {
      allowExistingStudent: true,
    });

    if (!validation.valid) {
      notify.error("Validasi Nama Gagal", validation.message);
      return;
    }

    const matchedInSelectedClass = selectedClass
      ? findMatchedRegisteredStudent(rawName, selectedClass)
      : null;
    const matchedAnyClass = findMatchedRegisteredStudent(rawName);

    if (!selectedClass && matchedAnyClass && matchedAnyClass.kelas && dom.gatekeeperClass) {
      dom.gatekeeperClass.value = matchedAnyClass.kelas;
    }

    const effectiveClass = selectedClass || (matchedAnyClass && matchedAnyClass.kelas) || "";
    if (!effectiveClass || !kkmMap[effectiveClass]) {
      notify.error("Kelas Belum Dipilih", "Silakan pilih kelas X-2, XI-2, atau XII-5.");
      return;
    }

    const registeredEntry =
      matchedInSelectedClass ||
      (matchedAnyClass && matchedAnyClass.kelas === effectiveClass ? matchedAnyClass : null);

    if (!registeredEntry) {
      const detailMsg = matchedAnyClass
        ? `Nama "${validation.cleanName}" tidak terdaftar di kelas ${effectiveClass}. Siswa hanya dapat mengakses nama dan kelas miliknya sendiri.`
        : `Nama "${validation.cleanName}" belum diinput oleh admin untuk kelas ${effectiveClass}. Silakan hubungi admin/guru mapel Informatika (Glendy A. Taawoeda,S.Pd — WA: 085242917488).`;
      notify.error("Akses Ditolak", detailMsg);
      return;
    }

    const finalClass = registeredEntry.kelas;
    state.currentUserName = registeredEntry.nama || validation.cleanName;
    state.currentUserClass = finalClass;
    state.isVerified = true;
    saveRememberedStudent(state.currentUserName, state.currentUserClass, true);
    syncStudentGatekeeperLock();
    updateAdminVisibility(false);
    updateSessionUI();
    syncRekapClassLock();
    attachGradesListeners();
    closeGatekeeper();
    navigateTo("beranda");
    renderAllViews();
    notify.success(
      "Verifikasi Berhasil",
      `Akses dikunci ke kelas ${state.currentUserClass} untuk ${state.currentUserName}.`
    );
  }

  function updateAdminVisibility(isAdmin) {
    if (dom.navAdminBtn) dom.navAdminBtn.classList.toggle("hidden", !isAdmin);
    if (dom.mobileNavAdminBtn) dom.mobileNavAdminBtn.classList.toggle("hidden", !isAdmin);

    document.querySelectorAll(".student-only-nav").forEach((el) => {
      el.classList.toggle("hidden", isAdmin);
    });

    document.querySelectorAll(".admin-only-logo-control").forEach((el) => {
      el.classList.toggle("hidden", !isAdmin);
    });

    if (dom.logoUploadInput) {
      dom.logoUploadInput.disabled = !isAdmin;
      if (!isAdmin) dom.logoUploadInput.value = "";
    }
  }

  function updateSessionUI() {
    if (!dom.sessionPill) return;
    if (!state.isVerified) {
      dom.sessionPill.textContent = "Menunggu verifikasi";
      return;
    }
    if (state.role === "admin") {
      dom.sessionPill.textContent = `Admin: ${state.currentUserName}`;
      return;
    }
    dom.sessionPill.textContent = `Siswa: ${state.currentUserName} (${state.currentUserClass})`;
  }

  function navigateTo(pageKey) {
    if (pageKey === "kelola-admin" && state.role !== "admin") {
      notify.error("Akses Terbatas", "Halaman Kelola Nilai hanya dapat diakses oleh Admin Guru.");
      return;
    }

    state.activePage = pageKey;

    document.querySelectorAll(".page-section").forEach((sec) => {
      sec.classList.toggle("hidden", sec.id !== `page-${pageKey}`);
    });

    document.querySelectorAll(".nav-link").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.nav === pageKey);
    });

    document.querySelectorAll(".mobile-nav-link").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.nav === pageKey);
    });

    if (pageKey === "rekap-kelas") {
      syncRekapClassLock();
      renderRekapKelas();
    } else if (pageKey === "kelola-admin" && dom.adminClass && !(dom.adminEditId && dom.adminEditId.value.trim())) {
      dom.adminClass.value = getStickyAdminClass();
    }

    closeMobileDrawer();
  }

  function openMobileDrawer() {
    if (dom.mobileDrawerBackdrop) dom.mobileDrawerBackdrop.classList.remove("hidden");
    if (dom.mobileDrawer) {
      requestAnimationFrame(() => {
        dom.mobileDrawer.classList.remove("translate-x-full");
      });
    }
  }

  function closeMobileDrawer() {
    if (dom.mobileDrawer) dom.mobileDrawer.classList.add("translate-x-full");
    setTimeout(() => {
      if (dom.mobileDrawerBackdrop) dom.mobileDrawerBackdrop.classList.add("hidden");
    }, 250);
  }

  function renderStudentResult() {
    if (!dom.studentResultContainer) return;
    const kkmMap = getKkmMap();

    if (!state.isVerified) {
      dom.studentResultContainer.innerHTML = `
        <div class="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center">
          <p class="text-slate-600 dark:text-slate-300 font-semibold">Silakan lengkapi verifikasi pada popup awal untuk mengakses portal nilai.</p>
        </div>
      `;
      return;
    }

    if (state.role === "admin") {
      dom.studentResultContainer.innerHTML = `
        <div class="rounded-3xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900/60 p-6 sm:p-8 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span class="inline-block px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
              Sesi Admin Guru Aktif
            </span>
            <h3 class="text-xl font-extrabold text-slate-900 dark:text-white mt-2">
              ${escapeHtml(state.currentUserName)}
            </h3>
            <p class="text-sm text-slate-600 dark:text-slate-300 mt-1">
              Anda masuk sebagai Admin Guru tanpa input nama/kelas siswa. Gunakan menu <strong>Kelola Nilai (Admin)</strong> untuk input/edit/hapus nilai atau <strong>Rekap Kelas</strong> untuk memantau seluruh kelas.
            </p>
          </div>
          <button type="button" id="admin-jump-manage-btn" class="px-4 py-2.5 rounded-xl text-sm font-bold bg-blue-700 hover:bg-blue-800 text-white shrink-0 transition">
            Buka Kelola Nilai
          </button>
        </div>
      `;
      const jumpBtn = document.getElementById("admin-jump-manage-btn");
      if (jumpBtn) {
        jumpBtn.addEventListener("click", () => navigateTo("kelola-admin"));
      }
      return;
    }

    const userKey = normalizeNameKeySafe(state.currentUserName);
    const matched = state.grades.find(
      (item) => normalizeNameKeySafe(item.nama) === userKey && item.kelas === state.currentUserClass
    );

    const kkm = kkmMap[state.currentUserClass] || 75;

    if (!matched) {
      dom.studentResultContainer.innerHTML = `
        <div class="rounded-3xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/60 p-6 sm:p-8 shadow-sm space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span class="inline-block px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                Data Nilai Belum Terinput
              </span>
              <h3 class="text-xl font-extrabold text-slate-900 dark:text-white mt-2">
                ${escapeHtml(state.currentUserName)} — Kelas ${escapeHtml(state.currentUserClass)}
              </h3>
              <p class="text-sm text-slate-600 dark:text-slate-300 mt-1">
                Akses Anda terkunci khusus pada kelas <strong>${escapeHtml(state.currentUserClass)}</strong>, namun rekap nilai Semester Ganjil 2026/2027 untuk entri ini belum tersedia di database. Silakan hubungi guru mapel <strong>Glendy A. Taawoeda,S.Pd</strong> atau cek rekap kelas <strong>${escapeHtml(state.currentUserClass)}</strong>.
              </p>
            </div>
            <button type="button" id="go-rekap-btn" class="px-4 py-2.5 rounded-xl text-sm font-bold bg-blue-700 hover:bg-blue-800 text-white shrink-0 transition">
              Lihat Rekap Kelas ${escapeHtml(state.currentUserClass)}
            </button>
          </div>
        </div>
      `;
      const goRekap = document.getElementById("go-rekap-btn");
      if (goRekap) {
        goRekap.addEventListener("click", () => {
          navigateTo("rekap-kelas");
          renderRekapKelas();
        });
      }
      return;
    }

    const itemKkm = kkmMap[matched.kelas] || kkm;
    const comp = normalizeGradeComponents(matched);
    const avgScore = calculateAverageScore(comp);
    const isPassed = avgScore >= itemKkm;
    const predicate = getGradePredicate(avgScore);
    const diffToKkm = roundOneDecimal(avgScore - itemKkm);
    const statusBadgeText = isPassed ? "🎉 TUNTAS KKM" : "💪 BELUM TUNTAS KKM";
    const predicateEmoji = avgScore >= 90 ? "🌟" : isPassed ? "✨" : "📌";
    const progressPct = Math.max(0, Math.min(100, Math.round(avgScore)));
    const kkmMarkerPct = Math.max(0, Math.min(100, Math.round(itemKkm)));

    const componentEntries = [
      { key: "tugasKuis", label: "Tugas/Kuis", value: comp.tugasKuis },
      { key: "catatan", label: "Catatan", value: comp.catatan },
      { key: "tugasKelompok", label: "Tugas Kelompok", value: comp.tugasKelompok },
      { key: "ujianPraktek", label: "Ujian Praktek", value: comp.ujianPraktek },
      { key: "kehadiran", label: "Kehadiran", value: comp.kehadiran },
      { key: "nilaiAkhirSemester", label: "Nilai Akhir Semester", value: comp.nilaiAkhirSemester },
    ];

    const valuesList = componentEntries.map((c) => c.value);
    const maxVal = Math.max(...valuesList);
    const minVal = Math.min(...valuesList);
    const hasSpread = maxVal !== minVal;

    const getComponentBadgeHtml = (val) => {
      if (!hasSpread) return "";
      if (val === maxVal) {
        return `<span class="inline-block mt-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300">🏆 Tertinggi</span>`;
      }
      if (val === minVal) {
        return `<span class="inline-block mt-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">📈 Fokus</span>`;
      }
      return "";
    };

    const motivationalNote = isPassed
      ? diffToKkm >= 10
        ? "Capaian sangat memuaskan! Pertahankan konsistensi belajar dan praktik Informatika Anda."
        : `Kerja bagus! Nilai Anda sudah melampaui KKM kelas ${escapeHtml(matched.kelas)}. Terus tingkatkan komponen yang masih di bawah skor tertinggi.`
      : `Nilai Anda masih terpaut ${Math.abs(diffToKkm).toFixed(1)} poin dari KKM ${itemKkm}. Silakan hubungi guru mapel Glendy A. Taawoeda,S.Pd (WA: 085242917488) untuk arahan perbaikan.`;

    const componentCardsHtml = componentEntries
      .map(
        (c) => `
          <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
            <div>
              <div class="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">${c.label}</div>
              <div class="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">${c.value}</div>
            </div>
            <div>${getComponentBadgeHtml(c.value)}</div>
          </div>
        `
      )
      .join("");

    dom.studentResultContainer.innerHTML = `
      <div class="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-6">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <span class="inline-block px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
              Kartu Hasil Nilai — ${escapeHtml(getActivePeriod().label)}
            </span>
            <h3 class="text-2xl font-extrabold text-slate-900 dark:text-white mt-2">${escapeHtml(matched.nama)}</h3>
            <p class="text-sm text-slate-500 dark:text-slate-400">
              Kelas <strong class="text-slate-800 dark:text-slate-200">${escapeHtml(matched.kelas)}</strong> • Mata Pelajaran: <strong class="text-slate-800 dark:text-slate-200">Informatika</strong> • KKM: <strong>${itemKkm}</strong>
            </p>
          </div>

          <div class="flex items-center flex-wrap gap-2.5">
            <span class="px-4 py-2 rounded-2xl text-sm font-extrabold ${
              isPassed
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                : "bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-200 border border-amber-200 dark:border-amber-800"
            }">
              ${statusBadgeText}
            </span>
            <button
              type="button"
              id="student-print-card-btn"
              class="px-3.5 py-2 rounded-2xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-slate-700 transition"
            >
              Cetak / Simpan PDF
            </button>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3.5">
          ${componentCardsHtml}
          <div class="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 flex flex-col justify-between">
            <div>
              <div class="text-xs font-bold uppercase text-blue-700 dark:text-blue-300">Rata-Rata Nilai</div>
              <div class="text-3xl font-extrabold text-blue-800 dark:text-blue-300 mt-0.5">${avgScore.toFixed(1)}</div>
            </div>
            <div class="mt-2">
              <div class="flex items-center justify-between text-[10px] font-semibold text-blue-700/80 dark:text-blue-300/80 mb-1">
                <span>KKM: ${itemKkm}</span>
                <span>${progressPct}%</span>
              </div>
              <div class="relative h-2 rounded-full bg-blue-200/80 dark:bg-blue-900/70 overflow-visible">
                <div
                  class="h-2 rounded-full ${isPassed ? "bg-emerald-500" : "bg-amber-500"} transition-all"
                  style="width: ${progressPct}%"
                ></div>
                <span
                  title="Batas KKM ${itemKkm}"
                  class="absolute -top-0.5 w-0.5 h-3 bg-slate-800 dark:bg-white/80"
                  style="left: ${kkmMarkerPct}%"
                ></span>
              </div>
            </div>
          </div>
        </div>

        <div class="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-4 space-y-2 text-sm">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span class="text-slate-500 dark:text-slate-400">Predikat Capaian:</span>
              <strong class="text-slate-900 dark:text-white ml-1">${predicateEmoji} ${escapeHtml(predicate)}</strong>
            </div>
            <div class="text-xs text-slate-500 dark:text-slate-400">
              🎯 Selisih terhadap KKM (${itemKkm}):
              <strong class="${diffToKkm >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-amber-700 dark:text-amber-300"}">
                ${diffToKkm >= 0 ? `+${diffToKkm.toFixed(1)}` : diffToKkm.toFixed(1)} poin
              </strong>
            </div>
          </div>
          <p class="text-xs text-slate-600 dark:text-slate-300">
            ${escapeHtml(motivationalNote)}
          </p>
        </div>
      </div>
    `;
    const printBtn = document.getElementById("student-print-card-btn");
    if (printBtn) {
      printBtn.addEventListener("click", printStudentGradeCard);
    }
  }

  function ensureRekapSortButton() {
    if (!dom.rekapClassFilter || !dom.rekapClassFilter.parentElement) return;
    let sortBtn = document.getElementById("rekap-sort-az-btn");
    if (!sortBtn) {
      sortBtn = document.createElement("button");
      sortBtn.type = "button";
      sortBtn.id = "rekap-sort-az-btn";
      sortBtn.className =
        "px-3.5 py-2 rounded-xl text-sm font-bold border transition inline-flex items-center gap-1.5";
      sortBtn.addEventListener("click", () => {
        state.rekapSortOrder = nextSortOrder(state.rekapSortOrder);
        state.rekapPage = 1;
        renderRekapKelas();
      });
      dom.rekapClassFilter.parentElement.insertBefore(sortBtn, dom.rekapClassFilter);
    }
    const isActive = state.rekapSortOrder === "ASC" || state.rekapSortOrder === "DESC";
    sortBtn.textContent = getSortLabelText(state.rekapSortOrder);
    sortBtn.title =
      state.rekapSortOrder === "ASC"
        ? "Urutan Nama A-Z aktif (klik untuk Z-A)"
        : state.rekapSortOrder === "DESC"
          ? "Urutan Nama Z-A aktif (klik untuk urutan normal)"
          : "Urutkan Nama Siswa A-Z";
    sortBtn.className = isActive
      ? "px-3.5 py-2 rounded-xl text-sm font-bold bg-blue-700 text-white border border-blue-700 shadow-sm hover:bg-blue-800 transition inline-flex items-center gap-1.5"
      : "px-3.5 py-2 rounded-xl text-sm font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-slate-700 transition inline-flex items-center gap-1.5";
  }

  function ensureRekapControls() {
    if (!dom.rekapTableBody) return;
    const tableEl = dom.rekapTableBody.closest("table");
    const wrapperEl = tableEl ? tableEl.parentElement : null;
    if (!wrapperEl || !wrapperEl.parentElement) return;
    const hostEl = wrapperEl.parentElement;

    if (!dom.rekapPageSizeSelect) {
      let pageSizeSelect = document.getElementById("rekap-page-size");
      if (!pageSizeSelect && dom.rekapClassFilter && dom.rekapClassFilter.parentElement) {
        const pageSizeWrap = document.createElement("div");
        pageSizeWrap.id = "rekap-page-size-wrap";
        pageSizeWrap.className =
          "flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300";
        pageSizeWrap.innerHTML = `
          <label for="rekap-page-size">Baris:</label>
          <select
            id="rekap-page-size"
            class="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="10">10 / hal</option>
            <option value="20">20 / hal</option>
            <option value="50">50 / hal</option>
          </select>
        `;
        dom.rekapClassFilter.parentElement.appendChild(pageSizeWrap);
        pageSizeSelect = document.getElementById("rekap-page-size");
      }
      if (pageSizeSelect) {
        dom.rekapPageSizeSelect = pageSizeSelect;
        if (!pageSizeSelect.dataset.boundRekapPageSize) {
          pageSizeSelect.dataset.boundRekapPageSize = "1";
          pageSizeSelect.value = String(state.rekapPageSize || 10);
          pageSizeSelect.addEventListener("change", () => {
            state.rekapPage = 1;
            renderRekapKelas();
          });
        }
      }
    }

    if (!dom.rekapPaginationContainer) {
      let pager = document.getElementById("rekap-pagination");
      if (!pager) {
        pager = document.createElement("div");
        pager.id = "rekap-pagination";
        pager.className =
          "mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs";
        if (wrapperEl.nextSibling) {
          hostEl.insertBefore(pager, wrapperEl.nextSibling);
        } else {
          hostEl.appendChild(pager);
        }
      }
      dom.rekapPaginationContainer = pager;
    }
  }

  function renderRekapPagination(totalItems, pageSize, currentPage, totalPages, startIdx, endIdx) {
    if (!dom.rekapPaginationContainer) return;

    if (totalItems === 0) {
      dom.rekapPaginationContainer.innerHTML = `
        <span class="text-slate-500 dark:text-slate-400 font-medium">Menampilkan 0 data</span>
        <div></div>
      `;
      return;
    }

    const pageNumbers = getAdminPageNumbers(currentPage, totalPages);
    const buttonsHtml = [];
    let prevNum = 0;

    pageNumbers.forEach((num) => {
      if (prevNum && num - prevNum > 1) {
        buttonsHtml.push(
          `<span class="px-2 py-1 text-slate-400 dark:text-slate-500 font-bold">…</span>`
        );
      }
      const isActive = num === currentPage;
      buttonsHtml.push(`
        <button
          type="button"
          data-rekap-page="${num}"
          class="rekap-page-btn min-w-[2rem] px-2.5 py-1.5 rounded-xl font-bold transition ${
            isActive
              ? "bg-blue-700 text-white shadow-sm"
              : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-slate-700"
          }"
        >
          ${num}
        </button>
      `);
      prevNum = num;
    });

    dom.rekapPaginationContainer.innerHTML = `
      <div class="text-slate-600 dark:text-slate-300 font-medium">
        Menampilkan <strong class="text-slate-900 dark:text-white">${startIdx + 1}–${endIdx}</strong> dari <strong class="text-slate-900 dark:text-white">${totalItems}</strong> siswa (Hal. ${currentPage}/${totalPages})
      </div>
      <div class="flex items-center flex-wrap gap-1.5">
        <button
          type="button"
          data-rekap-page="${Math.max(1, currentPage - 1)}"
          ${currentPage <= 1 ? "disabled" : ""}
          class="rekap-page-btn px-3 py-1.5 rounded-xl font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none transition"
        >
          Sebelumnya
        </button>
        ${buttonsHtml.join("")}
        <button
          type="button"
          data-rekap-page="${Math.min(totalPages, currentPage + 1)}"
          ${currentPage >= totalPages ? "disabled" : ""}
          class="rekap-page-btn px-3 py-1.5 rounded-xl font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none transition"
        >
          Berikutnya
        </button>
      </div>
    `;

    dom.rekapPaginationContainer.querySelectorAll(".rekap-page-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextPage = Number(btn.dataset.rekapPage || 1);
        if (Number.isFinite(nextPage) && nextPage >= 1 && nextPage <= totalPages && nextPage !== state.rekapPage) {
          state.rekapPage = nextPage;
          renderRekapKelas();
        }
      });
    });
  }

  function renderRekapKelas() {
    if (!dom.rekapTableBody || !dom.rekapStatsGrid) return;
    const kkmMap = getKkmMap();

    syncRekapClassLock();
    ensureRekapSortButton();
    ensureRekapControls();

    const locked = isLockedStudentSession();
    const selectedClass = locked
      ? state.currentUserClass
      : dom.rekapClassFilter
        ? dom.rekapClassFilter.value
        : "ALL";
    const keyword = (dom.rekapSearchInput ? dom.rekapSearchInput.value : "").trim().toLowerCase();
    const pageSize = Math.max(
      1,
      Number(dom.rekapPageSizeSelect ? dom.rekapPageSizeSelect.value : state.rekapPageSize) || 10
    );
    state.rekapPageSize = pageSize;

    const rawFiltered = state.grades.filter((item) => {
      const matchClass = selectedClass === "ALL" || item.kelas === selectedClass;
      const matchName = !keyword || String(item.nama || "").toLowerCase().includes(keyword);
      return matchClass && matchName;
    });
    const filtered = sortStudentsByName(rawFiltered, state.rekapSortOrder);

    const totalSiswa = filtered.length;
    const scores = filtered.map((s) => calculateAverageScore(s));
    const avgScore = totalSiswa
      ? (scores.reduce((a, b) => a + b, 0) / totalSiswa).toFixed(1)
      : "0.0";
    const tuntasCount = filtered.filter((s) => {
      const kkm = kkmMap[s.kelas] || 75;
      return calculateAverageScore(s) >= kkm;
    }).length;
    const tuntasPct = totalSiswa ? Math.round((tuntasCount / totalSiswa) * 100) : 0;

    dom.rekapStatsGrid.innerHTML = `
      <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
        <div class="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Jumlah Siswa</div>
        <div class="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">${totalSiswa}</div>
      </div>
      <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
        <div class="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Rata-Rata Nilai</div>
        <div class="text-2xl font-extrabold text-blue-700 dark:text-blue-400 mt-1">${avgScore}</div>
      </div>
      <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
        <div class="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Tuntas KKM</div>
        <div class="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1">${tuntasCount} siswa</div>
      </div>
      <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
        <div class="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">Persentase Ketuntasan</div>
        <div class="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">${tuntasPct}%</div>
      </div>
    `;

    if (filtered.length === 0) {
      dom.rekapTableBody.innerHTML = `
        <tr>
          <td colspan="12" class="py-8 px-4 text-center text-slate-500 dark:text-slate-400">
            Tidak ada data nilai yang sesuai dengan filter.
          </td>
        </tr>
      `;
      renderRekapPagination(0, pageSize, 1, 1, 0, 0);
      return;
    }

    const totalPages = Math.max(1, Math.ceil(totalSiswa / pageSize));
    if (state.rekapPage > totalPages) state.rekapPage = totalPages;
    if (state.rekapPage < 1) state.rekapPage = 1;

    const startIdx = (state.rekapPage - 1) * pageSize;
    const endIdx = Math.min(totalSiswa, startIdx + pageSize);
    const pagedItems = filtered.slice(startIdx, endIdx);

    dom.rekapTableBody.innerHTML = pagedItems
      .map((item, idx) => {
        const kkm = kkmMap[item.kelas] || 75;
        const comp = normalizeGradeComponents(item);
        const rataRata = calculateAverageScore(comp);
        const lulus = rataRata >= kkm;
        const statusLabel = lulus ? "🎉 Tuntas" : "💪 Belum Tuntas";
        const statusClass = lulus
          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
          : "bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-200";
        return `
          <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
            <td class="py-3 px-4 font-medium text-slate-500 dark:text-slate-400">${startIdx + idx + 1}</td>
            <td class="py-3 px-4 font-bold text-slate-900 dark:text-white">${escapeHtml(item.nama)}</td>
            <td class="py-3 px-4"><span class="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">${escapeHtml(item.kelas)}</span></td>
            <td class="py-3 px-4 text-center">${comp.tugasKuis}</td>
            <td class="py-3 px-4 text-center">${comp.catatan}</td>
            <td class="py-3 px-4 text-center">${comp.tugasKelompok}</td>
            <td class="py-3 px-4 text-center">${comp.ujianPraktek}</td>
            <td class="py-3 px-4 text-center">${comp.kehadiran}</td>
            <td class="py-3 px-4 text-center">${comp.nilaiAkhirSemester}</td>
            <td class="py-3 px-4 text-center font-extrabold text-slate-900 dark:text-white">${rataRata.toFixed(1)}</td>
            <td class="py-3 px-4 text-center font-semibold text-slate-600 dark:text-slate-300">${kkm}</td>
            <td class="py-3 px-4 text-center">
              <span class="px-2.5 py-1 rounded-full text-xs font-bold ${statusClass}">${statusLabel}</span>
            </td>
          </tr>
        `;
      })
      .join("");

    renderRekapPagination(totalSiswa, pageSize, state.rekapPage, totalPages, startIdx, endIdx);
  }

  function triggerFileDownload(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function escapeCsvCell(value) {
  const str = value === null || value === undefined ? "" : String(value);
  const safeStr = str.replace(/"/g, '""');
  return `"${safeStr}"`;
}

function exportGradesToCsv(rows, className = "Semua-Kelas") {
  const headers = [
    "No",
    "Nama Lengkap",
    "Kelas",
    "Nilai Tugas",
    "UTS",
    "UAS",
    "Nilai Akhir",
    "Predikat"
  ];

  const csvLines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((item, index) => [
      index + 1,
      item.nama,
      item.kelas,
      item.tugas,
      item.uts,
      item.uas,
      item.nilaiAkhir,
      item.predikat
    ].map(escapeCsvCell).join(","))
  ];

  // \uFEFF agar Excel membuka UTF-8 dengan rapi
  const csvContent = "\uFEFF" + csvLines.join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const cleanClass = String(className).trim().replace(/\s+/g, "-");
  const link = document.createElement("a");
  link.href = url;
  link.download = `rekap-nilai-informatika-${cleanClass}-2026-2027.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

  function getExportScopeRows() {
    const selectedClass = dom.adminClassFilter ? dom.adminClassFilter.value : state.adminClassFilter || "ALL";
    const keyword = (dom.adminSearchInput ? dom.adminSearchInput.value : state.adminSearchQuery || "")
      .trim()
      .toLowerCase();
    const filtered = state.grades.filter((item) => {
      const matchClass = selectedClass === "ALL" || item.kelas === selectedClass;
      const matchName = !keyword || String(item.nama || "").toLowerCase().includes(keyword);
      return matchClass && matchName;
    });
    return sortStudentsByName(filtered, state.adminSortOrder);
  }

  function buildArchiveStamp() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function exportGradesToCsv() {
    if (state.role !== "admin" || !state.isVerified) {
      notify.error("Akses Ditolak", "Hanya Admin Guru yang dapat mengekspor arsip nilai.");
      return;
    }
    const kkmMap = getKkmMap();
    const rows = getExportScopeRows();
    if (rows.length === 0) {
      notify.error("Data Kosong", "Tidak ada data nilai pada filter saat ini untuk diekspor.");
      return;
    }

    const headers = [
      "ID",
      "Nama Siswa",
      "Kelas",
      "Tugas/Kuis",
      "Catatan",
      "Tugas Kelompok",
      "Ujian Praktek",
      "Kehadiran",
      "Nilai Akhir Semester",
      "Rata-Rata",
      "KKM",
      "Status",
    ];

    const lines = [
      headers.map(escapeCsvCell).join(","),
      ...rows.map((item) => {
        const comp = normalizeGradeComponents(item);
        const avg = calculateAverageScore(comp);
        const kkm = kkmMap[item.kelas] || 75;
        const status = avg >= kkm ? "Tuntas" : "Belum Tuntas";
        return [
          item.id || "",
          item.nama || "",
          item.kelas || "",
          comp.tugasKuis,
          comp.catatan,
          comp.tugasKelompok,
          comp.ujianPraktek,
          comp.kehadiran,
          comp.nilaiAkhirSemester,
          avg.toFixed(1),
          kkm,
          status,
        ]
          .map(escapeCsvCell)
          .join(",");
      }),
    ];

    const scopeLabel =
      dom.adminClassFilter && dom.adminClassFilter.value !== "ALL"
        ? dom.adminClassFilter.value
        : "Semua-Kelas";
    const activePeriodCsv = getActivePeriod();
    const filename = `arsip-nilai-informatika-${activePeriodCsv.id}-${scopeLabel}-${buildArchiveStamp()}.csv`;
    triggerFileDownload(filename, "\uFEFF" + lines.join("\n"), "text/csv;charset=utf-8;");
    notify.success("Ekspor CSV Berhasil", `File ${filename} (${rows.length} siswa) berhasil diunduh.`);
  }

  function exportGradesToJson() {
    if (state.role !== "admin" || !state.isVerified) {
      notify.error("Akses Ditolak", "Hanya Admin Guru yang dapat mengekspor arsip nilai.");
      return;
    }
    const rows = getExportScopeRows();
    if (rows.length === 0) {
      notify.error("Data Kosong", "Tidak ada data nilai pada filter saat ini untuk diekspor.");
      return;
    }

    const normalizedRows = rows.map((item) => {
      const comp = normalizeGradeComponents(item);
      const rataRata = calculateAverageScore(comp);
      return {
        id: item.id || `${String(item.kelas || "x2").toLowerCase().replace("-", "")}-${Date.now()}`,
        nama: String(item.nama || "").trim(),
        kelas: item.kelas,
        tugasKuis: comp.tugasKuis,
        catatan: comp.catatan,
        tugasKelompok: comp.tugasKelompok,
        ujianPraktek: comp.ujianPraktek,
        kehadiran: comp.kehadiran,
        nilaiAkhirSemester: comp.nilaiAkhirSemester,
        rataRata,
        formatif: comp.tugasKuis,
        pts: comp.tugasKelompok,
        pas: comp.nilaiAkhirSemester,
      };
    });

    const scopeLabel =
      dom.adminClassFilter && dom.adminClassFilter.value !== "ALL"
        ? dom.adminClassFilter.value
        : "Semua-Kelas";
    const activePeriodJson = getActivePeriod();
    const payload = {
      sekolah: "SMA Negeri 4 Manado",
      mataPelajaran: "Informatika",
      periodeId: activePeriodJson.id,
      periode: activePeriodJson.label,
      exportedAt: new Date().toISOString(),
      filterKelas: scopeLabel,
      totalData: normalizedRows.length,
      grades: normalizedRows,
    };

    const filename = `arsip-nilai-informatika-${activePeriodJson.id}-${scopeLabel}-${buildArchiveStamp()}.json`;
    triggerFileDownload(filename, JSON.stringify(payload, null, 2), "application/json;charset=utf-8;");
    notify.success("Ekspor JSON Berhasil", `File ${filename} (${normalizedRows.length} siswa) berhasil diunduh.`);
  }

  function parseCsvRow(line, delimiter = ",") {
    const result = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      const next = line[i + 1];
      if (ch === '"') {
        if (inQuotes && next === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        result.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  }

  function detectCsvDelimiter(headerLine) {
    const commaCount = (headerLine.match(/,/g) || []).length;
    const semiCount = (headerLine.match(/;/g) || []).length;
    return semiCount > commaCount ? ";" : ",";
  }

  function normalizeImportedClass(rawClass) {
    const cleaned = String(rawClass || "")
      .trim()
      .toUpperCase()
      .replace(/^KELAS\s+/i, "")
      .replace(/[_\s]+/g, "-");
    if (AVAILABLE_CLASSES.includes(cleaned)) return cleaned;
    return "";
  }

  function parseImportedRecords(rawText, fileName = "") {
    const text = String(rawText || "").replace(/^\uFEFF/, "").trim();
    if (!text) {
      throw new Error("File impor kosong.");
    }

    let rawItems = [];
    const lowerName = String(fileName || "").toLowerCase();

    if (lowerName.endsWith(".json") || text.startsWith("{") || text.startsWith("[")) {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        rawItems = parsed;
      } else if (parsed && Array.isArray(parsed.grades)) {
        rawItems = parsed.grades;
      } else if (parsed && Array.isArray(parsed.data)) {
        rawItems = parsed.data;
      } else {
        throw new Error("Format JSON tidak dikenali. Gunakan array siswa atau objek dengan properti 'grades'.");
      }
    } else {
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0);
      if (lines.length < 2) {
        throw new Error("File CSV harus memiliki baris header dan minimal 1 baris data siswa.");
      }

      const delimiter = detectCsvDelimiter(lines[0]);
      const headers = parseCsvRow(lines[0], delimiter).map((h) =>
        h.toLowerCase().replace(/[^a-z0-9]/g, "")
      );

      const findColIndex = (candidates, fallbackIdx) => {
        for (const cand of candidates) {
          const idx = headers.indexOf(cand);
          if (idx !== -1) return idx;
        }
        return fallbackIdx;
      };

      const idxNama = findColIndex(["namasiswa", "nama", "studentname", "name"], 0);
      const idxKelas = findColIndex(["kelas", "class", "rombel"], 1);
      const idxTugas = findColIndex(["tugaskuis", "tugas", "kuis", "formatif"], 2);
      const idxCatatan = findColIndex(["catatan", "notes"], 3);
      const idxKelompok = findColIndex(["tugaskelompok", "kelompok", "pts"], 4);
      const idxPraktek = findColIndex(["ujianpraktek", "praktek", "praktik"], 5);
      const idxKehadiran = findColIndex(["kehadiran", "absensi", "presensi", "hadir"], 6);
      const idxAkhir = findColIndex(
        ["nilaiakhirsemester", "akhirsemester", "uas", "pas", "final"],
        7
      );

      for (let i = 1; i < lines.length; i += 1) {
        const cols = parseCsvRow(lines[i], delimiter);
        if (cols.every((c) => c === "")) continue;
        rawItems.push({
          nama: cols[idxNama] || "",
          kelas: cols[idxKelas] || "",
          tugasKuis: cols[idxTugas],
          catatan: cols[idxCatatan],
          tugasKelompok: cols[idxKelompok],
          ujianPraktek: cols[idxPraktek],
          kehadiran: cols[idxKehadiran],
          nilaiAkhirSemester: cols[idxAkhir],
        });
      }
    }

    if (rawItems.length === 0) {
      throw new Error("Tidak ada baris data siswa yang ditemukan di dalam file.");
    }

    const validEntries = [];
    const errors = [];

    rawItems.forEach((row, index) => {
      const rowNum = index + 1;
      const kelas = normalizeImportedClass(row && row.kelas);
      if (!kelas) {
        errors.push(`Baris ${rowNum}: Kelas "${(row && row.kelas) || ""}" tidak valid (harus X-2, XI-2, atau XII-5).`);
        return;
      }

      const nameValidation = validateStudentNameSafe(row && row.nama, validEntries, {
        allowExistingStudent: false,
      });
      if (!nameValidation.valid) {
        errors.push(`Baris ${rowNum}: ${nameValidation.message}`);
        return;
      }

      const comp = normalizeGradeComponents(row || {});
      const nums = [
        comp.tugasKuis,
        comp.catatan,
        comp.tugasKelompok,
        comp.ujianPraktek,
        comp.kehadiran,
        comp.nilaiAkhirSemester,
      ];
      const allValid = nums.every((n) => Number.isFinite(n) && n >= 0 && n <= 100);
      if (!allValid) {
        errors.push(`Baris ${rowNum} (${nameValidation.cleanName}): Nilai komponen harus angka 0 sampai 100.`);
        return;
      }

      const rataRata = calculateAverageScore(comp);
      validEntries.push({
        id:
          (row && row.id && String(row.id).trim()) ||
          `${kelas.toLowerCase().replace("-", "")}-${Date.now()}-${rowNum}`,
        nama: nameValidation.cleanName,
        kelas,
        tugasKuis: comp.tugasKuis,
        catatan: comp.catatan,
        tugasKelompok: comp.tugasKelompok,
        ujianPraktek: comp.ujianPraktek,
        kehadiran: comp.kehadiran,
        nilaiAkhirSemester: comp.nilaiAkhirSemester,
        rataRata,
        formatif: comp.tugasKuis,
        pts: comp.tugasKelompok,
        pas: comp.nilaiAkhirSemester,
      });
    });

    if (errors.length > 0) {
      throw new Error(errors.slice(0, 4).join(" | "));
    }

    return validEntries;
  }

  function applyImportedGrades(importedEntries, mode = "merge") {
    const affectedSet = new Set();
    importedEntries.forEach((e) => affectedSet.add(e.kelas));

    let nextGrades = [...state.grades];

    if (mode === "replace") {
      const importedClasses = new Set(importedEntries.map((e) => e.kelas));
      nextGrades = nextGrades.filter((item) => !importedClasses.has(item.kelas));
      nextGrades = [...nextGrades, ...importedEntries];
    } else {
      importedEntries.forEach((entry) => {
        const entryKey = normalizeNameKeySafe(entry.nama);
        const existingIdx = nextGrades.findIndex(
          (g) => g.kelas === entry.kelas && normalizeNameKeySafe(g.nama) === entryKey
        );
        if (existingIdx !== -1) {
          const prev = nextGrades[existingIdx];
          nextGrades[existingIdx] = {
            ...prev,
            ...entry,
            id: prev.id || entry.id,
          };
        } else {
          nextGrades.push(entry);
        }
      });
    }

    const affectedClasses = Array.from(affectedSet);
    persistGrades(
      nextGrades,
      `Impor massal ${importedEntries.length} data siswa (${mode === "replace" ? "timpa kelas" : "gabung/perbarui"})`,
      affectedClasses.length > 0 ? affectedClasses : AVAILABLE_CLASSES
    );
  }

  function handleImportFileSelected(event) {
    if (state.role !== "admin" || !state.isVerified) {
      if (event && event.target) event.target.value = "";
      notify.error("Akses Ditolak", "Hanya Admin Guru yang dapat mengimpor data nilai.");
      return;
    }

    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsedEntries = parseImportedRecords(String(reader.result || ""), file.name);
        if (!window.Swal) {
          applyImportedGrades(parsedEntries, "merge");
          return;
        }
        Swal.fire({
          title: `Impor ${parsedEntries.length} Data Siswa?`,
          html: `File <strong>${escapeHtml(file.name)}</strong> valid.<br/>Pilih cara penerapan data:`,
          icon: "question",
          showCancelButton: true,
          showDenyButton: true,
          confirmButtonColor: "#1d4ed8",
          denyButtonColor: "#d97706",
          cancelButtonColor: "#64748b",
          confirmButtonText: "Gabung & Perbarui",
          denyButtonText: "Timpa Data Kelas",
          cancelButtonText: "Batal",
        }).then((res) => {
          if (res.isConfirmed) {
            applyImportedGrades(parsedEntries, "merge");
          } else if (res.isDenied) {
            applyImportedGrades(parsedEntries, "replace");
          }
        });
      } catch (err) {
        notify.error("Impor Gagal", err && err.message ? err.message : "Format file tidak valid.");
      }
    };
    reader.readAsText(file, "UTF-8");
  }

  function ensureAdminControls() {
    if (!dom.adminTableBody) return;
    const tableEl = dom.adminTableBody.closest("table");
    const wrapperEl = tableEl ? tableEl.parentElement : null;
    if (!wrapperEl || !wrapperEl.parentElement) return;
    const hostEl = wrapperEl.parentElement;

    if (!dom.adminSearchInput || !dom.adminClassFilter || !dom.adminPageSizeSelect) {
      let toolbar = document.getElementById("admin-table-toolbar");
      if (!toolbar) {
        toolbar = document.createElement("div");
        toolbar.id = "admin-table-toolbar";
        toolbar.className =
          "mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3";
        toolbar.innerHTML = `
          <div class="flex flex-col sm:flex-row gap-2.5 flex-1 flex-wrap">
            <input
              type="text"
              id="admin-search-input"
              placeholder="Cari nama siswa di tabel admin..."
              class="w-full sm:max-w-xs px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <select
              id="admin-class-filter"
              class="px-3.5 py-2 rounded-xl text-sm font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ALL">Semua Kelas</option>
              <option value="X-2">Kelas X-2</option>
              <option value="XI-2">Kelas XI-2</option>
              <option value="XII-5">Kelas XII-5</option>
            </select>
            <button
              type="button"
              id="admin-sort-az-btn"
              class="px-3.5 py-2 rounded-xl text-sm font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-slate-700 transition inline-flex items-center gap-1.5"
            >
              Sort: A–Z
            </button>
            <button
              type="button"
              id="admin-export-csv-btn"
              class="px-3 py-2 rounded-xl text-xs font-bold bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition"
            >
              Ekspor CSV
            </button>
            <button
              type="button"
              id="admin-export-json-btn"
              class="px-3 py-2 rounded-xl text-xs font-bold bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 transition"
            >
              Ekspor JSON
            </button>
            <label
              for="admin-import-file-input"
              class="cursor-pointer px-3 py-2 rounded-xl text-xs font-bold bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition"
            >
              Impor CSV/JSON
            </label>
            <input
              type="file"
              id="admin-import-file-input"
              accept=".csv,.json,text/csv,application/json"
              class="hidden"
            />
          </div>
          <div class="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <label for="admin-page-size">Baris:</label>
            <select
              id="admin-page-size"
              class="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="10" selected>10 / hal</option>
              <option value="20">20 / hal</option>
              <option value="50">50 / hal</option>
            </select>
          </div>
        `;
        hostEl.insertBefore(toolbar, wrapperEl);
      }

      if (!dom.adminSearchInput) dom.adminSearchInput = document.getElementById("admin-search-input");
      if (!dom.adminClassFilter) dom.adminClassFilter = document.getElementById("admin-class-filter");
      if (!dom.adminPageSizeSelect) dom.adminPageSizeSelect = document.getElementById("admin-page-size");
    }

    if (!dom.adminPaginationContainer) {
      let pager = document.getElementById("admin-pagination");
      if (!pager) {
        pager = document.createElement("div");
        pager.id = "admin-pagination";
        pager.className =
          "mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs";
        if (wrapperEl.nextSibling) {
          hostEl.insertBefore(pager, wrapperEl.nextSibling);
        } else {
          hostEl.appendChild(pager);
        }
      }
      dom.adminPaginationContainer = pager;
    }
  }

  function getAdminPageNumbers(currentPage, totalPages) {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages = new Set([1, totalPages, currentPage - 1, currentPage, currentPage + 1]);
    return Array.from(pages)
      .filter((p) => p >= 1 && p <= totalPages)
      .sort((a, b) => a - b);
  }

  function renderAdminPagination(totalItems, pageSize, currentPage, totalPages, startIdx, endIdx) {
    if (!dom.adminPaginationContainer) return;

    if (totalItems === 0) {
      dom.adminPaginationContainer.innerHTML = `
        <span class="text-slate-500 dark:text-slate-400 font-medium">Menampilkan 0 data</span>
        <div></div>
      `;
      return;
    }

    const pageNumbers = getAdminPageNumbers(currentPage, totalPages);
    const buttonsHtml = [];
    let prevNum = 0;

    pageNumbers.forEach((num) => {
      if (prevNum && num - prevNum > 1) {
        buttonsHtml.push(
          `<span class="px-2 py-1 text-slate-400 dark:text-slate-500 font-bold">…</span>`
        );
      }
      const isActive = num === currentPage;
      buttonsHtml.push(`
        <button
          type="button"
          data-admin-page="${num}"
          class="admin-page-btn min-w-[2rem] px-2.5 py-1.5 rounded-xl font-bold transition ${
            isActive
              ? "bg-blue-700 text-white shadow-sm"
              : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-slate-700"
          }"
        >
          ${num}
        </button>
      `);
      prevNum = num;
    });

    dom.adminPaginationContainer.innerHTML = `
      <div class="text-slate-600 dark:text-slate-300 font-medium">
        Menampilkan <strong class="text-slate-900 dark:text-white">${startIdx + 1}–${endIdx}</strong> dari <strong class="text-slate-900 dark:text-white">${totalItems}</strong> siswa (Hal. ${currentPage}/${totalPages})
      </div>
      <div class="flex items-center flex-wrap gap-1.5">
        <button
          type="button"
          data-admin-page="${Math.max(1, currentPage - 1)}"
          ${currentPage <= 1 ? "disabled" : ""}
          class="admin-page-btn px-3 py-1.5 rounded-xl font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none transition"
        >
          Sebelumnya
        </button>
        ${buttonsHtml.join("")}
        <button
          type="button"
          data-admin-page="${Math.min(totalPages, currentPage + 1)}"
          ${currentPage >= totalPages ? "disabled" : ""}
          class="admin-page-btn px-3 py-1.5 rounded-xl font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none transition"
        >
          Berikutnya
        </button>
      </div>
    `;

    dom.adminPaginationContainer.querySelectorAll(".admin-page-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextPage = Number(btn.dataset.adminPage || 1);
        if (Number.isFinite(nextPage) && nextPage >= 1 && nextPage <= totalPages && nextPage !== state.adminPage) {
          state.adminPage = nextPage;
          renderAdminTable();
        }
      });
    });
  }

  function renderAdminTable() {
    if (!dom.adminTableBody) return;
    const kkmMap = getKkmMap();
    ensureAdminControls();
    renderPeriodManagerBar();

    const selectedClass = dom.adminClassFilter ? dom.adminClassFilter.value : state.adminClassFilter || "ALL";
    const keyword = (dom.adminSearchInput ? dom.adminSearchInput.value : state.adminSearchQuery || "")
      .trim()
      .toLowerCase();
    const pageSize = Math.max(1, Number(dom.adminPageSizeSelect ? dom.adminPageSizeSelect.value : state.adminPageSize) || 10);

    state.adminClassFilter = selectedClass;
    state.adminSearchQuery = keyword;
    state.adminPageSize = pageSize;

    const adminSortBtn = document.getElementById("admin-sort-az-btn");
    if (adminSortBtn) {
      const isSortActive = state.adminSortOrder === "ASC" || state.adminSortOrder === "DESC";
      adminSortBtn.textContent = getSortLabelText(state.adminSortOrder);
      adminSortBtn.title =
        state.adminSortOrder === "ASC"
          ? "Urutan Nama A-Z aktif (klik untuk Z-A)"
          : state.adminSortOrder === "DESC"
            ? "Urutan Nama Z-A aktif (klik untuk urutan normal)"
            : "Urutkan Nama Siswa A-Z";
      adminSortBtn.className = isSortActive
        ? "px-3.5 py-2 rounded-xl text-sm font-bold bg-blue-700 text-white border border-blue-700 shadow-sm hover:bg-blue-800 transition inline-flex items-center gap-1.5"
        : "px-3.5 py-2 rounded-xl text-sm font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-slate-700 transition inline-flex items-center gap-1.5";
    }

    const rawFiltered = state.grades.filter((item) => {
      const matchClass = selectedClass === "ALL" || item.kelas === selectedClass;
      const matchName = !keyword || String(item.nama || "").toLowerCase().includes(keyword);
      return matchClass && matchName;
    });
    const filtered = sortStudentsByName(rawFiltered, state.adminSortOrder);

    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    if (state.adminPage > totalPages) {
      state.adminPage = totalPages;
    }
    if (state.adminPage < 1) {
      state.adminPage = 1;
    }

    const startIdx = (state.adminPage - 1) * pageSize;
    const endIdx = Math.min(totalItems, startIdx + pageSize);
    const pagedItems = filtered.slice(startIdx, endIdx);

    if (pagedItems.length === 0) {
      dom.adminTableBody.innerHTML = `
        <tr>
          <td colspan="10" class="py-8 px-4 text-center text-slate-500 dark:text-slate-400">
            Tidak ada data siswa yang cocok dengan filter atau pencarian.
          </td>
        </tr>
      `;
      renderAdminPagination(0, pageSize, 1, 1, 0, 0);
      return;
    }

    dom.adminTableBody.innerHTML = pagedItems
      .map((item) => {
        const comp = normalizeGradeComponents(item);
        const rataRata = calculateAverageScore(comp);
        const kkm = kkmMap[item.kelas] || 75;
        const lulus = rataRata >= kkm;
        return `
          <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
            <td class="py-3 px-4 font-bold text-slate-900 dark:text-white">${escapeHtml(item.nama)}</td>
            <td class="py-3 px-4">
              <span class="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                ${escapeHtml(item.kelas)}
              </span>
            </td>
            <td class="py-3 px-4 text-center">${comp.tugasKuis}</td>
            <td class="py-3 px-4 text-center">${comp.catatan}</td>
            <td class="py-3 px-4 text-center">${comp.tugasKelompok}</td>
            <td class="py-3 px-4 text-center">${comp.ujianPraktek}</td>
            <td class="py-3 px-4 text-center">${comp.kehadiran}</td>
            <td class="py-3 px-4 text-center">${comp.nilaiAkhirSemester}</td>
            <td class="py-3 px-4 text-center">
              <div class="font-extrabold text-blue-700 dark:text-blue-400">${rataRata.toFixed(1)}</div>
              <span class="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                lulus
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                  : "bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-200"
              }">${lulus ? "🎉 Tuntas" : "💪 Belum Tuntas"}</span>
            </td>
            <td class="py-3 px-4 text-center space-x-2">
              <button type="button" data-edit-id="${escapeHtml(item.id)}" class="admin-edit-btn px-3 py-1 rounded-lg text-xs font-bold bg-amber-100 text-amber-800 hover:bg-amber-200 transition">
                Edit
              </button>
              <button type="button" data-delete-id="${escapeHtml(item.id)}" class="admin-delete-btn px-3 py-1 rounded-lg text-xs font-bold bg-rose-100 text-rose-800 hover:bg-rose-200 transition">
                Hapus
              </button>
            </td>
          </tr>
        `;
      })
      .join("");

    renderAdminPagination(totalItems, pageSize, state.adminPage, totalPages, startIdx, endIdx);

    dom.adminTableBody.querySelectorAll(".admin-edit-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        startAdminEditById(btn.dataset.editId);
      });
    });

    dom.adminTableBody.querySelectorAll(".admin-delete-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.deleteId;
        const target = state.grades.find((g) => g.id === id);
        if (!target) return;

        Swal.fire({
          title: "Hapus Data Nilai?",
          text: `Hapus data nilai ${target.nama} (${target.kelas})?`,
          icon: "warning",
          showCancelButton: true,
          confirmButtonColor: "#e11d48",
          cancelButtonColor: "#64748b",
          confirmButtonText: "Ya, Hapus",
          cancelButtonText: "Batal",
        }).then((res) => {
          if (res.isConfirmed) {
            const updated = state.grades.filter((g) => g.id !== id);
            persistGrades(updated, "Data nilai dihapus", [target.kelas]);
          }
        });
      });
    });
  }

  function findDuplicateStudentInClass(rawName, className, ignoreId = "") {
    const targetNameKey = normalizeNameKeySafe(rawName);
    const targetClass = String(className || "").trim();
    if (!targetNameKey || !targetClass) return null;

    return (
      state.grades.find((item) => {
        if (!item || !item.nama) return false;
        if (ignoreId && String(item.id) === String(ignoreId)) return false;
        const itemClass = String(item.kelas || "").trim();
        const itemNameKey = normalizeNameKeySafe(item.nama);
        return itemClass === targetClass && itemNameKey === targetNameKey;
      }) || null
    );
  }

  function collectTypedScoreDrafts() {
    const pairs = [
      ["tugasKuis", dom.adminTugasKuis],
      ["catatan", dom.adminCatatan],
      ["tugasKelompok", dom.adminTugasKelompok],
      ["ujianPraktek", dom.adminUjianPraktek],
      ["kehadiran", dom.adminKehadiran],
      ["nilaiAkhirSemester", dom.adminNilaiAkhirSemester],
    ];

    const drafts = {};
    pairs.forEach(([key, el]) => {
      if (!el) return;
      const raw = String(el.value ?? "").trim();
      if (raw !== "") {
        drafts[key] = raw;
      }
    });
    return drafts;
  }

  function applyTypedScoreDraftsToForm(drafts = {}) {
    const fieldMap = {
      tugasKuis: dom.adminTugasKuis,
      catatan: dom.adminCatatan,
      tugasKelompok: dom.adminTugasKelompok,
      ujianPraktek: dom.adminUjianPraktek,
      kehadiran: dom.adminKehadiran,
      nilaiAkhirSemester: dom.adminNilaiAkhirSemester,
    };

    let appliedCount = 0;
    Object.entries(drafts).forEach(([key, rawVal]) => {
      const el = fieldMap[key];
      const num = Number(rawVal);
      if (el && Number.isFinite(num) && num >= 0 && num <= 100) {
        el.value = rawVal;
        appliedCount += 1;
      }
    });

    if (appliedCount > 0) {
      updateAdminAutoAveragePreview();
    }
    return appliedCount;
  }

  function startAdminEditById(studentId) {
    const target = state.grades.find((g) => String(g.id) === String(studentId));
    if (!target) return false;

    const comp = normalizeGradeComponents(target);
    if (dom.adminEditId) dom.adminEditId.value = target.id;
    if (dom.adminName) dom.adminName.value = target.nama;
    if (AVAILABLE_CLASSES.includes(target.kelas)) {
      setStickyAdminClass(target.kelas, true);
    } else if (dom.adminClass) {
      dom.adminClass.value = target.kelas;
    }
    if (dom.adminTugasKuis) dom.adminTugasKuis.value = comp.tugasKuis;
    if (dom.adminCatatan) dom.adminCatatan.value = comp.catatan;
    if (dom.adminTugasKelompok) dom.adminTugasKelompok.value = comp.tugasKelompok;
    if (dom.adminUjianPraktek) dom.adminUjianPraktek.value = comp.ujianPraktek;
    if (dom.adminKehadiran) dom.adminKehadiran.value = comp.kehadiran;
    if (dom.adminNilaiAkhirSemester) dom.adminNilaiAkhirSemester.value = comp.nilaiAkhirSemester;
    updateAdminAutoAveragePreview();
    if (dom.adminSaveBtn) dom.adminSaveBtn.textContent = "Perbarui Nilai";
    if (dom.adminCancelEditBtn) dom.adminCancelEditBtn.classList.remove("hidden");
    focusAdminNameInput();
    return true;
  }

  function focusAdminNameInput() {
    if (!dom.adminName) return;
    requestAnimationFrame(() => {
      dom.adminName.focus();
      if (typeof dom.adminName.select === "function") {
        dom.adminName.select();
      }
    });
  }

  function resetAdminForm(focusName = false) {
    if (dom.adminEditId) dom.adminEditId.value = "";
    if (dom.adminName) dom.adminName.value = "";
    if (dom.adminClass) {
      dom.adminClass.value = getStickyAdminClass();
    }
    if (dom.adminTugasKuis) dom.adminTugasKuis.value = "";
    if (dom.adminCatatan) dom.adminCatatan.value = "";
    if (dom.adminTugasKelompok) dom.adminTugasKelompok.value = "";
    if (dom.adminUjianPraktek) dom.adminUjianPraktek.value = "";
    if (dom.adminKehadiran) dom.adminKehadiran.value = "";
    if (dom.adminNilaiAkhirSemester) dom.adminNilaiAkhirSemester.value = "";
    updateAdminAutoAveragePreview();
    if (dom.adminSaveBtn) dom.adminSaveBtn.textContent = "Simpan Data Nilai";
    if (dom.adminCancelEditBtn) dom.adminCancelEditBtn.classList.add("hidden");

    if (focusName) {
      focusAdminNameInput();
    }
  }

  function handleAdminFormSubmit(e) {
    e.preventDefault();
    if (state.role !== "admin") {
      notify.error("Akses Ditolak", "Hanya Admin Guru yang dapat mengubah data nilai.");
      return;
    }

    const editId = dom.adminEditId ? dom.adminEditId.value.trim() : "";
    const validation = validateStudentNameSafe(dom.adminName ? dom.adminName.value : "", state.grades, {
      ignoreId: editId || null,
      allowExistingStudent: false,
    });

    if (!validation.valid) {
      notify.error("Validasi Gagal", validation.message);
      return;
    }

    const kelas = dom.adminClass ? dom.adminClass.value : getStickyAdminClass();
    if (AVAILABLE_CLASSES.includes(kelas)) {
      setStickyAdminClass(kelas, false);
    }

    const duplicateEntry = findDuplicateStudentInClass(
      validation.cleanName,
      kelas,
      editId
    );

    if (duplicateEntry) {
      if (!editId) {
        const typedDrafts = collectTypedScoreDrafts();

        if (!window.Swal) {
          notify.error(
            "Nama Siswa Sudah Terdaftar",
            `Siswa "${duplicateEntry.nama}" sudah tercatat di kelas ${kelas}.`
          );
          focusAdminNameInput();
          return;
        }

        Swal.fire({
          title: "Nama Siswa Sudah Terdaftar",
          html: `Siswa <strong>${escapeHtml(duplicateEntry.nama)}</strong> sudah tercatat di kelas <strong>${escapeHtml(kelas)}</strong>.<br/>Ingin langsung membuka data tersebut di mode <strong>Edit</strong> dan menyalin nilai yang baru diketik?`,
          icon: "info",
          showCancelButton: true,
          confirmButtonColor: "#1d4ed8",
          cancelButtonColor: "#64748b",
          confirmButtonText: "Buka Mode Edit",
          cancelButtonText: "Batal",
        }).then((res) => {
          if (res.isConfirmed) {
            startAdminEditById(duplicateEntry.id);
            const copied = applyTypedScoreDraftsToForm(typedDrafts);
            if (copied > 0) {
              notify.toast("info", `${copied} nilai baru disalin ke mode Edit.`);
            }
          } else {
            focusAdminNameInput();
          }
        });
        return;
      }

      notify.error(
        "Nama Siswa Sudah Terdaftar",
        `Siswa bernama "${duplicateEntry.nama}" sudah tercatat di kelas ${kelas}.`
      );
      focusAdminNameInput();
      return;
    }

    const rawScores = [
      dom.adminTugasKuis ? dom.adminTugasKuis.value : "",
      dom.adminCatatan ? dom.adminCatatan.value : "",
      dom.adminTugasKelompok ? dom.adminTugasKelompok.value : "",
      dom.adminUjianPraktek ? dom.adminUjianPraktek.value : "",
      dom.adminKehadiran ? dom.adminKehadiran.value : "",
      dom.adminNilaiAkhirSemester ? dom.adminNilaiAkhirSemester.value : "",
    ];

    const numericScores = rawScores.map((v) => Number(v));
    const scoresValid = numericScores.every((n) => Number.isFinite(n) && n >= 0 && n <= 100);
    if (!scoresValid) {
      notify.error(
        "Nilai Tidak Valid",
        "Semua komponen nilai (Tugas/Kuis, Catatan, Tugas Kelompok, Ujian Praktek, Kehadiran, Nilai Akhir Semester) harus berupa angka antara 0 sampai 100."
      );
      return;
    }

    const [tugasKuis, catatan, tugasKelompok, ujianPraktek, kehadiran, nilaiAkhirSemester] = numericScores;
    const rataRata = calculateAverageScore({
      tugasKuis,
      catatan,
      tugasKelompok,
      ujianPraktek,
      kehadiran,
      nilaiAkhirSemester,
    });

    const gradeFields = {
      tugasKuis,
      catatan,
      tugasKelompok,
      ujianPraktek,
      kehadiran,
      nilaiAkhirSemester,
      rataRata,
      formatif: tugasKuis,
      pts: tugasKelompok,
      pas: nilaiAkhirSemester,
    };

    const onSaved = () => {
      resetAdminForm(true);
    };

    if (editId) {
      const prevItem = state.grades.find((g) => g.id === editId);
      const updated = state.grades.map((g) =>
        g.id === editId ? { ...g, nama: validation.cleanName, kelas, ...gradeFields } : g
      );
      const affectedClasses =
        prevItem && prevItem.kelas !== kelas ? [prevItem.kelas, kelas] : [kelas];

      if (state.firebaseReady && prevItem && prevItem.kelas !== kelas) {
        getClassGradesRef(prevItem.kelas).child(editId).remove().catch(() => {});
      }

      persistGrades(updated, "Nilai siswa diperbarui", affectedClasses, onSaved);
    } else {
      const newEntry = {
        id: `${kelas.toLowerCase().replace("-", "")}-${Date.now()}`,
        nama: validation.cleanName,
        kelas,
        ...gradeFields,
      };
      persistGrades([...state.grades, newEntry], "Siswa baru ditambahkan", [kelas], onSaved);
    }
  }

  function renderAllViews() {
    renderStudentResult();
    renderRekapKelas();
    renderAdminTable();
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function bindEvents() {
    if (dom.roleBtnStudent) {
      dom.roleBtnStudent.addEventListener("click", () => switchGatekeeperRole("student"));
    }
    if (dom.roleBtnAdmin) {
      dom.roleBtnAdmin.addEventListener("click", () => switchGatekeeperRole("admin"));
    }
    if (dom.gatekeeperForm) {
      dom.gatekeeperForm.addEventListener("submit", handleGatekeeperSubmit);
    }

    if (dom.gatekeeperName) {
      dom.gatekeeperName.addEventListener("focus", () => {
        if (state.role === "student" && !isStudentSessionLocked() && !hasRememberedStudentIdentity()) {
          renderStudentNameSuggestions(dom.gatekeeperName.value);
          autoSelectClassFromName(dom.gatekeeperName.value);
        }
      });

      dom.gatekeeperName.addEventListener("input", () => {
        if (state.role === "student" && !isStudentSessionLocked() && !hasRememberedStudentIdentity()) {
          renderStudentNameSuggestions(dom.gatekeeperName.value);
          autoSelectClassFromName(dom.gatekeeperName.value);
        }
      });

      dom.gatekeeperName.addEventListener("blur", () => {
        setTimeout(() => hideStudentNameSuggestions(), 150);
      });
    }

    document.addEventListener("click", (ev) => {
      if (!dom.studentNameSuggestions || !dom.gatekeeperName) return;
      const target = ev.target;
      if (
        !dom.studentNameSuggestions.contains(target) &&
        target !== dom.gatekeeperName
      ) {
        hideStudentNameSuggestions();
      }
    });

    if (dom.themeToggleBtn) {
      dom.themeToggleBtn.addEventListener("click", () => {
        const isDarkNow = document.documentElement.classList.contains("dark");
        applyTheme(!isDarkNow);
      });
    }

    if (dom.reopenGatekeeperBtn) {
      dom.reopenGatekeeperBtn.addEventListener("click", openGatekeeper);
    }
    if (dom.quickLogoutBtn) {
      dom.quickLogoutBtn.addEventListener("click", () => performQuickLogout(true));
    }
    if (dom.mobileQuickLogoutBtn) {
      dom.mobileQuickLogoutBtn.addEventListener("click", () => {
        closeMobileDrawer();
        performQuickLogout(true);
      });
    }
    if (dom.mobileReopenGatekeeperBtn) {
      dom.mobileReopenGatekeeperBtn.addEventListener("click", () => {
        closeMobileDrawer();
        openGatekeeper();
      });
    }
    if (dom.footerGatekeeperBtn) {
      dom.footerGatekeeperBtn.addEventListener("click", openGatekeeper);
    }

    if (dom.mobileMenuBtn) {
      dom.mobileMenuBtn.addEventListener("click", openMobileDrawer);
    }
    if (dom.mobileDrawerClose) {
      dom.mobileDrawerClose.addEventListener("click", closeMobileDrawer);
    }
    if (dom.mobileDrawerBackdrop) {
      dom.mobileDrawerBackdrop.addEventListener("click", closeMobileDrawer);
    }

    document.querySelectorAll("[data-nav]").forEach((el) => {
      el.addEventListener("click", () => navigateTo(el.dataset.nav));
    });

    if (dom.gatekeeperClass) {
      dom.gatekeeperClass.addEventListener("change", () => {
        if (state.role === "student" && !isStudentSessionLocked() && !hasRememberedStudentIdentity()) {
          if (dom.gatekeeperName && dom.gatekeeperName.value.trim()) {
            const exactInClass = findMatchedRegisteredStudent(
              dom.gatekeeperName.value,
              dom.gatekeeperClass.value
            );
            if (!exactInClass) {
              dom.gatekeeperName.value = "";
            }
          }
          renderStudentNameSuggestions(dom.gatekeeperName ? dom.gatekeeperName.value : "");
        }
      });
    }

    if (dom.logoUploadInput) {
      dom.logoUploadInput.addEventListener("change", handleLogoUpload);
    }
    if (dom.rekapClassFilter) {
      dom.rekapClassFilter.addEventListener("change", () => {
        state.rekapPage = 1;
        renderRekapKelas();
      });
    }
    if (dom.rekapSearchInput) {
      dom.rekapSearchInput.addEventListener("input", () => {
        state.rekapPage = 1;
        renderRekapKelas();
      });
    }

    if (dom.adminClass) {
      dom.adminClass.addEventListener("change", () => {
        if (AVAILABLE_CLASSES.includes(dom.adminClass.value)) {
          setStickyAdminClass(dom.adminClass.value, false);
        }
      });
    }

    const scoreInputs = [
      dom.adminTugasKuis,
      dom.adminCatatan,
      dom.adminTugasKelompok,
      dom.adminUjianPraktek,
      dom.adminKehadiran,
      dom.adminNilaiAkhirSemester,
    ].filter(Boolean);

    scoreInputs.forEach((inputEl) => {
      inputEl.addEventListener("input", updateAdminAutoAveragePreview);
      inputEl.addEventListener("change", updateAdminAutoAveragePreview);
    });

    ensureAdminControls();
    ensureRekapControls();
    if (dom.adminSearchInput) {
      dom.adminSearchInput.addEventListener("input", () => {
        state.adminPage = 1;
        renderAdminTable();
      });
    }
    if (dom.adminClassFilter) {
      dom.adminClassFilter.addEventListener("change", () => {
        state.adminPage = 1;
        renderAdminTable();
      });
    }
    if (dom.adminPageSizeSelect) {
      dom.adminPageSizeSelect.addEventListener("change", () => {
        state.adminPage = 1;
        renderAdminTable();
      });
    }
    const adminSortBtnBind = document.getElementById("admin-sort-az-btn");
    if (adminSortBtnBind) {
      adminSortBtnBind.addEventListener("click", () => {
        state.adminSortOrder = nextSortOrder(state.adminSortOrder);
        state.adminPage = 1;
        renderAdminTable();
      });
    }
    const exportCsvBtn = document.getElementById("admin-export-csv-btn");
    if (exportCsvBtn) {
      exportCsvBtn.addEventListener("click", exportGradesToCsv);
    }
    const exportJsonBtn = document.getElementById("admin-export-json-btn");
    if (exportJsonBtn) {
      exportJsonBtn.addEventListener("click", exportGradesToJson);
    }
    const importFileInput = document.getElementById("admin-import-file-input");
    if (importFileInput) {
      importFileInput.addEventListener("change", handleImportFileSelected);
    }

    if (dom.adminForm) {
      dom.adminForm.addEventListener("submit", handleAdminFormSubmit);
    }
    if (dom.adminCancelEditBtn) {
      dom.adminCancelEditBtn.addEventListener("click", () => resetAdminForm(true));
    }

    if (dom.resetDemoDataBtn) {
      dom.resetDemoDataBtn.addEventListener("click", () => {
        const activePeriodReset = getActivePeriod();
        if (!window.Swal) {
          resetAdminForm(false);
          persistGrades(
            Array.isArray(window.INITIAL_STUDENT_GRADES) ? [...window.INITIAL_STUDENT_GRADES] : [],
            "Data contoh dipulihkan",
            AVAILABLE_CLASSES
          );
          return;
        }
        Swal.fire({
          title: "Pulihkan Data Contoh?",
          text: `Semua perubahan nilai pada ${activePeriodReset.label} akan dikembalikan ke data awal contoh.`,
          icon: "question",
          showCancelButton: true,
          confirmButtonColor: "#1d4ed8",
          confirmButtonText: "Ya, Pulihkan",
          cancelButtonText: "Batal",
        }).then((res) => {
          if (res.isConfirmed) {
            resetAdminForm(false);
            persistGrades(
              Array.isArray(window.INITIAL_STUDENT_GRADES) ? [...window.INITIAL_STUDENT_GRADES] : [],
              "Data contoh dipulihkan",
              AVAILABLE_CLASSES
            );
          }
        });
      });
    }

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        if (dom.mobileDrawer && !dom.mobileDrawer.classList.contains("translate-x-full")) {
          closeMobileDrawer();
        }
      }
      if ((ev.ctrlKey || ev.metaKey) && String(ev.key || "").toLowerCase() === "s") {
        if (
          state.role === "admin" &&
          state.isVerified &&
          state.activePage === "kelola-admin" &&
          dom.adminForm
        ) {
          ev.preventDefault();
          if (typeof dom.adminForm.requestSubmit === "function") {
            dom.adminForm.requestSubmit();
          } else {
            dom.adminForm.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
          }
        }
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    bindEvents();
    updateAdminAutoAveragePreview();
    navigateTo("beranda");
    initDataSync();
  });
})();
