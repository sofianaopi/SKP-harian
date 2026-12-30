/**
 * SAKTI (Sahabat Kinerja Terintegrasi) — Penyimpan dokumen Bukti Dukung & foto ke Google Drive
 * ---------------------------------------------------------------------------------------------
 * Dipasang SEKALI oleh admin di script.google.com (lihat PANDUAN-GOOGLE-DRIVE.txt).
 * Cara kerja:
 *   - Aplikasi SAKTI mengirim dokumen Word (.docx) + foto + token login pegawai.
 *   - Skrip memeriksa token ke Supabase (pegawai harus terdaftar & aktif).
 *   - Dokumen disimpan ke: FOLDER INDUK / "<NIP baru> - <Nama>" / "<Periode>" / file.docx
 *   - Foto disimpan ke   : FOLDER INDUK / FOTO KEGIATAN / <Bidang> / <Bulan> / "<NIP baru> - <Nama>" / <RK> / foto.jpg
 *   - Dokumen dibagikan sesuai AKSES di bawah, lalu link-nya dikirim balik ke aplikasi.
 *
 * Salinan cadangan di GitHub: kunci & ID folder sengaja dikosongkan.
 * Versi terpasang (Apps Script akun bpskotakendari.26) memakai nilai aslinya.
 */

// ====== ISI 3 BARIS INI ======
var SUPABASE_URL = 'ISI_SUPABASE_URL';         // sama dengan SUPABASE_URL di config.js (tanpa /rest/v1/)
var SUPABASE_ANON_KEY = 'ISI_SUPABASE_ANON_KEY'; // kunci anon/publishable (BUKAN service_role)
var FOLDER_INDUK_ID = 'ISI_ID_FOLDER_DRIVE';     // ID folder Google Drive tujuan
// Siapa yang bisa membuka link dokumen:
//   'ANYONE_WITH_LINK'  = siapa pun yang punya link (paling mudah dibagikan)
//   'DOMAIN_WITH_LINK'  = hanya akun di domain kantor yang punya link (akun Google Workspace)
//   'PRIVATE'           = tidak dibagikan otomatis
var AKSES = 'ANYONE_WITH_LINK';
// Hak orang yang membuka link:
//   'EDIT' = boleh mengubah dokumen (mis. menggeser/mengganti foto, merapikan teks)
//   'VIEW' = hanya melihat
var IZIN = 'EDIT';
// Nama folder foto (dibuat otomatis di dalam folder induk)
var FOLDER_FOTO_NAMA = 'FOTO KEGIATAN';
// =============================

