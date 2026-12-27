-- 0192: Nilai Manual CBT — jalan resmi menetapkan nilai akhir penugasan CBT
-- selesai tanpa mengarang jawaban dan tanpa ujian ulang.
--
-- Kasus pemicu (27 Des 2026): jawaban susulan PAI MUHAMMAD RIO ALFITRI
-- (X TKJ 3, 16 Des) tidak pernah tersimpan karena bug auto-close yang sudah
-- diperbaiki 0191. Nilai PAS manual di Agenda tidak mengubah data Nilai
-- Siswa CBT (tetap 0 Remedial), jadi nilai manual harus hidup di penugasan
-- CBT itu sendiri: rekap Nilai Siswa, hasil siswa, nilai orang tua, dan
-- sinkron Agenda PTS/PAS membaca angka yang sama.
--
-- Aturan:
-- - Hanya penugasan CBT berstatus selesai. Sumber ujian_harian (LMS) tidak
--   diubah migrasi ini.
-- - Yang boleh isi/ubah/hapus: Superadmin, pemegang izin ubah Nilai Siswa
--   (cbt_izin_nilai 'ubah'), atau pengampu ujian (cbt_pengampu_ujian:
--   pemilik bank / pengampu jadwal / guru produktif / wali rombel).
--   Bukan user_metadata.role.
-- - Alasan wajib (min. 5 karakter) untuk isi maupun hapus; tercatat di
--   activity_logs beserta nilai lama -> baru.
-- - Hapus nilai manual = kembali ke hitungan jawaban tersimpan, Agenda
--   ikut kembali lewat sinkron yang sama.
-- - Jawaban siswa tidak disentuh sama sekali; Detail Jawaban tetap
--   menampilkan jawaban apa adanya.
-- Aman dijalankan ulang. Terapkan setelah 0191.

alter table public.exam_assignments
  add column if not exists nilai_manual numeric(5,2)
    check (nilai_manual is null or (nilai_manual >= 0 and nilai_manual <= 100)),
  add column if not exists nilai_manual_alasan text,
  add column if not exists nilai_manual_oleh uuid,
  add column if not exists nilai_manual_pada timestamptz;

comment on column public.exam_assignments.nilai_manual is
  'Nilai akhir manual (0192): menimpa hitungan jawaban di rekap/hasil/sinkron Agenda. Null = hitungan jawaban.';
comment on column public.exam_assignments.nilai_manual_alasan is
  'Alasan wajib nilai manual (0192), tampil ke admin/guru di Nilai Siswa dan Detail Jawaban.';

