-- 0099: Tayangan REAL berita & artikel untuk Admin Portal.
--
-- Keputusan pemilik (30 Nov 2026):
-- - Website publik tetap menampilkan angka `views` apa adanya (termasuk
--   angka awal/seed dari migrasi 0096) agar terlihat ramai dibaca.
-- - Admin Portal harus melihat tayangan yang REAL, bukan angka seed itu.
--
-- Kolom baru `tayangan_asli` dihitung endpoint detail publik
-- (GET /api/konten/berita/[slug]) setiap artikel benar-benar dibuka.
-- keBentukAdmin membaca kolom ini sebagai "views" untuk Admin Portal.
--
-- Backfill: tayangan real sejak wiring live (27 Nov 2026) = views sekarang
-- dikurangi angka seed 0096 per artikel. Artikel di luar daftar seed
-- (dibuat admin setelahnya, views mulai dari 0) dihitung penuh.

alter table public.website_articles
  add column if not exists tayangan_asli integer not null default 0;

update public.website_articles
set tayangan_asli = greatest(views - case
    when jenjang = 'SMK' and slug = 'spmb-2027-2028-dibuka-7-rombel' then 1420
    when jenjang = 'SMK' and slug = 'mengenal-deep-learning-kurikulum-merdeka' then 890
    when jenjang = 'SMK' and slug = 'blk-komunitas-jembatan-sekolah-ke-dunia-industri' then 960
    when jenjang = 'SMK' and slug = 'juara-1-lks-it-network-kabupaten-bekasi' then 1680
    when jenjang = 'SMK' and slug = 'program-tahfidz-yanbua-target-hafalan-semester' then 740
    when jenjang = 'SMK' and slug = 'showcase-portofolio-desain-uiux-animasi-dkv' then 1120
    when jenjang = 'SMK' and slug = 'jadwal-tes-gelombang-1-spmb-2027-2028' then 910
    when jenjang = 'SMK' and slug = 'akreditasi-a-komitmen-mutu-vokasi-berkelanjutan' then 1240
    when jenjang = 'SMP' and slug = 'spmb-2027-2028-smp-it-bca-dibuka' then 1280
    when jenjang = 'SMP' and slug = 'milad-ke-6-enam-tahun-smp-it-bina-cendekia-assalam' then 940
    when jenjang = 'SMP' and slug = 'mengenal-sekolah-berbasis-kelas-gender' then 860
    when jenjang = 'SMP' and slug = 'program-tahfidz-yanbua-target-hafalan-terukur' then 710
    when jenjang = 'SMP' and slug = 'entrepreneur-day-melatih-jiwa-wirausaha-sejak-dini' then 650
    when jenjang = 'SMP' and slug = 'public-speaking-with-school-america' then 790
    else 0
  end, 0)
where deleted_at is null;
