/**
 * TAMBAHAN BERKAS KEGIATAN (PDF, Word, Excel) — simpan ke Google Drive.
 * ----------------------------------------------------------------------
 * Cara pasang (sekali saja):
 *   1. Di script.google.com, buka proyek Apps Script SAKTI.
 *   2. Klik "+" di samping "Files" → Script → beri nama TambahanBerkas → tempel SEMUA isi file ini.
 *   3. Di Code.gs, dalam fungsi doPost, tambahkan satu baris ini TEPAT SEBELUM
 *      baris  throw new Error('Perintah tidak dikenal');
 *        if (req.aksi === 'berkas') return berkasKegiatan_(req, peg, induk);
 *   4. Deploy → Manage deployments → ikon pensil → Version: New version → Deploy.
 * Nilai SUPABASE_URL, SUPABASE_ANON_KEY, FOLDER_INDUK_ID, AKSES di Code.gs tidak perlu diubah.
 */

var BERKAS_MIME_DIIZINKAN = {
  'application/pdf': true,
  'application/msword': true,
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': true,
  'application/vnd.ms-excel': true,
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': true
};
var BERKAS_MAKS_BYTE = 25 * 1024 * 1024;

/** Simpan satu berkas kegiatan: FOLDER INDUK / "<NIP> - <Nama>" / Berkas Kegiatan / "<tanggal> <nama>.pdf" */
function berkasKegiatan_(req, peg, induk) {
  if (!req.data || !req.nama) throw new Error('Berkas kosong');
  if (!BERKAS_MIME_DIIZINKAN[req.mime]) throw new Error('Jenis berkas tidak diizinkan (hanya PDF, Word, dan Excel)');
  var ukuran = Math.floor(String(req.data).length * 3 / 4);
  if (ukuran > BERKAS_MAKS_BYTE) throw new Error('Berkas terlalu besar (maksimal 25 MB)');
  var namaB = bersihNama_(req.nama) || 'berkas';
  var awalan = req.tanggal ? String(req.tanggal).slice(0, 10) + ' ' : '';
  var fPeg = ambilFolder_(induk, bersihNama_((peg.nip_baru || peg.nip) + ' - ' + peg.nama));
  var fBk = ambilFolder_(fPeg, 'Berkas Kegiatan');
  var file = fBk.createFile(Utilities.newBlob(Utilities.base64Decode(req.data), req.mime, awalan + namaB));
  if (AKSES !== 'PRIVATE') { try { file.setSharing(DriveApp.Access[AKSES], DriveApp.Permission.VIEW); } catch (e) { } }
  return balas_({ ok: true, id: file.getId(), url: file.getUrl(), nama: file.getName(), ukuran: file.getSize() });
}
