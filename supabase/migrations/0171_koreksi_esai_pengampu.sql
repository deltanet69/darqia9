-- 0171: Pengampu ujian boleh lihat Detail Jawaban + koreksi esai ujiannya sendiri.
-- Akar masalah: gerbang UI/RPC hanya izin global Nilai Siswa (results); wali_kelas
-- results/ubah=false (CBT+LMS) dan guru_pengajar LMS ubah=false, jadi esai bank mereka
-- sendiri tidak bisa dikoreksi. Sebaliknya cbt_koreksi_esai live terlalu longgar
-- (hanya is_staff + selesai) dan cbt_esai_penugasan hanya is_staff.
-- Gerbang baru ketiganya: staf + penugasan selesai + (izin Nilai Siswa sesuai aksi
-- ATAU pengampu ujian: pemilik bank, pengampu jadwal aktif kelas+mapel, guru produktif
-- sub mapel, atau wali rombel ujian). Isi fungsi selain gerbang persis definisi live/0168.
-- Aman dijalankan ulang. Terapkan setelah 0168.

-- Izin Nilai Siswa per aksi: generalisasi gerbang 0168. Baris sub-modul 'Modul/results'
-- bila ada; bila belum pernah disimpan, warisi izin modul utama (perilaku lengkapiSub
-- di aplikasi). Subjek penugasan RBAC bisa id pengguna auth atau id guru. Jenjang
-- penugasan harus mencakup jenjang ujian. Peran terkunci / Superadmin lolos.
create or replace function public.cbt_izin_nilai(p_source text, p_jenjang text, p_aksi text)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.app_is_superadmin() or exists (
    select 1
    from public.rbac_assignments ra
    join public.rbac_roles rr on rr.id = ra.peran_id
    left join public.rbac_permissions ps
      on ps.peran_id = rr.id
     and ps.modul = (case when p_source = 'ujian_harian' then 'LMS' else 'Manajemen CBT' end) || '/results'
    left join public.rbac_permissions pm
      on pm.peran_id = rr.id
     and pm.modul = (case when p_source = 'ujian_harian' then 'LMS' else 'Manajemen CBT' end)
    where (ra.subjek_id = (select auth.uid())::text
           or ra.subjek_id in (select t.id::text from public.teachers t where t.user_id = (select auth.uid())))
      and p_jenjang = any (ra.jenjang)
      and (rr.terkunci
           or case when ps.peran_id is not null
                   then coalesce(case when p_aksi = 'ubah' then ps.ubah else ps.lihat end, false)
                   else coalesce(case when p_aksi = 'ubah' then pm.ubah else pm.lihat end, false) end)
  )
$$;
revoke all on function public.cbt_izin_nilai(text, text, text) from public, anon;
grant execute on function public.cbt_izin_nilai(text, text, text) to authenticated;

-- Pengampu satu ujian untuk akun yang sedang login: pemilik bank soal ujian, pengampu
-- jadwal aktif kelas+mapel ujian, guru produktif sub mapel kelas itu (mapel ujian bisa
-- sub mapel, mapel induk, atau mapel paket Produktif 1/2), atau wali rombel ujian.
create or replace function public.cbt_pengampu_ujian(p_source text, p_exam_id uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.cbt_ujian_v u
    join public.teachers g on g.user_id = (select auth.uid())
    where u.source = p_source and u.id = p_exam_id
      and (
        exists (
          select 1 from public.question_banks b
          where p_source = 'cbt' and b.id = u.question_bank_id and b.owner_teacher_id = g.id
        )
        or exists (
          select 1 from public.ujian_harian_banks b
          where p_source = 'ujian_harian' and b.id = u.question_bank_id and b.owner_teacher_id = g.id
        )
        or exists (
          select 1 from public.class_schedules j
          where j.active and j.class_id = u.class_id and j.subject_id = u.subject_id and j.teacher_id = g.id
        )
        or exists (
          select 1 from public.produktif_sub_mapel psm
          where psm.kelas_id = u.class_id and psm.guru_id = g.id
            and (psm.mapel_id = u.subject_id
                 or psm.induk_mapel_id = u.subject_id
                 or exists (select 1 from public.subjects s
                            where s.id = u.subject_id and s.produktif_paket = psm.paket))
        )
        or exists (
          select 1 from public.classes c
          where c.id = u.class_id and c.homeroom_teacher_id = g.id
        )
      )
  )
$$;
revoke all on function public.cbt_pengampu_ujian(text, uuid) from public, anon;
grant execute on function public.cbt_pengampu_ujian(text, uuid) to authenticated;

