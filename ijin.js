/* SAKTI — Ijin / Cuti: isian rentang tanggal (Ijin/Sakit, Cuti, Lainnya) yang dipakai Dashboard & Catat Kegiatan.
   Data disimpan di tabel terpisah "ijin" (tambah-ijin.sql) — tidak menyentuh tabel kegiatan. */
(function () {
  'use strict';
  const S = window.SKP;
  const JENIS = {
    ijin: { label: 'Ijin/Sakit', pendek: 'Ijin', bg: '#FFE0EA', tinta: '#B4335F', padat: '#E26A93' },
    cuti: { label: 'Cuti', pendek: 'Cuti', bg: '#ECE6FF', tinta: '#5B43B8', padat: '#8E79E8' },
    lainnya: { label: 'Lainnya', pendek: 'Lain', bg: '#FFF0C9', tinta: '#8A5A00', padat: '#F4B43C' }
  };
  const CSS = `#ijp{position:fixed;inset:0;background:rgba(28,46,90,.42);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);display:none;z-index:960;align-items:flex-end;justify-content:center;font-family:Nunito,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
  #ijp.on{display:flex}@media(min-width:700px){#ijp{align-items:center;padding:20px}}
  #ijp .ij-isi{background:#fff;color:#23304D;width:100%;max-width:480px;max-height:92dvh;overflow-y:auto;border-radius:28px 28px 0 0;padding:20px 20px calc(18px + env(safe-area-inset-bottom));box-shadow:0 20px 50px rgba(28,46,90,.25)}
  @media(min-width:700px){#ijp .ij-isi{border-radius:28px}}
  #ijp h3{margin:0 0 2px;font-size:19px;font-weight:900;color:#162038}#ijp .ij-sub{font-size:13px;color:#4D5D7F;margin:0 0 14px}
  #ijp .ij-lbl{display:block;font-size:13px;font-weight:800;color:#4D5D7F;margin:12px 0 6px}
  #ijp .ij-jenis{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
  #ijp .ij-jenis button{font:inherit;font-weight:800;font-size:14px;border:0;border-radius:999px;padding:11px 6px;cursor:pointer;background:#F5F8FE;color:#4D5D7F;box-shadow:inset 0 1px 2px rgba(35,48,77,.08)}
  #ijp .ij-jenis button.on{color:#fff;box-shadow:0 3px 0 rgba(0,0,0,.18),inset 0 1px 0 rgba(255,255,255,.35)}
  #ijp .ij-tgl{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  #ijp input,#ijp textarea{width:100%;box-sizing:border-box;font:inherit;font-size:16px;padding:10px 14px;border:1px solid #DFE7F4;border-radius:14px;background:#F5F8FE;color:#23304D}
  #ijp textarea{min-height:64px;resize:vertical}
  #ijp input:focus,#ijp textarea:focus{outline:3px solid rgba(79,128,224,.35);background:#fff}
  #ijp .ij-info{font-size:12.5px;color:#4D5D7F;margin-top:8px}
  #ijp .ij-aksi{display:flex;gap:8px;justify-content:flex-end;align-items:center;margin-top:18px;flex-wrap:wrap}
  #ijp .ij-aksi button{font:inherit;font-weight:800;font-size:14.5px;border:0;border-radius:999px;padding:11px 18px;cursor:pointer;background:#fff;color:#23304D;box-shadow:0 2px 0 #DFE7F4,0 4px 10px rgba(28,46,90,.08)}
  #ijp .ij-aksi .ij-simpan{background:linear-gradient(180deg,#4F80E0,#2F5DB8);color:#fff;box-shadow:0 3px 0 #1C3A75,inset 0 1px 0 rgba(255,255,255,.35)}
  #ijp .ij-aksi .ij-hapus{color:#B42318;margin-right:auto}
  #ijp .ij-aksi button:disabled{opacity:.55;cursor:default}
  #ijp .ij-daftar{display:flex;flex-direction:column;gap:8px;margin:4px 0 6px}
  #ijp .ij-item{display:flex;align-items:center;gap:10px;width:100%;text-align:left;font:inherit;border:0;border-radius:16px;padding:10px 12px;cursor:pointer;background:#F5F8FE;color:#23304D}
  #ijp .ij-item:hover{background:#EEF4FF}
  #ijp .ij-item b{font-size:14px}#ijp .ij-item small{display:block;font-size:12.5px;color:#4D5D7F}
  #ijp .ij-kosong{text-align:center;color:#4D5D7F;font-size:13.5px;padding:18px 6px}
  .ij-pil{display:inline-flex;align-items:center;font-size:11.5px;font-weight:900;border-radius:999px;padding:3px 9px;white-space:nowrap}`;
  let el = null, st = null;
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  /* daftar tanggal (YYYY-MM-DD) yang tercakup satu ijin */
  function hari(ij) { const out = []; const a = parse(ij.mulai), b = parse(ij.selesai || ij.mulai); for (let d = a; d <= b && out.length < 400; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) out.push(ymd(d)); return out; }
  /* Map tanggal → ijin (untuk kalender & hitungan hari kerja) */
  function peta(list) { const m = new Map(); (list || []).forEach(ij => hari(ij).forEach(t => { if (!m.has(t)) m.set(t, ij); })); return m; }
  const pil = j => { const J = JENIS[j] || JENIS.lainnya; return `<span class="ij-pil" style="background:${J.bg};color:${J.tinta}">${J.label}</span>`; };
  function rentang(ij) {
    if (!ij.selesai || ij.selesai === ij.mulai) return S.tglPanjang(ij.mulai);
    const a = parse(ij.mulai), b = parse(ij.selesai);
    return (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear() ? a.getDate() : S.tglSedang ? S.tglSedang(ij.mulai) : ij.mulai) + ' – ' + (S.tglSedang ? S.tglSedang(ij.selesai) : ij.selesai) + ' (' + hari(ij).length + ' hari)';
  }
  function pasang() {
    if (el) return el;
    const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
    el = document.createElement('div'); el.id = 'ijp'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.innerHTML = '<div class="ij-isi"></div>';
    el.addEventListener('click', e => { if (e.target === el) tutup(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && el.classList.contains('on')) { e.stopPropagation(); tutup(); } }, true);
    document.body.appendChild(el); return el;
  }
  function tutup() { if (el) el.classList.remove('on'); st = null; }
  /* Isian ijin/cuti. o: {ijin?: data yang diubah, tanggal?: tanggal awal, onSelesai?: fn} */
  function buka(o) {
    o = o || {}; pasang();
    const lama = o.ijin || null, t0 = (lama && lama.mulai) || o.tanggal || ymd(new Date());
    st = { jenis: lama ? lama.jenis : 'ijin', onSelesai: o.onSelesai };
    const isi = el.querySelector('.ij-isi');
    isi.innerHTML = `<h3>${lama ? 'Ubah ijin / cuti' : 'Catat ijin / cuti'}</h3><p class="ij-sub">Hari ijin/cuti tidak dihitung sebagai hari kerja yang belum diisi.</p>
      <span class="ij-lbl">Jenis</span><div class="ij-jenis">${Object.entries(JENIS).map(([k, J]) => `<button type="button" data-j="${k}">${J.label}</button>`).join('')}</div>
      <div class="ij-tgl"><label><span class="ij-lbl">Mulai</span><input type="date" id="ijMulai" value="${t0}"></label><label><span class="ij-lbl">Sampai</span><input type="date" id="ijSelesai" value="${(lama && lama.selesai) || t0}"></label></div>
      <div class="ij-info" id="ijInfo"></div>
      <label><span class="ij-lbl">Keterangan <span style="font-weight:600">(opsional)</span></span><textarea id="ijKet" maxlength="300" placeholder="Mis. sakit demam, cuti tahunan, dinas luar…">${S.esc(lama ? lama.ket || '' : '')}</textarea></label>
      <div class="ij-aksi">${lama ? '<button type="button" class="ij-hapus">Hapus</button>' : ''}<button type="button" class="ij-batal">Batal</button><button type="button" class="ij-simpan">Simpan</button></div>`;
    const jb = () => isi.querySelectorAll('.ij-jenis button').forEach(b => { const on = b.dataset.j === st.jenis; b.classList.toggle('on', on); b.style.background = on ? JENIS[b.dataset.j].padat : ''; b.setAttribute('aria-pressed', on); });
    const info = () => { const a = isi.querySelector('#ijMulai').value, b = isi.querySelector('#ijSelesai').value;
      if (a && (!b || b < a)) isi.querySelector('#ijSelesai').value = a;
      const n = a ? hari({ mulai: a, selesai: isi.querySelector('#ijSelesai').value || a }) : [];
      const kerja = n.filter(t => { const w = parse(t).getDay(); return w && w < 6; }).length;
      isi.querySelector('#ijInfo').textContent = n.length ? n.length + ' hari' + (kerja !== n.length ? ' (' + kerja + ' hari kerja)' : '') : ''; };
    isi.querySelectorAll('.ij-jenis button').forEach(b => b.onclick = () => { st.jenis = b.dataset.j; jb(); });
    isi.querySelector('#ijMulai').onchange = info; isi.querySelector('#ijSelesai').onchange = info;
    isi.querySelector('.ij-batal').onclick = tutup;
    isi.querySelector('.ij-simpan').onclick = async () => {
      const a = isi.querySelector('#ijMulai').value, b = isi.querySelector('#ijSelesai').value || a;
      if (!a) { S.toast('Isi tanggal mulai'); return; }
      const btn = isi.querySelector('.ij-simpan'); btn.disabled = true;
      const data = { id: lama ? lama.id : 'ij_' + S.uid(), jenis: st.jenis, mulai: a, selesai: b < a ? a : b, ket: isi.querySelector('#ijKet').value };
      try { await S.put('ijin', data); const f = st.onSelesai; tutup(); S.toast(JENIS[data.jenis].label + ' tersimpan · ' + rentang(data), 2600); f && f(data); }
      catch (e) { S.toast(e.message || String(e), 6000); btn.disabled = false; }
    };
    if (lama) isi.querySelector('.ij-hapus').onclick = async () => {
      if (!confirmHapus()) return;
      try { await S.del('ijin', lama.id); const f = st.onSelesai; tutup(); S.toast('Ijin/cuti dihapus', 2000); f && f(null); }
      catch (e) { S.toast(e.message || String(e), 6000); }
    };
    jb(); info(); el.classList.add('on'); setTimeout(() => { const b = isi.querySelector('.ij-jenis button.on'); b && b.focus(); }, 50);
  }
  // konfirmasi hapus tanpa dialog bawaan peramban: tekan "Hapus" dua kali
  let tunggu = 0;
  function confirmHapus() { const k = Date.now(); if (k - tunggu < 4000) { tunggu = 0; return true; } tunggu = k; S.toast('Tekan Hapus sekali lagi untuk menghapus', 3500); return false; }
  /* Daftar ijin/cuti + tombol tambah. o: {list, onSelesai} */
  function daftar(o) {
    pasang(); const list = (o.list || []).slice().sort((a, b) => b.mulai.localeCompare(a.mulai));
    const isi = el.querySelector('.ij-isi');
    isi.innerHTML = `<h3>Ijin / Cuti</h3><p class="ij-sub">Ketuk untuk mengubah atau menghapus.</p>
      <div class="ij-daftar">${list.length ? list.map(ij => `<button type="button" class="ij-item" data-id="${S.esc(ij.id)}">${pil(ij.jenis)}<span><b>${S.esc(rentang(ij))}</b>${ij.ket ? `<small>${S.esc(ij.ket)}</small>` : ''}</span></button>`).join('') : '<div class="ij-kosong">Belum ada ijin atau cuti yang dicatat.</div>'}</div>
      <div class="ij-aksi"><button type="button" class="ij-batal">Tutup</button><button type="button" class="ij-simpan">+ Catat ijin / cuti</button></div>`;
    isi.querySelectorAll('.ij-item').forEach(b => b.onclick = () => buka({ ijin: list.find(x => x.id === b.dataset.id), onSelesai: o.onSelesai }));
    isi.querySelector('.ij-batal').onclick = tutup;
    isi.querySelector('.ij-simpan').onclick = () => buka({ onSelesai: o.onSelesai });
    el.classList.add('on');
  }
  window.SKPIjin = { JENIS, buka, daftar, peta, hari, pil, rentang, tutup };
})();