-- Isi/ubah/hapus nilai manual satu penugasan CBT. p_nilai null = hapus.
create or replace function public.cbt_set_nilai_manual(p_assignment_id uuid, p_nilai numeric, p_alasan text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_exam_id uuid;
  v_student_id uuid;
  v_status text;
  v_jenjang text;
  v_nama text;
  v_mapel text;
  v_manual_lama numeric;
  v_nilai_jawaban numeric;
  v_nilai_baru numeric;
  v_alasan text := btrim(coalesce(p_alasan, ''));
  v_aktor_nama text;
  v_aktor_peran text;
begin
  if not public.is_staff() then raise exception 'Akses staf diperlukan.'; end if;
  if length(v_alasan) < 5 then raise exception 'Alasan nilai manual wajib diisi (minimal 5 karakter).'; end if;
  if p_nilai is not null and (p_nilai < 0 or p_nilai > 100) then
    raise exception 'Nilai manual harus 0 sampai 100.';
  end if;

  select a.exam_id, a.student_id, a.status, e.grade, st.name, sub.name, a.nilai_manual
    into v_exam_id, v_student_id, v_status, v_jenjang, v_nama, v_mapel, v_manual_lama
    from public.exam_assignments a
    join public.exams e on e.id = a.exam_id
    join public.students st on st.id = a.student_id
    left join public.subjects sub on sub.id = e.subject_id
    where a.id = p_assignment_id;
  if v_exam_id is null then raise exception 'Penugasan tidak ditemukan.'; end if;
  if v_status <> 'selesai' then raise exception 'Nilai manual hanya untuk penugasan yang sudah selesai.'; end if;

  if not (public.app_is_superadmin()
          or public.cbt_izin_nilai('cbt', v_jenjang, 'ubah')
          or public.cbt_pengampu_ujian('cbt', v_exam_id)) then
    raise exception 'Peran Anda tidak berhak menetapkan nilai manual ujian ini.';
  end if;

  select least(100, round(coalesce(sum(w.score), 0), 1)) into v_nilai_jawaban
    from public.exam_answers w where w.assignment_id = p_assignment_id;
  v_nilai_baru := case when p_nilai is null then null else round(p_nilai, 2) end;

  update public.exam_assignments
     set nilai_manual = v_nilai_baru,
         nilai_manual_alasan = case when v_nilai_baru is null then null else v_alasan end,
         nilai_manual_oleh = case when v_nilai_baru is null then null else auth.uid() end,
         nilai_manual_pada = case when v_nilai_baru is null then null else now() end
   where id = p_assignment_id;

  -- Agenda PTS/PAS mengikuti angka yang sama (trigger penugasan di bawah
  -- juga memicunya; panggilan eksplisit ini memastikan sinkron walau
  -- trigger lama belum terganti, dan idempoten).
  perform public.cbt_sinkron_pts_pas(v_exam_id, array[p_assignment_id]);

  select coalesce(t.name, pr.name, pr.email, ''), coalesce(pr.role, '')
    into v_aktor_nama, v_aktor_peran
    from (select 1) satu
    left join public.teachers t on t.user_id = auth.uid()
    left join public.profiles pr on pr.id = auth.uid();

  insert into public.activity_logs (actor_id, actor_name, actor_role, modul, aksi, tingkat, detail, jenjang)
  values (
    auth.uid(), v_aktor_nama, v_aktor_peran, 'Manajemen CBT',
    case when v_nilai_baru is null then 'Hapus Nilai Manual' else 'Nilai Manual' end,
    'info',
    left(format('%s (%s): nilai akhir %s -> %s. Alasan: %s',
      v_nama, coalesce(v_mapel, 'CBT'),
      coalesce(v_manual_lama, v_nilai_jawaban)::text,
      coalesce(v_nilai_baru, v_nilai_jawaban)::text,
      v_alasan), 300),
    v_jenjang
  );

  return jsonb_build_object(
    'nilaiManual', v_nilai_baru,
    'alasanManual', case when v_nilai_baru is null then null else v_alasan end,
    'nilaiJawaban', v_nilai_jawaban,
    'nilai', coalesce(v_nilai_baru, v_nilai_jawaban)
  );
end $$;
revoke all on function public.cbt_set_nilai_manual(uuid, numeric, text) from public, anon;
grant execute on function public.cbt_set_nilai_manual(uuid, numeric, text) to authenticated;

-- Rekap Nilai Siswa: nilai akhir = nilai manual bila ada (CBT saja).
-- nilaiJawaban = hitungan jawaban murni, untuk pembanding admin.
-- Isi selain itu persis definisi live sebelum 0192.
create or replace function public.cbt_rekap_nilai(p_source text, p_exam_ids uuid[])
returns jsonb
language plpgsql security definer set search_path = public as $$
declare s uuid;
begin
  if not public.is_staff() then raise exception 'Akses staf diperlukan.'; end if;
  if p_source not in ('cbt', 'ujian_harian') then raise exception 'Sumber ujian tidak valid.'; end if;
  for s in
    select distinct a.student_id from public.cbt_penugasan_v a
    where a.source = p_source and a.exam_id = any(p_exam_ids) and a.status in ('berlangsung', 'terkunci') and a.started_at is not null
  loop
    perform public.cbt_tutup_penugasan_lewat(s);
  end loop;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id, 'examId', a.exam_id, 'studentId', a.student_id,
      'nama', st.name, 'nis', st.nis, 'nisn', st.nisn,
      'status', a.status, 'submittedAt', a.submitted_at, 'totalSoal', u.total,
      'objektif', round(j.objektif, 2), 'esai', round(j.esai, 2), 'esaiSoal', j.esai_soal, 'menunggu', j.menunggu,
      'nilaiManual', ea.nilai_manual, 'alasanManual', ea.nilai_manual_alasan,
      'nilaiJawaban', case when a.status = 'selesai' then least(100, round(j.skor, 1)) end,
      'nilai', case when a.status = 'selesai' then coalesce(ea.nilai_manual, least(100, round(j.skor, 1))) end
    ) order by st.name)
    from public.cbt_penugasan_v a
    join (select v.id, public.cbt_jumlah_soal(v.source, v.id, v.question_bank_id) as total
          from public.cbt_ujian_v v where v.source = p_source and v.id = any(p_exam_ids)) u on u.id = a.exam_id
    join public.students st on st.id = a.student_id
    left join public.exam_assignments ea on a.source = 'cbt' and ea.id = a.id
    cross join lateral (
      select coalesce(sum(w.score), 0) as skor,
             coalesce(sum(w.score) filter (where q.type is distinct from 'Esai'), 0) as objektif,
             coalesce(sum(w.score) filter (where q.type = 'Esai'), 0) as esai,
             count(*) filter (where q.type = 'Esai') as esai_soal,
             count(*) filter (where w.score is null) as menunggu
      from public.cbt_jawaban_v w
      left join (select 'cbt'::text as src, id, type from public.questions
                 union all select 'ujian_harian', id, type from public.ujian_harian_questions) q
        on q.src = w.source and q.id = w.question_id
      where w.source = a.source and w.assignment_id = a.id
    ) j
    where a.source = p_source and a.exam_id = any(p_exam_ids)
  ), '[]'::jsonb);