create or replace function public.cbt_jawaban_penugasan(p_source text, p_assignment_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_exam_id uuid;
  v_bank_id uuid;
  v_status text;
  v_jenjang text;
  v_bobot numeric;
begin
  if p_source not in ('cbt', 'ujian_harian') then raise exception 'Sumber ujian tidak valid.'; end if;
  if not public.is_staff() then raise exception 'Akses staf diperlukan.'; end if;

  select a.exam_id, u.question_bank_id, a.status, u.grade
    into v_exam_id, v_bank_id, v_status, v_jenjang
    from public.cbt_penugasan_v a
    join public.cbt_ujian_v u on u.source = a.source and u.id = a.exam_id
    where a.source = p_source and a.id = p_assignment_id;
  if v_exam_id is null then raise exception 'Penugasan tidak ditemukan.'; end if;
  if v_status <> 'selesai' then raise exception 'Ujian siswa ini belum selesai.'; end if;

  -- Izin lihat Nilai Siswa (cbt_izin_nilai, sama seperti 0168) ATAU pengampu ujian ini
  -- (pemilik bank / pengampu jadwal / produktif / wali rombel, 0171).
  if not (public.cbt_izin_nilai(p_source, v_jenjang, 'lihat')
          or public.cbt_pengampu_ujian(p_source, v_exam_id)) then
    raise exception 'Peran Anda tidak memiliki izin lihat di Nilai Siswa.';
  end if;

  v_bobot := 100.0 / nullif(public.cbt_jumlah_soal(p_source, v_exam_id, v_bank_id), 0);

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'questionId', q.id,
      'nomor', q.number,
      'tipe', q.type,
      'pertanyaan', q.text,
      'imageUrl', q.image_url,
      'mediaType', q.media_type,
      'mediaUrl', q.media_url,
      'storyText', q.story_text,
      'isRtl', q.is_rtl,
      'isMultiSelect', q.is_multi_select,
      'interactiveAnswerType', q.interactive_answer_type,
      'options', q.options,
      'kunci', q.answer_key,
      'rubrik', q.rubric,
      'rubricImageUrl', q.rubric_image_url,
      'jawabanPasti', q.jawaban_pasti,
      'jawaban', w.answer,
      'skor', w.score,
      'bobot', round(coalesce(v_bobot, 0), 2)
    ) order by q.number)
    from (
      select 'cbt'::text as src, id, bank_id, number, type, text, image_url, media_type, media_url,
             story_text, is_rtl, is_multi_select, interactive_answer_type, options, answer_key,
             rubric, rubric_image_url, jawaban_pasti
        from public.questions
      union all
      select 'ujian_harian', id, bank_id, number, type, text, image_url, media_type, media_url,
             story_text, is_rtl, is_multi_select, interactive_answer_type, options, answer_key,
             rubric, rubric_image_url, jawaban_pasti
        from public.ujian_harian_questions
    ) q
    left join (
      select 'cbt'::text as src, assignment_id, question_id, answer, score from public.exam_answers
      union all
      select 'ujian_harian', assignment_id, question_id, answer, score from public.ujian_harian_answers
    ) w on w.src = q.src and w.assignment_id = p_assignment_id and w.question_id = q.id
    where q.src = p_source
      and q.bank_id = v_bank_id
      and (
        not exists (
          select 1 from (
            select 'cbt'::text as src, exam_id from public.exam_questions
            union all
            select 'ujian_harian', exam_id from public.ujian_harian_exam_questions
          ) pilihan where pilihan.src = p_source and pilihan.exam_id = v_exam_id
        )
        or exists (
          select 1 from (
            select 'cbt'::text as src, exam_id, question_id from public.exam_questions
            union all
            select 'ujian_harian', exam_id, question_id from public.ujian_harian_exam_questions
          ) pilihan
          where pilihan.src = p_source and pilihan.exam_id = v_exam_id and pilihan.question_id = q.id
        )
      )
  ), '[]'::jsonb);
end $$;
revoke all on function public.cbt_jawaban_penugasan(text, uuid) from public, anon;
grant execute on function public.cbt_jawaban_penugasan(text, uuid) to authenticated;

