// ==========================================
// KONFIGURASI UTAMA
// ==========================================
const FOLDER_ID = 'GANTI_DENGAN_ID_FOLDER_GOOGLE_DRIVE_ANDA';
const ADMIN_PASSWORD = 'adminagus';

// Pengaturan default tampilan & fitur website
const DEFAULT_SETTINGS = {
  siteTitle: 'CloudVault Pro',
  siteSubtitle: 'Portal Penyimpanan & Distribusi Dokumen Terpusat',
  themeColor: 'indigo', // indigo, emerald, blue, rose, slate
  allowPublicUpload: true,
  footerText: 'CloudVault Pro • Tersinkronisasi dengan Google Drive'
};

/**
 * Mengambil pengaturan website dari PropertiesService
 */
function getSettings() {
  const props = PropertiesService.getScriptProperties();
  const saved = props.getProperty('SITE_SETTINGS');
  if (!saved) return DEFAULT_SETTINGS;
  try {
    return Object.assign({}, DEFAULT_SETTINGS, JSON.parse(saved));
  } catch (e) {
    return DEFAULT_SETTINGS;
  }
}

/**
 * Endpoint GET: Mengambil daftar file + pengaturan tampilan
 */
function doGet(e) {
  try {
    const folder = DriveApp.getFolderById(FOLDER_ID);
    const files = folder.getFiles();
    const fileList = [];
    let totalBytes = 0;

    while (files.hasNext()) {
      const file = files.next();
      const size = file.getSize();
      const createdDate = file.getDateCreated();
      totalBytes += size;

      fileList.push({
        id: file.getId(),
        name: file.getName(),
        date: Utilities.formatDate(createdDate, 'Asia/Jakarta', 'dd MMM yyyy, HH:mm') + ' WIB',
        timestamp: createdDate.getTime(),
        size: formatBytes(size),
        rawSize: size,
        url: file.getUrl(),
        mimeType: file.getMimeType()
      });
    }

    // Urutkan terbaru di atas
    fileList.sort(function(a, b) {
      return b.timestamp - a.timestamp;
    });

    return jsonResponse({
      success: true,
      settings: getSettings(),
      stats: {
        totalFiles: fileList.length,
        totalSize: formatBytes(totalBytes)
      },
      data: fileList
    });
  } catch (err) {
    return jsonResponse({ success: false, message: 'Gagal memuat data: ' + err.message });
  }
}

/**
 * Endpoint POST: Menangani Upload, Login Admin, Edit, Hapus, & Update Pengaturan
 */
function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const action = body.action;

    // 1. Verifikasi Login Admin
    if (action === 'login') {
      const valid = body.password === ADMIN_PASSWORD;
      return jsonResponse({
        success: valid,
        message: valid ? 'Login berhasil.' : 'Password admin salah.'
      });
    }

    // 2. Upload File
    if (action === 'upload') {
      const settings = getSettings();
      const isAdmin = body.password === ADMIN_PASSWORD;

      if (!settings.allowPublicUpload && !isAdmin) {
        return jsonResponse({
          success: false,
          message: 'Upload publik sedang dinonaktifkan oleh Admin.'
        });
      }

      const folder = DriveApp.getFolderById(FOLDER_ID);
      const decoded = Utilities.base64Decode(body.base64Data);
      const blob = Utilities.newBlob(decoded, body.mimeType || 'application/octet-stream', body.fileName);
      const file = folder.createFile(blob);

      try {
        file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (shareErr) {}

      return jsonResponse({
        success: true,
        message: 'File berhasil diupload ke Google Drive.'
      });
    }

    // === AKSI KHUSUS ADMIN DI BAWAH INI ===
    if (body.password !== ADMIN_PASSWORD) {
      return jsonResponse({ success: false, message: 'Akses ditolak: Anda bukan Admin.' });
    }

    // 3. Edit Nama File
    if (action === 'rename') {
      if (!body.newName || body.newName.trim() === '') {
        return jsonResponse({ success: false, message: 'Nama file tidak boleh kosong.' });
      }
      const file = DriveApp.getFileById(body.fileId);
      file.setName(body.newName.trim());
      return jsonResponse({ success: true, message: 'Nama file berhasil diperbarui.' });
    }

    // 4. Hapus File
    if (action === 'delete') {
      const file = DriveApp.getFileById(body.fileId);
      file.setTrashed(true);
      return jsonResponse({ success: true, message: 'File berhasil dihapus.' });
    }

    // 5. Simpan Pengaturan Tampilan & Fitur
    if (action === 'updateSettings') {
      const current = getSettings();
      const updated = {
        siteTitle: (body.settings.siteTitle || current.siteTitle).trim(),
        siteSubtitle: (body.settings.siteSubtitle || current.siteSubtitle).trim(),
        themeColor: body.settings.themeColor || current.themeColor,
        allowPublicUpload: Boolean(body.settings.allowPublicUpload),
        footerText: (body.settings.footerText || current.footerText).trim()
      };
      PropertiesService.getScriptProperties().setProperty('SITE_SETTINGS', JSON.stringify(updated));
      return jsonResponse({
        success: true,
        message: 'Pengaturan tampilan berhasil disimpan.',
        settings: updated
      });
    }

    return jsonResponse({ success: false, message: 'Aksi tidak dikenali.' });
  } catch (err) {
    return jsonResponse({ success: false, message: 'Terjadi kesalahan server: ' + err.message });
  }
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}
