-- 0189: Master mapel SMP III/IV terpisah + Agenda Mengajar hanya mapel sah
-- (keputusan user 26 Des 2026).
--
-- III. Muatan Unggulan = mapel aktif (Unggul Bahasa, ICT, Unggul Tahfidz),
-- input nilai di Agenda Mengajar, hanya tampil bila terjadwal di rombel.
-- IV. Kelompok Muatan Lokal = bukan mapel aktif (Ubudiyah, Yanbu'a Tahsin
-- Al-Qur'an, Unggul Tahfidz Qur'an, Unggul Office, Unggul Bahasa), master
-- sendiri-sendiri, input nilai hanya manual di Leger (raport_mulok).
-- Tidak ada subjek berkategori ganda Muatan Keunggulan + Kelompok Muatan
-- Lokal.
--
-- URUTAN RUN (user yang menjalankan, di Supabase SQL Editor):
--   1. File ini (0189).
--   2. File snapshot nilai IV (di luar repo, berisi UUID siswa):
--      snapshot-nilai-iv-smp-2026-2027-semester1.sql
--      WAJIB sebelum deploy kode baru, agar nilai IV yang sekarang tampil
--      dari fallback Agenda tidak kosong sesudah fallback dicabut.
--      Snapshot memakai kunci baru "Unggul Tahfidz Qur'an", jadi file ini
--      harus jalan lebih dulu (constraint nama item diperbarui di sini).
--   3. Deploy kode baru sesudah tes dev lulus.
-- Kode baru aman dibaca sebelum file ini jalan (nama lama "English Club"/
-- "Tahfidzul Qur'an" tetap dikenali III, kunci lama raport_mulok tetap
-- terbaca, kategori tambahan lama diabaikan, peran_buku belum ada =
-- semua buku utama), tetapi saringan Agenda + simpan nilai IV
-- "Unggul Tahfidz Qur'an" di Leger baru bekerja sesudah file ini.
-- Idempoten: aman dijalankan ulang. Tidak menghapus buku/nilai lama;
-- buku tidak sah dan buku Mulok hanya disembunyikan dari Agenda.

begin;

-- ---------------------------------------------------------------------
-- 1. Master III: rename English Club -> Unggul Bahasa (ID subjek sama,
--    jadwal/bank soal/nilai tetap menunjuk subjek yang sama) dan cabut
--    kategori tambahan Kelompok Muatan Lokal dari UB + TAQA.
-- ---------------------------------------------------------------------
update public.subjects
set name = 'Unggul Bahasa',
    category = 'Muatan Keunggulan',
    category_tambahan = null,
    active = true
where code = 'UB' and grade = 'SMP';

-- TAQA nama live-nya "Tahfidzul Qur'an"; label resmi III "Unggul Tahfidz"
-- (keputusan user: tahfidz -> unggul tahfidz), ID subjek tetap sama.
update public.subjects
set name = 'Unggul Tahfidz',
    category = 'Muatan Keunggulan',
    category_tambahan = null,
    active = true
where code = 'TAQA' and grade = 'SMP';

-- ---------------------------------------------------------------------
-- 2. Master IV baru: Unggul Tahfidz Qur'an dan Unggul Bahasa sebagai subjek
--    Kelompok Muatan Lokal sendiri (kode beda dari UB/UB2 SMK).
--    Guard kode: bila kode sudah dipakai subjek lain, baris tidak
--    ditimpa; verifikasi di akhir file akan menunjukkan hasilnya.
-- ---------------------------------------------------------------------
insert into public.subjects (code, name, grade, category, category_tambahan, kkm, hours_per_week, active)
values
  ('TAQ4', 'Unggul Tahfidz Qur''an', 'SMP', 'Kelompok Muatan Lokal', null, 75, 0, true),
  ('UB4', 'Unggul Bahasa', 'SMP', 'Kelompok Muatan Lokal', null, 75, 0, true)
on conflict (code) do nothing;

-- ---------------------------------------------------------------------
-- 3. Kunci di DB: pasangan Muatan Keunggulan + Kelompok Muatan Lokal
--    tidak boleh digabungkan dalam satu subjek, dua arah.
-- ---------------------------------------------------------------------
alter table public.subjects
  drop constraint if exists subjects_keunggulan_mulok_terpisah;
alter table public.subjects
  add constraint subjects_keunggulan_mulok_terpisah
  check (not (
    (category = 'Muatan Keunggulan' and category_tambahan = 'Kelompok Muatan Lokal')
    or (category = 'Kelompok Muatan Lokal' and category_tambahan = 'Muatan Keunggulan')
  ));

