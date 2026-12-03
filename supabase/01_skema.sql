-- =====================================================================
--  DeutschTok — database lengkap
--  Cara pakai: buka Supabase > SQL Editor > New query, tempel SELURUH
--  isi file ini, lalu klik Run. Cukup dijalankan SATU kali.
--  Semua penjagaan (undangan, akun sekolah, filter bahasa Jerman, kata
--  kasar, skor) dijalankan di database, jadi tidak bisa diakali dari HP.
-- =====================================================================

-- Skema "privat" untuk fungsi internal. Skema ini TIDAK dibuka ke API,
-- jadi siswa tidak bisa memanggil fungsi pemberi poin secara langsung.
create schema if not exists privat;
grant usage on schema privat to authenticated;

-- ---------------------------------------------------------------------
-- 1. TABEL
-- ---------------------------------------------------------------------

-- Daftar email yang boleh masuk (diisi guru)
create table public.undangan (
  email  text primary key
         check (email = lower(email) and email like '%@santa-laurensia.sch.id'),
  nama   text not null default '',
  kelas  text not null default '',
  peran  text not null default 'siswa' check (peran in ('siswa', 'guru')),
  dibuat timestamptz not null default now()
);

-- Profil pengguna yang sudah berhasil masuk
create table public.profil (
  id     uuid primary key references auth.users (id) on delete cascade,
  email  text not null unique,
  nama   text not null,
  kelas  text not null default '',
  peran  text not null default 'siswa' check (peran in ('siswa', 'guru')),
  aktif  boolean not null default true,
  dibuat timestamptz not null default now()
);

-- Video yang diunggah siswa
create table public.video (
  id              bigint generated always as identity primary key,
  user_id         uuid not null default auth.uid() references public.profil (id) on delete cascade,
  caption         text not null check (char_length(caption) between 1 and 300),
  path_video      text not null,
  path_poster     text,
  durasi_detik    int,
  status          text not null default 'menunggu'
                  check (status in ('menunggu', 'disetujui', 'ditolak')),
  alasan_tolak    text,
  jumlah_suka     int not null default 0,
  jumlah_komentar int not null default 0,
  jumlah_tonton   int not null default 0,
  dibuat          timestamptz not null default now(),
  diperiksa_pada  timestamptz,
  diperiksa_oleh  uuid references public.profil (id) on delete set null
);
create index video_status_dibuat_idx on public.video (status, dibuat desc);
create index video_user_idx on public.video (user_id);

-- Like
create table public.suka (
  video_id bigint not null references public.video (id) on delete cascade,
  user_id  uuid not null default auth.uid() references public.profil (id) on delete cascade,
  dibuat   timestamptz not null default now(),
  primary key (video_id, user_id)
);
create index suka_user_idx on public.suka (user_id);

-- Komentar
create table public.komentar (
  id       bigint generated always as identity primary key,
  video_id bigint not null references public.video (id) on delete cascade,
  user_id  uuid not null default auth.uid() references public.profil (id) on delete cascade,
  isi      text not null check (char_length(isi) between 1 and 300),
  dibuat   timestamptz not null default now()
);
create index komentar_video_idx on public.komentar (video_id, dibuat);
create index komentar_user_idx on public.komentar (user_id);

-- Video yang sudah ditonton (dihitung satu kali per siswa per video)
create table public.tontonan (
  video_id bigint not null references public.video (id) on delete cascade,
  user_id  uuid not null default auth.uid() references public.profil (id) on delete cascade,
  dibuat   timestamptz not null default now(),
  primary key (video_id, user_id)
);
create index tontonan_user_idx on public.tontonan (user_id);

-- Catatan poin keaktifan
create table public.poin (
  id      bigint generated always as identity primary key,
  user_id uuid not null references public.profil (id) on delete cascade,
  jenis   text not null check (jenis in ('video', 'komentar', 'suka', 'tonton', 'dapat_suka')),
  nilai   int not null,
  ref     text not null,
  dibuat  timestamptz not null default now()
);
create index poin_user_jenis_idx on public.poin (user_id, jenis, dibuat);
create index poin_ref_idx on public.poin (jenis, ref);

-- Kamus kata bahasa Jerman yang diizinkan (diisi lewat panel guru)
create table public.kamus_jerman (
  kata text primary key
);