var MIME_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    var peg = cekPegawai_(req.token);
    var induk = DriveApp.getFolderById(FOLDER_INDUK_ID);
    if (req.aksi === 'ping') {
      return balas_({ ok: true, versi: 2, folder: induk.getName(), folderUrl: peg.peran === 'admin' ? induk.getUrl() : null,
        fotoUrl: peg.peran === 'admin' ? ambilFolder_(induk, FOLDER_FOTO_NAMA).getUrl() : null, nama: peg.nama });
    }
    if (peg.peran === 'admin') throw new Error('Akun admin tidak menyimpan dokumen kegiatan');
    if (req.aksi === 'simpan') {
      if (!req.data || !req.nama) throw new Error('Data dokumen kosong');
      var namaFile = bersihNama_(req.nama);
      if (!/\.docx$/i.test(namaFile)) namaFile += '.docx';
      var fPeg = ambilFolder_(induk, bersihNama_((peg.nip_baru || peg.nip) + ' - ' + peg.nama));
      var fPer = ambilFolder_(fPeg, bersihNama_(req.periode || 'Tanpa periode'));
      // Ganti dokumen lama dengan nama yang sama (mis. dibuat ulang setelah kegiatan ditambah)
      var lama = fPer.getFilesByName(namaFile);
      while (lama.hasNext()) lama.next().setTrashed(true);
      var blob = Utilities.newBlob(Utilities.base64Decode(req.data), MIME_DOCX, namaFile);
      var file = fPer.createFile(blob);
      if (AKSES !== 'PRIVATE') {
        try { file.setSharing(DriveApp.Access[AKSES], DriveApp.Permission[IZIN] || DriveApp.Permission.EDIT); }
        catch (errBagi) { /* kebijakan domain bisa melarang berbagi publik; file tetap tersimpan */ }
      }
      return balas_({ ok: true, id: file.getId(), url: file.getUrl(), nama: namaFile, ukuran: file.getSize(), folderUrl: fPer.getUrl() });
    }
    if (req.aksi === 'foto') {
      // FOTO KEGIATAN / Bidang / Bulan / Pengguna / RK / foto.jpg
      if (!req.data || !req.nama) throw new Error('Data foto kosong');
      var f0 = ambilFolder_(induk, FOLDER_FOTO_NAMA);
      var f1 = ambilFolder_(f0, bersihNama_(req.bidang || 'Tanpa bidang'));
      var f2 = ambilFolder_(f1, bersihNama_(req.bulan || 'Tanpa bulan'));
      var f3 = ambilFolder_(f2, bersihNama_((peg.nip_baru || peg.nip) + ' - ' + peg.nama));
      var f4 = ambilFolder_(f3, bersihNama_(req.rk || 'Tanpa RK').slice(0, 120));
      var namaFoto = bersihNama_(req.nama); if (!/\.jpe?g$/i.test(namaFoto)) namaFoto += '.jpg';
      var lamaF = f4.getFilesByName(namaFoto);
      while (lamaF.hasNext()) lamaF.next().setTrashed(true);   // kirim ulang foto yang sama → tidak dobel
      var fileF = f4.createFile(Utilities.newBlob(Utilities.base64Decode(req.data), 'image/jpeg', namaFoto));
      if (AKSES !== 'PRIVATE') { try { fileF.setSharing(DriveApp.Access[AKSES], DriveApp.Permission.VIEW); } catch (e2) { } }
      return balas_({ ok: true, id: fileF.getId(), url: fileF.getUrl(), folderUrl: f4.getUrl(), ukuran: fileF.getSize() });
    }
    if (req.aksi === 'ganti_nama') {   // bidang dokumen arsip diperbaiki -> nama file ikut berganti
      var fN = DriveApp.getFileById(req.id);
      if (!milikPegawai_(fN, induk, peg)) throw new Error('Dokumen ini bukan milik Anda');
      var namaN = bersihNama_(req.nama); if (!namaN) throw new Error('Nama baru kosong');
      if (!/\.docx$/i.test(namaN)) namaN += '.docx';
      fN.setName(namaN);
      return balas_({ ok: true, id: fN.getId(), nama: fN.getName() });
    }
    if (req.aksi === 'ambil' || req.aksi === 'perbarui') {
      // dokumen ke-1 (RK sama) dibuka / ditimpa saat kegiatan baru digabung ke dalamnya
      var fA = DriveApp.getFileById(req.id);
      if (!milikPegawai_(fA, induk, peg)) throw new Error('Dokumen ini bukan milik Anda');
      if (fA.isTrashed()) throw new Error('Dokumen lama sudah dihapus (ada di sampah Drive)');
      if (req.aksi === 'ambil') return balas_({ ok: true, id: fA.getId(), nama: fA.getName(), data: Utilities.base64Encode(fA.getBlob().getBytes()) });
      if (!req.data) throw new Error('Data dokumen kosong');
      var blobB = Utilities.newBlob(Utilities.base64Decode(req.data), MIME_DOCX, fA.getName());
      var hasilB = null;
      try {   // link tetap sama bila layanan lanjutan "Drive API" diaktifkan
        if (typeof Drive !== 'undefined' && Drive.Files) { Drive.Files.update({}, fA.getId(), blobB); hasilB = DriveApp.getFileById(fA.getId()); }
      } catch (errUp) { hasilB = null; }
      if (!hasilB) {   // tanpa Drive API: file baru di folder yang sama, file lama ke sampah
        var folderB = fA.getParents().next();
        hasilB = folderB.createFile(blobB);
        if (AKSES !== 'PRIVATE') { try { hasilB.setSharing(DriveApp.Access[AKSES], DriveApp.Permission[IZIN] || DriveApp.Permission.EDIT); } catch (errBagi2) { } }
        fA.setTrashed(true);
      }
      return balas_({ ok: true, id: hasilB.getId(), url: hasilB.getUrl(), nama: hasilB.getName(), ukuran: hasilB.getSize() });
    }
    if (req.aksi === 'hapus') {
      var f;
      try { f = DriveApp.getFileById(req.id); f.getName(); }
      catch (e0) { return balas_({ ok: true, info: 'File sudah tidak ada di Drive' }); }   // sudah dihapus manual
      if (f.isTrashed()) return balas_({ ok: true, info: 'File sudah ada di sampah Drive' });
      // hanya boleh menghapus file di dalam folder milik pegawai ini (dikenali dari NIP, walau nama sempat berubah)
      if (!milikPegawai_(f, induk, peg)) throw new Error('Dokumen ini bukan milik Anda');
      f.setTrashed(true);
      return balas_({ ok: true });
    }
    if (req.aksi === 'berkas') return berkasKegiatan_(req, peg, induk);   // TAMBAHAN-BERKAS.gs
    throw new Error('Perintah tidak dikenal');
  } catch (err) {
    return balas_({ ok: false, error: String(err && err.message || err) });
  }
}

function doGet() {
  return balas_({ ok: true, info: 'Penyimpan dokumen SAKTI aktif. Gunakan dari aplikasi SAKTI.' });
}