-- ---------------------------------------------------------------------
-- 4. Kunci raport_mulok IV Tahfidz: "Tahfidz Al-Qur'an" (250 siswa
--    existing) di-rename jadi "Unggul Tahfidz Qur'an" (koreksi nama user
--    26 Des 2026). Constraint diperbarui menerima nama baru; nama lama
--    tetap diterima selama masa transisi agar snapshot lama tidak
--    ditolak, dan kode membaca kunci lama sebagai item yang sama.
--    Bila baris kunci baru sudah ada untuk siswa yang sama, baris baru
--    yang dipertahankan.
-- ---------------------------------------------------------------------
alter table public.raport_mulok
  drop constraint if exists raport_mulok_mulok_check;
alter table public.raport_mulok
  add constraint raport_mulok_mulok_check check (mulok in (
    'Tahsin Qur''an', 'Tahfidz Qur''an', 'Unggul Bahasa', 'Praktik Ibadah',
    'Ubudiyah', 'Tahsin Al-Qur''an', 'Unggul Tahfidz Qur''an', 'Unggul Office',
    'Tahfidz Al-Qur''an'
  ));

insert into public.raport_mulok (student_id, tahun_ajaran, semester, mulok, nilai)
select student_id, tahun_ajaran, semester, 'Unggul Tahfidz Qur''an', nilai
from public.raport_mulok
where mulok = 'Tahfidz Al-Qur''an'
on conflict (student_id, tahun_ajaran, semester, mulok) do nothing;

delete from public.raport_mulok
where mulok = 'Tahfidz Al-Qur''an';

-- ---------------------------------------------------------------------
-- 5. agenda_context: hanya mapel sah yang tampil.
--    - Pembuatan otomatis buku tanpa guru untuk semua mapel sejenjang
--      DIMATIKAN (sumber buku sampah: SMK 598 + SMP 34 tidak sah).
--    - Buku hanya dibuat dari jadwal aktif mapel aktif (Kelompok Muatan
--      Lokal bukan mapel aktif; Pramuka/Ekskul/Muhadoroh terjadwal
--      perilaku lamanya dipertahankan) dan pembagian sub mapel Produktif.
--    - Yang dikembalikan hanya buku sah: jadwal aktif kelas+mapel itu
--      atau pembagian sub mapel Produktif kelas itu. Buku tidak sah dan
--      buku Mulok disembunyikan, datanya tidak dihapus.
--    - Wali kelas melihat + bisa mengoreksi semua buku sah kelas
--      perwaliannya; guru mapel hanya bukunya; Superadmin semua buku sah.
--      (Hak koreksi wali juga dijaga RLS agenda_buku_ids_akses, tidak
--      diubah file ini.)
--    - peran_buku: utama = buku guru jadwal sekarang (atau pengampu sub
--      mapel Produktif); lama = buku dobel guru sebelumnya untuk
--      kelas+mapel yang sama, tetap dikembalikan agar bisa dibuka
--      (datanya ikut gabungan rapor) dan ditampilkan ber-badge
--      "+N buku lama" di UI.
-- ---------------------------------------------------------------------
drop function if exists public.agenda_context(text, smallint, text);

create function public.agenda_context(target_tahun_ajaran text, target_semester smallint, target_grade text default null)
returns table (
  buku_id uuid, guru_id uuid, guru_nama text, mapel_id uuid, mapel_nama text,
  kelas_id uuid, kelas_nama text, jenjang text, kkm smallint, semester smallint,
  tahun_ajaran text, pas_terbuka boolean, kehadiran_mulai_pertemuan smallint,
  peran_buku text
)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_super boolean := public.app_is_superadmin();
  v_guru uuid := public.agenda_current_teacher_id();
