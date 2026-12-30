-- ============================================================
-- SAKTI — tambahan untuk fitur berkas kegiatan (PDF, Word, Excel)
-- Jalankan SEKALI di Supabase: SQL Editor → New query → Run.
-- Hanya MENAMBAH satu kolom baru. Data kegiatan yang sudah ada TIDAK berubah.
-- ============================================================
alter table public.kegiatan add column if not exists berkas jsonb not null default '[]'::jsonb;