/** Periksa token login Supabase dan ambil data pegawai yang masuk. */
function cekPegawai_(token) {
  if (!token) throw new Error('Belum masuk');
  var h = { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token };
  var base = SUPABASE_URL.replace(/\/+$/, '').replace(/\/rest\/v1$/i, '');
  var r = UrlFetchApp.fetch(base + '/auth/v1/user', { headers: h, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('Sesi login tidak valid atau sudah berakhir. Silakan keluar lalu masuk lagi.');
  var user = JSON.parse(r.getContentText());
  var p = UrlFetchApp.fetch(base + '/rest/v1/pegawai?select=id,nama,nip,nip_baru,peran,aktif&id=eq.' + encodeURIComponent(user.id), { headers: h, muteHttpExceptions: true });
  if (p.getResponseCode() !== 200) throw new Error('Gagal membaca data pegawai (' + p.getResponseCode() + ')');
  var rows = JSON.parse(p.getContentText());
  if (!rows.length) throw new Error('Akun belum terdaftar sebagai pegawai');
  if (!rows[0].aktif) throw new Error('Akun dinonaktifkan');
  return rows[0];
}

function ambilFolder_(induk, nama, jangkanBuat) {
  var it = induk.getFoldersByName(nama);
  if (it.hasNext()) return it.next();
  // folder "<NIP> - <Nama>": bila nama/gelar berubah, pakai folder lama ber-NIP sama (tidak membuat folder ganda)
  var m = String(nama).match(/^(\d{9,}) - /);
  if (m) { var semua = induk.getFolders(); while (semua.hasNext()) { var f = semua.next(); if (f.getName().indexOf(m[1] + ' - ') === 0) return f; } }
  return jangkanBuat ? null : induk.createFolder(nama);
}
/** File berada di folder "<NIP baru/NIP lama> - …" (atau subfolder periodenya) langsung di bawah folder induk */
function milikPegawai_(file, induk, peg) {
  var kunci = [peg.nip_baru, peg.nip].filter(function (x) { return x; }).map(function (x) { return bersihNama_(x) + ' - '; });
  var cek = function (folder, sisa) {
    if (!folder || sisa < 0) return false;
    var nama = folder.getName();
    var ps = folder.getParents(), diInduk = false;
    while (ps.hasNext()) { var p = ps.next(); if (p.getId() === induk.getId()) diInduk = true; else if (cek(p, sisa - 1)) return true; }
    return diInduk && kunci.some(function (k) { return nama.indexOf(k) === 0; });
  };
  var ps = file.getParents();
  while (ps.hasNext()) if (cek(ps.next(), 2)) return true;
  return false;
}
function diDalam_(file, folderId) {
  var ps = file.getParents();
  while (ps.hasNext()) if (ps.next().getId() === folderId) return true;
  // file berada di subfolder periode: periksa satu tingkat ke atas
  ps = file.getParents();
  while (ps.hasNext()) { var p2 = ps.next().getParents(); while (p2.hasNext()) if (p2.next().getId() === folderId) return true; }
  return false;
}
function bersihNama_(s) { return String(s || '').replace(/[\\\/:*?"<>|#%]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150); }
function balas_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** Jalankan sekali dari editor (pilih fungsi "uji" lalu Run) untuk memberi izin akses Drive & internet. */
function uji() {
  var f = DriveApp.getFolderById(FOLDER_INDUK_ID);
  Logger.log('Folder induk: ' + f.getName() + ' — ' + f.getUrl());
  UrlFetchApp.fetch(SUPABASE_URL.replace(/\/+$/, '') + '/auth/v1/health', { headers: { apikey: SUPABASE_ANON_KEY }, muteHttpExceptions: true });
  Logger.log('Siap. Lanjutkan dengan Deploy > New deployment > Web app.');
}

/**
 * Jalankan SEKALI dari editor Apps Script (pilih fungsi ini → Jalankan) untuk mengubah
 * semua dokumen yang SUDAH tersimpan sebelumnya agar mengikuti AKSES & IZIN di atas.
 */
function perbaikiIzinSemuaDokumen() {
  var n = 0;
  (function jelajah(folder) {
    var fs = folder.getFiles();
    while (fs.hasNext()) { var f = fs.next(); try { f.setSharing(DriveApp.Access[AKSES], DriveApp.Permission[IZIN] || DriveApp.Permission.EDIT); n++; } catch (e) { Logger.log('Gagal: ' + f.getName() + ' — ' + e); } }
    var ds = folder.getFolders();
    while (ds.hasNext()) jelajah(ds.next());
  })(DriveApp.getFolderById(FOLDER_INDUK_ID));
  Logger.log(n + ' dokumen diperbarui izinnya (' + AKSES + ', ' + IZIN + ')');
}
