-- =====================================================================
--  SKP HARIAN — skema database Supabase
--  Jalankan SEKALI di Supabase: menu SQL Editor -> New query -> tempel -> Run.
--  Aman dijalankan ulang (tidak menghapus data yang sudah ada).
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- TABEL ----------
create table if not exists public.pegawai (
  id             uuid primary key references auth.users(id) on delete cascade,
  nip            text not null unique,
  nama           text not null,
  jabatan        text,
  unit           text,
  kota           text,
  atasan_nama    text,
  atasan_nip     text,
  atasan_jabatan text,
  peran          text not null default 'pegawai' check (peran in ('pegawai', 'admin', 'pimpinan')),
  aktif          boolean not null default true,
  dibuat         timestamptz not null default now()
);

alter table public.pegawai add column if not exists nip_baru text;   -- NIP 18 digit (tampil di dokumen)
-- peran 'pimpinan': membaca kegiatan semua pegawai untuk evaluasi (halaman pimpinan.html)
alter table public.pegawai drop constraint if exists pegawai_peran_check;
alter table public.pegawai add constraint pegawai_peran_check check (peran in ('pegawai', 'admin', 'pimpinan'));
comment on column public.pegawai.nip is 'Username login: NIP lama (9 digit) untuk pegawai, atau nama pengguna untuk admin';

create table if not exists public.jenis_kegiatan (   -- daftar jenis kegiatan per bidang (dipakai bersama)
  id      text primary key,
  bidang  text not null check (bidang in ('Sosial', 'Distribusi', 'Produksi', 'Nerwilis', 'IPDS', 'TU')),
  nama    text not null,
  urutan  int not null default 0,
  dibuat_oleh uuid default auth.uid() references auth.users(id) on delete set null,
  dibuat  timestamptz not null default now()
);
create unique index if not exists jenis_kegiatan_unik on public.jenis_kegiatan (bidang, lower(nama));

create table if not exists public.rk (            -- Rencana Kinerja milik tiap pegawai
  id           text primary key,
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nama         text not null default '',
  indikator    text,                               -- Indikator Kinerja Individu (IKI)
  satuan       text,
  target       numeric not null default 0,         -- target per bulan
  target_bulan jsonb not null default '{}'::jsonb, -- target khusus per bulan {"2026-11": 5}
  urutan       int not null default 0
);
create index if not exists rk_user on public.rk(user_id);
alter table public.rk add column if not exists bidang text;   -- bidang yang mengerjakan RK ini
alter table public.rk add column if not exists bersama boolean not null default false;   -- RK dari admin: tampil untuk semua pegawai
create index if not exists rk_bersama on public.rk(bersama) where bersama;

create table if not exists public.kegiatan (     -- catatan kegiatan harian
  id      text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tanggal date not null,
  jam     text,
  teks    text not null default '',
  rk_id   text references public.rk(id) on delete set null,
  jumlah  int not null default 1,
  foto    jsonb not null default '[]'::jsonb,     -- daftar id foto di Storage
  dibuat  bigint
);
create index if not exists kegiatan_user_tgl on public.kegiatan(user_id, tanggal);
alter table public.kegiatan add column if not exists bidang text;
alter table public.kegiatan add column if not exists gabung text;   -- uraian gabungan: kegiatan berulang dengan kalimat berbeda tampil sebagai satu baris/uraian
alter table public.kegiatan add column if not exists tanggal_akhir date;   -- kegiatan beberapa hari: tanggal selesai (tanggal = mulai)
alter table public.kegiatan add column if not exists jenis_id text references public.jenis_kegiatan(id) on delete set null;

create table if not exists public.dokumen (       -- dokumen Bukti Dukung yang disimpan ke Google Drive
  id        text primary key,
  user_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  bidang    text,
  periode   text,
  nama_file text not null,
  drive_id  text,
  url       text not null,
  ukuran    bigint,
  dibuat    timestamptz not null default now()
);
create index if not exists dokumen_user on public.dokumen(user_id, dibuat desc);

create table if not exists public.laporan_dinas (  -- Laporan Perjalanan Dinas (fitur tambahan): pengawasan / pendataan lapangan
  id          text primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  jenis       text not null default 'Pengawasan Lapangan',
  nomor_st    text,
  tanggal_st  date,
  periode     text,
  tempat      text,
  tanggal_lap date,
  jabatan     text,
  ketua       text,
  isi         jsonb not null default '[]'::jsonb,   -- [{kegiatanId, tanggal, uraian, masalah, solusi, fotoIds}]
  dibuat      timestamptz not null default now(),
  diubah      timestamptz not null default now()
);
create index if not exists laporan_dinas_user on public.laporan_dinas(user_id, diubah desc);