end $$;
revoke all on function public.cbt_rekap_nilai(text, uuid[]) from public, anon;
grant execute on function public.cbt_rekap_nilai(text, uuid[]) to authenticated;

-- Nilai orang tua: nilai akhir manual tampil tanpa penanda manual.
create or replace function public.parent_nilai(p_student_id uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare hari_ini date := (now() at time zone 'Asia/Jakarta')::date;
begin
  perform public.cbt_tutup_penugasan_lewat(p_student_id);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', x.id, 'jenis', x.jenis, 'mulai', x.starts_at,
      'mapelId', case when x.buka then x.subject_id end,
      'mapel', case when x.buka then x.mapel end,
      'selesai', x.astatus = 'selesai',
      'tidakIkut', x.astatus = 'belum_mulai' and x.starts_at + x.duration_minutes * interval '1 minute' < now(),
      'ditahan', x.ditahan and x.astatus = 'selesai',
      'total', x.total,
      'benar', case when not x.ditahan then x.benar end,
      'menunggu', case when not x.ditahan then case when x.nilai_manual is not null then 0 else x.menunggu end end,
      'nilai', case when x.astatus = 'selesai' and not x.ditahan then coalesce(x.nilai_manual, least(100, round(x.skor, 1))) end
    ) order by x.starts_at desc)
    from (
      select u.id, u.jenis, u.subject_id, sub.name as mapel, u.starts_at, u.duration_minutes, a.status as astatus,
             ea.nilai_manual,
             (u.jenis in ('harian', 'pr') or (u.starts_at at time zone 'Asia/Jakarta')::date - 2 <= hari_ini) as buka,
             (u.jenis in ('tengah_semester', 'akhir') and max(u.starts_at + u.duration_minutes * interval '1 minute') over (
               partition by u.jenis, public.ujian_harian_semester(u.starts_at),
                 extract(year from (u.starts_at at time zone 'Asia/Jakarta') - interval '6 month')
             ) + interval '5 minute' > now()) as ditahan,
             t.total, j.skor, j.menunggu, j.benar
      from public.cbt_penugasan_v a
      join public.cbt_ujian_v u on u.source = a.source and u.id = a.exam_id
      left join public.subjects sub on sub.id = u.subject_id
      left join public.exam_assignments ea on a.source = 'cbt' and ea.id = a.id
      cross join lateral (select public.cbt_jumlah_soal(u.source, u.id, u.question_bank_id) as total) t
      cross join lateral (
        select coalesce(sum(w.score), 0) as skor,
               count(*) filter (where w.score is null) as menunggu,
               count(*) filter (where w.score is not null and t.total > 0 and w.score >= round(100.0 / t.total, 2) / 2) as benar
        from public.cbt_jawaban_v w where w.source = a.source and w.assignment_id = a.id
      ) j
      where a.student_id = p_student_id and u.status not in ('draf', 'dibatalkan')
      order by u.starts_at desc
      limit 200
    ) x
  ), '[]'::jsonb);
end $$;