-- Kata/frasa terlarang. Semua disimpan dalam bentuk "normal"
-- (huruf kecil, ä->ae, ö->oe, ü->ue, ß->ss).
--   jenis: kasar | bully | asing (kata bukan Jerman yang kebetulan ada di kamus)
--   cara : persis (kata utuh) | awal (awal kata) | mengandung (di mana saja) | frasa
create table public.kata_terlarang (
  kata  text primary key,
  jenis text not null check (jenis in ('kasar', 'bully', 'asing')),
  cara  text not null default 'persis' check (cara in ('persis', 'awal', 'mengandung', 'frasa'))
);

-- Kata yang ditolak filter (untuk ditinjau guru: mungkin kata Jerman yang belum ada di kamus)
create table public.kata_ditolak (
  kata     text primary key,
  jumlah   int not null default 1,
  terakhir timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. FUNGSI BANTU
-- ---------------------------------------------------------------------

-- Bentuk normal teks: huruf kecil + umlaut ditulis ae/oe/ue/ss
create or replace function privat.norm(t text)
returns text language sql immutable set search_path = '' as $$
  select replace(replace(replace(replace(lower(coalesce(t, '')),
         'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss')
$$;

create or replace function privat.is_anggota()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profil where id = auth.uid() and aktif)
$$;

create or replace function privat.is_guru()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profil where id = auth.uid() and aktif and peran = 'guru')
$$;

-- Kata majemuk Jerman (mis. fussball+spiel, haus+aufgabe)
create or replace function privat.kata_majemuk(w text)
returns boolean language plpgsql stable set search_path = '' as $$
declare
  i int; kanan text;
begin
  if char_length(w) < 7 then return false; end if;
  for i in 3 .. char_length(w) - 3 loop
    if exists (select 1 from public.kamus_jerman where kata = left(w, i))
       and not exists (select 1 from public.kata_terlarang where kata = left(w, i)) then
      kanan := substr(w, i + 1);
      if exists (select 1 from public.kamus_jerman where kata = kanan) then return true; end if;
      -- huruf penghubung "s" (Fugen-s), mis. geburt+s+tag
      if left(kanan, 1) = 's' and char_length(kanan) > 3
         and exists (select 1 from public.kamus_jerman where kata = substr(kanan, 2)) then
        return true;
      end if;
    end if;
  end loop;
  return false;
end $$;

-- INTI FILTER: memeriksa apakah teks sopan dan berbahasa Jerman.
-- Mengembalikan {ok, jenis, kata, pesan}
create or replace function privat.periksa_teks(teks text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  n text;
  r record;
  tok text;
  jumlah_kata int := 0;
  asing text[] := '{}';
begin
  n := regexp_replace(privat.norm(teks), '[^[:alpha:]]+', ' ', 'g');
  n := ' ' || btrim(regexp_replace(n, ' +', ' ', 'g')) || ' ';

  if btrim(n) = '' then
    return jsonb_build_object('ok', false, 'jenis', 'kosong',
      'pesan', 'Tulis minimal satu kata dalam bahasa Jerman.');
  end if;

  -- a) kata kasar dan kalimat bullying
  for r in select kata, jenis, cara from public.kata_terlarang where jenis in ('kasar', 'bully') loop
    if (r.cara in ('persis', 'frasa') and position(' ' || r.kata || ' ' in n) > 0)
       or (r.cara = 'awal' and position(' ' || r.kata in n) > 0)
       or (r.cara = 'mengandung' and position(r.kata in n) > 0) then
      return jsonb_build_object('ok', false, 'jenis', r.jenis, 'kata', r.kata,
        'pesan', case r.jenis
          when 'kasar' then 'Ada kata kasar/tidak pantas. Gunakan bahasa yang sopan.'
          else 'Kalimat ini bisa menyakiti orang lain (bullying). Tulis dengan ramah, ya.' end);
    end if;
  end loop;

  -- b) setiap kata (2 huruf atau lebih) harus kata Jerman
  foreach tok in array regexp_split_to_array(btrim(n), ' ') loop
    continue when char_length(tok) < 2;
    jumlah_kata := jumlah_kata + 1;
    if exists (select 1 from public.kata_terlarang where kata = tok and jenis = 'asing') then
      asing := array_append(asing, tok);
      continue;
    end if;
    continue when exists (select 1 from public.kamus_jerman where kata = tok);
    continue when privat.kata_majemuk(tok);
    -- nama teman sekelas boleh disebut
    continue when exists (
      select 1 from public.profil p
      where position(' ' || tok || ' ' in
            ' ' || regexp_replace(privat.norm(p.nama), '[^[:alpha:]]+', ' ', 'g') || ' ') > 0);
    asing := array_append(asing, tok);
  end loop;

  if jumlah_kata = 0 then
    return jsonb_build_object('ok', false, 'jenis', 'kosong',
      'pesan', 'Tulis minimal satu kata dalam bahasa Jerman.');
  end if;

  if array_length(asing, 1) > 0 then
    return jsonb_build_object('ok', false, 'jenis', 'bukan_jerman',
      'kata', array_to_string(array(select distinct unnest(asing)), ', '),
      'pesan', 'Hanya bahasa Jerman! Kata ini tidak dikenali: '
               || array_to_string(array(select distinct unnest(asing)), ', '));
  end if;

  return jsonb_build_object('ok', true, 'pesan', 'Sehr gut! Teks berbahasa Jerman.');
end $$;

-- Lempar error jika teks tidak lolos (dipakai trigger)
create or replace function privat.wajib_jerman(teks text)
returns void language plpgsql stable security definer set search_path = '' as $$
declare h jsonb := privat.periksa_teks(teks);
begin
  if not (h ->> 'ok')::boolean then
    raise exception '%', h ->> 'pesan' using errcode = 'P0001', hint = 'FILTER';
  end if;
end $$;

-- Hari ini menurut waktu Jakarta
create or replace function privat.hari_ini()
returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Jakarta')::date
$$;

-- Memberi poin dengan batas harian (null = tanpa batas)
create or replace function privat.beri_poin(p_user uuid, p_jenis text, p_nilai int, p_ref text, p_batas int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_batas is not null and (
       select count(*) from public.poin
       where user_id = p_user and jenis = p_jenis
         and (dibuat at time zone 'Asia/Jakarta')::date = privat.hari_ini()) >= p_batas then
    return;
  end if;
  insert into public.poin (user_id, jenis, nilai, ref) values (p_user, p_jenis, p_nilai, p_ref);
end $$;

-- ---------------------------------------------------------------------
-- 3. PENDAFTARAN: hanya akun @santa-laurensia.sch.id yang diundang
-- ---------------------------------------------------------------------
create or replace function privat.saat_user_baru()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  u public.undangan;
  em text := lower(new.email);
begin
  if em is null or em not like '%@santa-laurensia.sch.id' then
    raise exception 'BUKAN_AKUN_SEKOLAH';
  end if;
  select * into u from public.undangan where email = em;
  if not found then
    raise exception 'BELUM_DIUNDANG';
  end if;
  insert into public.profil (id, email, nama, kelas, peran)
  values (new.id, em,
          coalesce(nullif(u.nama, ''), new.raw_user_meta_data ->> 'full_name', split_part(em, '@', 1)),
          u.kelas, u.peran)
  on conflict (id) do nothing;
  return new;
end $$;

create trigger saat_user_baru
  after insert on auth.users
  for each row execute function privat.saat_user_baru();

-- Undangan dicabut -> akun dinonaktifkan; diundang lagi -> aktif lagi
create or replace function privat.sinkron_undangan()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    update public.profil set aktif = false where email = old.email;
    return old;
  end if;
  update public.profil
     set aktif = true,
         peran = new.peran,
         nama  = coalesce(nullif(new.nama, ''), nama),
         kelas = coalesce(nullif(new.kelas, ''), kelas)
   where email = new.email;
  return new;
end $$;

create trigger sinkron_undangan
  after insert or update or delete on public.undangan
  for each row execute function privat.sinkron_undangan();

-- ---------------------------------------------------------------------
-- 4. TRIGGER VIDEO
-- ---------------------------------------------------------------------
create or replace function privat.video_sebelum_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not privat.is_anggota() then raise exception 'Akun tidak aktif.'; end if;
  new.user_id := auth.uid();
  if new.path_video not like auth.uid()::text || '/%'
     or (new.path_poster is not null and new.path_poster not like auth.uid()::text || '/%') then
    raise exception 'Lokasi file tidak valid.';
  end if;
  new.caption := btrim(new.caption);
  perform privat.wajib_jerman(new.caption);

  if not privat.is_guru() and (
       select count(*) from public.video
       where user_id = auth.uid()
         and (dibuat at time zone 'Asia/Jakarta')::date = privat.hari_ini()) >= 5 then
    raise exception 'Batas unggah hari ini sudah tercapai (5 video). Coba lagi besok!';
  end if;

  new.jumlah_suka := 0; new.jumlah_komentar := 0; new.jumlah_tonton := 0;
  new.alasan_tolak := null; new.dibuat := now();
  if privat.is_guru() then
    new.status := 'disetujui'; new.diperiksa_pada := now(); new.diperiksa_oleh := auth.uid();
  else
    new.status := 'menunggu'; new.diperiksa_pada := null; new.diperiksa_oleh := null;
  end if;
  return new;
end $$;

create trigger video_sebelum_insert
  before insert on public.video
  for each row execute function privat.video_sebelum_insert();

create or replace function privat.video_sebelum_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- dipanggil oleh guru (RLS) atau oleh trigger penghitung
  if new.status is distinct from old.status then
    new.diperiksa_pada := now();
    new.diperiksa_oleh := auth.uid();
    if new.status <> 'ditolak' then new.alasan_tolak := null; end if;
  end if;
  if new.caption is distinct from old.caption then
    perform privat.wajib_jerman(new.caption);
  end if;
  return new;
end $$;

create trigger video_sebelum_update
  before update on public.video
  for each row execute function privat.video_sebelum_update();

create or replace function privat.video_setelah_ubah()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.poin where jenis = 'video' and ref = old.id::text;
    return old;
  end if;
  if new.status = 'disetujui' and (tg_op = 'INSERT' or old.status <> 'disetujui') then
    perform privat.beri_poin(new.user_id, 'video', 10, new.id::text, null);
  elsif tg_op = 'UPDATE' and old.status = 'disetujui' and new.status <> 'disetujui' then
    delete from public.poin where jenis = 'video' and ref = new.id::text;
  end if;
  return new;
end $$;

create trigger video_setelah_ubah
  after insert or update of status or delete on public.video
  for each row execute function privat.video_setelah_ubah();

-- ---------------------------------------------------------------------
-- 5. TRIGGER KOMENTAR
-- ---------------------------------------------------------------------
create or replace function privat.komentar_sebelum_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not privat.is_anggota() then raise exception 'Akun tidak aktif.'; end if;
  new.user_id := auth.uid();
  new.dibuat := now();
  if not exists (select 1 from public.video where id = new.video_id and status = 'disetujui') then
    raise exception 'Video tidak ditemukan.';
  end if;
  if exists (select 1 from public.komentar
             where user_id = auth.uid() and dibuat > now() - interval '10 seconds') then
    raise exception 'Pelan-pelan ya, tunggu beberapa detik sebelum komentar lagi.';
  end if;
  new.isi := btrim(new.isi);
  perform privat.wajib_jerman(new.isi);
  return new;
end $$;

create trigger komentar_sebelum_insert
  before insert on public.komentar
  for each row execute function privat.komentar_sebelum_insert();

create or replace function privat.komentar_setelah_ubah()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.video set jumlah_komentar = jumlah_komentar + 1 where id = new.video_id;
    perform privat.beri_poin(new.user_id, 'komentar', 3, new.id::text, 10);
    return new;
  end if;
  update public.video set jumlah_komentar = greatest(jumlah_komentar - 1, 0) where id = old.video_id;
  delete from public.poin where jenis = 'komentar' and ref = old.id::text;
  return old;
end $$;

create trigger komentar_setelah_ubah
  after insert or delete on public.komentar
  for each row execute function privat.komentar_setelah_ubah();

-- ---------------------------------------------------------------------
-- 6. TRIGGER LIKE & TONTONAN
-- ---------------------------------------------------------------------
create or replace function privat.suka_sebelum_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not privat.is_anggota() then raise exception 'Akun tidak aktif.'; end if;
  new.user_id := auth.uid();
  new.dibuat := now();
  if not exists (select 1 from public.video where id = new.video_id and status = 'disetujui') then
    raise exception 'Video tidak ditemukan.';
  end if;
  return new;
end $$;

create trigger suka_sebelum_insert
  before insert on public.suka
  for each row execute function privat.suka_sebelum_insert();

create or replace function privat.suka_setelah_ubah()
returns trigger language plpgsql security definer set search_path = '' as $$
declare pemilik uuid; r public.suka;
begin
  if tg_op = 'INSERT' then r := new; else r := old; end if;
  select user_id into pemilik from public.video where id = r.video_id;
  if tg_op = 'INSERT' then
    update public.video set jumlah_suka = jumlah_suka + 1 where id = r.video_id;
    if pemilik is distinct from r.user_id then
      perform privat.beri_poin(r.user_id, 'suka', 1, r.video_id || ':' || r.user_id, 30);
      perform privat.beri_poin(pemilik, 'dapat_suka', 1, r.video_id || ':' || r.user_id, null);
    end if;
    return new;
  end if;
  update public.video set jumlah_suka = greatest(jumlah_suka - 1, 0) where id = r.video_id;
  delete from public.poin where jenis in ('suka', 'dapat_suka') and ref = r.video_id || ':' || r.user_id;
  return old;
end $$;

create trigger suka_setelah_ubah
  after insert or delete on public.suka
  for each row execute function privat.suka_setelah_ubah();

create or replace function privat.tontonan_sebelum_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not privat.is_anggota() then raise exception 'Akun tidak aktif.'; end if;
  new.user_id := auth.uid();
  new.dibuat := now();
  if not exists (select 1 from public.video where id = new.video_id and status = 'disetujui') then
    raise exception 'Video tidak ditemukan.';
  end if;
  return new;
end $$;

create trigger tontonan_sebelum_insert
  before insert on public.tontonan
  for each row execute function privat.tontonan_sebelum_insert();

create or replace function privat.tontonan_setelah_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare pemilik uuid;
begin
  select user_id into pemilik from public.video where id = new.video_id;
  update public.video set jumlah_tonton = jumlah_tonton + 1 where id = new.video_id;
  if pemilik is distinct from new.user_id then
    perform privat.beri_poin(new.user_id, 'tonton', 1, new.video_id || ':' || new.user_id, 30);
  end if;
  return new;
end $$;

create trigger tontonan_setelah_insert
  after insert on public.tontonan
  for each row execute function privat.tontonan_setelah_insert();

-- ---------------------------------------------------------------------
-- 7. FUNGSI YANG BOLEH DIPANGGIL APLIKASI (RPC)
-- ---------------------------------------------------------------------

-- Cek teks sebelum dikirim. catat=true -> kata yang ditolak dicatat untuk guru
create or replace function public.cek_teks(teks text, catat boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare h jsonb;
begin
  if not privat.is_anggota() then raise exception 'Akun tidak aktif.'; end if;
  h := privat.periksa_teks(teks);
  if catat and h ->> 'jenis' = 'bukan_jerman' then
    insert into public.kata_ditolak (kata)
    select unnest(string_to_array(h ->> 'kata', ', '))
    on conflict (kata) do update
      set jumlah = public.kata_ditolak.jumlah + 1, terakhir = now();
  end if;
  return h;
end $$;

-- Peringkat video terbanyak (hanya video yang disetujui)
create or replace function public.peringkat_video(periode text default 'semua')
returns table (user_id uuid, nama text, kelas text, jumlah bigint)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nama, p.kelas, count(v.id)
  from public.profil p
  join public.video v on v.user_id = p.id and v.status = 'disetujui'
  where privat.is_anggota() and p.peran = 'siswa' and p.aktif
    and (periode = 'semua' or v.dibuat >= now() - interval '7 days')
  group by p.id
  order by count(v.id) desc, max(v.dibuat) asc
  limit 50
$$;

-- Peringkat skor keaktifan
create or replace function public.peringkat_skor(periode text default 'semua')
returns table (user_id uuid, nama text, kelas text, skor bigint,
               n_video bigint, n_komentar bigint, n_suka bigint, n_tonton bigint)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nama, p.kelas,
         sum(x.nilai),
         count(*) filter (where x.jenis = 'video'),
         count(*) filter (where x.jenis = 'komentar'),
         count(*) filter (where x.jenis = 'suka'),
         count(*) filter (where x.jenis = 'tonton')
  from public.profil p
  join public.poin x on x.user_id = p.id
  where privat.is_anggota() and p.peran = 'siswa' and p.aktif
    and (periode = 'semua' or x.dibuat >= now() - interval '7 days')
  group by p.id
  order by sum(x.nilai) desc
  limit 50
$$;

-- Guru menambah kata ke kamus (dipakai tombol "Pasang kamus" & "Izinkan kata")
-- izinkan=true: guru sengaja mengizinkan kata (mencabut status "asing" jika ada)
create or replace function public.tambah_kamus(daftar text[], izinkan boolean default false)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare n int;
begin
  if not privat.is_guru() then raise exception 'Hanya guru.'; end if;
  insert into public.kamus_jerman (kata)
  select distinct privat.norm(btrim(x)) from unnest(daftar) x
  where btrim(x) ~ '^[[:alpha:]]{2,40}$'
  on conflict (kata) do nothing;
  get diagnostics n = row_count;
  if izinkan then
    delete from public.kata_ditolak where kata in (select privat.norm(btrim(x)) from unnest(daftar) x);
    delete from public.kata_terlarang
     where jenis = 'asing' and kata in (select privat.norm(btrim(x)) from unnest(daftar) x);
  end if;
  return n;
end $$;

-- Guru memblokir kata/frasa
create or replace function public.blokir_kata(p_kata text, p_jenis text, p_cara text default 'persis')
returns void language plpgsql volatile security definer set search_path = '' as $$
declare k text := btrim(regexp_replace(privat.norm(p_kata), '[^[:alpha:] ]+', '', 'g'));
begin
  if not privat.is_guru() then raise exception 'Hanya guru.'; end if;
  if k = '' then raise exception 'Kata kosong.'; end if;
  insert into public.kata_terlarang as t (kata, jenis, cara)
  values (k, p_jenis, case when position(' ' in k) > 0 then 'frasa' else p_cara end)
  on conflict on constraint kata_terlarang_pkey
  do update set jenis = excluded.jenis, cara = excluded.cara;
  delete from public.kata_ditolak d where d.kata = k;
  delete from public.kamus_jerman j where j.kata = k and p_jenis <> 'asing';
end $$;

-- Jumlah kata di kamus (untuk panel guru)
create or replace function public.info_kamus()
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when privat.is_anggota() then jsonb_build_object(
    'kamus', (select count(*) from public.kamus_jerman),
    'terlarang', (select count(*) from public.kata_terlarang)) end
$$;

-- ---------------------------------------------------------------------
-- 8. HAK AKSES (GRANT) + ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema privat from public, anon;
grant execute on function privat.is_anggota(), privat.is_guru() to authenticated;
revoke execute on function public.cek_teks(text, boolean), public.peringkat_video(text),
  public.peringkat_skor(text), public.tambah_kamus(text[], boolean), public.blokir_kata(text, text, text),
  public.info_kamus() from public, anon;
grant execute on function public.cek_teks(text, boolean), public.peringkat_video(text),
  public.peringkat_skor(text), public.tambah_kamus(text[], boolean), public.blokir_kata(text, text, text),
  public.info_kamus() to authenticated;

grant select, insert, update, delete on public.undangan to authenticated;
grant select, update on public.profil to authenticated;
grant select, insert, update, delete on public.video to authenticated;
grant select, insert, delete on public.suka to authenticated;
grant select, insert, delete on public.komentar to authenticated;
grant select, insert on public.tontonan to authenticated;
grant select on public.poin to authenticated;
grant select, delete on public.kamus_jerman to authenticated;
grant select, delete on public.kata_terlarang to authenticated;
grant select, delete on public.kata_ditolak to authenticated;

alter table public.undangan       enable row level security;
alter table public.profil         enable row level security;
alter table public.video          enable row level security;
alter table public.suka           enable row level security;
alter table public.komentar       enable row level security;
alter table public.tontonan       enable row level security;
alter table public.poin           enable row level security;
alter table public.kamus_jerman   enable row level security;
alter table public.kata_terlarang enable row level security;
alter table public.kata_ditolak   enable row level security;

-- undangan: hanya guru
create policy "guru kelola undangan" on public.undangan for all to authenticated
  using ((select privat.is_guru())) with check ((select privat.is_guru()));

-- profil: anggota boleh melihat; guru boleh mengubah (nama, kelas, aktif)
create policy "anggota lihat profil" on public.profil for select to authenticated
  using ((select privat.is_anggota()) or id = (select auth.uid()));
create policy "guru ubah profil" on public.profil for update to authenticated
  using ((select privat.is_guru())) with check ((select privat.is_guru()));

-- video
create policy "lihat video" on public.video for select to authenticated
  using ((select privat.is_anggota()) and (status = 'disetujui'
         or user_id = (select auth.uid()) or (select privat.is_guru())));
create policy "unggah video" on public.video for insert to authenticated
  with check ((select privat.is_anggota()) and user_id = (select auth.uid()));
create policy "guru moderasi video" on public.video for update to authenticated
  using ((select privat.is_guru())) with check ((select privat.is_guru()));
create policy "hapus video sendiri atau guru" on public.video for delete to authenticated
  using (user_id = (select auth.uid()) or (select privat.is_guru()));

-- like
create policy "lihat like" on public.suka for select to authenticated
  using ((select privat.is_anggota()));
create policy "beri like" on public.suka for insert to authenticated
  with check ((select privat.is_anggota()) and user_id = (select auth.uid()));
create policy "hapus like sendiri" on public.suka for delete to authenticated
  using (user_id = (select auth.uid()));

-- komentar
create policy "lihat komentar" on public.komentar for select to authenticated
  using ((select privat.is_anggota()));
create policy "tulis komentar" on public.komentar for insert to authenticated
  with check ((select privat.is_anggota()) and user_id = (select auth.uid()));
create policy "hapus komentar sendiri atau guru" on public.komentar for delete to authenticated
  using (user_id = (select auth.uid()) or (select privat.is_guru()));

-- tontonan
create policy "lihat tontonan sendiri" on public.tontonan for select to authenticated
  using (user_id = (select auth.uid()) or (select privat.is_guru()));
create policy "catat tontonan" on public.tontonan for insert to authenticated
  with check ((select privat.is_anggota()) and user_id = (select auth.uid()));

-- poin: siswa melihat poinnya sendiri, guru melihat semua
create policy "lihat poin" on public.poin for select to authenticated
  using (user_id = (select auth.uid()) or (select privat.is_guru()));

-- kamus & filter: hanya guru
create policy "guru lihat kamus" on public.kamus_jerman for select to authenticated
  using ((select privat.is_guru()));
create policy "guru hapus kamus" on public.kamus_jerman for delete to authenticated
  using ((select privat.is_guru()));
create policy "guru lihat terlarang" on public.kata_terlarang for select to authenticated
  using ((select privat.is_guru()));
create policy "guru hapus terlarang" on public.kata_terlarang for delete to authenticated
  using ((select privat.is_guru()));
create policy "guru lihat ditolak" on public.kata_ditolak for select to authenticated
  using ((select privat.is_guru()));
create policy "guru hapus ditolak" on public.kata_ditolak for delete to authenticated
  using ((select privat.is_guru()));

-- ---------------------------------------------------------------------
-- 9. PENYIMPANAN VIDEO (Storage, privat, maks 50 MB per file)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('video', 'video', false, 52428800,
        array['video/mp4', 'video/webm', 'video/quicktime', 'image/jpeg'])
on conflict (id) do nothing;

create policy "unggah ke folder sendiri" on storage.objects for insert to authenticated
  with check (bucket_id = 'video' and (select privat.is_anggota())
              and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "lihat file video" on storage.objects for select to authenticated
  using (bucket_id = 'video' and (select privat.is_anggota()) and (
         (storage.foldername(name))[1] = (select auth.uid())::text
         or (select privat.is_guru())
         or exists (select 1 from public.video v
                    where v.status = 'disetujui' and (v.path_video = name or v.path_poster = name))));

create policy "hapus file sendiri atau guru" on storage.objects for delete to authenticated
  using (bucket_id = 'video' and (
         (storage.foldername(name))[1] = (select auth.uid())::text or (select privat.is_guru())));

-- ---------------------------------------------------------------------
-- 10. DAFTAR KATA TERLARANG AWAL (guru bisa menambah dari aplikasi)
-- ---------------------------------------------------------------------
insert into public.kata_terlarang (kata, jenis, cara) values
-- kasar (Jerman)
('arsch','kasar','awal'), ('scheiss','kasar','mengandung'), ('scheis','kasar','persis'),
('fick','kasar','mengandung'), ('fotze','kasar','mengandung'), ('wichs','kasar','awal'),
('hure','kasar','awal'), ('hurenso','kasar','mengandung'), ('schlampe','kasar','mengandung'),
('missgeburt','kasar','mengandung'), ('spast','kasar','awal'), ('spasti','kasar','awal'),
('spacko','kasar','awal'), ('schwuchtel','kasar','mengandung'), ('behindert','kasar','persis'),
('mongo','kasar','persis'), ('idiot','kasar','awal'), ('vollidiot','kasar','persis'),
('depp','kasar','persis'), ('trottel','kasar','awal'), ('dummkopf','kasar','persis'),
('bloedmann','kasar','persis'), ('penner','kasar','persis'), ('mistkerl','kasar','persis'),
('miststueck','kasar','persis'), ('bastard','kasar','awal'), ('drecksau','kasar','persis'),
('drecks','kasar','awal'), ('kacke','kasar','awal'), ('kack','kasar','awal'),
('pisser','kasar','persis'), ('verpiss','kasar','awal'), ('fresse','kasar','persis'),
('porno','kasar','awal'), ('sex','kasar','persis'), ('sexy','kasar','persis'),
('penis','kasar','persis'), ('titten','kasar','persis'), ('nackt','kasar','awal'),
('nazi','kasar','awal'), ('hitler','kasar','persis'), ('heil hitler','kasar','frasa'),
('neger','kasar','awal'), ('negro','kasar','persis'), ('kanake','kasar','awal'),
('zigeuner','kasar','awal'), ('judensau','kasar','mengandung'), ('ass','kasar','persis'),
('loser','kasar','persis'), ('freak','kasar','persis'), ('killer','kasar','persis'),
('selbstbefriedigung','kasar','persis'), ('masturb','kasar','mengandung'), ('vagina','kasar','persis'),
('orgasm','kasar','mengandung'), ('bumsen','kasar','awal'), ('nutte','kasar','awal'),
-- kasar (Indonesia/Inggris) supaya pesannya jelas
('anjing','kasar','persis'), ('anjir','kasar','persis'), ('anjay','kasar','persis'),
('bangsat','kasar','persis'), ('babi','kasar','persis'), ('kontol','kasar','mengandung'),
('memek','kasar','mengandung'), ('goblok','kasar','awal'), ('goblog','kasar','awal'),
('tolol','kasar','persis'), ('bego','kasar','persis'), ('asu','kasar','persis'),
('jancok','kasar','persis'), ('ngentot','kasar','mengandung'), ('bajingan','kasar','persis'),
('taik','kasar','persis'), ('tai','kasar','persis'), ('fuck','kasar','mengandung'),
('shit','kasar','persis'), ('bitch','kasar','awal'), ('damn','kasar','persis'),
('stfu','kasar','persis'), ('wtf','kasar','persis'), ('kill','kasar','persis'),
-- bullying (frasa)
('du bist dumm','bully','frasa'), ('du bist so dumm','bully','frasa'),
('bist du dumm','bully','frasa'), ('du bist haesslich','bully','frasa'),
('du bist so haesslich','bully','frasa'), ('du bist fett','bully','frasa'),
('du bist so fett','bully','frasa'), ('du bist peinlich','bully','frasa'),
('du bist nichts','bully','frasa'), ('du bist ein nichts','bully','frasa'),
('du bist wertlos','bully','frasa'), ('du bist ein opfer','bully','frasa'),
('du opfer','bully','frasa'), ('du bist behindert','bully','frasa'),
('halt die klappe','bully','frasa'), ('halts maul','bully','frasa'),
('halt dein maul','bully','frasa'), ('halt die fresse','bully','frasa'),
('niemand mag dich','bully','frasa'), ('keiner mag dich','bully','frasa'),
('alle hassen dich','bully','frasa'), ('ich hasse dich','bully','frasa'),
('wir hassen dich','bully','frasa'), ('hau ab','bully','frasa'),
('geh sterben','bully','frasa'), ('stirb','bully','persis'),
('bring dich um','bully','frasa'), ('toete dich','bully','frasa'),
('du solltest sterben','bully','frasa'), ('du nervst','bully','frasa'),
('schaem dich','bully','frasa'), ('verschwinde','bully','persis'),
('du stinkst','bully','frasa'), ('geh weg','bully','frasa'),
('so haesslich','bully','frasa'), ('voll haesslich','bully','frasa'),
-- kata bukan Jerman yang kebetulan ada di kamus Jerman
('yang','asing','persis'), ('kau','asing','persis'), ('kita','asing','persis'),
('ada','asing','persis'), ('dia','asing','persis'), ('para','asing','persis'),
('rasa','asing','persis'), ('bantu','asing','persis'), ('kantor','asing','persis'),
('saat','asing','persis'), ('lama','asing','persis'), ('kali','asing','persis'),
('tau','asing','persis'), ('hai','asing','persis'), ('don','asing','persis'),
('talk','asing','persis'), ('sih','asing','persis'), ('dong','asing','persis'),
('deh','asing','persis'), ('kok','asing','persis'), ('the','asing','persis'),
('you','asing','persis'), ('and','asing','persis'), ('is','asing','persis')
on conflict (kata) do nothing;

-- ---------------------------------------------------------------------
-- 11. GURU PERTAMA — GANTI dengan email sekolah Anda, lalu Run
--     (baris ini boleh dijalankan ulang terpisah kapan saja)
-- ---------------------------------------------------------------------
insert into public.undangan (email, nama, kelas, peran)
values ('guru@santa-laurensia.sch.id', 'Rahli Permata Saputra', 'Guru', 'guru')
on conflict (email) do update set peran = 'guru';