create table if not exists public.saran (  -- Saran untuk pengembang: dikirim pegawai, dibaca & dibalas admin
  id       text primary key,
  user_id  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kategori text not null default 'Saran fitur',
  judul    text,
  isi      text not null,
  gambar   text,                                  -- tangkapan layar (opsional, gambar terkompres)
  status   text not null default 'baru',          -- baru | dibaca | diproses | selesai
  balasan  text,
  dibalas  timestamptz,
  dibuat   timestamptz not null default now()
);
create index if not exists saran_dibuat on public.saran(dibuat desc);

create table if not exists public.kegiatan_arsip (   -- salinan ringkas kegiatan yang sudah disimpan ke Drive (tanpa foto) — untuk evaluasi pimpinan
  id            text primary key,
  user_id       uuid not null references auth.users(id) on delete cascade,
  tanggal       date not null,
  tanggal_akhir date,
  jam           text,
  teks          text,
  gabung        text,
  bidang        text,
  rk_id         text,
  rk_nama       text,
  iki           text,
  foto          int not null default 0,
  diarsip       timestamptz not null default now()
);
create index if not exists kegiatan_arsip_user on public.kegiatan_arsip(user_id, tanggal);

create table if not exists public.kegiatan_ringkas (   -- ringkasan kegiatan yang sudah diarsipkan ke Google Drive
  user_id uuid not null references auth.users(id) on delete cascade,
  tanggal date not null,
  jumlah  int  not null default 0,   -- jumlah kegiatan pada tanggal itu yang sudah diarsipkan
  foto    int  not null default 0,   -- jumlah foto bukti yang ikut diarsipkan
  primary key (user_id, tanggal)
);

create table if not exists public.pengaturan (   -- pengaturan kantor (mis. kop surat)
  key   text primary key,
  value jsonb
);

-- ---------- FUNGSI BANTU ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.pegawai where id = auth.uid() and peran = 'admin' and aktif);
$$;

create or replace function public.is_pimpinan() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.pegawai where id = auth.uid() and peran = 'pimpinan' and aktif);
$$;

create or replace function public.is_pegawai() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.pegawai where id = auth.uid() and aktif);
$$;

create or replace function public.ada_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.pegawai where peran = 'admin');
$$;

