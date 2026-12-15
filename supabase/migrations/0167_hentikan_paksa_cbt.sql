-- 0167: Hentikan Paksa CBT per individu siswa (keputusan user 15 Des 2026, preview
-- preview-hentikan-paksa-cbt.html disetujui). Siswa ketahuan nyontek langsung di ruang
-- dan bandel tetap nyontek bisa dihentikan paksa oleh HANYA Superadmin, wajib kategori
-- alasan + catatan. Jawaban terakhir yang tersimpan di server tetap terkumpul dan
-- dinilai apa adanya (penilaian objektif sama persis cbt_siswa_kumpulkan; esai uraian
-- score-nya tetap null = masuk antrean koreksi guru), TIDAK dibuat 0. Ujian bisa
-- dipulihkan Superadmin (wajib alasan, teraudit, lanjut dari jawaban terakhir, sisa
-- waktu = sisa saat dihentikan). Susulan tetap bisa atas keputusan Superadmin &
-- panitia ujian: siswa dihentikan tampil kandidat berlabel di daftar susulan dan
-- penjadwalannya (sudah Superadmin-only) tercatat di audit.
-- Status penugasan tetap 'selesai' (constraint status tidak diubah); status khusus
-- "Dihentikan Paksa - Kecurangan" adalah label turunan dari baris audit aktif di
-- cbt_henti_paksa_log, terpisah dari terkumpul paksa pelanggaran ke-3.
-- Gerbang Superadmin memakai public.cbt_superadmin() (profiles.role / RBAC /
-- email utama, migrasi 0088+0141) - BUKAN user_metadata.
-- Scope CBT saja: sumber ujian_harian/LMS tidak berubah perilakunya.
-- Terapkan SETELAH 0156+0157 (dan sesudah 0166). Aman dijalankan ulang.

-- 1) Audit permanen henti/pulihkan/jadwal susulan. Baris tidak pernah dihapus;
--    kolom aktif menandai penghentian yang sedang berlaku (maksimal satu per penugasan).
create table if not exists public.cbt_henti_paksa_log (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.exam_assignments(id) on delete cascade,
  exam_id uuid not null references public.exams(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  aksi text not null check (aksi in ('henti', 'pulihkan', 'jadwal_susulan')),
  kategori text not null default 'lainnya'
    check (kategori in ('mencontek', 'kerja_sama', 'tetap_nyontek', 'lainnya')),
  catatan text not null default '',
  aktor_id uuid,
  aktor_nama text not null default '',
  status_asal text,
  aktif boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists cbt_henti_paksa_aktif_idx
  on public.cbt_henti_paksa_log (assignment_id) where aktif;
create index if not exists cbt_henti_paksa_assignment_idx
  on public.cbt_henti_paksa_log (assignment_id, created_at desc);
create index if not exists cbt_henti_paksa_waktu_idx
  on public.cbt_henti_paksa_log (created_at desc);

alter table public.cbt_henti_paksa_log enable row level security;
-- Baca hanya Superadmin; tulis hanya lewat RPC security definer di bawah
-- (tidak ada policy insert/update/delete untuk klien).
drop policy if exists cbt_henti_paksa_baca on public.cbt_henti_paksa_log;
create policy cbt_henti_paksa_baca on public.cbt_henti_paksa_log
  for select to authenticated using ((select public.cbt_superadmin()));

-- 2) Helper: label kategori, penghentian aktif, nama aktor untuk audit.
create or replace function public.cbt_henti_kategori_label(p_kategori text)
returns text language sql immutable as $$
  select case p_kategori
    when 'mencontek' then 'Mencontek (contekan / HP kedua)'
    when 'kerja_sama' then 'Kerja sama dengan siswa lain'
    when 'tetap_nyontek' then 'Tetap nyontek setelah ditegur'
    else 'Pelanggaran tata tertib ujian' end
$$;
revoke all on function public.cbt_henti_kategori_label(text) from public, anon;
grant execute on function public.cbt_henti_kategori_label(text) to authenticated, service_role;

create or replace function public.cbt_henti_paksa_aktif(p_assignment_id uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
           'kategori', h.kategori,
           'alasan', public.cbt_henti_kategori_label(h.kategori),
           'dihentikanPada', h.created_at,
           'aktorNama', h.aktor_nama)
  from public.cbt_henti_paksa_log h
  where h.assignment_id = p_assignment_id and h.aktif
  order by h.created_at desc limit 1
$$;
revoke all on function public.cbt_henti_paksa_aktif(uuid) from public, anon, authenticated;
grant execute on function public.cbt_henti_paksa_aktif(uuid) to service_role;

create or replace function public.cbt_henti_aktor_nama()
returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select nullif(btrim(p.name), '') from public.profiles p where p.id = (select auth.uid())),
    (select t.name from public.teachers t where t.user_id = (select auth.uid()) limit 1),
    nullif((select auth.jwt()) ->> 'email', ''),
    'Superadmin')
$$;
revoke all on function public.cbt_henti_aktor_nama() from public, anon, authenticated;
grant execute on function public.cbt_henti_aktor_nama() to service_role;