begin
  -- Buku dari jadwal aktif mapel aktif. Kelompok Muatan Lokal bukan mapel
  -- aktif (input hanya di Leger), kecuali Pramuka/Ekskul/Muhadoroh yang
  -- terjadwal seperti mapel dan perilaku lamanya dipertahankan.
  insert into public.agenda_buku (guru_id, mapel_id, kelas_id, semester, tahun_ajaran)
  select distinct cs.teacher_id, cs.subject_id, cs.class_id, target_semester, c.academic_year
  from public.class_schedules cs
  join public.classes c on c.id = cs.class_id
  join public.subjects s on s.id = cs.subject_id
  where cs.active
    and cs.teacher_id is not null
    and c.active
    and c.academic_year = target_tahun_ajaran
    and (target_grade is null or lower(c.grade) = lower(target_grade))
    and (v_super or cs.teacher_id = v_guru or c.homeroom_teacher_id = v_guru)
    and not (
      s.category = 'Kelompok Muatan Lokal'
      and lower(trim(s.name)) not in ('pramuka', 'ekskul')
      and s.name !~* 'muhad\w*roh'
    )
  on conflict do nothing;

  -- Buku sub mapel Produktif: satu buku per kelas+sub mapel+semester.
  -- 0159: guru jadwal mapel induk ikut memicu pembuatan buku kelasnya, dan
  -- buku baru tidak dibuat bila buku kelas+sub mapel itu sudah ada (apa pun
  -- pemiliknya), supaya tidak lahir buku dobel tanpa-guru vs pengampu.
  insert into public.agenda_buku (guru_id, mapel_id, kelas_id, semester, tahun_ajaran)
  select distinct p.guru_id, p.mapel_id, p.kelas_id, target_semester, c.academic_year
  from public.produktif_sub_mapel p
  join public.classes c on c.id = p.kelas_id
  where c.active
    and c.academic_year = target_tahun_ajaran
    and (target_grade is null or lower(c.grade) = lower(target_grade))
    and (
      v_super
      or p.guru_id = v_guru
      or c.homeroom_teacher_id = v_guru
      or exists (
        select 1
        from public.class_schedules cs_induk
        where cs_induk.active
          and cs_induk.class_id = p.kelas_id
          and cs_induk.subject_id = p.induk_mapel_id
          and cs_induk.teacher_id = v_guru
      )
    )
    and not exists (
      select 1
      from public.agenda_buku b_ada
      where b_ada.kelas_id = p.kelas_id
        and b_ada.mapel_id = p.mapel_id
        and b_ada.semester = target_semester
        and b_ada.tahun_ajaran = c.academic_year
    )
  on conflict do nothing;

  return query
  with sah as (
    select
      b.id,
      b.guru_id,
      -- 0159: buku sub mapel tanpa guru menampilkan nama guru mapel induknya.
      coalesce(t.name, (
        select t_induk.name
        from public.produktif_sub_mapel p_nama
        join public.class_schedules cs_nama
          on cs_nama.class_id = p_nama.kelas_id
         and cs_nama.subject_id = p_nama.induk_mapel_id
         and cs_nama.active
        join public.teachers t_induk on t_induk.id = cs_nama.teacher_id
        where p_nama.kelas_id = b.kelas_id
          and p_nama.mapel_id = b.mapel_id
        limit 1
      )) as guru_nama,
      b.mapel_id,
      s.name as mapel_nama,
      b.kelas_id,
      c.name as kelas_nama,
      c.grade as jenjang,
      s.kkm,
      b.semester,
      b.tahun_ajaran,
      b.kehadiran_mulai_pertemuan,
      -- Buku utama: guru jadwal sekarang didahulukan, lalu buku berguru,
      -- lalu yang paling lama dibuat (stabil antar muat ulang).
      row_number() over (
        partition by b.kelas_id, b.mapel_id
        order by
          (exists (
            select 1 from public.class_schedules cs_utama
            where cs_utama.active
              and cs_utama.class_id = b.kelas_id
              and cs_utama.subject_id = b.mapel_id
              and cs_utama.teacher_id = b.guru_id
          )) desc,
          (b.guru_id is not null) desc,
          b.created_at,
          b.id
      ) as urutan_buku
    from public.agenda_buku b
    left join public.teachers t on t.id = b.guru_id
    join public.subjects s on s.id = b.mapel_id
    join public.classes c on c.id = b.kelas_id
    where b.tahun_ajaran = target_tahun_ajaran
      and b.semester = target_semester
      and c.active
      and (target_grade is null or lower(c.grade) = lower(target_grade))
      -- Akses: Superadmin semua, guru hanya bukunya, wali semua buku
      -- kelas perwaliannya, pengampu sub mapel / guru induk Produktif.
      and (
        v_super
        or b.guru_id = v_guru
        or c.homeroom_teacher_id = v_guru
        or exists (
          select 1
          from public.produktif_sub_mapel p_akses
          where p_akses.kelas_id = b.kelas_id
            and p_akses.mapel_id = b.mapel_id
            and (
              p_akses.guru_id = v_guru
              or exists (
                select 1
                from public.class_schedules cs_akses
                where cs_akses.active
                  and cs_akses.class_id = p_akses.kelas_id
                  and cs_akses.subject_id = p_akses.induk_mapel_id
                  and cs_akses.teacher_id = v_guru
              )
            )
        )
      )
      and not public.produktif_buku_tersembunyi(b.kelas_id, b.mapel_id)
      -- Sah: sub mapel Produktif pembagian kelas itu, atau mapel aktif
      -- yang terjadwal aktif di kelas itu (guru buku boleh guru lama).
      and (
        exists (
          select 1 from public.produktif_sub_mapel p
          where p.kelas_id = b.kelas_id and p.mapel_id = b.mapel_id
        )
        or (
          not (
            s.category = 'Kelompok Muatan Lokal'
            and lower(trim(s.name)) not in ('pramuka', 'ekskul')
            and s.name !~* 'muhad\w*roh'
          )
          and exists (
            select 1
            from public.class_schedules cs
            where cs.active
              and cs.class_id = b.kelas_id
              and cs.subject_id = b.mapel_id
          )
        )
      )
  )
  select
    sah.id, sah.guru_id, sah.guru_nama, sah.mapel_id, sah.mapel_nama,
    sah.kelas_id, sah.kelas_nama, sah.jenjang, sah.kkm, sah.semester,
    sah.tahun_ajaran, true, sah.kehadiran_mulai_pertemuan,
    case when sah.urutan_buku = 1 then 'utama' else 'lama' end
  from sah
  order by sah.kelas_nama, sah.mapel_nama, sah.urutan_buku;