-- Admin pertama: hanya bisa dipakai selama belum ada admin sama sekali
create or replace function public.daftar_admin_pertama(p_nip text, p_nama text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Belum masuk'; end if;
  perform pg_advisory_xact_lock(7471);
  if exists (select 1 from public.pegawai where peran = 'admin') then
    raise exception 'Admin sudah ada. Minta admin menambahkan akun Anda.';
  end if;
  insert into public.pegawai (id, nip, nama, peran) values (auth.uid(), trim(p_nip), trim(p_nama), 'admin');
end $$;

-- Admin mengganti password pegawai
create or replace function public.admin_set_password(p_id uuid, p_password text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then raise exception 'Hanya admin yang boleh mengganti password pegawai'; end if;
  if length(coalesce(p_password, '')) < 6 then raise exception 'Password minimal 6 karakter'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now()
   where id = p_id;
end $$;

-- Admin menghapus pegawai (akun login + semua datanya)
create or replace function public.admin_hapus_pegawai(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Hanya admin yang boleh menghapus pegawai'; end if;
  if p_id = auth.uid() then raise exception 'Admin tidak dapat menghapus akunnya sendiri'; end if;
  delete from auth.users where id = p_id;
end $$;

-- Lindungi kolom penting: pegawai biasa tidak bisa mengubah NIP, peran, atau status aktif
create or replace function public.pegawai_jaga() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_email text;
begin
  if not public.is_admin() then
    new.nip := old.nip; new.nip_baru := old.nip_baru; new.peran := old.peran; new.aktif := old.aktif;
  elsif new.id = auth.uid() and (new.peran <> 'admin' or not new.aktif) then
    raise exception 'Admin tidak dapat menurunkan peran atau menonaktifkan akunnya sendiri';
  end if;
  if new.nip is distinct from old.nip then   -- username (NIP lama) dipakai untuk login: ikut perbarui akun
    select lower(regexp_replace(new.nip, '[^A-Za-z0-9._-]', '', 'g')) || '@' || split_part(email, '@', 2) into v_email from auth.users where id = new.id;
    update auth.users set email = v_email, updated_at = now() where id = new.id;
    update auth.identities set identity_data = jsonb_set(identity_data, '{email}', to_jsonb(v_email))
     where user_id = new.id and provider = 'email';
  end if;
  return new;
end $$;
drop trigger if exists pegawai_jaga on public.pegawai;
create trigger pegawai_jaga before update on public.pegawai for each row execute function public.pegawai_jaga();

-- Rekap untuk monitoring admin: HANYA angka (jumlah kegiatan, hari terisi, foto), bukan isi pekerjaan
create or replace function public.admin_rekap(p_dari date, p_sampai date, p_hari_ini date)
returns table (id uuid, nama text, nip text, nip_baru text, jabatan text, unit text, aktif boolean,
               jumlah_kegiatan bigint, hari_terisi bigint, jumlah_foto bigint, terakhir date, isi_hari_ini boolean)
language sql stable security definer set search_path = public as $$
  with semua as (   -- kegiatan yang masih ada + ringkasan kegiatan yang sudah diarsipkan ke Drive
    select user_id, tanggal, 1::bigint as jml, jsonb_array_length(foto)::bigint as ft from public.kegiatan
    union all
    select user_id, tanggal, jumlah::bigint, foto::bigint from public.kegiatan_ringkas where jumlah > 0
  )
  select p.id, p.nama, p.nip, p.nip_baru, p.jabatan, p.unit, p.aktif,
         coalesce(sum(s.jml) filter (where s.tanggal between p_dari and p_sampai), 0)::bigint,
         count(distinct s.tanggal) filter (where s.tanggal between p_dari and p_sampai),
         coalesce(sum(s.ft) filter (where s.tanggal between p_dari and p_sampai), 0)::bigint,
         max(s.tanggal),
         coalesce(bool_or(s.tanggal = p_hari_ini), false)
    from public.pegawai p
    left join semua s on s.user_id = p.id
   where p.peran = 'pegawai' and public.is_admin()
   group by p.id
   order by p.nama;
$$;
revoke execute on function public.admin_rekap(date, date, date) from public, anon;
grant execute on function public.admin_rekap(date, date, date) to authenticated;

-- Arsipkan kegiatan (setelah tersimpan di Google Drive): catat ringkasan per tanggal lalu hapus barisnya, dalam satu transaksi
create or replace function public.arsipkan_kegiatan(p_ids text[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_pegawai() then raise exception 'Tidak diizinkan'; end if;
  insert into public.kegiatan_arsip (id, user_id, tanggal, tanggal_akhir, jam, teks, gabung, bidang, rk_id, rk_nama, iki, foto)
    select k.id, k.user_id, k.tanggal, k.tanggal_akhir, k.jam, k.teks, k.gabung, k.bidang, k.rk_id, r.nama, r.indikator, coalesce(jsonb_array_length(k.foto), 0)
      from public.kegiatan k left join public.rk r on r.id = k.rk_id
     where k.id = any(p_ids) and k.user_id = auth.uid()
  on conflict (id) do nothing;
  insert into public.kegiatan_ringkas (user_id, tanggal, jumlah, foto)
    select user_id, tanggal, count(*), coalesce(sum(jsonb_array_length(foto)), 0)
      from public.kegiatan where id = any(p_ids) and user_id = auth.uid()
     group by user_id, tanggal
  on conflict (user_id, tanggal) do update
    set jumlah = public.kegiatan_ringkas.jumlah + excluded.jumlah, foto = public.kegiatan_ringkas.foto + excluded.foto;
  delete from public.kegiatan where id = any(p_ids) and user_id = auth.uid();
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.arsipkan_kegiatan(text[]) from public, anon;
grant execute on function public.arsipkan_kegiatan(text[]) to authenticated;

revoke execute on function public.admin_set_password(uuid, text) from public, anon;
revoke execute on function public.admin_hapus_pegawai(uuid) from public, anon;
revoke execute on function public.daftar_admin_pertama(text, text) from public, anon;
grant execute on function public.admin_set_password(uuid, text) to authenticated;
grant execute on function public.admin_hapus_pegawai(uuid) to authenticated;
grant execute on function public.daftar_admin_pertama(text, text) to authenticated;
grant execute on function public.ada_admin() to anon, authenticated;

-- Ganti nama bidang pekerjaan di semua data (kegiatan, RK, arsip dokumen) — hanya admin
create or replace function public.admin_ganti_bidang(p_lama text, p_baru text) returns json
language plpgsql security definer set search_path = public as $$
declare n_keg int; n_rk int; n_dok int;
begin
  if not public.is_admin() then raise exception 'Hanya admin yang boleh mengganti nama bidang'; end if;
  if coalesce(trim(p_baru), '') = '' then raise exception 'Nama bidang baru kosong'; end if;
  update public.kegiatan set bidang = trim(p_baru) where bidang = p_lama; get diagnostics n_keg = row_count;
  update public.rk       set bidang = trim(p_baru) where bidang = p_lama; get diagnostics n_rk = row_count;
  update public.dokumen  set bidang = trim(p_baru) where bidang = p_lama; get diagnostics n_dok = row_count;
  return json_build_object('kegiatan', n_keg, 'rk', n_rk, 'dokumen', n_dok);
end $$;
revoke execute on function public.admin_ganti_bidang(text, text) from public, anon;
grant execute on function public.admin_ganti_bidang(text, text) to authenticated;

-- ---------- ATURAN AKSES (Row Level Security) ----------
alter table public.pegawai    enable row level security;
alter table public.rk         enable row level security;
alter table public.kegiatan   enable row level security;
alter table public.pengaturan enable row level security;
alter table public.jenis_kegiatan enable row level security;
alter table public.dokumen    enable row level security;
alter table public.kegiatan_ringkas enable row level security;

-- pegawai: tiap orang melihat & mengubah profilnya sendiri; admin mengelola semua
drop policy if exists pegawai_baca  on public.pegawai;
drop policy if exists pegawai_tambah on public.pegawai;
drop policy if exists pegawai_ubah  on public.pegawai;
drop policy if exists pegawai_hapus on public.pegawai;
create policy pegawai_baca   on public.pegawai for select to authenticated using (id = auth.uid() or public.is_admin());
create policy pegawai_tambah on public.pegawai for insert to authenticated with check (public.is_admin());
create policy pegawai_ubah   on public.pegawai for update to authenticated using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());
create policy pegawai_hapus  on public.pegawai for delete to authenticated using (public.is_admin() and id <> auth.uid());

-- rk: RK pribadi hanya pemiliknya; RK "bersama" dibuat admin dan dibaca semua pegawai
drop policy if exists rk_milik_sendiri on public.rk;
drop policy if exists rk_baca on public.rk;
drop policy if exists rk_tambah on public.rk;
drop policy if exists rk_ubah on public.rk;
drop policy if exists rk_hapus on public.rk;
create policy rk_baca   on public.rk for select to authenticated
  using (public.is_pegawai() and (user_id = auth.uid() or bersama));
create policy rk_tambah on public.rk for insert to authenticated
  with check (user_id = auth.uid() and public.is_pegawai() and (not bersama or public.is_admin()));
create policy rk_ubah   on public.rk for update to authenticated
  using ((user_id = auth.uid() and public.is_pegawai() and not bersama) or (bersama and public.is_admin()))
  with check (user_id = auth.uid() and public.is_pegawai() and (not bersama or public.is_admin()));
create policy rk_hapus  on public.rk for delete to authenticated
  using ((user_id = auth.uid() and public.is_pegawai() and not bersama) or (bersama and public.is_admin()));
-- kegiatan: HANYA pemiliknya (admin pun tidak bisa melihat pekerjaan pegawai lain)
drop policy if exists kegiatan_milik_sendiri on public.kegiatan;
create policy kegiatan_milik_sendiri on public.kegiatan for all to authenticated
  using (user_id = auth.uid() and public.is_pegawai()) with check (user_id = auth.uid() and public.is_pegawai());

-- jenis kegiatan: semua pegawai membaca & menambah; admin atau pembuatnya yang mengubah/menghapus
drop policy if exists jenis_baca on public.jenis_kegiatan;
drop policy if exists jenis_tambah on public.jenis_kegiatan;
drop policy if exists jenis_ubah on public.jenis_kegiatan;
drop policy if exists jenis_hapus on public.jenis_kegiatan;
create policy jenis_baca   on public.jenis_kegiatan for select to authenticated using (public.is_pegawai());
create policy jenis_tambah on public.jenis_kegiatan for insert to authenticated with check (public.is_pegawai() and (dibuat_oleh = auth.uid() or public.is_admin()));
create policy jenis_ubah   on public.jenis_kegiatan for update to authenticated using (public.is_admin() or dibuat_oleh = auth.uid()) with check (public.is_admin() or dibuat_oleh = auth.uid());
create policy jenis_hapus  on public.jenis_kegiatan for delete to authenticated using (public.is_admin() or dibuat_oleh = auth.uid());

-- dokumen (link Google Drive): hanya pemiliknya
alter table public.laporan_dinas enable row level security;
drop policy if exists laporan_dinas_milik_sendiri on public.laporan_dinas;
create policy laporan_dinas_milik_sendiri on public.laporan_dinas for all to authenticated
  using (user_id = auth.uid() and public.is_pegawai()) with check (user_id = auth.uid() and public.is_pegawai());
drop policy if exists dokumen_milik_sendiri on public.dokumen;
create policy dokumen_milik_sendiri on public.dokumen for all to authenticated
  using (user_id = auth.uid() and public.is_pegawai()) with check (user_id = auth.uid() and public.is_pegawai());

-- PIMPINAN: hanya MEMBACA data pegawai, kegiatan, RK, arsip kegiatan, dan foto bukti (tidak dapat mengubah)
drop policy if exists pegawai_baca_pimpinan on public.pegawai;
create policy pegawai_baca_pimpinan on public.pegawai for select to authenticated using (public.is_pimpinan());
drop policy if exists kegiatan_baca_pimpinan on public.kegiatan;
create policy kegiatan_baca_pimpinan on public.kegiatan for select to authenticated using (public.is_pimpinan());
drop policy if exists rk_baca_pimpinan on public.rk;
create policy rk_baca_pimpinan on public.rk for select to authenticated using (public.is_pimpinan());
alter table public.kegiatan_arsip enable row level security;
drop policy if exists arsip_baca on public.kegiatan_arsip;
create policy arsip_baca on public.kegiatan_arsip for select to authenticated using (user_id = auth.uid() or public.is_pimpinan());

-- ringkasan arsip: pegawai hanya membaca miliknya (diisi lewat fungsi arsipkan_kegiatan)
drop policy if exists ringkas_baca on public.kegiatan_ringkas;
create policy ringkas_baca on public.kegiatan_ringkas for select to authenticated using (user_id = auth.uid() or public.is_pimpinan());

-- pengaturan kantor: semua pegawai membaca, hanya admin yang mengubah
drop policy if exists pengaturan_baca on public.pengaturan;
drop policy if exists pengaturan_admin on public.pengaturan;
create policy pengaturan_baca  on public.pengaturan for select to authenticated using (true);
create policy pengaturan_admin on public.pengaturan for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- saran pengembang: pegawai mengirim & melihat miliknya; admin melihat semua, mengubah status & membalas
alter table public.saran enable row level security;
drop policy if exists saran_baca on public.saran;
drop policy if exists saran_kirim on public.saran;
drop policy if exists saran_admin_ubah on public.saran;
drop policy if exists saran_hapus on public.saran;
create policy saran_baca on public.saran for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy saran_kirim on public.saran for insert to authenticated
  with check (user_id = auth.uid() and public.is_pegawai() and status = 'baru' and balasan is null and dibalas is null);
create policy saran_admin_ubah on public.saran for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy saran_hapus on public.saran for delete to authenticated using (public.is_admin() or (user_id = auth.uid() and status = 'baru'));

-- ---------- KUIS BerAKHLAK (permainan langsung ala Kahoot: admin memandu, pegawai menjawab dari HP) ----------
create table if not exists public.kuis_bank (   -- soal tambahan buatan admin
  id uuid primary key default gen_random_uuid(),
  teks text not null,
  pilihan jsonb not null,          -- 4 pilihan jawaban (teks)
  benar int not null check (benar between 0 and 3),
  aktif boolean not null default true,
  dibuat timestamptz not null default now()
);
create table if not exists public.kuis_sesi (
  id uuid primary key default gen_random_uuid(),
  pin text not null,
  judul text not null default 'Kuis BerAKHLAK',
  soal jsonb not null,             -- [{t: soal, p: [4 pilihan], b: indeks benar, d: detik}]
  status text not null default 'lobi' check (status in ('lobi', 'soal', 'hasil', 'selesai')),
  no int not null default -1,      -- indeks soal yang sedang berjalan
  mulai timestamptz,               -- waktu server saat soal dibuka
  dibuat timestamptz not null default now(),
  dibuat_oleh uuid default auth.uid()
);
create index if not exists kuis_sesi_pin on public.kuis_sesi(pin) where status <> 'selesai';
create table if not exists public.kuis_peserta (
  sesi_id uuid not null references public.kuis_sesi(id) on delete cascade,
  user_id uuid not null references public.pegawai(id) on delete cascade,
  nama text not null,
  unit text,
  skor int not null default 0,
  beruntun int not null default 0,
  gabung timestamptz not null default now(),
  primary key (sesi_id, user_id)
);
create table if not exists public.kuis_jawaban (
  sesi_id uuid not null references public.kuis_sesi(id) on delete cascade,
  user_id uuid not null,
  no int not null,
  pilih int not null,
  benar boolean not null,
  poin int not null default 0,
  ms int not null default 0,
  waktu timestamptz not null default now(),
  primary key (sesi_id, user_id, no)
);
alter table public.kuis_bank enable row level security;
alter table public.kuis_sesi enable row level security;
alter table public.kuis_peserta enable row level security;
alter table public.kuis_jawaban enable row level security;
drop policy if exists kuis_bank_admin on public.kuis_bank;
drop policy if exists kuis_sesi_admin on public.kuis_sesi;
drop policy if exists kuis_peserta_baca on public.kuis_peserta;
drop policy if exists kuis_peserta_admin on public.kuis_peserta;
drop policy if exists kuis_jawaban_baca on public.kuis_jawaban;
-- kunci jawaban hanya dapat dibaca admin; pegawai mengakses kuis lewat fungsi di bawah (soal tanpa kunci jawaban)
create policy kuis_bank_admin on public.kuis_bank for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy kuis_sesi_admin on public.kuis_sesi for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy kuis_peserta_baca on public.kuis_peserta for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy kuis_peserta_admin on public.kuis_peserta for delete to authenticated using (public.is_admin());
create policy kuis_jawaban_baca on public.kuis_jawaban for select to authenticated using (user_id = auth.uid() or public.is_admin());

create or replace function public.kuis_buat(p_judul text, p_soal jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare v_pin text; v_id uuid; i int := 0;
begin
  if not public.is_admin() then raise exception 'Hanya admin yang dapat membuat kuis'; end if;
  if jsonb_typeof(p_soal) <> 'array' or jsonb_array_length(p_soal) = 0 then raise exception 'Soal kuis kosong'; end if;
  loop
    v_pin := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0'); i := i + 1;
    exit when not exists (select 1 from public.kuis_sesi where pin = v_pin and status <> 'selesai') or i > 20;
  end loop;
  insert into public.kuis_sesi (pin, judul, soal) values (v_pin, coalesce(nullif(trim(p_judul), ''), 'Kuis BerAKHLAK'), p_soal) returning id into v_id;
  return json_build_object('id', v_id, 'pin', v_pin);
end $$;

-- kuis yang sedang berlangsung (untuk banner di aplikasi pegawai)
create or replace function public.kuis_aktif() returns json
language sql stable security definer set search_path = public as $$
  select case when public.is_pegawai() then (
    select json_build_object('id', s.id, 'pin', s.pin, 'judul', s.judul, 'status', s.status,
                             'ikut', exists (select 1 from public.kuis_peserta p where p.sesi_id = s.id and p.user_id = auth.uid()))
      from public.kuis_sesi s where s.status <> 'selesai' and s.dibuat > now() - interval '12 hours'
     order by s.dibuat desc limit 1) end;
$$;

create or replace function public.kuis_gabung(p_pin text) returns json
language plpgsql security definer set search_path = public as $$
declare s public.kuis_sesi; pg public.pegawai;
begin
  select * into pg from public.pegawai where id = auth.uid() and aktif;
  if pg.id is null then raise exception 'Akun tidak aktif'; end if;
  select * into s from public.kuis_sesi where pin = trim(p_pin) and status <> 'selesai' order by dibuat desc limit 1;
  if s.id is null then raise exception 'PIN kuis tidak ditemukan atau kuis sudah selesai'; end if;
  insert into public.kuis_peserta (sesi_id, user_id, nama, unit) values (s.id, pg.id, pg.nama, pg.unit) on conflict do nothing;
  return json_build_object('id', s.id, 'judul', s.judul);
end $$;

create or replace function public.kuis_keadaan(p_sesi uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare s public.kuis_sesi; me public.kuis_peserta; j public.kuis_jawaban; q jsonb; v_rank int; v_n int; buka boolean;
begin
  select * into s from public.kuis_sesi where id = p_sesi;
  select * into me from public.kuis_peserta where sesi_id = p_sesi and user_id = auth.uid();
  if s.id is null or me.user_id is null then raise exception 'Anda belum bergabung di kuis ini'; end if;
  q := case when s.no >= 0 then s.soal -> s.no end;
  select * into j from public.kuis_jawaban where sesi_id = p_sesi and user_id = auth.uid() and no = s.no;
  select count(*) into v_n from public.kuis_peserta where sesi_id = p_sesi;
  select count(*) + 1 into v_rank from public.kuis_peserta where sesi_id = p_sesi and (skor > me.skor or (skor = me.skor and gabung < me.gabung));
  buka := s.status in ('hasil', 'selesai');
  return json_build_object(
    'status', s.status, 'judul', s.judul, 'no', s.no, 'total', jsonb_array_length(s.soal), 'peserta', v_n,
    'sisa_ms', case when s.status = 'soal' then greatest(0, ((q->>'d')::numeric * 1000 - extract(epoch from clock_timestamp() - s.mulai) * 1000))::int end,
    'durasi', (q->>'d')::int,
    'soal', case when s.status in ('soal', 'hasil') then jsonb_build_object('t', q->'t', 'p', q->'p') end,
    'benar', case when buka and q is not null then (q->>'b')::int end,
    'jawab', case when j.no is not null then json_build_object('pilih', j.pilih, 'benar', case when buka then j.benar end, 'poin', case when buka then j.poin end) end,
    'skor', case when s.status = 'soal' then me.skor - coalesce(j.poin, 0) else me.skor end,
    'peringkat', v_rank, 'beruntun', case when buka then me.beruntun end,
    'top', case when buka then (select json_agg(t) from (select nama, unit, skor from public.kuis_peserta where sesi_id = p_sesi order by skor desc, gabung limit 5) t) end);
end $$;

create or replace function public.kuis_jawab(p_sesi uuid, p_no int, p_pilih int) returns json
language plpgsql security definer set search_path = public as $$
declare s public.kuis_sesi; me public.kuis_peserta; q jsonb; v_ms int; v_benar boolean; v_poin int; v_brt int;
begin
  select * into s from public.kuis_sesi where id = p_sesi for update;
  select * into me from public.kuis_peserta where sesi_id = p_sesi and user_id = auth.uid() for update;
  if s.id is null or me.user_id is null then raise exception 'Anda belum bergabung di kuis ini'; end if;
  if s.status <> 'soal' or s.no <> p_no then raise exception 'Waktu menjawab soal ini sudah berakhir'; end if;
  if exists (select 1 from public.kuis_jawaban where sesi_id = p_sesi and user_id = auth.uid() and no = p_no) then return json_build_object('ok', true); end if;
  q := s.soal -> s.no;
  v_ms := (extract(epoch from clock_timestamp() - s.mulai) * 1000)::int;
  if v_ms > (q->>'d')::int * 1000 + 1500 then raise exception 'Waktu habis'; end if;
  v_benar := p_pilih = (q->>'b')::int;
  v_brt := case when v_benar then me.beruntun + 1 else 0 end;
  -- poin ala Kahoot: 1000 bila menjawab seketika, turun hingga 500 di detik terakhir; bonus beruntun +50 per soal (maks. 250)
  v_poin := case when v_benar then round(1000 * (1 - least(1, greatest(0, v_ms) / ((q->>'d')::numeric * 1000)) / 2))::int + least(v_brt - 1, 5) * 50 else 0 end;
  insert into public.kuis_jawaban (sesi_id, user_id, no, pilih, benar, poin, ms) values (p_sesi, auth.uid(), p_no, p_pilih, v_benar, v_poin, greatest(v_ms, 0));
  update public.kuis_peserta set skor = skor + v_poin, beruntun = v_brt where sesi_id = p_sesi and user_id = auth.uid();
  return json_build_object('ok', true);
end $$;

-- kendali admin: 'mulai' / 'lanjut' (soal berikutnya), 'tampil' (tampilkan jawaban & papan skor), 'akhiri'
create or replace function public.kuis_host(p_sesi uuid, p_aksi text) returns void
language plpgsql security definer set search_path = public as $$
declare s public.kuis_sesi;
begin
  if not public.is_admin() then raise exception 'Hanya admin'; end if;
  select * into s from public.kuis_sesi where id = p_sesi for update;
  if s.id is null then raise exception 'Kuis tidak ditemukan'; end if;
  if p_aksi in ('mulai', 'lanjut') and s.status in ('lobi', 'hasil') then
    if s.no + 1 >= jsonb_array_length(s.soal) then update public.kuis_sesi set status = 'selesai' where id = p_sesi;
    else update public.kuis_sesi set status = 'soal', no = s.no + 1, mulai = clock_timestamp() where id = p_sesi; end if;
  elsif p_aksi = 'tampil' and s.status = 'soal' then
    update public.kuis_sesi set status = 'hasil' where id = p_sesi;
    update public.kuis_peserta p set beruntun = 0 where p.sesi_id = p_sesi
       and not exists (select 1 from public.kuis_jawaban j where j.sesi_id = p_sesi and j.user_id = p.user_id and j.no = s.no and j.benar);
  elsif p_aksi = 'akhiri' then
    update public.kuis_sesi set status = 'selesai' where id = p_sesi;
  end if;
end $$;

-- layar admin: keadaan kuis, peserta, sebaran jawaban, papan skor
create or replace function public.kuis_layar(p_sesi uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare s public.kuis_sesi; q jsonb;
begin
  if not public.is_admin() then raise exception 'Hanya admin'; end if;
  select * into s from public.kuis_sesi where id = p_sesi;
  if s.id is null then raise exception 'Kuis tidak ditemukan'; end if;
  q := case when s.no >= 0 then s.soal -> s.no end;
  return json_build_object('id', s.id, 'pin', s.pin, 'judul', s.judul, 'status', s.status, 'no', s.no, 'total', jsonb_array_length(s.soal), 'soal', q,
    'sisa_ms', case when s.status = 'soal' then greatest(0, ((q->>'d')::numeric * 1000 - extract(epoch from clock_timestamp() - s.mulai) * 1000))::int end,
    'dijawab', (select count(*) from public.kuis_jawaban where sesi_id = p_sesi and no = s.no),
    'sebaran', (select json_agg(coalesce((select count(*) from public.kuis_jawaban where sesi_id = p_sesi and no = s.no and pilih = g), 0) order by g) from generate_series(0, 3) g),
    'peserta', coalesce((select json_agg(t) from (
        select p.user_id, p.nama, p.unit, p.beruntun,
               p.skor - case when s.status = 'soal' then coalesce(j.poin, 0) else 0 end as skor,
               j.no is not null as jawab, coalesce(j.poin, 0) as poin, coalesce(j.benar, false) as benar
          from public.kuis_peserta p left join public.kuis_jawaban j on j.sesi_id = p.sesi_id and j.user_id = p.user_id and j.no = s.no
         where p.sesi_id = p_sesi order by 5 desc, p.gabung) t), '[]'));
end $$;

revoke execute on function public.kuis_buat(text, jsonb) from public, anon;
revoke execute on function public.kuis_aktif() from public, anon;
revoke execute on function public.kuis_gabung(text) from public, anon;
revoke execute on function public.kuis_keadaan(uuid) from public, anon;
revoke execute on function public.kuis_jawab(uuid, int, int) from public, anon;
revoke execute on function public.kuis_host(uuid, text) from public, anon;
revoke execute on function public.kuis_layar(uuid) from public, anon;
grant execute on function public.kuis_buat(text, jsonb) to authenticated;
grant execute on function public.kuis_aktif() to authenticated;
grant execute on function public.kuis_gabung(text) to authenticated;
grant execute on function public.kuis_keadaan(uuid) to authenticated;
grant execute on function public.kuis_jawab(uuid, int, int) to authenticated;
grant execute on function public.kuis_host(uuid, text) to authenticated;
grant execute on function public.kuis_layar(uuid) to authenticated;

-- ---------- PENYIMPANAN FOTO BUKTI ----------
insert into storage.buckets (id, name, public) values ('bukti', 'bukti', false) on conflict (id) do nothing;
drop policy if exists bukti_milik_sendiri on storage.objects;
create policy bukti_milik_sendiri on storage.objects for all to authenticated
  using (bucket_id = 'bukti' and (storage.foldername(name))[1] = auth.uid()::text and public.is_pegawai())
  with check (bucket_id = 'bukti' and (storage.foldername(name))[1] = auth.uid()::text and public.is_pegawai());

drop policy if exists bukti_baca_pimpinan on storage.objects;
create policy bukti_baca_pimpinan on storage.objects for select to authenticated using (bucket_id = 'bukti' and public.is_pimpinan());

-- Muat ulang daftar tabel di server API agar tabel/kolom baru langsung dikenali
notify pgrst, 'reload schema';

-- Selesai. Lanjutkan langkah berikutnya di PANDUAN.txt.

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


-- ---- Tambahan: berkas kegiatan (PDF, Word, Excel) ----
alter table public.kegiatan add column if not exists berkas jsonb not null default '[]'::jsonb;