-- 3) Panel Superadmin: siswa sedang ujian (berlangsung) + yang sedang dihentikan
--    paksa, satu jenjang, kolom seperlunya, agregat di database. Tanpa polling:
--    panel memuat saat tab dibuka / tombol Muat Ulang / sesudah aksi.
create or replace function public.cbt_admin_daftar_berlangsung(p_grade text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.cbt_superadmin() then
    raise exception 'Hanya Superadmin yang dapat melihat daftar siswa yang sedang ujian.';
  end if;
  if p_grade not in ('SMP', 'SMK') then
    raise exception 'Jenjang tidak dikenal.';
  end if;
  return coalesce((
    with ujian_aktif as (
      select e.id, e.name, e.starts_at, e.duration_minutes,
             coalesce(sj.name, e.name) as mapel,
             public.cbt_jumlah_soal('cbt', e.id, e.question_bank_id) as total_soal
      from public.exams e
      left join public.subjects sj on sj.id = e.subject_id
      where e.grade = p_grade
        and e.status in ('terjadwal', 'berlangsung', 'selesai')
        and ((e.starts_at >= now() - interval '2 days'
              and e.starts_at <= now() + interval '1 day')
             or exists (select 1 from public.exam_assignments a2
                        where a2.exam_id = e.id and a2.status = 'berlangsung')
             or exists (select 1 from public.cbt_henti_paksa_log h2
                        where h2.exam_id = e.id and h2.aktif
                          and h2.created_at >= now() - interval '7 days'))
    )
    select jsonb_agg(jsonb_build_object(
      'assignmentId', v_baris.assignment_id,
      'examId', v_baris.exam_id,
      'nama', v_baris.nama,
      'nis', v_baris.nis,
      'kelas', v_baris.kelas,
      'mapel', v_baris.mapel,
      'namaUjian', v_baris.nama_ujian,
      'ruang', v_baris.ruang,
      'mulaiUjian', v_baris.mulai_ujian,
      'durasi', v_baris.durasi,
      'startedAt', v_baris.started_at,
      'terjawab', v_baris.terjawab,
      'totalSoal', v_baris.total_soal,
      'pelanggaran', v_baris.pelanggaran,
      'status', v_baris.status,
      'dihentikanPaksa', v_baris.dihentikan_paksa,
      'hentiKategori', v_baris.henti_kategori,
      'hentiAlasan', v_baris.henti_alasan,
      'hentiCatatan', v_baris.henti_catatan,
      'dihentikanPada', v_baris.dihentikan_pada,
      'hentiOleh', v_baris.henti_oleh
    ) order by v_baris.dihentikan_paksa desc, v_baris.ruang nulls last, v_baris.nama)
    from (
      select a.id as assignment_id, u.id as exam_id,
             s.name as nama, coalesce(s.nis, s.nisn, '') as nis,
             coalesce(c.name, '-') as kelas,
             u.mapel, u.name as nama_ujian,
             rm.room_name as ruang,
             u.starts_at as mulai_ujian, u.duration_minutes as durasi,
             a.started_at,
             coalesce(j.terjawab, 0) as terjawab,
             u.total_soal,
             coalesce(p.jumlah, 0) as pelanggaran,
             a.status,
             (hp.id is not null) as dihentikan_paksa,
             hp.kategori as henti_kategori,
             case when hp.id is not null then public.cbt_henti_kategori_label(hp.kategori) end as henti_alasan,
             hp.catatan as henti_catatan,
             hp.created_at as dihentikan_pada,
             hp.aktor_nama as henti_oleh
      from ujian_aktif u
      join public.exam_assignments a on a.exam_id = u.id
      join public.students s on s.id = a.student_id and s.active
      left join public.classes c on c.id = s.class_id
      left join lateral (
        select h.id, h.kategori, h.catatan, h.created_at, h.aktor_nama
        from public.cbt_henti_paksa_log h
        where h.assignment_id = a.id and h.aktif
        order by h.created_at desc limit 1
      ) hp on true
      left join lateral (
        select r.name as room_name
        from public.exam_room_members m
        join public.exam_rooms r on r.id = m.room_id and r.deleted_at is null
        where m.student_id = a.student_id and m.deleted_at is null
        order by m.periode desc limit 1
      ) rm on true
      left join lateral (
        select count(*) filter (
                 where w.answer is not null
                   and w.answer not in ('""'::jsonb, '[]'::jsonb, '{}'::jsonb, 'null'::jsonb)
               ) as terjawab
        from public.exam_answers w where w.assignment_id = a.id
      ) j on true
      left join lateral (
        select count(*) as jumlah
        from public.exam_violations v
        where v.assignment_id = a.id and not v.dipulihkan
      ) p on true
      where a.status = 'berlangsung'
         or (hp.id is not null and hp.created_at >= now() - interval '7 days')
      order by (hp.id is not null) desc, a.started_at desc nulls last
      limit 600
    ) v_baris
  ), '[]'::jsonb);
end $$;
revoke all on function public.cbt_admin_daftar_berlangsung(text) from public, anon;
grant execute on function public.cbt_admin_daftar_berlangsung(text) to authenticated;

-- 4) Hentikan paksa (Superadmin, wajib kategori + catatan). Jawaban terakhir
--    dinilai persis jalur kumpulkan CBT; esai uraian menunggu koreksi guru.
create or replace function public.cbt_admin_henti_paksa(
  p_assignment_id uuid, p_kategori text, p_catatan text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_a record; v_total integer; v_bobot numeric;
  v_terjawab integer; v_menunggu integer; v_nilai numeric;
begin
  if not public.cbt_superadmin() then
    raise exception 'Hanya Superadmin yang dapat menghentikan ujian siswa.';
  end if;
  if p_kategori not in ('mencontek', 'kerja_sama', 'tetap_nyontek', 'lainnya') then
    raise exception 'Pilih kategori alasan penghentian terlebih dahulu.';
  end if;
  if length(btrim(coalesce(p_catatan, ''))) < 3 then
    raise exception 'Catatan alasan penghentian wajib diisi.';
  end if;

  select a.id as v_aid, a.exam_id as v_exam, a.student_id as v_siswa,
         a.status as v_status, e.question_bank_id as v_bank
    into v_a
  from public.exam_assignments a
  join public.exams e on e.id = a.exam_id
  where a.id = p_assignment_id
  for update of a;
  if v_a.v_aid is null then
    raise exception 'Data peserta ujian tidak ditemukan.';
  end if;
  if exists (select 1 from public.cbt_henti_paksa_log h
             where h.assignment_id = p_assignment_id and h.aktif) then
    raise exception 'Ujian siswa ini sudah dihentikan paksa.';
  end if;
  if v_a.v_status <> 'berlangsung' then
    raise exception 'Ujian siswa ini tidak sedang berlangsung (status: %), jadi tidak dapat dihentikan paksa.', v_a.v_status;
  end if;

  v_total := public.cbt_jumlah_soal('cbt', v_a.v_exam, v_a.v_bank);
  v_bobot := case when v_total > 0 then 100.0 / v_total else 0 end;
  update public.exam_answers w
    set score = round(case
          when q.type = 'Esai' and nullif(btrim(q.jawaban_pasti), '') is not null
            then public.cbt_nilai_pasti(q.jawaban_pasti, w.answer, v_bobot)
          else public.cbt_nilai_jawaban(q.type, q.is_multi_select, q.interactive_answer_type, q.options, q.answer_key, w.answer, v_bobot)
        end, 2)
    from public.questions q
    where w.assignment_id = v_a.v_aid and q.id = w.question_id;

  update public.exam_assignments
     set status = 'selesai', submitted_at = now()
   where id = v_a.v_aid;

  insert into public.cbt_henti_paksa_log
    (assignment_id, exam_id, student_id, aksi, kategori, catatan,
     aktor_id, aktor_nama, status_asal, aktif)
  values
    (v_a.v_aid, v_a.v_exam, v_a.v_siswa, 'henti', p_kategori, btrim(p_catatan),
     auth.uid(), public.cbt_henti_aktor_nama(), v_a.v_status, true);

  select count(*) filter (
           where w.answer is not null
             and w.answer not in ('""'::jsonb, '[]'::jsonb, '{}'::jsonb, 'null'::jsonb)),
         count(*) filter (where w.score is null),
         least(100, round(coalesce(sum(w.score), 0), 1))
    into v_terjawab, v_menunggu, v_nilai
  from public.exam_answers w where w.assignment_id = v_a.v_aid;

  return jsonb_build_object('ok', true, 'terjawab', v_terjawab, 'totalSoal', v_total,
    'menungguKoreksi', v_menunggu, 'nilaiSementara', v_nilai);
end $$;
revoke all on function public.cbt_admin_henti_paksa(uuid, text, text) from public, anon;
grant execute on function public.cbt_admin_henti_paksa(uuid, text, text) to authenticated;

-- 5) Pulihkan penghentian (Superadmin, wajib catatan). Siswa melanjutkan dari
--    jawaban terakhir; started_at digeser selama masa terhenti agar sisa waktu
--    sama seperti saat dihentikan. Riwayat penghentian tidak dihapus.
create or replace function public.cbt_admin_pulihkan_henti(
  p_assignment_id uuid, p_catatan text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_a record; v_log record; v_sisa integer; v_jendela_lewat boolean;
begin
  if not public.cbt_superadmin() then
    raise exception 'Hanya Superadmin yang dapat memulihkan ujian yang dihentikan paksa.';
  end if;
  if length(btrim(coalesce(p_catatan, ''))) < 3 then
    raise exception 'Catatan alasan pemulihan wajib diisi.';
  end if;

  select a.id as v_aid, a.exam_id as v_exam, a.student_id as v_siswa,
         a.status as v_status, a.started_at as v_mulai,
         a.susulan_mulai as v_sus_mulai, a.susulan_selesai as v_sus_selesai,
         e.starts_at as v_ex_mulai, e.duration_minutes as v_durasi
    into v_a
  from public.exam_assignments a
  join public.exams e on e.id = a.exam_id
  where a.id = p_assignment_id
  for update of a;
  if v_a.v_aid is null then
    raise exception 'Data peserta ujian tidak ditemukan.';
  end if;

  select h.id as v_log_id, h.kategori as v_kategori, h.created_at as v_pada
    into v_log
  from public.cbt_henti_paksa_log h
  where h.assignment_id = p_assignment_id and h.aktif
  order by h.created_at desc limit 1
  for update;
  if v_log.v_log_id is null then
    raise exception 'Ujian siswa ini tidak sedang dihentikan paksa.';
  end if;

  v_sisa := greatest(0, v_a.v_durasi * 60
    - extract(epoch from (v_log.v_pada - coalesce(v_a.v_mulai, v_log.v_pada)))::integer);
  v_jendela_lewat := not (
    (v_a.v_sus_mulai is not null and v_a.v_sus_selesai is not null
     and now() >= v_a.v_sus_mulai and now() < v_a.v_sus_selesai)
    or (v_a.v_ex_mulai is not null
        and now() < v_a.v_ex_mulai + make_interval(mins => v_a.v_durasi)));

  update public.exam_assignments
     set status = 'berlangsung',
         submitted_at = null,
         started_at = case when v_a.v_mulai is null then now()
                           else v_a.v_mulai + (now() - v_log.v_pada) end
   where id = v_a.v_aid;

  update public.cbt_henti_paksa_log set aktif = false where id = v_log.v_log_id;
  insert into public.cbt_henti_paksa_log
    (assignment_id, exam_id, student_id, aksi, kategori, catatan,
     aktor_id, aktor_nama, aktif)
  values
    (v_a.v_aid, v_a.v_exam, v_a.v_siswa, 'pulihkan', v_log.v_kategori, btrim(p_catatan),
     auth.uid(), public.cbt_henti_aktor_nama(), false);

  return jsonb_build_object('ok', true, 'sisaDetik', v_sisa,
    'jendelaLewat', v_jendela_lewat);
end $$;
revoke all on function public.cbt_admin_pulihkan_henti(uuid, text) from public, anon;
grant execute on function public.cbt_admin_pulihkan_henti(uuid, text) to authenticated;

-- 6) Riwayat audit untuk panel (Superadmin, terbaru dulu, dibatasi).
create or replace function public.cbt_admin_riwayat_henti(p_grade text, p_batas integer default 50)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.cbt_superadmin() then
    raise exception 'Hanya Superadmin yang dapat melihat riwayat hentikan paksa.';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', v_baris.id,
      'assignmentId', v_baris.assignment_id,
      'aksi', v_baris.aksi,
      'kategori', v_baris.kategori,
      'alasan', public.cbt_henti_kategori_label(v_baris.kategori),
      'catatan', v_baris.catatan,
      'aktorNama', v_baris.aktor_nama,
      'aktif', v_baris.aktif,
      'waktu', v_baris.created_at,
      'nama', v_baris.nama,
      'kelas', v_baris.kelas,
      'mapel', v_baris.mapel,
      'namaUjian', v_baris.nama_ujian
    ) order by v_baris.created_at desc)
    from (
      select h.id, h.assignment_id, h.aksi, h.kategori, h.catatan,
             h.aktor_nama, h.aktif, h.created_at,
             s.name as nama, coalesce(c.name, '-') as kelas,
             coalesce(sj.name, e.name) as mapel, e.name as nama_ujian
      from public.cbt_henti_paksa_log h
      join public.exams e on e.id = h.exam_id and e.grade = p_grade
      join public.students s on s.id = h.student_id
      left join public.classes c on c.id = s.class_id
      left join public.subjects sj on sj.id = e.subject_id
      order by h.created_at desc
      limit greatest(1, least(coalesce(p_batas, 50), 200))
    ) v_baris
  ), '[]'::jsonb);
