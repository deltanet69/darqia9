-- 0173: pendaftaran SPMB online (publik/anon) tidak boleh masuk database
-- tanpa dokumen wajib + bukti pembayaran yang berkasnya benar-benar ada
-- di storage. Kejadian 15 Des 2026: satu pendaftaran SMP terkirim dengan
-- dokumen {} sesudah halaman dimuat ulang di langkah 3 (draf pulih tanpa
-- berkas). Perbaikan formulir menutup jalurnya di browser; trigger ini
-- menutupnya di database, termasuk insert langsung lewat API publik.
--
-- Hanya jalur publik (role anon) yang dijaga. Staf (authenticated) tetap
-- bisa: Tambah Manual dan impor Excel TU memang membuat baris belum
-- lengkap yang nanti dilengkapi orang tua di portal.
-- Ijazah/SKL opsional (sesuai formulir), KTP Wali hanya bila wali orang lain.
--
-- URUTAN: jalankan SESUDAH perbaikan formulir live. Formulir lama menelan
-- galat insert dan tetap menampilkan popup sukses, jadi trigger duluan
-- bisa membuat orang tua merasa terdaftar padahal barisnya ditolak.

create or replace function public.spmb_dokumen_wajib_cek()
returns trigger
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  kunci text;
  wajib text[] := array['kk', 'akta', 'ktp_ayah', 'ktp_ibu', 'foto'];
begin
  -- Hanya pendaftaran publik online yang dijaga.
  if coalesce(auth.role(), '') <> 'anon' or new.via <> 'Online' then
    return new;
  end if;

  if new.wali_sumber = 'lain' then
    wajib := wajib || 'ktp_wali';
  end if;

  if coalesce(new.bukti_path, '') = '' then
    raise exception 'SPMB: bukti pembayaran wajib diunggah sebelum pendaftaran dikirim.';
  end if;
  if not exists (
    select 1 from storage.objects
    where bucket_id = 'spmb-bukti' and name = new.bukti_path
  ) then
    raise exception 'SPMB: berkas bukti pembayaran tidak ditemukan. Unggah ulang buktinya.';
  end if;

  foreach kunci in array wajib loop
    if coalesce(new.dokumen ->> kunci, '') = '' then
      raise exception 'SPMB: dokumen wajib % belum diunggah. Pendaftaran tidak dikirim.', kunci;
    end if;
    if new.dokumen ->> kunci not like new.id || '/dokumen/' || kunci || '-%' then
      raise exception 'SPMB: path dokumen % tidak valid. Unggah ulang berkasnya.', kunci;
    end if;
    if not exists (
      select 1 from storage.objects
      where bucket_id = 'spmb-bukti' and name = new.dokumen ->> kunci
    ) then
      raise exception 'SPMB: berkas dokumen % tidak ditemukan. Unggah ulang berkasnya.', kunci;
    end if;
  end loop;

  return new;
end;
$$;

drop trigger if exists spmb_dokumen_wajib on public.spmb_registrations;
create trigger spmb_dokumen_wajib
  before insert on public.spmb_registrations
  for each row execute function public.spmb_dokumen_wajib_cek();
