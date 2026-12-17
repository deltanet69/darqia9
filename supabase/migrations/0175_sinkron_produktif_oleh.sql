-- 0175: nilai Produktif 1 & 2 masuk agenda -> leger + rapor.
-- Akar (17 Des 2026): cbt_sinkron_produktif menyaring target dengan
-- coalesce(auth.uid(), guru buku, exams.created_by) is not null, padahal buku
-- sub mapel mayoritas tanpa guru (26 dari 60 berguru; X TKJ 1 ketiganya tanpa
-- guru), semua 34 ujian Produktif created_by kosong, dan auth.uid() kosong di
-- jalur kumpul siswa. Hasilnya nol baris agenda_nilai sub mapel di semua kelas,
-- kolom kejuruan leger/rapor kosong walau nilai CBT ada.
-- Fix: rantai oleh diperpanjang ke pengampu sub mapel, wali kelas, Superadmin;
-- lalu backfill sinkron semua ujian Produktif PTS/PAS yang sudah berjalan.
-- Nilai manual guru tetap menang (on conflict lama), aman dijalankan ulang.

CREATE OR REPLACE FUNCTION public.cbt_sinkron_produktif(p_exam_id uuid, p_assignment_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare u record;
begin
  select e.id, e.class_id, e.status, e.created_by, e.question_bank_id, s.produktif_paket as paket,
         case e.jenis when 'tengah_semester' then 'pts' when 'akhir' then 'pas' end as jenis_nilai,
         public.ujian_harian_semester(e.starts_at) as semester, c.academic_year,
         (select wt.user_id from public.teachers wt where wt.id = c.homeroom_teacher_id) as wali_user_id,
         (select pr.id from public.profiles pr where pr.role = 'superadmin' order by pr.id limit 1) as superadmin_id
    into u from public.exams e join public.subjects s on s.id = e.subject_id join public.classes c on c.id = e.class_id
    where e.id = p_exam_id;
  if not found or u.paket is null or u.jenis_nilai is null or u.semester is null then return; end if;

  -- Buku sub mapel dibuat sebelum sinkron dimulai, termasuk sub mapel yang
  -- belum punya guru. 0159: hanya bila belum ada buku kelas+sub mapel itu,
  -- supaya pengampu yang diisi belakangan tidak melahirkan buku kedua dan
  -- nilai manual guru di buku lama tidak yatim.
  insert into public.agenda_buku (guru_id, mapel_id, kelas_id, semester, tahun_ajaran)
  select p.guru_id, p.mapel_id, p.kelas_id, u.semester, u.academic_year
  from public.produktif_sub_mapel p
  where p.kelas_id = u.class_id and p.paket = u.paket
    and not exists (
      select 1
      from public.agenda_buku b_ada
      where b_ada.kelas_id = p.kelas_id
        and b_ada.mapel_id = p.mapel_id
        and b_ada.semester = u.semester
        and b_ada.tahun_ajaran = u.academic_year
    )
  on conflict do nothing;

  perform set_config('app.sinkron_cbt', '1', true);
  begin
    with soal as (
      select q.id, q.sub_mapel_id from public.questions q
      where q.bank_id = u.question_bank_id
        and (not exists (select 1 from public.exam_questions where exam_id = u.id)
             or exists (select 1 from public.exam_questions eq where eq.exam_id = u.id and eq.question_id = q.id))
    ),
    total as (select count(*)::numeric as n from soal),
    sub as (
      select p.mapel_id, p.guru_id, count(s.id)::numeric as n
      from public.produktif_sub_mapel p left join soal s on s.sub_mapel_id = p.mapel_id
      where p.kelas_id = u.class_id and p.paket = u.paket
      group by p.mapel_id, p.guru_id
    ),
    siswa as (
      select a.id as aid, a.student_id, a.status, coalesce(sum(w.score), 0) as skor,
             count(w.id) filter (where w.score is null) as menunggu
      from public.exam_assignments a
      join public.students st on st.id = a.student_id and st.class_id = u.class_id and st.active
      left join public.exam_answers w on w.assignment_id = a.id
      where a.exam_id = u.id and (p_assignment_ids is null or a.id = any(p_assignment_ids))
      group by a.id, a.student_id, a.status
    ),
    skor_sub as (
      select a.id as aid, s.sub_mapel_id, sum(w.score) as skor
      from public.exam_assignments a
      join public.exam_answers w on w.assignment_id = a.id
      join soal s on s.id = w.question_id
      where a.exam_id = u.id and s.sub_mapel_id is not null and (p_assignment_ids is null or a.id = any(p_assignment_ids))
      group by a.id, s.sub_mapel_id
    ),
    nilai as (
      select si.student_id, si.status, si.menunggu, sb.mapel_id, sb.guru_id,
             least(100, round(case when sb.n = 0 then si.skor
                                   else coalesce(ss.skor, 0) * (select n from total) / sb.n end))::int as nilai
      from siswa si
      cross join sub sb
      left join skor_sub ss on ss.aid = si.aid and ss.sub_mapel_id = sb.mapel_id
    ),
    target as (
      -- 0175: oleh tidak boleh null. Buku sub mapel sering tanpa guru (0159
      -- mempertahankan buku lama), ujian produktif tanpa created_by, dan
      -- auth.uid() kosong di jalur kumpul siswa -> target lama tersaring habis
      -- oleh syarat oleh-not-null di bawah, nilai Produktif tidak pernah masuk
      -- agenda/raport/leger. Rantai: pelaku -> guru buku -> pengampu sub mapel
      -- -> wali kelas -> pembuat ujian -> Superadmin.
      select b.id as buku_id, n.student_id as siswa_id, n.nilai::text as nilai,
             coalesce(auth.uid(), t.user_id, tp.user_id, u.wali_user_id, u.created_by, u.superadmin_id) as oleh
      from nilai n
      -- 0159: satu buku tujuan per kelas+sub mapel; utamakan buku milik
      -- pengampu, lalu buku berguru, lalu yang paling lama.
      join lateral (
        select b2.id, b2.guru_id
        from public.agenda_buku b2
        where b2.kelas_id = u.class_id
          and b2.mapel_id = n.mapel_id
          and b2.semester = u.semester
          and b2.tahun_ajaran = u.academic_year
        order by (b2.guru_id is not distinct from n.guru_id) desc,
                 (b2.guru_id is not null) desc,
                 b2.created_at
        limit 1
      ) b on true
      left join public.teachers t on t.id = b.guru_id
      left join public.teachers tp on tp.id = n.guru_id
      where n.status = 'selesai' and n.menunggu = 0 and u.status not in ('draf', 'dibatalkan')
        and coalesce(auth.uid(), t.user_id, tp.user_id, u.wali_user_id, u.created_by, u.superadmin_id) is not null
    ),
    lepas as (
      update public.agenda_nilai an
      set nilai_awal = null, sumber_exam_id = null
      where an.sumber_exam_id = u.id and an.diubah_manual
        and (p_assignment_ids is null or an.siswa_id in (select student_id from public.exam_assignments where id = any(p_assignment_ids)))
        and not exists (select 1 from target x where x.buku_id = an.buku_id and x.siswa_id = an.siswa_id and an.jenis = u.jenis_nilai)
    ),
    hapus as (
      delete from public.agenda_nilai an
      where an.sumber_exam_id = u.id and not an.diubah_manual
        and (p_assignment_ids is null or an.siswa_id in (select student_id from public.exam_assignments where id = any(p_assignment_ids)))
        and not exists (select 1 from target x where x.buku_id = an.buku_id and x.siswa_id = an.siswa_id and an.jenis = u.jenis_nilai)
    )
    insert into public.agenda_nilai as lama (buku_id, siswa_id, jenis, nomor, nilai, nilai_awal, updated_by, sumber_exam_id)
    select buku_id, siswa_id, u.jenis_nilai, null, nilai, nilai, oleh, u.id from target
    on conflict (buku_id, siswa_id, jenis, nomor) do update
      set nilai = case when lama.diubah_manual then lama.nilai else excluded.nilai end,
          nilai_awal = excluded.nilai_awal,
          updated_by = excluded.updated_by,
          sumber_exam_id = excluded.sumber_exam_id;
  exception when others then
    raise warning 'Sinkron nilai produktif ujian % gagal: %', p_exam_id, sqlerrm;
  end;
  perform set_config('app.sinkron_cbt', '', true);
end $function$;

-- Backfill: sinkron ulang semua ujian Produktif tengah/akhir semester yang
-- sudah ada supaya nilai yang telanjur selesai ikut masuk agenda/rapor/leger.
do $$
declare e record;
begin
  for e in
    select ex.id from public.exams ex
    join public.subjects s on s.id = ex.subject_id
    where s.produktif_paket is not null
      and ex.jenis in ('tengah_semester', 'akhir')
      and ex.status not in ('draf', 'dibatalkan')
  loop
    perform public.cbt_sinkron_produktif(e.id);
  end loop;
end $$;

-- Cek sesudah jalan: agenda_nilai jenis pas untuk buku sub mapel produktif
-- terisi per kelas; leger + pratinjau rapor kolom kejuruan tidak kosong lagi.