end $$;
revoke all on function public.cbt_admin_riwayat_henti(text, integer) from public, anon;
grant execute on function public.cbt_admin_riwayat_henti(text, integer) to authenticated;

-- 7) Daftar + jadwal susulan (badan 0156) dengan label & audit henti paksa.
create or replace function public.cbt_admin_daftar_susulan(p_class_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.cbt_superadmin() then
    raise exception 'Hanya Superadmin yang dapat melihat daftar ujian susulan.';
  end if;
  return coalesce((
    with ujian_kelas as (
      select e.id, e.name, e.starts_at,
             coalesce(sj.name, e.name) as mapel,
             coalesce(sj.kkm, 75) as kkm,
             public.cbt_jumlah_soal('cbt', e.id, e.question_bank_id) as total_soal
      from public.exams e
      left join public.subjects sj on sj.id = e.subject_id
      where e.class_id = p_class_id
        and e.status in ('terjadwal', 'berlangsung', 'selesai')
        and e.starts_at is not null
        and e.starts_at <= now()
        and e.starts_at >= now() - interval '90 days'
    )
    select jsonb_agg(jsonb_build_object(
      'assignmentId', v_baris.assignment_id,
      'examId', v_baris.exam_id,
      'mapel', v_baris.mapel,
      'namaUjian', v_baris.nama_ujian,
      'mulaiUjian', v_baris.mulai_ujian,
      'nama', v_baris.nama,
      'nis', v_baris.nis,
      'status', v_baris.status,
      'terjawab', v_baris.terjawab,
      'totalSoal', v_baris.total_soal,
      'nilai', v_baris.nilai,
      'kkm', v_baris.kkm,
      'menunggu', v_baris.menunggu,
      'pelanggaranTerbesar', v_baris.pelanggaran_terbesar,
      'terkunciKe', v_baris.terkunci_ke,
      'susulanMulai', v_baris.susulan_mulai,
      'susulanSelesai', v_baris.susulan_selesai,
      'roomId', v_baris.room_id,
      'roomName', v_baris.room_name,
      'dihentikanPaksa', v_baris.dihentikan_paksa,
      'hentiKategori', v_baris.henti_kategori
    ) order by v_baris.mulai_ujian, v_baris.mapel, v_baris.nama)
    from (
      select a.id as assignment_id, u.id as exam_id,
             u.mapel, u.name as nama_ujian, u.starts_at as mulai_ujian,
             s.name as nama, coalesce(s.nis, s.nisn, '') as nis, a.status,
             coalesce(j.terjawab, 0) as terjawab,
             u.total_soal,
             case when a.status = 'selesai' then least(100, round(coalesce(j.skor, 0), 1)) end as nilai,
             u.kkm,
             coalesce(j.menunggu, 0) as menunggu,
             coalesce(p.terbesar, 0) as pelanggaran_terbesar,
             coalesce(p.terkunci_ke, 0) as terkunci_ke,
             a.susulan_mulai, a.susulan_selesai,
             rm.room_id, rm.room_name,
             coalesce(hp.aktif, false) as dihentikan_paksa, hp.kategori as henti_kategori
      from ujian_kelas u
      join public.exam_assignments a on a.exam_id = u.id
      join public.students s on s.id = a.student_id and s.class_id = p_class_id and s.active
      left join lateral (
        select count(*) filter (
                 where w.answer is not null
                   and w.answer not in ('""'::jsonb, '[]'::jsonb, '{}'::jsonb, 'null'::jsonb)
               ) as terjawab,
               coalesce(sum(w.score), 0) as skor,
               count(*) filter (where w.score is null) as menunggu
        from public.exam_answers w where w.assignment_id = a.id
      ) j on true
      left join lateral (
        select m.room_id, r.name as room_name
        from public.exam_room_members m
        join public.exam_rooms r on r.id = m.room_id and r.deleted_at is null
        where m.student_id = a.student_id and m.deleted_at is null
        order by m.periode desc
        limit 1
      ) rm on true
      left join lateral (
        select h.aktif, h.kategori
        from public.cbt_henti_paksa_log h
        where h.assignment_id = a.id and h.aktif
        order by h.created_at desc limit 1
      ) hp on true
      left join lateral (
        select max(v.occurrence) as terbesar,
               max(v.occurrence) filter (where v.locked) as terkunci_ke
        from public.exam_violations v
        where v.assignment_id = a.id and not v.dipulihkan
      ) p on true
    ) v_baris
    where v_baris.status <> 'selesai'
       or v_baris.terjawab < v_baris.total_soal
       or v_baris.menunggu > 0
       or v_baris.nilai < v_baris.kkm
       or v_baris.pelanggaran_terbesar >= 3
       or v_baris.dihentikan_paksa
  ), '[]'::jsonb);
end $$;
revoke all on function public.cbt_admin_daftar_susulan(uuid) from public, anon;
grant execute on function public.cbt_admin_daftar_susulan(uuid) to authenticated;

create or replace function public.cbt_admin_jadwal_susulan(p_assignment_ids uuid[], p_mulai timestamptz, p_selesai timestamptz, p_pengawas_per_ruang jsonb default '[]'::jsonb)
returns integer
language plpgsql security definer set search_path = public as $$
declare v_ids uuid[]; v_nama text; v_jumlah integer := 0; v_baris integer;
  v_ruang_id uuid; v_ruang text; v_diminta uuid; v_supervisor uuid;
  v_warisan uuid; v_warisan_nama text; v_bentrok text; v_sudah uuid[] := '{}'; v_dibuka uuid[] := '{}';
begin
  if not public.cbt_superadmin() then
    raise exception 'Hanya Superadmin yang dapat menjadwalkan ujian susulan.';
  end if;
  if p_mulai is null or p_selesai is null or p_selesai <= p_mulai then
    raise exception 'Jam selesai susulan harus setelah jam mulai susulan.';
  end if;
  if p_selesai <= now() then
    raise exception 'Jam selesai susulan harus setelah jam sekarang.';
  end if;
  select array_agg(distinct v_x) into v_ids from unnest(coalesce(p_assignment_ids, '{}'::uuid[])) v_x where v_x is not null;
  if v_ids is null or cardinality(v_ids) = 0 then
    raise exception 'Pilih minimal satu siswa untuk dijadwalkan susulan.';
  end if;

  perform 1 from public.exam_assignments a where a.id = any(v_ids) order by a.id for update;
  if (select count(*) from public.exam_assignments a where a.id = any(v_ids)) <> cardinality(v_ids) then
    raise exception 'Sebagian data peserta ujian tidak ditemukan.';
  end if;

  select s.name into v_nama
  from public.exam_assignments a
  join public.students s on s.id = a.student_id
  join public.exams e on e.id = a.exam_id
  where a.id = any(v_ids) and e.status not in ('terjadwal', 'berlangsung', 'selesai') limit 1;
  if v_nama is not null then
    raise exception 'Ujian siswa % berstatus tidak aktif dan tidak dapat dijadwalkan susulan.', v_nama;
  end if;

  -- Selesai LENGKAP tapi ada jawaban menunggu koreksi: nilai belum final, belum boleh susulan.
  -- Selesai belum lengkap (terjawab < total soal) tetap boleh walau ada esai menunggu koreksi.
  select s.name into v_nama
  from public.exam_assignments a
  join public.students s on s.id = a.student_id
  join public.exams e on e.id = a.exam_id
  left join lateral (
    select count(*) filter (
             where w.answer is not null
               and w.answer not in ('""'::jsonb, '[]'::jsonb, '{}'::jsonb, 'null'::jsonb)
           ) as v_terjawab,
           count(*) filter (where w.score is null) as v_menunggu
    from public.exam_answers w where w.assignment_id = a.id
  ) j on true
  where a.id = any(v_ids) and a.status = 'selesai'
    and j.v_menunggu > 0
    and j.v_terjawab >= public.cbt_jumlah_soal('cbt', e.id, e.question_bank_id)
    and not exists (select 1 from public.exam_violations v
                    where v.assignment_id = a.id and v.occurrence >= 3 and not v.dipulihkan)
    and not exists (select 1 from public.cbt_henti_paksa_log h
                    where h.assignment_id = a.id and h.aktif)
  limit 1;
  if v_nama is not null then
    raise exception 'Nilai siswa % masih menunggu koreksi esai dan belum dapat dijadwalkan susulan.', v_nama;
  end if;

  -- Selesai LENGKAP dan tuntas (terjawab >= total soal, nilai >= KKM): tidak boleh ikut lagi.
  -- Selesai belum lengkap tetap boleh walau nilainya sudah tuntas, dan terkumpul paksa
  -- pelanggaran ke-3 selalu boleh (penolakan ke-3 versi lama dihapus).
  select s.name into v_nama
  from public.exam_assignments a
  join public.students s on s.id = a.student_id
  join public.exams e on e.id = a.exam_id
  left join public.subjects sj on sj.id = e.subject_id
  left join lateral (
    select coalesce(sum(w.score), 0) as v_skor,
           count(*) filter (
             where w.answer is not null
               and w.answer not in ('""'::jsonb, '[]'::jsonb, '{}'::jsonb, 'null'::jsonb)
           ) as v_terjawab
    from public.exam_answers w where w.assignment_id = a.id
  ) j on true
  where a.id = any(v_ids) and a.status = 'selesai'
    and j.v_terjawab >= public.cbt_jumlah_soal('cbt', e.id, e.question_bank_id)
    and least(100, round(j.v_skor, 1)) >= coalesce(sj.kkm, 75)
    and not exists (select 1 from public.exam_violations v
                    where v.assignment_id = a.id and v.occurrence >= 3 and not v.dipulihkan)
    and not exists (select 1 from public.cbt_henti_paksa_log h
                    where h.assignment_id = a.id and h.aktif)
  limit 1;
  if v_nama is not null then
    raise exception 'Siswa % sudah selesai lengkap dan tuntas pada ujian ini dan tidak dapat dijadwalkan susulan.', v_nama;
  end if;


  -- Siswa tanpa ruang ujian tidak bisa dijadwalkan: ruang susulan otomatis
  -- mengikuti ruang ujian siswa, tidak dipilih manual.
  select s.name into v_nama
  from public.exam_assignments a
  join public.students s on s.id = a.student_id
  where a.id = any(v_ids)
    and not exists (
      select 1 from public.exam_room_members m
      join public.exam_rooms r on r.id = m.room_id and r.deleted_at is null
      where m.student_id = a.student_id and m.deleted_at is null)
  limit 1;
  if v_nama is not null then
    raise exception 'Siswa % belum dimasukkan ke ruang ujian. Masukkan siswa tersebut ke ruang ujian dulu, lalu jadwalkan susulan lagi.', v_nama;
  end if;

  select coalesce(array_agg(a.id), '{}') into v_dibuka
  from public.exam_assignments a
  where a.id = any(v_ids)
    and (a.status = 'selesai'
         or (a.status = 'terkunci' and exists (
               select 1 from public.exam_violations v
               where v.assignment_id = a.id and v.occurrence >= 3)));

  -- Per ruang otomatis: resolusi pengawas (diminta/warisan), guard bentrok 0154,
  -- lalu update penugasan siswa di ruang itu. Gagal di ruang mana pun = rollback semua.
  for v_ruang_id, v_ruang in
    select distinct rm.room_id, rm.room_name
    from public.exam_assignments a
    join lateral (
      select m.room_id, r.name as room_name
      from public.exam_room_members m
      join public.exam_rooms r on r.id = m.room_id and r.deleted_at is null
      where m.student_id = a.student_id and m.deleted_at is null
      order by m.periode desc limit 1
    ) rm on true
    where a.id = any(v_ids)
  loop
    select nullif(x->>'supervisorId', '')::uuid into v_diminta
    from jsonb_array_elements(coalesce(p_pengawas_per_ruang, '[]'::jsonb)) x
    where nullif(x->>'roomId', '')::uuid = v_ruang_id
    limit 1;
    if v_diminta is not null
       and not exists (select 1 from public.teachers t where t.id = v_diminta and t.active) then
      raise exception 'Guru pengawas susulan % tidak ditemukan atau sudah tidak aktif.', v_ruang;
    end if;

    select a.susulan_supervisor_id, t.name into v_warisan, v_warisan_nama
    from public.exam_assignments a
    join public.teachers t on t.id = a.susulan_supervisor_id
    where a.susulan_room_id = v_ruang_id
      and a.susulan_supervisor_id is not null
      and a.susulan_mulai < p_selesai and p_mulai < a.susulan_selesai
      and not (a.id = any(v_ids))
    order by a.susulan_mulai
    limit 1;
    if v_diminta is not null and v_warisan is not null and v_diminta <> v_warisan then
      raise exception 'Ruang % pada jam beririsan sudah diawasi %. Susulan di ruang dan jam yang sama memakai pengawas yang sama.', v_ruang, v_warisan_nama;
    end if;
    v_supervisor := coalesce(v_diminta, v_warisan);
    if v_supervisor is null then
      raise exception 'Pilih guru pengawas untuk % dulu (langkah 5 · Pengawas per ruang susulan), agar tidak ada susulan tanpa pengawas.', v_ruang;
    end if;
    if v_supervisor = any(v_sudah) then
      select t.name into v_nama from public.teachers t where t.id = v_supervisor;
      raise exception 'Pengawas % tidak boleh mengawasi dua ruang susulan berbeda pada jam yang sama.', v_nama;
    end if;
    v_sudah := v_sudah || v_supervisor;

    select r.name || ' (' || to_char(a.susulan_mulai at time zone 'Asia/Jakarta', 'DD/MM HH24:MI') || ' WIB)' into v_bentrok
    from public.exam_assignments a
    join public.exam_rooms r on r.id = a.susulan_room_id and r.deleted_at is null
    where a.susulan_supervisor_id = v_supervisor
      and a.susulan_room_id is not null and a.susulan_room_id <> v_ruang_id
      and a.susulan_mulai < p_selesai and p_mulai < a.susulan_selesai
      and not (a.id = any(v_ids))
    limit 1;
    if v_bentrok is null then
      select r.name || ' (' || coalesce(sj.name, e.name) || ', ' || to_char(e.starts_at at time zone 'Asia/Jakarta', 'DD/MM HH24:MI') || ' WIB)' into v_bentrok
      from public.exam_room_exams re
      join public.exam_rooms r on r.id = re.room_id and r.deleted_at is null
      join public.exams e on e.id = re.exam_id and e.status <> 'dibatalkan'
      left join public.subjects sj on sj.id = e.subject_id
      where re.supervisor_id = v_supervisor and re.room_id <> v_ruang_id
        and e.starts_at < p_selesai
        and p_mulai < e.starts_at + make_interval(mins => e.duration_minutes)
      limit 1;
    end if;
    if v_bentrok is not null then
      select t.name into v_nama from public.teachers t where t.id = v_supervisor;
      raise exception 'Pengawas % sudah mengawasi % pada jam yang beririsan.', v_nama, v_bentrok;
    end if;

    select t.name into v_bentrok
    from public.exam_room_exams re
    join public.teachers t on t.id = re.supervisor_id
    join public.exams e on e.id = re.exam_id and e.status <> 'dibatalkan'
    where re.room_id = v_ruang_id and re.supervisor_id is not null and re.supervisor_id <> v_supervisor
      and e.starts_at < p_selesai
      and p_mulai < e.starts_at + make_interval(mins => e.duration_minutes)
    limit 1;
    if v_bentrok is not null then
      raise exception 'Ruang % pada jam beririsan sudah diawasi %. Susulan di ruang dan jam yang sama memakai pengawas yang sama.', v_ruang, v_bentrok;
    end if;

    update public.exam_assignments a
       set susulan_mulai = p_mulai, susulan_selesai = p_selesai,
           susulan_room_id = v_ruang_id, susulan_supervisor_id = v_supervisor,
           -- 0156: siswa selesai / terkumpul paksa ke-3 yang dijadwalkan DIBUKA LAGI.
           -- Status asal + submitted_at asal dicatat agar Hapus susulan bisa
           -- mengembalikannya persis (bukan menebak).
           susulan_status_asal = case
                      when a.status = 'selesai' then 'selesai'
                      when a.status = 'terkunci' and exists (
                        select 1 from public.exam_violations v
                        where v.assignment_id = a.id and v.occurrence >= 3)
                      then 'terkunci'
                      else a.susulan_status_asal end,
           susulan_submitted_asal = case
                      when a.status = 'selesai' then a.submitted_at
                      else a.susulan_submitted_asal end,
           status = case
                      when a.status = 'selesai' then 'berlangsung'
                      when a.status = 'terkunci' and exists (
                        select 1 from public.exam_violations v
                        where v.assignment_id = a.id and v.occurrence >= 3)
                      then 'berlangsung'
                      else a.status end,
           submitted_at = case
                      when a.status = 'selesai' then null
                      when a.status = 'terkunci' and exists (
                        select 1 from public.exam_violations v
                        where v.assignment_id = a.id and v.occurrence >= 3)
                      then null
                      else a.submitted_at end
     where a.id = any(v_ids)
       and (select m.room_id from public.exam_room_members m
            join public.exam_rooms r on r.id = m.room_id and r.deleted_at is null
            where m.student_id = a.student_id and m.deleted_at is null
            order by m.periode desc limit 1) = v_ruang_id;
    get diagnostics v_baris = row_count;
    v_jumlah := v_jumlah + v_baris;
  end loop;

  -- 0156 (inti perbaikan): pelanggaran lama siswa yang dibuka lagi menjadi
  -- riwayat (dipulihkan), sama seperti Pulihkan superadmin (0054/0092).
  -- Tanpa ini siapkan mengembalikan pelanggaran=3 dan aplikasi siswa langsung
  -- mengunci total + mengumpulkan paksa lagi begitu siswa masuk susulan,
  -- walau statusnya sudah berlangsung. Riwayat pelanggaran tidak dihapus;
  -- hitungan pelanggaran percobaan susulan mulai lagi dari nol.
  update public.exam_violations
     set dipulihkan = true, locked = false
   where assignment_id = any(v_dibuka) and not dipulihkan;

  -- 0167: siswa dihentikan paksa yang dijadwalkan susulan (keputusan Superadmin &
  -- panitia ujian): penghentian aktif ditutup dan penjadwalannya masuk audit.
  -- Tanpa ini siswa tetap tertahan layar terhenti di jendela susulannya.
  insert into public.cbt_henti_paksa_log
    (assignment_id, exam_id, student_id, aksi, kategori, catatan, aktor_id, aktor_nama, aktif)
  select h.assignment_id, h.exam_id, h.student_id, 'jadwal_susulan', h.kategori,
         'Dijadwalkan ujian susulan ' || to_char(p_mulai at time zone 'Asia/Jakarta', 'DD/MM HH24:MI')
           || ' - ' || to_char(p_selesai at time zone 'Asia/Jakarta', 'HH24:MI')
           || ' WIB atas keputusan Superadmin dan panitia ujian.',
         auth.uid(), public.cbt_henti_aktor_nama(), false
  from public.cbt_henti_paksa_log h
  where h.assignment_id = any(v_ids) and h.aktif;
  update public.cbt_henti_paksa_log set aktif = false
   where assignment_id = any(v_ids) and aktif;

  return v_jumlah;
end $$;
revoke all on function public.cbt_admin_jadwal_susulan(uuid[], timestamptz, timestamptz, jsonb) from public, anon;
grant execute on function public.cbt_admin_jadwal_susulan(uuid[], timestamptz, timestamptz, jsonb) to authenticated;

-- 8) Jalur siswa (badan 0156/0070/0047) dengan cek penghentian aktif.
--    Simpan/kumpulkan/pelanggaran mengunci baris penugasan sendiri agar tidak
--    balapan dengan henti paksa; sesudah dihentikan tidak ada jawaban atau
--    pelanggaran baru yang diterima, responsnya berkode dihentikanPaksa.
create or replace function public.cbt_siswa_siapkan(p_nis text, p_token text, p_grade text, p_source text, p_exam_id uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; sisa integer; n_langgar integer := 0; n_pulih integer := 0; menunggu boolean := false; saved jsonb;
  v_sus_mulai timestamptz; v_sus_selesai timestamptz; v_sus_aktif boolean := false; v_sus_dilarang boolean := false;
  v_mulai_efektif timestamptz; v_hp jsonb;
begin
  select * into r from public.cbt_siswa_penugasan(p_nis, p_token, p_grade, p_source, p_exam_id);
  -- 0167: dihentikan paksa Superadmin -> layar terhenti, soal tidak dikirim lagi.
  if p_source = 'cbt' then
    v_hp := public.cbt_henti_paksa_aktif(r.aid);
    if v_hp is not null then
      return jsonb_build_object(
        'dihentikanPaksa', true, 'id', r.ex_id, 'source', p_source, 'name', r.ex_name,
        'subject', (select name from public.subjects where id = r.subject_id),
        'studentName', r.siswa_nama, 'classroom', r.kelas_nama,
        'kategori', v_hp ->> 'kategori', 'alasan', v_hp ->> 'alasan',
        'dihentikanPada', v_hp ->> 'dihentikanPada',
        'terjawab', (select count(*) from public.exam_answers w
                     where w.assignment_id = r.aid and w.answer is not null
                       and w.answer not in ('""'::jsonb, '[]'::jsonb, '{}'::jsonb, 'null'::jsonb)),
        'totalSoal', public.cbt_jumlah_soal('cbt', r.ex_id, r.bank_id));
    end if;
  end if;
  if p_source = 'cbt' then
    select v_mulai, v_selesai, v_aktif, v_dilarang
      into v_sus_mulai, v_sus_selesai, v_sus_aktif, v_sus_dilarang
      from public.cbt_susulan_penugasan(r.aid);
    v_sus_aktif := coalesce(v_sus_aktif, false);
    v_sus_dilarang := coalesce(v_sus_dilarang, false);
  end if;
  if r.ex_status = 'dibekukan' then raise exception 'Ujian sedang dibekukan oleh pengawas.'; end if;
  if r.astatus = 'selesai' then raise exception 'Kamu sudah mengumpulkan ujian ini.'; end if;
  if v_sus_aktif then
    if r.ex_status not in ('terjadwal', 'berlangsung', 'selesai') then
      raise exception 'Ujian ini belum tersedia.';
    end if;
  else
    if (r.ex_status not in ('terjadwal', 'berlangsung') and not (r.ex_status = 'selesai' and r.astatus = 'berlangsung')) or r.ex_starts is null then
      raise exception 'Ujian ini belum tersedia.';
    end if;
    if r.ex_starts > now() then raise exception 'Waktu ujian tersebut belum tiba.'; end if;
    if r.started_at is null and r.ex_starts + r.ex_duration * interval '1 minute' <= now() then
      raise exception 'Waktu ujian telah berakhir.';
    end if;
  end if;

  if v_sus_aktif then
    -- Belum pernah mulai pada jendela susulan ini: timer pribadi mulai saat menekan Mulai,
    -- sisa dibatasi akhir jendela susulan dan durasi ujian.
    v_mulai_efektif := case when r.started_at is null or r.started_at < v_sus_mulai then now() else r.started_at end;
    sisa := greatest(0, least(
      r.ex_duration * 60 - extract(epoch from (now() - v_mulai_efektif))::integer,
      extract(epoch from (v_sus_selesai - now()))::integer));
  else
    sisa := public.cbt_sisa_detik(p_source, r.ex_starts, r.ex_duration, r.started_at);
  end if;

  if p_source = 'cbt' then
    select coalesce(count(*) filter (where not v.dipulihkan), 0),
           coalesce(count(*) filter (where v.dipulihkan), 0),
           coalesce(bool_or(v.locked and v.occurrence < 3 and not v.dipulihkan), false)
      into n_langgar, n_pulih, menunggu
      from public.exam_violations v where v.assignment_id = r.aid;
    if r.started_at is not null then
      select coalesce(jsonb_object_agg(a.question_id, jsonb_build_object('a', a.answer, 'd', a.doubtful)), '{}'::jsonb)
        into saved from public.exam_answers a where a.assignment_id = r.aid;
    end if;
  else
    select coalesce(count(*) filter (where not v.dipulihkan), 0),
           coalesce(count(*) filter (where v.dipulihkan), 0),
           coalesce(bool_or(v.locked and v.occurrence < 3 and not v.dipulihkan), false)
      into n_langgar, n_pulih, menunggu
      from public.ujian_harian_violations v where v.assignment_id = r.aid;
    if r.started_at is not null then
      select coalesce(jsonb_object_agg(a.question_id, jsonb_build_object('a', a.answer, 'd', a.doubtful)), '{}'::jsonb)
        into saved from public.ujian_harian_answers a where a.assignment_id = r.aid;
    end if;
  end if;

  return jsonb_build_object(
    'serverNow', now(), 'id', r.ex_id, 'source', p_source, 'name', r.ex_name, 'code', r.ex_code, 'jenis', r.jenis,
    'subject', (select name from public.subjects where id = r.subject_id),
    'duration', r.ex_duration, 'startsAt', r.ex_starts, 'studentName', r.siswa_nama, 'classroom', r.kelas_nama,
    'mulaiPada', r.started_at, 'sisaDetik', sisa, 'pelanggaran', n_langgar, 'pemulihan', n_pulih, 'terkunci', r.astatus = 'terkunci',
    'menungguKode', r.jenis <> 'pr' and coalesce(menunggu, false),
    'susulanMulai', v_sus_mulai, 'susulanSelesai', v_sus_selesai,
    'jawaban', coalesce(saved, '{}'::jsonb)
  );
end $$;
revoke all on function public.cbt_siswa_siapkan(text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.cbt_siswa_siapkan(text, text, text, text, uuid) to service_role;

create or replace function public.cbt_siswa_mulai(p_nis text, p_token text, p_grade text, p_source text, p_exam_id uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; mulai timestamptz; v_sisa integer;
  v_sus_mulai timestamptz; v_sus_selesai timestamptz; v_sus_aktif boolean := false; v_sus_dilarang boolean := false;
  v_hp jsonb;
begin
  select * into r from public.cbt_siswa_penugasan(p_nis, p_token, p_grade, p_source, p_exam_id);
  if p_source = 'cbt' then
    v_hp := public.cbt_henti_paksa_aktif(r.aid);
    if v_hp is not null then
      return jsonb_build_object('dihentikanPaksa', true,
        'kategori', v_hp ->> 'kategori', 'alasan', v_hp ->> 'alasan',
        'dihentikanPada', v_hp ->> 'dihentikanPada');
    end if;
  end if;
  if p_source = 'cbt' then
    select v_mulai, v_selesai, v_aktif, v_dilarang
      into v_sus_mulai, v_sus_selesai, v_sus_aktif, v_sus_dilarang
      from public.cbt_susulan_penugasan(r.aid);
    v_sus_aktif := coalesce(v_sus_aktif, false);
    v_sus_dilarang := coalesce(v_sus_dilarang, false);
  end if;
  if r.astatus = 'selesai' then raise exception 'Kamu sudah mengumpulkan ujian ini.'; end if;
  if r.astatus = 'terkunci' then raise exception 'Akun ujianmu terkunci. Hubungi pengawas.'; end if;
  if v_sus_aktif then
    if r.ex_status not in ('terjadwal', 'berlangsung', 'selesai') then
      raise exception 'Ujian ini belum tersedia.';
    end if;
  else
    if (r.ex_status not in ('terjadwal', 'berlangsung') and not (r.ex_status = 'selesai' and r.astatus = 'berlangsung')) or r.ex_starts is null then
      raise exception 'Ujian ini belum tersedia.';
    end if;
    if r.ex_starts > now() then raise exception 'Waktu ujian tersebut belum tiba.'; end if;
    if r.started_at is null and r.ex_starts + r.ex_duration * interval '1 minute' <= now() then
      raise exception 'Waktu ujian telah berakhir.';
    end if;
  end if;

  mulai := coalesce(r.started_at, now());
  if v_sus_aktif and (r.started_at is null or r.started_at < v_sus_mulai) then
    -- Mulai (lagi) pada jendela susulan: jawaban tersimpan dilanjutkan, timer pribadi dari sekarang.
    mulai := now();
    update public.exam_assignments set status = 'berlangsung', started_at = mulai where id = r.aid;
  elsif r.started_at is null then
    if p_source = 'cbt' then
      update public.exam_assignments set status = 'berlangsung', started_at = mulai where id = r.aid;
    else
      update public.ujian_harian_assignments set status = 'berlangsung', started_at = mulai where id = r.aid;
    end if;
  end if;

  if v_sus_aktif then
    v_sisa := greatest(0, least(
      r.ex_duration * 60 - extract(epoch from (now() - mulai))::integer,
      extract(epoch from (v_sus_selesai - now()))::integer));
  else
    v_sisa := public.cbt_sisa_detik(p_source, r.ex_starts, r.ex_duration, mulai);
  end if;
  return jsonb_build_object('serverNow', now(), 'mulaiPada', mulai, 'sisaDetik', v_sisa,
    'susulanMulai', v_sus_mulai, 'susulanSelesai', v_sus_selesai);
end $$;
revoke all on function public.cbt_siswa_mulai(text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.cbt_siswa_mulai(text, text, text, text, uuid) to service_role;

create or replace function public.cbt_siswa_simpan(p_nis text, p_token text, p_grade text, p_source text, p_exam_id uuid, p_jawaban jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; n integer;
  v_sus_mulai timestamptz; v_sus_selesai timestamptz; v_sus_aktif boolean := false; v_sus_dilarang boolean := false;
  v_dalam_susulan boolean := false; v_hp jsonb; v_hp_status text;
begin
  select * into r from public.cbt_siswa_penugasan(p_nis, p_token, p_grade, p_source, p_exam_id);
  if p_source = 'cbt' then
    -- 0167: kunci baris penugasan sendiri agar simpan tidak balapan dengan
    -- henti paksa Superadmin (jawaban yang menang balapan ikut dinilai).
    select a.status into v_hp_status from public.exam_assignments a where a.id = r.aid for update;
    r.astatus := coalesce(v_hp_status, r.astatus);
    v_hp := public.cbt_henti_paksa_aktif(r.aid);
    if v_hp is not null then
      return jsonb_build_object('tersimpan', 0, 'dihentikanPaksa', true,
        'kategori', v_hp ->> 'kategori', 'alasan', v_hp ->> 'alasan',
        'dihentikanPada', v_hp ->> 'dihentikanPada');
    end if;
  end if;
  if r.astatus = 'selesai' then return jsonb_build_object('tersimpan', 0, 'selesai', true); end if;
  if r.astatus not in ('berlangsung', 'terkunci') then raise exception 'Ujian belum dimulai.'; end if;
  if p_source = 'cbt' then
    select v_mulai, v_selesai, v_aktif, v_dilarang
      into v_sus_mulai, v_sus_selesai, v_sus_aktif, v_sus_dilarang
      from public.cbt_susulan_penugasan(r.aid);
    v_sus_aktif := coalesce(v_sus_aktif, false);
    v_sus_dilarang := coalesce(v_sus_dilarang, false);
    v_dalam_susulan := v_sus_mulai is not null and now() >= v_sus_mulai
                       and now() <= v_sus_selesai + interval '60 seconds';
  end if;
  if v_sus_mulai is not null and r.started_at is not null and r.started_at >= v_sus_mulai
     and now() > v_sus_selesai + interval '60 seconds' then
    return jsonb_build_object('tersimpan', 0, 'waktuHabis', true);
  end if;
  if r.started_at is not null and now() > r.started_at + (r.ex_duration * 60 + 60) * interval '1 second'
     and not v_dalam_susulan then
    return jsonb_build_object('tersimpan', 0, 'waktuHabis', true);
  end if;
  if jsonb_typeof(p_jawaban) <> 'array' or jsonb_array_length(p_jawaban) > 300 then raise exception 'Data jawaban tidak valid.'; end if;
  if p_source = 'cbt' then
    insert into public.exam_answers (assignment_id, question_id, answer, doubtful, saved_at)
    select r.aid, q.id, j->'a', coalesce((j->>'d')::boolean, false), now()
    from jsonb_array_elements(p_jawaban) j
    join public.questions q on q.id = (j->>'q')::uuid and q.bank_id = r.bank_id
    where j ? 'a' and jsonb_typeof(j->'a') <> 'null' and length(j->>'a') <= 20000
    on conflict (assignment_id, question_id) do update set answer = excluded.answer, doubtful = excluded.doubtful, saved_at = now();
  else
    insert into public.ujian_harian_answers (assignment_id, question_id, answer, doubtful, saved_at)
    select r.aid, q.id, j->'a', coalesce((j->>'d')::boolean, false), now()
    from jsonb_array_elements(p_jawaban) j
    join public.ujian_harian_questions q on q.id = (j->>'q')::uuid and q.bank_id = r.bank_id
    where j ? 'a' and jsonb_typeof(j->'a') <> 'null' and length(j->>'a') <= 20000
    on conflict (assignment_id, question_id) do update set answer = excluded.answer, doubtful = excluded.doubtful, saved_at = now();
  end if;
  get diagnostics n = row_count;
  return jsonb_build_object('tersimpan', n);
end $$;
revoke all on function public.cbt_siswa_simpan(text, text, text, text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.cbt_siswa_simpan(text, text, text, text, uuid, jsonb) to service_role;

create or replace function public.cbt_siswa_kumpulkan(p_nis text, p_token text, p_grade text, p_source text, p_exam_id uuid, p_jawaban jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; total integer; bobot numeric; esai jsonb; v_hp jsonb; v_hp_status text;
begin
  select * into r from public.cbt_siswa_penugasan(p_nis, p_token, p_grade, p_source, p_exam_id);
  if p_source = 'cbt' then
    select a.status into v_hp_status from public.exam_assignments a where a.id = r.aid for update;
    r.astatus := coalesce(v_hp_status, r.astatus);
    v_hp := public.cbt_henti_paksa_aktif(r.aid);
    if v_hp is not null then
      return jsonb_build_object('dihentikanPaksa', true, 'esai', '[]'::jsonb,
        'kategori', v_hp ->> 'kategori', 'alasan', v_hp ->> 'alasan',
        'dihentikanPada', v_hp ->> 'dihentikanPada');
    end if;
  end if;
  if r.astatus = 'selesai' then return jsonb_build_object('selesai', true, 'pada', r.submitted_at, 'esai', '[]'::jsonb); end if;
  if r.astatus not in ('berlangsung', 'terkunci') then raise exception 'Ujian belum dimulai.'; end if;
  if jsonb_typeof(p_jawaban) = 'array' and jsonb_array_length(p_jawaban) > 0 then
    perform public.cbt_siswa_simpan(p_nis, p_token, p_grade, p_source, p_exam_id, p_jawaban);
  end if;

  total := public.cbt_jumlah_soal(p_source, p_exam_id, r.bank_id);
  bobot := case when total > 0 then 100.0 / total else 0 end;
  if p_source = 'cbt' then
    update public.exam_answers a
      set score = round(case when q.type = 'Esai' and nullif(btrim(q.jawaban_pasti), '') is not null then public.cbt_nilai_pasti(q.jawaban_pasti, a.answer, bobot) else public.cbt_nilai_jawaban(q.type, q.is_multi_select, q.interactive_answer_type, q.options, q.answer_key, a.answer, bobot) end, 2)
      from public.questions q where a.assignment_id = r.aid and q.id = a.question_id;
    select coalesce(jsonb_agg(jsonb_build_object('q', q.id, 'pertanyaan', q.text, 'rubrik', coalesce(q.rubric, ''), 'jawaban', a.answer #>> '{}')), '[]'::jsonb)
      into esai from public.exam_answers a join public.questions q on q.id = a.question_id
      where a.assignment_id = r.aid and q.type = 'Esai' and nullif(btrim(q.jawaban_pasti), '') is null;
    update public.exam_assignments set status = 'selesai', submitted_at = now() where id = r.aid;
  else
    update public.ujian_harian_answers a
      set score = round(case when q.type = 'Esai' and nullif(btrim(q.jawaban_pasti), '') is not null then public.cbt_nilai_pasti(q.jawaban_pasti, a.answer, bobot) else public.cbt_nilai_jawaban(q.type, q.is_multi_select, q.interactive_answer_type, q.options, q.answer_key, a.answer, bobot) end, 2)
      from public.ujian_harian_questions q where a.assignment_id = r.aid and q.id = a.question_id;
    select coalesce(jsonb_agg(jsonb_build_object('q', q.id, 'pertanyaan', q.text, 'rubrik', coalesce(q.rubric, ''), 'jawaban', a.answer #>> '{}')), '[]'::jsonb)
      into esai from public.ujian_harian_answers a join public.ujian_harian_questions q on q.id = a.question_id
      where a.assignment_id = r.aid and q.type = 'Esai' and nullif(btrim(q.jawaban_pasti), '') is null;
    update public.ujian_harian_assignments set status = 'selesai', submitted_at = now() where id = r.aid;
  end if;
  return jsonb_build_object('selesai', true, 'pada', now(), 'esai', esai);
end $$;
revoke all on function public.cbt_siswa_kumpulkan(text, text, text, text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.cbt_siswa_kumpulkan(text, text, text, text, uuid, jsonb) to service_role;

create or replace function public.cbt_siswa_pelanggaran(p_nis text, p_token text, p_grade text, p_source text, p_exam_id uuid, p_jenis text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; n integer; v_hp jsonb; v_hp_status text;
begin
  select * into r from public.cbt_siswa_penugasan(p_nis, p_token, p_grade, p_source, p_exam_id);
  if p_source = 'cbt' then
    -- 0167: sesudah dihentikan paksa tidak ada pelanggaran baru yang dicatat.
    select a.status into v_hp_status from public.exam_assignments a where a.id = r.aid for update;
    r.astatus := coalesce(v_hp_status, r.astatus);
    v_hp := public.cbt_henti_paksa_aktif(r.aid);
    if v_hp is not null then
      return jsonb_build_object('pelanggaran', 0, 'dihentikanPaksa', true,
        'kategori', v_hp ->> 'kategori', 'alasan', v_hp ->> 'alasan',
        'dihentikanPada', v_hp ->> 'dihentikanPada');
    end if;
  end if;
  if r.astatus not in ('berlangsung', 'terkunci') then return jsonb_build_object('pelanggaran', 0); end if;
  if p_jenis not in ('pindah_tab', 'alt_tab', 'tutup_browser') then p_jenis := 'pindah_tab'; end if;
  select count(*) + 1 into n from public.cbt_pelanggaran_v v where v.source = p_source and v.assignment_id = r.aid;
  if n > 3 then return jsonb_build_object('pelanggaran', 3); end if;
  if p_source = 'cbt' then
    insert into public.exam_violations (assignment_id, violation_type, occurrence, locked) values (r.aid, p_jenis, n, true);
    if n >= 3 then update public.exam_assignments set status = 'terkunci' where id = r.aid and status = 'berlangsung'; end if;
  else
    insert into public.ujian_harian_violations (assignment_id, violation_type, occurrence, locked) values (r.aid, p_jenis, n, true);
    if n >= 3 then update public.ujian_harian_assignments set status = 'terkunci' where id = r.aid and status = 'berlangsung'; end if;
  end if;
  return jsonb_build_object('pelanggaran', n);
end $$;
revoke all on function public.cbt_siswa_pelanggaran(text, text, text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.cbt_siswa_pelanggaran(text, text, text, text, uuid, text) to service_role;

notify pgrst, 'reload schema';