end;
$function$;

grant execute on function public.agenda_context(text, smallint, text) to authenticated;

commit;

-- ---------------------------------------------------------------------
-- Verifikasi (baca hasil query ini sesudah run):
--   dwi_kategori_harus_0        = 0
--   subjek_iv_baru_harus_2      = 2 (TAQ4 + UB4, SMP, Mulok, aktif)
--   english_club_harus_0        = 0
--   unggul_bahasa_iii           = 1 baris UB Keunggulan tanpa tambahan
--   kunci_tahfidz_lama_harus_0  = 0 (sudah jadi Unggul Tahfidz Qur'an)
--   agenda_tanpa_buku_sampah    = true (tidak ada blok auto-create
--                                 buku tanpa guru semua mapel sejenjang)
--   buku_sah_per_jenjang        = jumlah buku yang tampil di Agenda
--                                 Superadmin semester 1 tahun ajaran ini
-- ---------------------------------------------------------------------
select
  (select count(*) from public.subjects
    where (category = 'Muatan Keunggulan' and category_tambahan = 'Kelompok Muatan Lokal')
       or (category = 'Kelompok Muatan Lokal' and category_tambahan = 'Muatan Keunggulan')
  ) as dwi_kategori_harus_0,
  (select count(*) from public.subjects
    where code in ('TAQ4', 'UB4') and grade = 'SMP'
      and category = 'Kelompok Muatan Lokal' and active
  ) as subjek_iv_baru_harus_2,
  (select count(*) from public.subjects
    where grade = 'SMP' and lower(trim(name)) = 'english club'
  ) as english_club_harus_0,
  (select count(*) from public.subjects
    where code = 'UB' and grade = 'SMP' and name = 'Unggul Bahasa'
      and category = 'Muatan Keunggulan' and category_tambahan is null
  ) as unggul_bahasa_iii_harus_1,
  (select count(*) from public.subjects
    where code = 'TAQA' and grade = 'SMP' and name = 'Unggul Tahfidz'
      and category = 'Muatan Keunggulan' and category_tambahan is null
  ) as unggul_tahfidz_iii_harus_1,
  (select count(*) from public.raport_mulok
    where mulok = 'Tahfidz Al-Qur''an'
  ) as kunci_tahfidz_lama_harus_0,
  (select count(*) from public.raport_mulok
    where mulok = 'Unggul Tahfidz Qur''an' and tahun_ajaran = '2026/2027' and semester = 1
  ) as kunci_unggul_tahfidz_quran_sem1,
  (select pg_get_functiondef(p.oid) not like '%setiap kelas x mapel sejenjang%'
     and pg_get_functiondef(p.oid) like '%peran_buku%'
   from pg_proc p
   join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'agenda_context'
  ) as agenda_tanpa_buku_sampah;

select c.grade as jenjang, count(*) as buku_sah_tampil
from public.agenda_buku b
join public.classes c on c.id = b.kelas_id
join public.subjects s on s.id = b.mapel_id
where b.semester = 1
  and b.tahun_ajaran = c.academic_year
  and c.active
  and not public.produktif_buku_tersembunyi(b.kelas_id, b.mapel_id)
  and (
    exists (
      select 1 from public.produktif_sub_mapel p
      where p.kelas_id = b.kelas_id and p.mapel_id = b.mapel_id
    )
    or (
      not (
        s.category = 'Kelompok Muatan Lokal'
        and lower(trim(s.name)) not in ('pramuka', 'ekskul')
        and s.name !~* 'muhad\w*roh'
      )
      and exists (
        select 1 from public.class_schedules cs
        where cs.active and cs.class_id = b.kelas_id and cs.subject_id = b.mapel_id
      )
    )
  )
group by c.grade
order by c.grade;
