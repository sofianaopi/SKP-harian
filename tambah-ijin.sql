-- =====================================================================
-- SAKTI — TAMBAHAN FITUR IJIN / CUTI (aman dijalankan berkali-kali)
-- Hanya MEMBUAT tabel baru "ijin". Tidak mengubah, memindah, atau menghapus
-- tabel/data yang sudah ada (kegiatan, rk, dokumen, dll. tetap utuh).
-- =====================================================================
create table if not exists public.ijin (   -- hari ijin/sakit, cuti, atau lainnya (dikeluarkan dari hitungan hari kerja)
  id      text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  jenis   text not null default 'ijin' check (jenis in ('ijin', 'cuti', 'lainnya')),
  mulai   date not null,
  selesai date not null,
  ket     text,
  dibuat  timestamptz not null default now(),
  check (selesai >= mulai)
);
create index if not exists ijin_user_tgl on public.ijin(user_id, mulai);
alter table public.ijin enable row level security;
drop policy if exists ijin_milik_sendiri on public.ijin;
create policy ijin_milik_sendiri on public.ijin for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists ijin_baca_pimpinan on public.ijin;
create policy ijin_baca_pimpinan on public.ijin for select to authenticated using (public.is_pimpinan() or public.is_admin());
