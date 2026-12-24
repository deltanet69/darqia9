-- 0188: SPMB SMK hanya 3 jurusan (AKL, TBSM, TKJ) — pindah data jurusan lama.
-- Jalankan di Studio Supabase SELF-HOSTED di VPS (bukan cloud lama),
-- SESUDAH kode 3 jurusan ter-deploy, supaya tidak ada pendaftar baru yang
-- sempat memilih jurusan lama di antaranya. Aman dijalankan ulang (idempoten).
--
-- Keputusan owner 24 Desember 2026:
--   Bisnis & Manajemen                -> AKL  (Akuntansi dan Keuangan Lembaga)
--   Teknik Otomotif                   -> TBSM (Teknik dan Bisnis Sepeda Motor)
--   Teknologi Informasi & Komunikasi  -> TKJ  (Teknik Komputer & Jaringan)
-- Data yang sudah terlanjur memilih jurusan yang ditutup dipindah:
--   OTKP (Otomatisasi dan Tata Kelola Perkantoran) -> AKL
--   TKR  (Teknik Kendaraan Ringan)                 -> TBSM
--   DKV  (Desain Komunikasi Visual)                -> TKJ
-- Keadaan data saat file ini dibuat (24 Des 2026): TKR 5 anak, DKV 1 anak,
-- OTKP 0 anak — keenamnya status Diterima. Hasil akhir SMK 44 anak:
-- AKL 3, TBSM 14, TKJ 27.

-- 1) Pendaftar SPMB yang memilih jurusan lama.
update public.spmb_registrations
set jurusan = case jurusan
  when 'Otomatisasi dan Tata Kelola Perkantoran' then 'Akuntansi dan Keuangan Lembaga'
  when 'Teknik Kendaraan Ringan' then 'Teknik dan Bisnis Sepeda Motor'
  when 'Desain Komunikasi Visual' then 'Teknik Komputer & Jaringan'
end
where jurusan in (
  'Otomatisasi dan Tata Kelola Perkantoran',
  'Teknik Kendaraan Ringan',
  'Desain Komunikasi Visual'
);

-- 2) Jurusan pilihan SPMB di master siswa (saat ini kosong, untuk jaga-jaga).
update public.students
set spmb_major = case spmb_major
  when 'Otomatisasi dan Tata Kelola Perkantoran' then 'Akuntansi dan Keuangan Lembaga'
  when 'Teknik Kendaraan Ringan' then 'Teknik dan Bisnis Sepeda Motor'
  when 'Desain Komunikasi Visual' then 'Teknik Komputer & Jaringan'
end
where spmb_major in (
  'Otomatisasi dan Tata Kelola Perkantoran',
  'Teknik Kendaraan Ringan',
  'Desain Komunikasi Visual'
);

-- 3) Hapus rombel jurusan lama (X OTKP 1, X TKR 1, X DKV 1) dari setingan
--    penempatan. Rombel lain, termasuk yang ditambah admin, tidak disentuh.
update public.spmb_settings
set value = jsonb_set(
  value,
  '{SMK}',
  coalesce(
    (
      select jsonb_agg(x order by ord)
      from jsonb_array_elements(value -> 'SMK') with ordinality as t(x, ord)
      where x ->> 'jurusan' not in (
        'Otomatisasi dan Tata Kelola Perkantoran',
        'Teknik Kendaraan Ringan',
        'Desain Komunikasi Visual'
      )
    ),
    '[]'::jsonb
  )
)
where key = 'rombel' and value ? 'SMK';

-- Verifikasi: hitungan per jurusan SMK (harap AKL 3, TBSM 14, TKJ 27),
-- rombel SMK yang tersisa, dan kelas penempatan lama (harap 0).
select jurusan, count(*) as jumlah
from public.spmb_registrations
where jenjang ilike 'SMK%'
group by jurusan
order by jumlah desc;

select x ->> 'nama' as rombel, x ->> 'jurusan' as jurusan, x ->> 'kap' as kapasitas
from public.spmb_settings s, jsonb_array_elements(s.value -> 'SMK') x
where s.key = 'rombel';

select count(*) as kelas_penempatan_jurusan_lama
from public.spmb_registrations
where kelas ilike '%OTKP%' or kelas ilike '%TKR%' or kelas ilike '%DKV%';
