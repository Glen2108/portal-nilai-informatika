// ============================================================================
// APLIKASI UTAMA PORTAL NILAI INFORMATIKA — SMA NEGERI 4 MANADO
// Login Admin Murni Firebase Auth saat Firebase Aktif + Realtime Database (Per Kelas) + SweetAlert2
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

  const dom = {
    gatekeeperOverlay: document.getElementById("gatekeeper-overlay"),
    gatekeeperForm: document.getElementById("gatekeeper-form"),
    gatekeeperDescription: document.getElementById("gatekeeper-description"),
    studentFieldsWrapper: document.getElementById("student-fields-wrapper"),
    gatekeeperName: document.getElementById("gatekeeper-name"),
    gatekeeperClass: document.getElementById("gatekeeper-class"),
    gatekeeperPassword: document.getElementById("gatekeeper-password"),
    adminPasswordWrapper: document.getElementById("admin-password-wrapper"),
    roleBtnStudent: document.getElementById("role-btn-student"),
    roleBtnAdmin: document.getElementById("role-btn-admin"),
    syncBadge: document.getElementById("sync-status-badge"),
    sessionPill: document.getElementById("active-session-pill"),
    navAdminBtn: document.getElementById("nav-admin-btn"),
    mobileNavAdminBtn: document.getElementById("mobile-nav-admin-btn"),
    themeToggleBtn: document.getElementById("theme-toggle-btn"),
    themeSun: document.getElementById("theme-icon-sun"),
    themeMoon: document.getElementById("theme-icon-moon"),
    reopenGatekeeperBtn: document.getElementById("reopen-gatekeeper-btn"),
    quickLogoutBtn: document.getElementById("quick-logout-btn"),
    mobileQuickLogoutBtn: document.getElementById("mobile-quick-logout-btn"),
    mobileReopenGatekeeperBtn: document.getElementById("mobile-reopen-gatekeeper-btn"),
    footerGatekeeperBtn: document.getElementById("footer-gatekeeper-btn"),
    mobileMenuBtn: document.getElementById("mobile-menu-btn"),
    mobileDrawer: document.getElementById("mobile-drawer"),
    mobileDrawerBackdrop: document.getElementById("mobile-drawer-backdrop"),
    mobileDrawerClose: document.getElementById("mobile-drawer-close"),
    logoUploadInput: document.getElementById("logo-upload-input"),
    schoolLogoImg: document.getElementById("school-logo-img"),
    gatekeeperLogoPreview: document.getElementById("gatekeeper-logo-preview"),
    studentResultContainer: document.getElementById("student-result-container"),
    rekapClassFilter: document.getElementById("rekap-class-filter"),
    rekapSearchInput: document.getElementById("rekap-search-input"),
    rekapStatsGrid: document.getElementById("rekap-stats-grid"),
    rekapTableBody: document.getElementById("rekap-table-body"),
    adminForm: document.getElementById("admin-grade-form"),
    adminEditId: document.getElementById("admin-edit-id"),
    adminName: document.getElementById("admin-student-name"),
    adminClass: document.getElementById("admin-student-class"),
    adminFormatif: document.getElementById("admin-score-formatif"),
    adminPts: document.getElementById("admin-score-pts"),
    adminPas: document.getElementById("admin-score-pas"),
    adminSaveBtn: document.getElementById("admin-save-btn"),
    adminCancelEditBtn: document.getElementById("admin-cancel-edit-btn"),
    adminTableBody: document.getElementById("admin-table-body"),
    resetDemoDataBtn: document.getElementById("reset-demo-data-btn"),
  };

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
      resetAdminForm();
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
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}
    const seeded = [...window.INITIAL_STUDENT_GRADES];
    saveLocalGrades(seeded);
    return seeded;
  }

  function persistGrades(nextGrades, actionLabel = "Data diperbarui", affectedClasses = AVAILABLE_CLASSES) {
    state.grades = nextGrades;
    saveLocalGrades(nextGrades);

    if (state.firebaseReady) {
      syncGradesToFirebaseByClass(nextGrades, affectedClasses)
        .then(() => {
          renderAllViews();
          notify.toast("success", `${actionLabel} (Realtime Firebase)`);
        })
        .catch((err) => {
          renderAllViews();
          const msg =
            err && err.code === "PERMISSION_DENIED"
              ? `${actionLabel} secara lokal (Sesi Firebase Auth admin tidak memiliki izin tulis)`
              : `${actionLabel} (Tersimpan Lokal)`;
          notify.toast("warning", msg);
        });
    } else {
      renderAllViews();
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

    if (dom.gatekeeperDescription) {
      dom.gatekeeperDescription.innerHTML = isAdmin
        ? "Masuk sebagai <strong class='text-amber-700 dark:text-amber-400'>Admin Guru</strong> cukup dengan mengisi <strong class='text-slate-900 dark:text-white'>Password</strong> saja (tanpa Nama Lengkap dan Pilihan Kelas)."
        : "Masukkan <strong class='text-slate-900 dark:text-white'>Nama Lengkap</strong> dan <strong class='text-slate-900 dark:text-white'>Pilihan Kelas</strong> untuk melihat hasil nilai Semester Ganjil (Juli–November 2026).";
    }

    if (isAdmin) {
      setTimeout(() => dom.gatekeeperPassword.focus(), 50);
    } else {
      setTimeout(() => dom.gatekeeperName.focus(), 50);
    }
  }

  function openGatekeeper() {
    dom.gatekeeperOverlay.classList.remove("hidden");
    dom.gatekeeperName.value = state.role === "student" ? state.currentUserName || "" : "";
    dom.gatekeeperClass.value = state.role === "student" ? state.currentUserClass || "" : "";
    dom.gatekeeperPassword.value = "";
    switchGatekeeperRole(state.role || "student");
  }

  function closeGatekeeper() {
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

    const rawName = dom.gatekeeperName.value;
    const selectedClass = dom.gatekeeperClass.value;

    const validation = window.validateStudentNameInput(rawName, state.grades, {
      allowExistingStudent: true,
    });

    if (!validation.valid) {
      notify.error("Validasi Nama Gagal", validation.message);
      return;
    }

    if (!selectedClass || !window.KKM_BY_CLASS[selectedClass]) {
      notify.error("Kelas Belum Dipilih", "Silakan pilih kelas X-2, XI-2, atau XII-5.");
      return;
    }

    state.currentUserName = validation.cleanName;
    state.currentUserClass = selectedClass;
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
    const finalScore = window.calculateFinalScore(matched.formatif, matched.pts, matched.pas);
    const isPassed = finalScore >= itemKkm;
    const predicate = window.getGradePredicate(finalScore);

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
                : "bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
            }">
              ${isPassed ? "TUNTAS KKM" : "BELUM TUNTAS KKM"}
            </span>
          </div>
        </div>

        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <div class="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">Formatif (40%)</div>
            <div class="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">${matched.formatif}</div>
          </div>
          <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <div class="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">PTS (30%)</div>
            <div class="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">${matched.pts}</div>
          </div>
          <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <div class="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">PAS (30%)</div>
            <div class="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">${matched.pas}</div>
          </div>
          <div class="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800">
            <div class="text-xs font-bold uppercase text-blue-700 dark:text-blue-300">Nilai Akhir</div>
            <div class="text-3xl font-extrabold text-blue-800 dark:text-blue-300 mt-0.5">${finalScore}</div>
          </div>
        </div>

        <div class="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
          <div>
            <span class="text-slate-500 dark:text-slate-400">Predikat Capaian:</span>
            <strong class="text-slate-900 dark:text-white ml-1">${predicate}</strong>
          </div>
          <div class="text-xs text-slate-500 dark:text-slate-400">
            Selisih terhadap KKM (${itemKkm}): <strong class="${
              finalScore - itemKkm >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
            }">${finalScore - itemKkm >= 0 ? `+${finalScore - itemKkm}` : finalScore - itemKkm} poin</strong>
          </div>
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
    const scores = filtered.map((s) => window.calculateFinalScore(s.formatif, s.pts, s.pas));
    const avgScore = totalSiswa ? (scores.reduce((a, b) => a + b, 0) / totalSiswa).toFixed(1) : "0.0";
    const tuntasCount = filtered.filter((s) => {
      const kkm = window.KKM_BY_CLASS[s.kelas] || 75;
      return window.calculateFinalScore(s.formatif, s.pts, s.pas) >= kkm;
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
          <td colspan="9" class="py-8 px-4 text-center text-slate-500 dark:text-slate-400">
            Tidak ada data nilai yang sesuai dengan filter.
          </td>
        </tr>
      `;
      return;
    }

    dom.rekapTableBody.innerHTML = filtered
      .map((item, idx) => {
        const kkm = window.KKM_BY_CLASS[item.kelas] || 75;
        const akhir = window.calculateFinalScore(item.formatif, item.pts, item.pas);
        const lulus = akhir >= kkm;
        return `
          <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
            <td class="py-3 px-4 font-medium text-slate-500 dark:text-slate-400">${idx + 1}</td>
            <td class="py-3 px-4 font-bold text-slate-900 dark:text-white">${escapeHtml(item.nama)}</td>
            <td class="py-3 px-4"><span class="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">${escapeHtml(item.kelas)}</span></td>
            <td class="py-3 px-4 text-center">${item.formatif}</td>
            <td class="py-3 px-4 text-center">${item.pts}</td>
            <td class="py-3 px-4 text-center">${item.pas}</td>
            <td class="py-3 px-4 text-center font-extrabold text-slate-900 dark:text-white">${akhir}</td>
            <td class="py-3 px-4 text-center font-semibold text-slate-600 dark:text-slate-300">${kkm}</td>
            <td class="py-3 px-4 text-center">
              <span class="px-2.5 py-1 rounded-full text-xs font-bold ${
                lulus
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                  : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
              }">${lulus ? "Tuntas" : "Belum Tuntas"}</span>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function renderAdminTable() {
    if (!dom.adminTableBody) return;

    dom.adminTableBody.innerHTML = state.grades
      .map((item) => {
        const akhir = window.calculateFinalScore(item.formatif, item.pts, item.pas);
        return `
          <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40">
            <td class="py-3 px-4 font-bold text-slate-900 dark:text-white">${escapeHtml(item.nama)}</td>
            <td class="py-3 px-4">${escapeHtml(item.kelas)}</td>
            <td class="py-3 px-4 text-center">${item.formatif}</td>
            <td class="py-3 px-4 text-center">${item.pts}</td>
            <td class="py-3 px-4 text-center">${item.pas}</td>
            <td class="py-3 px-4 text-center font-extrabold text-blue-700 dark:text-blue-400">${akhir}</td>
            <td class="py-3 px-4 text-center space-x-2">
              <button type="button" data-edit-id="${item.id}" class="admin-edit-btn px-3 py-1 rounded-lg text-xs font-bold bg-amber-100 text-amber-800 hover:bg-amber-200 transition">
                Edit
              </button>
              <button type="button" data-delete-id="${item.id}" class="admin-delete-btn px-3 py-1 rounded-lg text-xs font-bold bg-rose-100 text-rose-800 hover:bg-rose-200 transition">
                Hapus
              </button>
            </td>
          </tr>
        `;
      })
      .join("");

    dom.adminTableBody.querySelectorAll(".admin-edit-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = state.grades.find((g) => g.id === btn.dataset.editId);
        if (!target) return;
        dom.adminEditId.value = target.id;
        dom.adminName.value = target.nama;
        dom.adminClass.value = target.kelas;
        dom.adminFormatif.value = target.formatif;
        dom.adminPts.value = target.pts;
        dom.adminPas.value = target.pas;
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

  function resetAdminForm() {
    dom.adminEditId.value = "";
    dom.adminName.value = "";
    dom.adminClass.value = "X-2";
    dom.adminFormatif.value = "";
    dom.adminPts.value = "";
    dom.adminPas.value = "";
    dom.adminSaveBtn.textContent = "Simpan Data Nilai";
    dom.adminCancelEditBtn.classList.add("hidden");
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
    const formatif = Number(dom.adminFormatif.value);
    const pts = Number(dom.adminPts.value);
    const pas = Number(dom.adminPas.value);

    const scoresValid = [formatif, pts, pas].every((n) => Number.isFinite(n) && n >= 0 && n <= 100);
    if (!scoresValid) {
      notify.error("Nilai Tidak Valid", "Nilai Formatif, PTS, dan PAS harus berupa angka antara 0 sampai 100.");
      return;
    }

    if (editId) {
      const prevItem = state.grades.find((g) => g.id === editId);
      const updated = state.grades.map((g) =>
        g.id === editId ? { ...g, nama: validation.cleanName, kelas, formatif, pts, pas } : g
      );
      const affectedClasses =
        prevItem && prevItem.kelas !== kelas ? [prevItem.kelas, kelas] : [kelas];

      if (state.firebaseReady && prevItem && prevItem.kelas !== kelas) {
        getClassGradesRef(prevItem.kelas).child(editId).remove().catch(() => {});
      }

      persistGrades(updated, "Nilai siswa diperbarui", affectedClasses);
      resetAdminForm();
    } else {
      const newEntry = {
        id: `${kelas.toLowerCase().replace("-", "")}-${Date.now()}`,
        nama: validation.cleanName,
        kelas,
        formatif,
        pts,
        pas,
      };
      persistGrades([...state.grades, newEntry], "Siswa baru ditambahkan", [kelas]);
      resetAdminForm();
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

    dom.logoUploadInput.addEventListener("change", handleLogoUpload);
    dom.rekapClassFilter.addEventListener("change", renderRekapKelas);
    dom.rekapSearchInput.addEventListener("input", renderRekapKelas);

    dom.adminForm.addEventListener("submit", handleAdminFormSubmit);
    dom.adminCancelEditBtn.addEventListener("click", resetAdminForm);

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
          resetAdminForm();
          persistGrades([...window.INITIAL_STUDENT_GRADES], "Data contoh dipulihkan", AVAILABLE_CLASSES);
        }
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    bindEvents();
    navigateTo("beranda");
    initDataSync();
  });
})();