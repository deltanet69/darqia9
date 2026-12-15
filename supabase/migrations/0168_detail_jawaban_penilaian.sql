-- 0168: Detail Jawaban penilaian ujian — satu RPC ringan per penugasan yang mengembalikan
-- SEMUA soal ujian siswa itu (PG, Isian, Interaktif, Esai urut nomor) beserta jawaban siswa,
-- kunci, skor, dan bobot, agar guru bisa mengecek PG dan esai dari satu daftar "Detail Jawaban"
-- (sebelumnya hanya detail esai via cbt_esai_penugasan 0089, nilai objektif hanya angka total).
-- Soal yang tidak dijawab tetap tampil (left join jawaban) sebagai kosong.
-- Gerbang server: staf + izin lihat Nilai Siswa (sub-modul results, mewarisi modul utama bila
-- baris sub-modul belum tersimpan, sama seperti aplikasi) atau Superadmin; kunci jawaban tidak
-- bocor ke peran tanpa izin apalagi siswa. Hanya penugasan selesai yang boleh dibuka.
-- Terapkan SETELAH 0167. Aman dijalankan ulang.

create or replace function public.cbt_jawaban_penugasan(p_source text, p_assignment_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_exam_id uuid;
  v_bank_id uuid;
  v_status text;
  v_jenjang text;
  v_modul text;
  v_boleh boolean;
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

  -- Izin lihat Nilai Siswa: baris sub-modul 'Modul/results' bila ada; bila belum pernah
  -- disimpan, warisi izin modul utama (perilaku lengkapiSub di aplikasi). Subjek penugasan
  -- RBAC bisa id pengguna auth atau id guru. Jenjang penugasan harus mencakup jenjang ujian.
  v_modul := case when p_source = 'ujian_harian' then 'LMS' else 'Manajemen CBT' end;
  select public.app_is_superadmin() or exists (
    select 1
    from public.rbac_assignments ra
    join public.rbac_roles rr on rr.id = ra.peran_id
    left join public.rbac_permissions ps on ps.peran_id = rr.id and ps.modul = v_modul || '/results'
    left join public.rbac_permissions pm on pm.peran_id = rr.id and pm.modul = v_modul
    where (ra.subjek_id = (select auth.uid())::text
           or ra.subjek_id in (select t.id::text from public.teachers t where t.user_id = (select auth.uid())))
      and v_jenjang = any (ra.jenjang)
      and (rr.terkunci
           or case when ps.peran_id is not null then coalesce(ps.lihat, false)
                   else coalesce(pm.lihat, false) end)
  ) into v_boleh;
  if not coalesce(v_boleh, false) then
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

notify pgrst, 'reload schema';

-- Cek sesudah jalan (sebagai staf berizin Nilai Siswa, penugasan yang sudah selesai):
-- select jsonb_array_length(public.cbt_jawaban_penugasan('cbt', '<assignment_id>'));
