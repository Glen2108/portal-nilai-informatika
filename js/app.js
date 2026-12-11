// ============================================================================
// APLIKASI UTAMA PORTAL NILAI INFORMATIKA — SMA NEGERI 4 MANADO
// Login Admin Murni Firebase Auth saat Firebase Aktif + Realtime Database (Per Kelas) + SweetAlert2
// Format 5 Komponen Nilai + Rata-Rata Otomatis + Auto-Fokus Nama Siswa Setelah Simpan
// Saran Nama Terdaftar + Pilihan Kelas Otomatis + Notifikasi Nama Belum Terdaftar
// ============================================================================

(function () {
  const AVAILABLE_CLASSES = ["X-2", "XI-2", "XII-5"];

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
    adminPage: 1,
    adminPageSize: 10,
    adminClassFilter: "ALL",
    adminSearchQuery: "",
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
    rekapStatsGrid: pickElement("rekap-stats-grid"),
    rekapTableBody: pickElement("rekap-table-body"),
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
            nilaiAkhirSemester: arguments[4],
          });

    const avg =
      (c.tugasKuis +
        c.catatan +
        c.tugasKelompok +
        c.ujianPraktek +
        c.nilaiAkhirSemester) /
      5;
    return roundOneDecimal(avg);
  }

  function getGradePredicate(score) {
    if (typeof window.getGradePredicate === "function") {
      return window.getGradePredicate(score);
    }
    if (score >= 90) return "Sangat Baik (A)";
    if (score >= 80) return "Baik (B)";
    if (score >= 75) return "Cukup (C)";
    return "Perlu Bimbingan (D)";
  }

  function updateAdminAutoAveragePreview() {
    if (!dom.adminAutoAveragePreview) return;

    const rawInputs = [
      dom.adminTugasKuis ? dom.adminTugasKuis.value : "",
      dom.adminCatatan ? dom.adminCatatan.value : "",
      dom.adminTugasKelompok ? dom.adminTugasKelompok.value : "",
      dom.adminUjianPraktek ? dom.adminUjianPraktek.value : "",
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
      nilaiAkhirSemester: toNumberOrZero(rawInputs[4]),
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

  function getClassGradesRef(className) {
    const db = window.firebase.database();
    const basePath = String(window.FIREBASE_DB_PATH || "").replace(/\/+$/, "");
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
    const finishLogout = () => {
      state.isVerified = false;
      state.role = "student";
      state.currentUserName = "";
      state.currentUserClass = "";
      updateAdminVisibility(false);
      updateSessionUI();
      syncRekapClassLock();
      attachGradesListeners();
      resetAdminForm(false);
      navigateTo("beranda");
      renderAllViews();
      openGatekeeper();
      if (showNotice) {
        notify.toast("info", "Sesi diakhiri. Silakan verifikasi ulang.");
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
    const saved = localStorage.getItem(window.STORAGE_KEYS.THEME);
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const isDark = saved ? saved === "dark" : prefersDark;
    applyTheme(isDark);
  }

  function applyTheme(isDark) {
    document.documentElement.classList.toggle("dark", isDark);
    localStorage.setItem(window.STORAGE_KEYS.THEME, isDark ? "dark" : "light");
    if (dom.themeSun && dom.themeMoon) {
      dom.themeSun.classList.toggle("hidden", !isDark);
      dom.themeMoon.classList.toggle("hidden", isDark);
    }
  }

  function saveLocalGrades(list) {
    localStorage.setItem(window.STORAGE_KEYS.GRADES, JSON.stringify(list));
  }

  function loadLocalGrades() {
    try {
      const raw = localStorage.getItem(window.STORAGE_KEYS.GRADES);
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) {}
    const seeded = Array.isArray(window.INITIAL_STUDENT_GRADES)
      ? [...window.INITIAL_STUDENT_GRADES]
      : [];
    saveLocalGrades(seeded);
    return seeded;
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
      state.isVerified = false;
      state.role = "student";
      state.currentUserName = "";
      state.currentUserClass = "";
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
    state.grades = loadLocalGrades();

    const savedLogo = localStorage.getItem(window.STORAGE_KEYS.LOGO);
    if (savedLogo) applyLogoImage(savedLogo);

    const cfg = window.FIREBASE_CONFIG;
    const hasFirebaseLib =
      typeof window.firebase !== "undefined" && cfg && cfg.apiKey && !cfg.apiKey.includes("ISI_API_KEY");

    if (!hasFirebaseLib) {
      setSyncBadge(false);
      renderAllViews();
      openGatekeeper();
      return;
    }

    try {
      if (!window.firebase.apps.length) {
        window.firebase.initializeApp(cfg);
      }

      const db = window.firebase.database();
      state.dbRef = db.ref(window.FIREBASE_DB_PATH);
      state.logoRef = db.ref(window.FIREBASE_LOGO_PATH);
      state.firebaseReady = true;
      setSyncBadge(true);

      attachGradesListeners();

      state.logoRef.on("value", (snapshot) => {
        const logoData = snapshot.val();
        if (typeof logoData === "string" && logoData.startsWith("data:image/")) {
          applyLogoImage(logoData);
          localStorage.setItem(window.STORAGE_KEYS.LOGO, logoData);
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
      } else {
        openGatekeeper();
      }
    } catch (_) {
      setSyncBadge(false);
      renderAllViews();
      openGatekeeper();
    }
  }

  function applyLogoImage(dataUrl) {
    if (dom.schoolLogoImg) dom.schoolLogoImg.src = dataUrl;
    if (dom.gatekeeperLogoPreview) dom.gatekeeperLogoPreview.src = dataUrl;
  }

  function handleLogoUpload(event) {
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
      localStorage.setItem(window.STORAGE_KEYS.LOGO, base64);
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

  function syncStudentGatekeeperLock() {
    const locked = isStudentSessionLocked();
    if (dom.gatekeeperName) {
      dom.gatekeeperName.readOnly = locked;
      dom.gatekeeperName.classList.toggle("opacity-75", locked);
      dom.gatekeeperName.classList.toggle("cursor-not-allowed", locked);
      dom.gatekeeperName.classList.toggle("bg-slate-100", locked);
    }
    if (dom.gatekeeperClass) {
      dom.gatekeeperClass.disabled = locked;
      dom.gatekeeperClass.classList.toggle("opacity-75", locked);
      dom.gatekeeperClass.classList.toggle("cursor-not-allowed", locked);
    }
    if (locked) {
      hideStudentNameSuggestions();
    }
  }

  function findMatchedRegisteredStudent(rawName, preferredClass = "") {
    const cleanKey = window.normalizeNameKey(rawName);
    const rawTrimmedLower = String(rawName || "").trim().toLowerCase().replace(/\s+/g, " ");
    if (!cleanKey && !rawTrimmedLower) return null;

    const directMatches = state.grades.filter((item) => {
      if (!item || !item.nama) return false;
      const itemLower = String(item.nama || "").trim().toLowerCase().replace(/\s+/g, " ");
      const itemKey = window.normalizeNameKey(item.nama);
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
    if (!dom.gatekeeperClass || isStudentSessionLocked()) return null;
    const chosenClass = dom.gatekeeperClass.value;
    if (chosenClass) {
      return findMatchedRegisteredStudent(rawName, chosenClass);
    }
    const matched = findMatchedRegisteredStudent(rawName);
    if (matched && matched.kelas) {
      dom.gatekeeperClass.value = matched.kelas;
      return matched;
    }
    return null;
  }

  function hideStudentNameSuggestions() {
    if (!dom.studentNameSuggestions) return;
    dom.studentNameSuggestions.classList.add("hidden");
  }

  function renderStudentNameSuggestions(rawQuery = "") {
    if (!dom.studentNameSuggestions || state.role !== "student") return;
    if (isStudentSessionLocked()) {
      hideStudentNameSuggestions();
      return;
    }

    const selectedClass = dom.gatekeeperClass ? String(dom.gatekeeperClass.value || "").trim() : "";
    const queryText = String(rawQuery || "").trim().toLowerCase().replace(/\s+/g, " ");
    const queryKey = window.normalizeNameKey(rawQuery);

    const uniqueByName = [];
    const seenKeys = new Set();

    state.grades.forEach((item) => {
      if (!item || !item.nama) return;
      if (selectedClass && item.kelas !== selectedClass) return;
      const key = `${window.normalizeNameKey(item.nama)}::${item.kelas || ""}`;
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      uniqueByName.push(item);
    });

    const matches = uniqueByName
      .filter((item) => {
        if (!queryText && !queryKey) return true;
        const itemLower = String(item.nama || "").toLowerCase();
        const itemKey = window.normalizeNameKey(item.nama);
        return (
          (queryText && itemLower.includes(queryText)) ||
          (queryKey && itemKey.includes(queryKey))
        );
      })
      .slice(0, 6);

    if (matches.length === 0) {
      const emptyMsg = selectedClass
        ? `Nama tidak ditemukan di kelas <strong>${escapeHtml(selectedClass)}</strong>. Pastikan kelas sesuai atau hubungi guru mapel <strong>Glendy A. Taawoeda,S.Pd</strong> (WA: 085242917488).`
        : `Nama tidak ditemukan pada data admin. Hubungi guru mapel <strong>Glendy A. Taawoeda,S.Pd</strong> (WA: 085242917488).`;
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
        if (dom.gatekeeperClass && chosenClass) dom.gatekeeperClass.value = chosenClass;
        hideStudentNameSuggestions();
      });
    });
  }

  function switchGatekeeperRole(nextRole) {
    state.role = nextRole;
    const isAdmin = nextRole === "admin";
    const roleCfg = getRoleConfig(nextRole);

    dom.roleBtnStudent.className = isAdmin
      ? "role-tab py-2.5 px-3 rounded-xl text-sm font-bold transition-all text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
      : "role-tab py-2.5 px-3 rounded-xl text-sm font-bold transition-all bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-300 shadow-sm";

    dom.roleBtnAdmin.className = isAdmin
      ? "role-tab py-2.5 px-3 rounded-xl text-sm font-bold transition-all bg-white dark:bg-slate-700 text-amber-700 dark:text-amber-300 shadow-sm"
      : "role-tab py-2.5 px-3 rounded-xl text-sm font-bold transition-all text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white";

    dom.studentFieldsWrapper.classList.toggle(
      "hidden",
      isAdmin || (!roleCfg.requireName && !roleCfg.requireClass)
    );
    dom.adminPasswordWrapper.classList.toggle("hidden", !isAdmin && !roleCfg.requirePassword);

    if (isAdmin) {
      hideStudentNameSuggestions();
    }

    syncStudentGatekeeperLock();
    const studentLocked = !isAdmin && isStudentSessionLocked();

    if (dom.gatekeeperDescription) {
      dom.gatekeeperDescription.innerHTML = isAdmin
        ? "Masuk sebagai <strong class='text-amber-700 dark:text-amber-400'>Admin Guru</strong> cukup dengan mengisi <strong class='text-slate-900 dark:text-white'>Password</strong> saja (tanpa Nama Lengkap dan Pilihan Kelas)."
        : studentLocked
          ? `Sesi siswa terkunci pada <strong class='text-slate-900 dark:text-white'>${escapeHtml(state.currentUserName)} (${escapeHtml(state.currentUserClass)})</strong>. Anda tidak dapat mengakses nama atau kelas lain; gunakan tombol <strong>Keluar / Ganti Sesi</strong> jika ingin berganti akun.`
          : "Ketik atau pilih <strong class='text-slate-900 dark:text-white'>Nama Lengkap</strong> yang sudah diinput admin agar <strong class='text-slate-900 dark:text-white'>Pilihan Kelas</strong> terisi otomatis, lalu klik masuk.";
    }

    if (isAdmin) {
      setTimeout(() => dom.gatekeeperPassword.focus(), 50);
    } else if (!studentLocked) {
      setTimeout(() => {
        dom.gatekeeperName.focus();
        renderStudentNameSuggestions(dom.gatekeeperName.value);
      }, 50);
    }
  }

  function openGatekeeper() {
    dom.gatekeeperOverlay.classList.remove("hidden");
    const isActiveStudent = state.role === "student" && state.isVerified && Boolean(state.currentUserName);
    dom.gatekeeperName.value = isActiveStudent ? state.currentUserName : "";
    dom.gatekeeperClass.value = isActiveStudent ? state.currentUserClass : "";
    dom.gatekeeperPassword.value = "";
    switchGatekeeperRole(state.role || "student");
  }

  function closeGatekeeper() {
    hideStudentNameSuggestions();
    dom.gatekeeperOverlay.classList.add("hidden");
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

    if (state.role === "admin") {
      const passwordInput = dom.gatekeeperPassword.value.trim();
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

    if (isStudentSessionLocked()) {
      dom.gatekeeperName.value = state.currentUserName;
      dom.gatekeeperClass.value = state.currentUserClass;
      closeGatekeeper();
      navigateTo("beranda");
      renderAllViews();
      notify.toast("info", `Sesi aktif terkunci untuk ${state.currentUserName} (${state.currentUserClass}).`);
      return;
    }

    const rawName = dom.gatekeeperName.value;
    const selectedClass = dom.gatekeeperClass ? dom.gatekeeperClass.value : "";

    const validation = window.validateStudentNameInput(rawName, state.grades, {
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
    if (!effectiveClass || !window.KKM_BY_CLASS[effectiveClass]) {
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
    dom.navAdminBtn.classList.toggle("hidden", !isAdmin);
    dom.mobileNavAdminBtn.classList.toggle("hidden", !isAdmin);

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
    }

    closeMobileDrawer();
  }

  function openMobileDrawer() {
    dom.mobileDrawerBackdrop.classList.remove("hidden");
    requestAnimationFrame(() => {
      dom.mobileDrawer.classList.remove("translate-x-full");
    });
  }

  function closeMobileDrawer() {
    dom.mobileDrawer.classList.add("translate-x-full");
    setTimeout(() => {
      dom.mobileDrawerBackdrop.classList.add("hidden");
    }, 250);
  }

  function renderStudentResult() {
    if (!dom.studentResultContainer) return;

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

    const userKey = window.normalizeNameKey(state.currentUserName);
    const matched = state.grades.find(
      (item) => window.normalizeNameKey(item.nama) === userKey && item.kelas === state.currentUserClass
    );

    const kkm = window.KKM_BY_CLASS[state.currentUserClass] || 75;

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

    const itemKkm = window.KKM_BY_CLASS[matched.kelas] || kkm;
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
              Kartu Hasil Nilai Semester Ganjil 2026/2027
            </span>
            <h3 class="text-2xl font-extrabold text-slate-900 dark:text-white mt-2">${escapeHtml(matched.nama)}</h3>
            <p class="text-sm text-slate-500 dark:text-slate-400">
              Kelas <strong class="text-slate-800 dark:text-slate-200">${escapeHtml(matched.kelas)}</strong> • Mata Pelajaran: <strong class="text-slate-800 dark:text-slate-200">Informatika</strong> • KKM: <strong>${itemKkm}</strong>
            </p>
          </div>

          <div class="flex items-center gap-3">
            <span class="px-4 py-2 rounded-2xl text-sm font-extrabold ${
              isPassed
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                : "bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-200 border border-amber-200 dark:border-amber-800"
            }">
              ${statusBadgeText}
            </span>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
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
  }

  function renderRekapKelas() {
    if (!dom.rekapTableBody || !dom.rekapStatsGrid) return;

    syncRekapClassLock();

    const locked = isLockedStudentSession();
    const selectedClass = locked
      ? state.currentUserClass
      : dom.rekapClassFilter
        ? dom.rekapClassFilter.value
        : "ALL";
    const keyword = (dom.rekapSearchInput ? dom.rekapSearchInput.value : "").trim().toLowerCase();

    const filtered = state.grades.filter((item) => {
      const matchClass = selectedClass === "ALL" || item.kelas === selectedClass;
      const matchName = !keyword || String(item.nama || "").toLowerCase().includes(keyword);
      return matchClass && matchName;
    });

    const totalSiswa = filtered.length;
    const scores = filtered.map((s) => calculateAverageScore(s));
    const avgScore = totalSiswa
      ? (scores.reduce((a, b) => a + b, 0) / totalSiswa).toFixed(1)
      : "0.0";
    const tuntasCount = filtered.filter((s) => {
      const kkm = window.KKM_BY_CLASS[s.kelas] || 75;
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
          <td colspan="11" class="py-8 px-4 text-center text-slate-500 dark:text-slate-400">
            Tidak ada data nilai yang sesuai dengan filter.
          </td>
        </tr>
      `;
      return;
    }

    dom.rekapTableBody.innerHTML = filtered
      .map((item, idx) => {
        const kkm = window.KKM_BY_CLASS[item.kelas] || 75;
        const comp = normalizeGradeComponents(item);
        const rataRata = calculateAverageScore(comp);
        const lulus = rataRata >= kkm;
        const statusLabel = lulus ? "🎉 Tuntas" : "💪 Belum Tuntas";
        const statusClass = lulus
          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
          : "bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-200";
        return `
          <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
            <td class="py-3 px-4 font-medium text-slate-500 dark:text-slate-400">${idx + 1}</td>
            <td class="py-3 px-4 font-bold text-slate-900 dark:text-white">${escapeHtml(item.nama)}</td>
            <td class="py-3 px-4"><span class="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">${escapeHtml(item.kelas)}</span></td>
            <td class="py-3 px-4 text-center">${comp.tugasKuis}</td>
            <td class="py-3 px-4 text-center">${comp.catatan}</td>
            <td class="py-3 px-4 text-center">${comp.tugasKelompok}</td>
            <td class="py-3 px-4 text-center">${comp.ujianPraktek}</td>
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
          <div class="flex flex-col sm:flex-row gap-2.5 flex-1">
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
    ensureAdminControls();

    const selectedClass = dom.adminClassFilter ? dom.adminClassFilter.value : state.adminClassFilter || "ALL";
    const keyword = (dom.adminSearchInput ? dom.adminSearchInput.value : state.adminSearchQuery || "")
      .trim()
      .toLowerCase();
    const pageSize = Math.max(1, Number(dom.adminPageSizeSelect ? dom.adminPageSizeSelect.value : state.adminPageSize) || 10);

    state.adminClassFilter = selectedClass;
    state.adminSearchQuery = keyword;
    state.adminPageSize = pageSize;

    const filtered = state.grades.filter((item) => {
      const matchClass = selectedClass === "ALL" || item.kelas === selectedClass;
      const matchName = !keyword || String(item.nama || "").toLowerCase().includes(keyword);
      return matchClass && matchName;
    });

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
          <td colspan="9" class="py-8 px-4 text-center text-slate-500 dark:text-slate-400">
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
        const kkm = (window.KKM_BY_CLASS && window.KKM_BY_CLASS[item.kelas]) || 75;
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
        const target = state.grades.find((g) => g.id === btn.dataset.editId);
        if (!target) return;
        const comp = normalizeGradeComponents(target);
        dom.adminEditId.value = target.id;
        dom.adminName.value = target.nama;
        dom.adminClass.value = target.kelas;
        if (dom.adminTugasKuis) dom.adminTugasKuis.value = comp.tugasKuis;
        if (dom.adminCatatan) dom.adminCatatan.value = comp.catatan;
        if (dom.adminTugasKelompok) dom.adminTugasKelompok.value = comp.tugasKelompok;
        if (dom.adminUjianPraktek) dom.adminUjianPraktek.value = comp.ujianPraktek;
        if (dom.adminNilaiAkhirSemester) dom.adminNilaiAkhirSemester.value = comp.nilaiAkhirSemester;
        updateAdminAutoAveragePreview();
        dom.adminSaveBtn.textContent = "Perbarui Nilai";
        dom.adminCancelEditBtn.classList.remove("hidden");
        dom.adminName.focus();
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
    dom.adminEditId.value = "";
    dom.adminName.value = "";
    dom.adminClass.value = "X-2";
    if (dom.adminTugasKuis) dom.adminTugasKuis.value = "";
    if (dom.adminCatatan) dom.adminCatatan.value = "";
    if (dom.adminTugasKelompok) dom.adminTugasKelompok.value = "";
    if (dom.adminUjianPraktek) dom.adminUjianPraktek.value = "";
    if (dom.adminNilaiAkhirSemester) dom.adminNilaiAkhirSemester.value = "";
    updateAdminAutoAveragePreview();
    dom.adminSaveBtn.textContent = "Simpan Data Nilai";
    dom.adminCancelEditBtn.classList.add("hidden");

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

    const editId = dom.adminEditId.value.trim();
    const validation = window.validateStudentNameInput(dom.adminName.value, state.grades, {
      ignoreId: editId || null,
      allowExistingStudent: false,
    });

    if (!validation.valid) {
      notify.error("Validasi Gagal", validation.message);
      return;
    }

    const kelas = dom.adminClass.value;
    const rawScores = [
      dom.adminTugasKuis ? dom.adminTugasKuis.value : "",
      dom.adminCatatan ? dom.adminCatatan.value : "",
      dom.adminTugasKelompok ? dom.adminTugasKelompok.value : "",
      dom.adminUjianPraktek ? dom.adminUjianPraktek.value : "",
      dom.adminNilaiAkhirSemester ? dom.adminNilaiAkhirSemester.value : "",
    ];

    const numericScores = rawScores.map((v) => Number(v));
    const scoresValid = numericScores.every((n) => Number.isFinite(n) && n >= 0 && n <= 100);
    if (!scoresValid) {
      notify.error(
        "Nilai Tidak Valid",
        "Semua komponen nilai (Tugas/Kuis, Catatan, Tugas Kelompok, Ujian Praktek, Nilai Akhir Semester) harus berupa angka antara 0 sampai 100."
      );
      return;
    }

    const [tugasKuis, catatan, tugasKelompok, ujianPraktek, nilaiAkhirSemester] = numericScores;
    const rataRata = calculateAverageScore({
      tugasKuis,
      catatan,
      tugasKelompok,
      ujianPraktek,
      nilaiAkhirSemester,
    });

    const gradeFields = {
      tugasKuis,
      catatan,
      tugasKelompok,
      ujianPraktek,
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
    dom.roleBtnStudent.addEventListener("click", () => switchGatekeeperRole("student"));
    dom.roleBtnAdmin.addEventListener("click", () => switchGatekeeperRole("admin"));
    dom.gatekeeperForm.addEventListener("submit", handleGatekeeperSubmit);

    if (dom.gatekeeperName) {
      dom.gatekeeperName.addEventListener("focus", () => {
        if (state.role === "student") {
          renderStudentNameSuggestions(dom.gatekeeperName.value);
          autoSelectClassFromName(dom.gatekeeperName.value);
        }
      });

      dom.gatekeeperName.addEventListener("input", () => {
        if (state.role === "student") {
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

    dom.themeToggleBtn.addEventListener("click", () => {
      const isDarkNow = document.documentElement.classList.contains("dark");
      applyTheme(!isDarkNow);
    });

    dom.reopenGatekeeperBtn.addEventListener("click", openGatekeeper);
    if (dom.quickLogoutBtn) {
      dom.quickLogoutBtn.addEventListener("click", () => performQuickLogout(true));
    }
    if (dom.mobileQuickLogoutBtn) {
      dom.mobileQuickLogoutBtn.addEventListener("click", () => {
        closeMobileDrawer();
        performQuickLogout(true);
      });
    }
    dom.mobileReopenGatekeeperBtn.addEventListener("click", () => {
      closeMobileDrawer();
      openGatekeeper();
    });
    dom.footerGatekeeperBtn.addEventListener("click", openGatekeeper);

    dom.mobileMenuBtn.addEventListener("click", openMobileDrawer);
    dom.mobileDrawerClose.addEventListener("click", closeMobileDrawer);
    dom.mobileDrawerBackdrop.addEventListener("click", closeMobileDrawer);

    document.querySelectorAll("[data-nav]").forEach((el) => {
      el.addEventListener("click", () => navigateTo(el.dataset.nav));
    });

    if (dom.gatekeeperClass) {
      dom.gatekeeperClass.addEventListener("change", () => {
        if (state.role === "student" && !isStudentSessionLocked()) {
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

    dom.logoUploadInput.addEventListener("change", handleLogoUpload);
    dom.rekapClassFilter.addEventListener("change", renderRekapKelas);
    dom.rekapSearchInput.addEventListener("input", renderRekapKelas);

    const scoreInputs = [
      dom.adminTugasKuis,
      dom.adminCatatan,
      dom.adminTugasKelompok,
      dom.adminUjianPraktek,
      dom.adminNilaiAkhirSemester,
    ].filter(Boolean);

    scoreInputs.forEach((inputEl) => {
      inputEl.addEventListener("input", updateAdminAutoAveragePreview);
      inputEl.addEventListener("change", updateAdminAutoAveragePreview);
    });

    ensureAdminControls();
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

    dom.adminForm.addEventListener("submit", handleAdminFormSubmit);
    dom.adminCancelEditBtn.addEventListener("click", () => resetAdminForm(true));

    dom.resetDemoDataBtn.addEventListener("click", () => {
      Swal.fire({
        title: "Pulihkan Data Contoh?",
        text: "Semua perubahan nilai akan dikembalikan ke data awal contoh Semester Ganjil 2026/2027.",
        icon: "question",
        showCancelButton: true,
        confirmButtonColor: "#1d4ed8",
        confirmButtonText: "Ya, Pulihkan",
        cancelButtonText: "Batal",
      }).then((res) => {
        if (res.isConfirmed) {
          resetAdminForm(false);
          persistGrades(
            [...window.INITIAL_STUDENT_GRADES],
            "Data contoh dipulihkan",
            AVAILABLE_CLASSES
          );
        }
      });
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
