-- =====================================================================
--  DeutschTok — tambahan: musik unggahan guru (untuk editor video)
--  Jalankan sekali di Supabase > SQL Editor.
-- =====================================================================
create table if not exists public.musik (
  id     bigint generated always as identity primary key,
  judul  text not null check (char_length(judul) between 1 and 60),
  path   text not null unique,
  oleh   uuid not null default auth.uid() references public.profil (id) on delete cascade,
  dibuat timestamptz not null default now()
);

alter table public.musik enable row level security;
grant select, insert, delete on public.musik to authenticated;
revoke all on public.musik from anon;

create policy "anggota lihat musik" on public.musik for select to authenticated
  using ((select privat.is_anggota()));
create policy "guru tambah musik" on public.musik for insert to authenticated
  with check ((select privat.is_guru()) and oleh = (select auth.uid()));
create policy "guru hapus musik" on public.musik for delete to authenticated
  using ((select privat.is_guru()));

-- Penyimpanan file audio (privat, maks. 20 MB per file)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('musik', 'musik', false, 20971520,
        array['audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/webm'])
on conflict (id) do nothing;

create policy "anggota dengar musik" on storage.objects for select to authenticated
  using (bucket_id = 'musik' and (select privat.is_anggota()));
create policy "guru unggah musik" on storage.objects for insert to authenticated
  with check (bucket_id = 'musik' and (select privat.is_guru()));
create policy "guru hapus file musik" on storage.objects for delete to authenticated
  using (bucket_id = 'musik' and (select privat.is_guru()));
