/* =====================================================================
   KUIS BerAKHLAK — Histori soal & Analisis pemahaman pegawai (menu Admin)
   Hanya MEMBACA data kuis yang sudah ada (kuis_sesi, kuis_peserta, kuis_jawaban, pegawai);
   tidak mengubah atau menghapus apa pun. Laporan bisa dicetak / disimpan PDF dari layar.
   ===================================================================== */
(() => {
  const S = window.SKP, esc = S.esc, c = () => S.client();
  const HURUF = ['A', 'B', 'C', 'D'];
  const WARNA_P = ['#e21b3c', '#1368ce', '#d89e00', '#26890c'];
  const fmt = n => Number(n || 0).toLocaleString('id-ID');
  const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 : 0;
  const kat = p => p >= 80 ? { t: 'Paham', w: '#17734F', bg: '#D9F5E6' } : p >= 60 ? { t: 'Cukup paham', w: '#8A5A00', bg: '#FFF0C9' } : { t: 'Perlu penguatan', w: '#B42318', bg: '#FFE4E1' };
  const tglJam = t => { const d = new Date(t); return isNaN(d) ? '' : S.tglPanjang(S.ymd(d)) + ', ' + String(d.getHours()).padStart(2, '0') + '.' + String(d.getMinutes()).padStart(2, '0'); };
  const tglPendek = t => { const d = new Date(t); return isNaN(d) ? '' : S.tglSedang(S.ymd(d)); };
  const norm = s => String(s || '').toLowerCase().replace(/[“”"'.…]/g, '').replace(/\s+/g, ' ').trim();

  /* Nilai BerAKHLAK sebuah soal, dikenali dari teks soal & kunci jawabannya (soal lama tidak menyimpan nilainya) */
  function nilaiSoal(q) {
    const B = S.BERAKHLAK, t = norm(q.t), kunci = norm((q.p || [])[q.b]);
    for (const v of B) if (kunci === norm(v.n) || kunci === norm(v.m)) return v.n;
    for (const v of B) if (t.includes(norm(v.n))) return v.n;
    for (const v of B) if (t.includes(norm(v.m)) || v.p.some(p => t.includes(norm(p)))) return v.n;
    for (const v of B) if (v.p.some(p => kunci === norm(p))) return v.n;
    for (const v of B) if (kunci.includes(norm(v.n)) || t.includes(norm(v.n).split(' ')[0]) && norm(v.n).split(' ')[0].length > 6) return v.n;
    return 'Umum';
  }

  /* ---------- data (hanya baca, dengan halaman per 1000 baris) ---------- */
  async function semuaBaris(tabel, kolom, urut) {
    const out = []; for (let i = 0; i < 50000; i += 1000) {
      let q = c().from(tabel).select(kolom).range(i, i + 999); if (urut) q = q.order(urut);
      const r = S.cek(await q) || []; out.push(...r); if (r.length < 1000) break;
    } return out;
  }
  let D = null;
  async function muat() {
    const [sesi, peserta, jawaban, pegawai] = await Promise.all([
      semuaBaris('kuis_sesi', 'id,pin,judul,status,soal,dibuat', 'dibuat'),
      semuaBaris('kuis_peserta', 'sesi_id,user_id,nama,unit,skor,gabung'),
      semuaBaris('kuis_jawaban', 'sesi_id,user_id,no,pilih,benar,ms'),
      semuaBaris('pegawai', 'id,nama,nip,nip_baru,jabatan,peran,aktif', 'nama')]);
    sesi.sort((a, b) => String(b.dibuat).localeCompare(String(a.dibuat)));
    sesi.forEach(s => { s.soal = Array.isArray(s.soal) ? s.soal : []; s.soal.forEach(q => q.nilai = nilaiSoal(q)); });
    const pegAktif = pegawai.filter(p => p.aktif !== false && p.peran !== 'admin');
    D = { sesi, peserta, jawaban, pegawai, pegAktif, sesiById: new Map(sesi.map(s => [s.id, s])) };
  }

  /* ---------- perhitungan ---------- */
  function hitung(idSesi) {
    const sesi = idSesi ? D.sesi.filter(s => s.id === idSesi) : D.sesi.filter(s => D.jawaban.some(j => j.sesi_id === s.id) || D.peserta.some(p => p.sesi_id === s.id));
    const ids = new Set(sesi.map(s => s.id));
    const jaw = D.jawaban.filter(j => ids.has(j.sesi_id)), pes = D.peserta.filter(p => ids.has(p.sesi_id));
    const nilai = {}; [...S.BERAKHLAK.map(v => v.n), 'Umum'].forEach(n => nilai[n] = { n, jawab: 0, benar: 0, soal: 0 });
    sesi.forEach(s => s.soal.forEach(q => nilai[q.nilai].soal++));
    jaw.forEach(j => { const q = (D.sesiById.get(j.sesi_id) || {}).soal?.[j.no]; if (!q) return; const x = nilai[q.nilai]; x.jawab++; if (j.benar) x.benar++; });
    const ikut = new Map(); pes.forEach(p => { const x = ikut.get(p.user_id) || { kuis: 0, nama: p.nama }; x.kuis++; ikut.set(p.user_id, x); });
    const aktifIds = new Set(D.pegAktif.map(p => p.id));
    const ikutAktif = [...ikut.keys()].filter(id => aktifIds.has(id)).length;
    const belum = D.pegAktif.filter(p => !ikut.has(p.id));
    const benar = jaw.filter(j => j.benar).length;
    return { sesi, jaw, pes, nilai: Object.values(nilai), ikut, ikutAktif, belum, benar, pctBenar: pct(benar, jaw.length) };
  }

  /* ---------- tampilan ---------- */
  const CSS = `
  #kzA { position: fixed; inset: 0; z-index: 900; background: #EAF1FC; overflow-y: auto; font-family: Nunito, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #23304D; }
  #kzA[hidden] { display: none; }
  #kzA .ka-alat { position: sticky; top: 0; z-index: 2; display: flex; gap: 10px; align-items: center; flex-wrap: wrap; padding: 12px 20px; background: rgba(255,255,255,.92); backdrop-filter: blur(8px); box-shadow: 0 2px 10px rgba(28,46,90,.08); }
  #kzA .ka-alat b { font-size: 16px; margin-right: auto; }
  #kzA .ka-alat select { font: inherit; font-size: 14px; padding: 8px 12px; border: 1px solid #DFE7F4; border-radius: 12px; background: #F5F8FE; max-width: 340px; }
  #kzA .ka-btn { font: inherit; font-weight: 800; font-size: 14px; border: 0; border-radius: 999px; padding: 9px 16px; cursor: pointer; background: #fff; color: #23304D; box-shadow: 0 2px 0 #DFE7F4, 0 4px 10px rgba(28,46,90,.08); }
  #kzA .ka-btn.utama { background: linear-gradient(180deg, #8E79E8, #5B43B8); color: #fff; box-shadow: 0 3px 0 #3b2a85, inset 0 1px 0 rgba(255,255,255,.35); }
  #kzA .ka-lembar { max-width: 1000px; margin: 20px auto 40px; padding: 0 16px; }
  #kzA .ka-kartu { background: #fff; border-radius: 22px; padding: 22px 24px; margin-bottom: 18px; box-shadow: 0 1px 0 #fff inset, 0 8px 22px rgba(28,46,90,.08); break-inside: avoid; }
  #kzA h1 { font-size: 22px; margin: 0 0 4px; color: #162038; } #kzA h2 { font-size: 17px; margin: 0 0 4px; color: #162038; }
  #kzA .ka-sub { color: #4D5D7F; font-size: 13.5px; margin: 0 0 14px; }
  #kzA .ka-tiles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
  #kzA .ka-tile { border-radius: 18px; padding: 14px 16px; background: #F5F8FE; } #kzA .ka-tile small { display: block; font-size: 12.5px; color: #4D5D7F; font-weight: 700; }
  #kzA .ka-tile b { display: block; font-size: 28px; font-weight: 900; font-variant-numeric: tabular-nums; margin: 2px 0; } #kzA .ka-tile span { font-size: 12.5px; color: #4D5D7F; }
  #kzA .ka-pill { display: inline-block; border-radius: 999px; padding: 3px 10px; font-size: 12px; font-weight: 900; white-space: nowrap; }
  #kzA .ka-bar { display: grid; grid-template-columns: 190px 1fr 74px 120px; gap: 12px; align-items: center; padding: 8px 0; border-bottom: 1px solid #ECF1FA; font-size: 14px; } #kzA .ka-bar:last-child { border-bottom: 0; }
  #kzA .ka-trek { height: 12px; border-radius: 99px; background: #ECF1FA; overflow: hidden; } #kzA .ka-trek i { display: block; height: 100%; border-radius: 99px; }
  #kzA .ka-bar .ka-ang { font-weight: 900; text-align: right; font-variant-numeric: tabular-nums; } #kzA .ka-bar small { color: #4D5D7F; font-size: 12px; display: block; font-weight: 600; }
  #kzA table { width: 100%; border-collapse: collapse; font-size: 13.5px; } #kzA th { text-align: left; font-size: 12.5px; color: #4D5D7F; background: #F5F8FE; padding: 8px 10px; }
  #kzA td { padding: 8px 10px; border-bottom: 1px solid #ECF1FA; vertical-align: top; } #kzA td.ka-num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  #kzA tr.ka-klik { cursor: pointer; } #kzA tr.ka-klik:hover td { background: #EEF4FF; }
  #kzA .ka-soal { border: 1px solid #ECF1FA; border-radius: 16px; padding: 14px 16px; margin-bottom: 12px; break-inside: avoid; }
  #kzA .ka-soal .ka-kep { display: flex; gap: 10px; align-items: flex-start; } #kzA .ka-soal .ka-no { flex: 0 0 auto; width: 30px; height: 30px; border-radius: 10px; background: #ECE6FF; color: #5B43B8; font-weight: 900; display: grid; place-items: center; }
  #kzA .ka-soal .ka-tx { flex: 1; font-weight: 700; font-size: 14.5px; line-height: 1.45; }
  #kzA .ka-op { display: grid; grid-template-columns: 26px 1fr 150px; gap: 10px; align-items: center; margin-top: 7px; font-size: 13.5px; }
  #kzA .ka-op .ka-h { width: 26px; height: 26px; border-radius: 8px; color: #fff; font-weight: 900; display: grid; place-items: center; font-size: 13px; }
  #kzA .ka-op.kunci .ka-t { font-weight: 900; color: #17734F; } #kzA .ka-op .ka-sb { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: #4D5D7F; }
  #kzA .ka-op .ka-sb .ka-trek { flex: 1; height: 9px; }
  #kzA .ka-kosong { text-align: center; color: #4D5D7F; padding: 30px 10px; }
  #kzA .ka-nama { columns: 3; column-gap: 20px; font-size: 13.5px; margin: 6px 0 0; padding-left: 18px; } #kzA .ka-nama li { margin-bottom: 3px; break-inside: avoid; }
  #kzA .ka-catatan { font-size: 13px; background: #F5F8FE; border-radius: 14px; padding: 10px 14px; color: #4D5D7F; margin-top: 12px; }
  @media (max-width: 760px) { #kzA .ka-tiles { grid-template-columns: 1fr 1fr; } #kzA .ka-bar { grid-template-columns: 1fr 64px; } #kzA .ka-bar .ka-trek { grid-column: 1 / -1; grid-row: 2; } #kzA .ka-bar .ka-kt { display: none; } #kzA .ka-op { grid-template-columns: 26px 1fr; } #kzA .ka-op .ka-sb { grid-column: 2; } #kzA .ka-nama { columns: 1; } }
  @media print {
    @page { size: A4; margin: 14mm; }
    html, body { overflow: visible !important; height: auto !important; background: #fff !important; }
    body > *:not(#kzA) { display: none !important; }
    #kzA { position: static; overflow: visible; background: #fff; }
    #kzA .ka-alat { display: none; } #kzA .ka-lembar { max-width: none; margin: 0; padding: 0; }
    #kzA .ka-kartu { box-shadow: none; border: 1px solid #DFE7F4; border-radius: 12px; padding: 14px 16px; margin-bottom: 12px; }
    #kzA tr.ka-klik:hover td { background: none; } #kzA * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    #kzA, #kzA * { box-shadow: none !important; text-shadow: none !important; backdrop-filter: none !important; filter: none !important; }
  }`;
  let el = null, pilihan = '';
  function pasang() {
    if (el) return;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    el = document.createElement('div'); el.id = 'kzA'; el.hidden = true;
    el.innerHTML = `<div class="ka-alat"><b>📊 Histori & Analisis Kuis BerAKHLAK</b><select id="kaPilih" aria-label="Pilih kuis"></select>
      <button type="button" class="ka-btn utama" id="kaCetak">🖨 Cetak / PDF</button><button type="button" class="ka-btn" id="kaTutup">Tutup</button></div><div class="ka-lembar" id="kaIsi"></div>`;
    document.body.appendChild(el);
    el.querySelector('#kaTutup').onclick = tutup;
    el.querySelector('#kaCetak').onclick = () => window.print();
    el.querySelector('#kaPilih').onchange = e => { pilihan = e.target.value; tampil(); el.scrollTop = 0; };
    el.addEventListener('click', e => { const r = e.target.closest('[data-ka-sesi]'); if (r) { pilihan = r.dataset.kaSesi; el.querySelector('#kaPilih').value = pilihan; tampil(); el.scrollTop = 0; } });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && el && !el.hidden) tutup(); });
    // saat mencetak, kunci gulir halaman dilepas agar laporan tidak terpotong / bergaris hitam di tepi
    window.addEventListener('beforeprint', () => { if (el && !el.hidden) document.body.style.overflow = ''; });
    window.addEventListener('afterprint', () => { if (el && !el.hidden) document.body.style.overflow = 'hidden'; });
  }
  function tutup() { el.hidden = true; document.body.style.overflow = ''; }

  async function buka(idSesi) {
    pasang(); el.hidden = false; document.body.style.overflow = 'hidden';
    el.querySelector('#kaIsi').innerHTML = '<div class="ka-kartu ka-kosong">Memuat data kuis…</div>';
    try { await muat(); } catch (x) { el.querySelector('#kaIsi').innerHTML = `<div class="ka-kartu ka-kosong">Gagal memuat data kuis: ${esc(x.message || x)}</div>`; return; }
    pilihan = idSesi || '';
    el.querySelector('#kaPilih').innerHTML = `<option value="">Semua kuis (${D.sesi.length})</option>` + D.sesi.map(s => `<option value="${s.id}">${esc(tglPendek(s.dibuat))} — ${esc(s.judul)}</option>`).join('');
    el.querySelector('#kaPilih').value = pilihan; tampil();
  }

  function kartuNilai(H) {
    const rows = H.nilai.filter(x => x.jawab || x.soal);
    if (!rows.length) return '';
    const v = rows.filter(x => x.jawab && x.n !== 'Umum').sort((a, b) => pct(a.benar, a.jawab) - pct(b.benar, b.jawab));
    const lemah = v[0], kuat = v[v.length - 1];
    return `<div class="ka-kartu"><h2>Pemahaman per nilai BerAKHLAK</h2><p class="ka-sub">Persentase jawaban benar untuk soal-soal tiap nilai. Nilai soal dikenali otomatis dari isi soal dan kunci jawabannya.</p>
      ${rows.map(x => { const p = pct(x.benar, x.jawab), k = kat(p), w = (S.BERAKHLAK.find(b => b.n === x.n) || { w: '#5E6F92' }).w;
        return `<div class="ka-bar"><div><b>${esc(x.n)}</b><small>${fmt(x.soal)} soal · ${fmt(x.jawab)} jawaban</small></div><div class="ka-trek"><i style="width:${x.jawab ? p : 0}%;background:${w}"></i></div><div class="ka-ang">${x.jawab ? p.toLocaleString('id-ID') + '%' : '—'}</div><div class="ka-kt">${x.jawab ? `<span class="ka-pill" style="background:${k.bg};color:${k.w}">${k.t}</span>` : '<small>belum dijawab</small>'}</div></div>`; }).join('')}
      ${lemah && kuat && lemah !== kuat ? `<div class="ka-catatan">Paling dipahami: <b>${esc(kuat.n)}</b> (${pct(kuat.benar, kuat.jawab).toLocaleString('id-ID')}% benar). Paling perlu penguatan: <b>${esc(lemah.n)}</b> (${pct(lemah.benar, lemah.jawab).toLocaleString('id-ID')}% benar) — bisa menjadi tema sosialisasi berikutnya.</div>` : ''}</div>`;
  }
  function kartuPartisipasi(H, satu) {
    const tot = D.pegAktif.length, p = pct(H.ikutAktif, tot);
    const daftar = [...H.ikut.entries()].map(([id, x]) => ({ id, nama: (D.pegawai.find(p => p.id === id) || {}).nama || x.nama, kuis: x.kuis })).sort((a, b) => b.kuis - a.kuis || a.nama.localeCompare(b.nama));
    return `<div class="ka-kartu"><h2>Partisipasi</h2><p class="ka-sub">${satu ? 'Pegawai yang ikut kuis ini' : 'Pegawai yang pernah ikut minimal satu kuis'} dibanding seluruh pegawai aktif (tanpa akun admin).</p>
      <div class="ka-bar" style="grid-template-columns:190px 1fr 74px"><div><b>${fmt(H.ikutAktif)} dari ${fmt(tot)} pegawai</b><small>${fmt(H.belum.length)} pegawai belum ${satu ? 'ikut' : 'pernah ikut'}</small></div><div class="ka-trek"><i style="width:${p}%;background:#3DBE86"></i></div><div class="ka-ang">${p.toLocaleString('id-ID')}%</div></div>
      ${!satu && H.sesi.length > 1 ? `<table style="margin-top:12px"><thead><tr><th>Tanggal</th><th>Kuis</th><th class="ka-num">Peserta</th><th class="ka-num">Soal</th><th class="ka-num">% benar</th></tr></thead><tbody>${H.sesi.map(s => { const pj = H.jaw.filter(j => j.sesi_id === s.id), np = H.pes.filter(x => x.sesi_id === s.id).length;
        return `<tr class="ka-klik" data-ka-sesi="${s.id}" title="Buka histori soal kuis ini"><td>${esc(tglPendek(s.dibuat))}</td><td>${esc(s.judul)}</td><td class="ka-num">${fmt(np)}</td><td class="ka-num">${fmt(s.soal.length)}</td><td class="ka-num">${pj.length ? pct(pj.filter(j => j.benar).length, pj.length).toLocaleString('id-ID') + '%' : '—'}</td></tr>`; }).join('')}</tbody></table>` : ''}
      ${daftar.length ? `<p class="ka-sub" style="margin:16px 0 4px"><b>Sudah ikut (${fmt(daftar.length)})</b>${satu ? '' : ' — angka = jumlah kuis yang diikuti'}</p><ol class="ka-nama">${daftar.map(x => `<li>${esc(x.nama)}${satu ? '' : ` <small style="color:#4D5D7F">(${x.kuis})</small>`}</li>`).join('')}</ol>` : ''}
      ${H.belum.length ? `<p class="ka-sub" style="margin:16px 0 4px"><b>Belum ${satu ? 'ikut' : 'pernah ikut'} (${fmt(H.belum.length)})</b></p><ol class="ka-nama">${H.belum.map(x => `<li>${esc(x.nama)}</li>`).join('')}</ol>` : ''}</div>`;
  }
  function kartuSoal(s, H) {
    const jaw = H.jaw;
    return `<div class="ka-kartu"><h2>Histori soal (${fmt(s.soal.length)} soal)</h2><p class="ka-sub">Kunci jawaban ditandai ✓. Angka di kanan = jumlah peserta yang memilih jawaban itu.</p>
      ${s.soal.map((q, i) => { const jq = jaw.filter(j => j.no === i), nB = jq.filter(j => j.benar).length, p = pct(nB, jq.length), k = kat(p);
        const rata = jq.length ? Math.round(jq.reduce((a, j) => a + (j.ms || 0), 0) / jq.length / 100) / 10 : 0;
        return `<div class="ka-soal"><div class="ka-kep"><span class="ka-no">${i + 1}</span><div class="ka-tx">${esc(q.t)}<div style="margin-top:4px;font-weight:600;font-size:12.5px;color:#4D5D7F">Nilai: ${esc(q.nilai)} · ${jq.length ? `${fmt(nB)}/${fmt(jq.length)} benar (${p.toLocaleString('id-ID')}%) · rata-rata ${rata.toLocaleString('id-ID')} detik` : 'belum ada jawaban'} ${jq.length ? `<span class="ka-pill" style="background:${k.bg};color:${k.w};margin-left:4px">${k.t}</span>` : ''}</div></div></div>
          ${(q.p || []).map((op, o) => { const n = jq.filter(j => j.pilih === o).length;
            return `<div class="ka-op${o === q.b ? ' kunci' : ''}"><span class="ka-h" style="background:${WARNA_P[o]}">${HURUF[o]}</span><span class="ka-t">${esc(op)}${o === q.b ? ' ✓' : ''}</span><span class="ka-sb"><span class="ka-trek"><i style="width:${pct(n, jq.length)}%;background:${o === q.b ? '#3DBE86' : '#AFC0DE'}"></i></span>${fmt(n)}</span></div>`; }).join('')}</div>`; }).join('') || '<div class="ka-kosong">Soal kuis ini tidak tersimpan.</div>'}</div>`;
  }
  function kartuPeringkat(s, H) {
    const n = s.soal.length;
    const rows = H.pes.slice().sort((a, b) => b.skor - a.skor || String(a.gabung).localeCompare(String(b.gabung))).map(p => { const j = H.jaw.filter(x => x.user_id === p.user_id); return { ...p, benar: j.filter(x => x.benar).length, jawab: j.length }; });
    if (!rows.length) return '';
    return `<div class="ka-kartu"><h2>Peserta & skor</h2><table><thead><tr><th>#</th><th>Nama</th><th class="ka-num">Benar</th><th class="ka-num">Skor</th></tr></thead><tbody>
      ${rows.map((p, i) => `<tr><td>${i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</td><td>${esc((D.pegawai.find(x => x.id === p.user_id) || {}).nama || p.nama)}</td><td class="ka-num">${fmt(p.benar)}/${fmt(n)}</td><td class="ka-num">${fmt(p.skor)}</td></tr>`).join('')}</tbody></table></div>`;
  }

  function tampil() {
    const isi = el.querySelector('#kaIsi');
    if (!D.sesi.length) { isi.innerHTML = '<div class="ka-kartu ka-kosong">Belum ada riwayat kuis yang tersimpan.</div>'; return; }
    const s = pilihan && D.sesiById.get(pilihan), H = hitung(s ? s.id : null), k = kat(H.pctBenar);
    const rentang = H.sesi.length ? tglPendek(H.sesi[H.sesi.length - 1].dibuat) + (H.sesi.length > 1 ? ' – ' + tglPendek(H.sesi[0].dibuat) : '') : '';
    isi.innerHTML = `<div class="ka-kartu"><h1>${s ? esc(s.judul) : 'Analisis Pemahaman Nilai BerAKHLAK'}</h1>
      <p class="ka-sub">${s ? 'Histori kuis · ' + esc(tglJam(s.dibuat)) + ' · PIN ' + esc(s.pin) : 'Pegawai BPS Kota Kendari · ' + fmt(H.sesi.length) + ' kuis' + (rentang ? ' · ' + esc(rentang) : '')} · dicetak ${esc(S.tglPanjang(S.ymd(new Date())))}</p>
      <div class="ka-tiles">
        <div class="ka-tile" style="background:${k.bg}"><small>Tingkat pemahaman</small><b style="color:${k.w}">${H.jaw.length ? H.pctBenar.toLocaleString('id-ID') + '%' : '—'}</b><span>${H.jaw.length ? k.t + ' · jawaban benar' : 'belum ada jawaban'}</span></div>
        <div class="ka-tile" style="background:#DCE8FF"><small>Partisipasi</small><b>${fmt(H.ikutAktif)}<span style="font-size:15px;color:#4D5D7F">/${fmt(D.pegAktif.length)}</span></b><span>pegawai ${s ? 'ikut' : 'pernah ikut'}</span></div>
        <div class="ka-tile" style="background:#ECE6FF"><small>${s ? 'Jumlah soal' : 'Jumlah kuis'}</small><b>${fmt(s ? s.soal.length : H.sesi.length)}</b><span>${s ? 'soal dimainkan' : fmt(H.sesi.reduce((a, x) => a + x.soal.length, 0)) + ' soal dimainkan'}</span></div>
        <div class="ka-tile" style="background:#FFF0C9"><small>Jawaban masuk</small><b>${fmt(H.jaw.length)}</b><span>${fmt(H.benar)} benar · ${fmt(H.jaw.length - H.benar)} salah</span></div>
      </div>
      <p class="ka-catatan" style="margin-bottom:0">Kategori: <b style="color:#17734F">Paham</b> ≥ 80% benar · <b style="color:#8A5A00">Cukup paham</b> 60–79% · <b style="color:#B42318">Perlu penguatan</b> &lt; 60%.</p></div>
      ${kartuNilai(H)}${kartuPartisipasi(H, !!s)}${s ? kartuPeringkat(s, H) + kartuSoal(s, H) : ''}
      ${!s ? '<p class="ka-sub" style="text-align:center">Ketuk salah satu kuis pada tabel di atas (atau pilih di menu atas) untuk melihat histori soalnya.</p>' : ''}`;
  }

  window.SKPKuisAnalisis = { buka, nilaiSoal };
})();