-- Hasil di aplikasi siswa: nilai manual menimpa hitungan jawaban.
create or replace function public.cbt_siswa_hasil(p_nis text, p_token text, p_grade text, p_source text, p_exam_id uuid, p_esai jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; total integer; bobot numeric; dijawab integer; benar integer; menunggu integer; nilai numeric; v_manual numeric;
begin
  select * into r from public.cbt_siswa_penugasan(p_nis, p_token, p_grade, p_source, p_exam_id);
  if r.astatus <> 'selesai' then raise exception 'Ujian belum dikumpulkan.'; end if;
  total := public.cbt_jumlah_soal(p_source, p_exam_id, r.bank_id);
  bobot := case when total > 0 then 100.0 / total else 0 end;

  if jsonb_typeof(p_esai) = 'array' and jsonb_array_length(p_esai) > 0 then
    if p_source = 'cbt' then
      update public.exam_answers a
        set score = round(bobot * least(1, greatest(0, (e->>'skor')::numeric)), 2)
        from jsonb_array_elements(p_esai) e, public.questions q
        where a.assignment_id = r.aid and a.question_id = (e->>'q')::uuid and q.id = a.question_id and q.type = 'Esai' and nullif(btrim(q.jawaban_pasti), '') is null;
    else
      update public.ujian_harian_answers a
        set score = round(bobot * least(1, greatest(0, (e->>'skor')::numeric)), 2)
        from jsonb_array_elements(p_esai) e, public.ujian_harian_questions q
        where a.assignment_id = r.aid and a.question_id = (e->>'q')::uuid and q.id = a.question_id and q.type = 'Esai' and nullif(btrim(q.jawaban_pasti), '') is null;
    end if;
  end if;

  if p_source = 'cbt' then
    select count(*), count(*) filter (where w.score is not null and w.score >= round(bobot, 2) / 2), count(*) filter (where w.score is null),
           least(100, round(coalesce(sum(w.score), 0), 1))
      into dijawab, benar, menunggu, nilai
      from public.exam_answers w where w.assignment_id = r.aid;
    select a.nilai_manual into v_manual from public.exam_assignments a where a.id = r.aid;
  else
    select count(*), count(*) filter (where w.score is not null and w.score >= round(bobot, 2) / 2), count(*) filter (where w.score is null),
           least(100, round(coalesce(sum(w.score), 0), 1))
      into dijawab, benar, menunggu, nilai
      from public.ujian_harian_answers w where w.assignment_id = r.aid;
  end if;
  if v_manual is not null then
    nilai := v_manual;
    menunggu := 0;
  end if;
  return jsonb_build_object('total', total, 'dijawab', dijawab, 'benar', benar, 'menunggu', menunggu,
    'salah', greatest(0, total - benar - menunggu), 'kosong', greatest(0, total - dijawab), 'nilai', nilai);
end $$;

-- Sinkron Agenda PTS/PAS: nilai manual adalah angka yang mengalir.
-- Baris Agenda yang sudah diubah manual guru di Agenda tetap dilindungi
-- aturan lama (diubah_manual): sinkron hanya memperbarui nilai_awal-nya.
create or replace function public.cbt_sinkron_pts_pas(p_exam_id uuid, p_assignment_ids uuid[] default null::uuid[])
returns void
language plpgsql security definer set search_path = public as $$
declare u record;
begin
  if exists (select 1 from public.exams e join public.subjects s on s.id = e.subject_id where e.id = p_exam_id and s.produktif_paket is not null) then
    perform public.cbt_sinkron_produktif(p_exam_id, p_assignment_ids);
    return;
  end if;
  select e.id, e.class_id, e.subject_id, e.created_by, e.status,
         case e.jenis when 'tengah_semester' then 'pts' when 'akhir' then 'pas' end as jenis_nilai,
         public.ujian_harian_semester(e.starts_at) as semester, c.academic_year
    into u from public.exams e join public.classes c on c.id = e.class_id where e.id = p_exam_id;
  if not found or u.jenis_nilai is null then return; end if;

  perform set_config('app.sinkron_cbt', '1', true);
  begin
    with nilai as (
      select a.student_id, a.status,
             least(100, round(coalesce(a.nilai_manual, coalesce(sum(w.score), 0))))::int as nilai,
             case when a.nilai_manual is not null then 0
                  else count(w.id) filter (where w.score is null) end as menunggu
      from public.exam_assignments a
      join public.students s on s.id = a.student_id and s.class_id = u.class_id and s.active
      left join public.exam_answers w on w.assignment_id = a.id
      where a.exam_id = u.id and (p_assignment_ids is null or a.id = any(p_assignment_ids))
      group by a.student_id, a.status, a.nilai_manual
    ),
    target as (
      select b.id as buku_id, n.student_id as siswa_id, n.nilai::text as nilai, coalesce(auth.uid(), t.user_id, u.created_by) as oleh
      from nilai n
      join public.agenda_buku b on b.kelas_id = u.class_id and b.mapel_id = u.subject_id and b.semester = u.semester and b.tahun_ajaran = u.academic_year
      left join public.teachers t on t.id = b.guru_id
      where n.status = 'selesai' and n.menunggu = 0 and u.status not in ('draf', 'dibatalkan')
        and coalesce(auth.uid(), t.user_id, u.created_by) is not null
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
    raise warning 'Sinkron nilai PTS/PAS ujian % gagal: %', p_exam_id, sqlerrm;
  end;
  perform set_config('app.sinkron_cbt', '', true);
end $$;

-- Sinkron Produktif: nilai manual satu ujian berlaku sama untuk tiap buku
-- sub mapel paket itu (satu angka, sama seperti rekap).
create or replace function public.cbt_sinkron_produktif(p_exam_id uuid, p_assignment_ids uuid[] default null::uuid[])
returns void
language plpgsql security definer set search_path = public as $$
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

  -- Buku sub mapel dibuat sebelum sinkron (0159: hanya bila belum ada buku
  -- kelas+sub mapel itu, agar nilai manual guru di buku lama tidak yatim).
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
      select a.id as aid, a.student_id, a.status, coalesce(sum(w.score), 0) as skor, a.nilai_manual,
             case when a.nilai_manual is not null then 0
                  else count(w.id) filter (where w.score is null) end as menunggu
      from public.exam_assignments a
      join public.students st on st.id = a.student_id and st.class_id = u.class_id and st.active
      left join public.exam_answers w on w.assignment_id = a.id
      where a.exam_id = u.id and (p_assignment_ids is null or a.id = any(p_assignment_ids))
      group by a.id, a.student_id, a.status, a.nilai_manual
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
             least(100, round(coalesce(si.nilai_manual,
               case when sb.n = 0 then si.skor
                    else coalesce(ss.skor, 0) * (select n from total) / sb.n end)))::int as nilai
      from siswa si
      cross join sub sb
      left join skor_sub ss on ss.aid = si.aid and ss.sub_mapel_id = sb.mapel_id
    ),
    target as (
      -- 0175: oleh tidak boleh null. Rantai: pelaku -> guru buku -> pengampu
      -- sub mapel -> wali kelas -> pembuat ujian -> Superadmin.
      select b.id as buku_id, n.student_id as siswa_id, n.nilai::text as nilai,
             coalesce(auth.uid(), t.user_id, tp.user_id, u.wali_user_id, u.created_by, u.superadmin_id) as oleh
      from nilai n
      -- 0159: satu buku tujuan per kelas+sub mapel; utamakan buku pengampu.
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
end $$;

-- Perubahan nilai manual ikut memicu sinkron Agenda (sebelumnya hanya
-- perubahan status penugasan).
create or replace function public.cbt_trg_sinkron_pts_pas_penugasan()
returns trigger
language plpgsql security definer set search_path = public as $$
declare x record;
begin
  for x in
    select b.exam_id, array_agg(b.id) as ids from baru b join lama l on l.id = b.id
    join public.exams e on e.id = b.exam_id and e.jenis in ('tengah_semester', 'akhir')
    where b.status is distinct from l.status
       or b.nilai_manual is distinct from l.nilai_manual
    group by b.exam_id
  loop
    perform public.cbt_sinkron_pts_pas(x.exam_id, x.ids);
  end loop;
  return null;
end $$;

notify pgrst, 'reload schema';

-- Verifikasi sesudah run (harus 4 kolom + fungsi set nilai manual):
-- select column_name from information_schema.columns
--  where table_name = 'exam_assignments' and column_name like 'nilai_manual%';
-- select proname from pg_proc where proname = 'cbt_set_nilai_manual';
