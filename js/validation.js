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

  // Cegah angka maupun karakter non-huruf (kecuali spasi, apostrof, titik, dan tanda hubung)
  if (/[0-9]/.test(trimmed)) {
    return {
      valid: false,
      message: "Nama lengkap tidak boleh mengandung angka (0-9). Masukkan nama huruf saja.",
    };
  }

  if (!/^[A-Za-zÀ-ÖØ-öø-ÿ\s'.-]+$/.test(trimmed)) {
    return {
      valid: false,
      message: "Nama lengkap hanya boleh menggunakan huruf, spasi, titik (.), apostrof ('), atau tanda hubung (-).",
    };
  }

  const candidateKey = window.normalizeNameKey(trimmed);
  if (!candidateKey || candidateKey.length < 3) {
    return { valid: false, message: "Format nama kurang valid. Pastikan menggunakan huruf alfabet." };
  }

  const records = Array.isArray(existingRecords) ? existingRecords : [];

  // Cek duplikat berdasarkan normalisasi huruf/kata yang sudah ada
  const duplicate = records.find((item) => {
    if (!item || !item.nama) return false;
    if (ignoreId && String(item.id) === String(ignoreId)) return false;
    const existingKey = window.normalizeNameKey(item.nama);
    if (!existingKey) return false;

    if (existingKey === candidateKey) return true;

    const strippedCandidate = candidateKey.replace(/\s+(ke|no|nomor|bagian|part|v)\s*[a-z]*$/i, "").trim();
    const strippedExisting = existingKey.replace(/\s+(ke|no|nomor|bagian|part|v)\s*[a-z]*$/i, "").trim();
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