-- Detail esai lama: gerbang disamakan Detail Jawaban (staf + selesai + izin lihat/pengampu);
-- sebelumnya hanya is_staff dan penugasan belum selesai ikut terbuka.
create or replace function public.cbt_esai_penugasan(p_source text, p_assignment_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_bobot numeric;
  v_exam_id uuid;
  v_status text;
  v_jenjang text;
begin
  if not public.is_staff() then raise exception 'Akses staf diperlukan.'; end if;
  select u.id, a.status, u.grade,
         100.0 / nullif(public.cbt_jumlah_soal(u.source, u.id, u.question_bank_id), 0)
    into v_exam_id, v_status, v_jenjang, v_bobot
    from public.cbt_penugasan_v a join public.cbt_ujian_v u on u.source = a.source and u.id = a.exam_id
    where a.source = p_source and a.id = p_assignment_id;
  if v_exam_id is null then raise exception 'Penugasan tidak ditemukan.'; end if;
  if v_status <> 'selesai' then raise exception 'Ujian siswa ini belum selesai.'; end if;
  if not (public.cbt_izin_nilai(p_source, v_jenjang, 'lihat')
          or public.cbt_pengampu_ujian(p_source, v_exam_id)) then
    raise exception 'Peran Anda tidak memiliki izin lihat di Nilai Siswa.';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('questionId', q.id, 'nomor', q.number, 'pertanyaan', q.text, 'rubrik', q.rubric,
      'jawabanPasti', q.jawaban_pasti, 'jawaban', w.answer #>> '{}','skor', w.score, 'bobot', round(coalesce(v_bobot, 0), 2)) order by q.number)
    from (select 'cbt'::text as src, assignment_id, question_id, answer, score from public.exam_answers
          union all select 'ujian_harian', assignment_id, question_id, answer, score from public.ujian_harian_answers) w
    join (select 'cbt'::text as src, id, number, text, rubric, jawaban_pasti, type from public.questions
          union all select 'ujian_harian', id, number, text, rubric, jawaban_pasti, type from public.ujian_harian_questions) q
      on q.src = w.src and q.id = w.question_id
    where w.src = p_source and w.assignment_id = p_assignment_id and q.type = 'Esai'
  ), '[]'::jsonb);
end $$;
revoke all on function public.cbt_esai_penugasan(text, uuid) from public, anon;
grant execute on function public.cbt_esai_penugasan(text, uuid) to authenticated;

-- Koreksi esai: gerbang diperketat dari hanya is_staff menjadi izin ubah Nilai Siswa
-- ATAU pengampu ujian; hitungan skor & update persis definisi live.
create or replace function public.cbt_koreksi_esai(p_source text, p_assignment_id uuid, p_question_id uuid, p_skor numeric)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_bobot numeric;
  v_n integer;
  v_exam_id uuid;
  v_jenjang text;
begin
  if not public.is_staff() then raise exception 'Akses staf diperlukan.'; end if;
  if p_skor is null or p_skor < 0 or p_skor > 1 then raise exception 'Skor esai harus 0 sampai 100.'; end if;
  select u.id, u.grade,
         100.0 / nullif(public.cbt_jumlah_soal(u.source, u.id, u.question_bank_id), 0)
    into v_exam_id, v_jenjang, v_bobot
    from public.cbt_penugasan_v a join public.cbt_ujian_v u on u.source = a.source and u.id = a.exam_id
    where a.source = p_source and a.id = p_assignment_id and a.status = 'selesai';
  if v_bobot is null then raise exception 'Ujian siswa ini belum selesai.'; end if;
  if not (public.cbt_izin_nilai(p_source, v_jenjang, 'ubah')
          or public.cbt_pengampu_ujian(p_source, v_exam_id)) then
    raise exception 'Peran Anda tidak memiliki izin ubah di Nilai Siswa.';
  end if;
  if p_source = 'cbt' then
    update public.exam_answers a set score = round(v_bobot * p_skor, 2), graded_by = auth.uid()
      from public.questions q where a.assignment_id = p_assignment_id and a.question_id = p_question_id and q.id = a.question_id and q.type = 'Esai';
  else
    update public.ujian_harian_answers a set score = round(v_bobot * p_skor, 2), graded_by = auth.uid()
      from public.ujian_harian_questions q where a.assignment_id = p_assignment_id and a.question_id = p_question_id and q.id = a.question_id and q.type = 'Esai';
  end if;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'Jawaban esai tidak ditemukan.'; end if;
end $$;
revoke all on function public.cbt_koreksi_esai(text, uuid, uuid, numeric) from public, anon;
grant execute on function public.cbt_koreksi_esai(text, uuid, uuid, numeric) to authenticated;

notify pgrst, 'reload schema';

-- Cek sesudah jalan: login sebagai guru pengampu (bukan Superadmin), buka Nilai Siswa >
-- ujian mapelnya > Detail Jawaban siswa selesai, koreksi satu esai — harus tersimpan.
-- Guru lain tanpa kaitan ujian itu harus ditolak.
