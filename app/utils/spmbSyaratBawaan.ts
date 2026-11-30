// Persyaratan pendaftaran bawaan, tampil selama admin belum menyimpan versi sendiri
// di Konten Website -> Brosur SPMB.
export type SyaratSpmb = { judul: string; keterangan: string }

export const SYARAT_BAWAAN: Record<'smp' | 'smk', SyaratSpmb[]> = {
  smp: [
    { judul: 'Biaya Registrasi Rp50.000', keterangan: 'Gratis bagi siswa berprestasi & yatim.' },
    { judul: 'Mengisi Formulir Online', keterangan: 'Melalui portal resmi SPMB BCA.' },
    { judul: 'Fotokopi Ijazah / SKL (3 Lembar)', keterangan: 'Telah dilegalisir basah.' },
    { judul: 'Fotokopi NISN & Akta Kelahiran (3 Lembar)', keterangan: 'NISN 10 digit aktif.' },
    { judul: 'Fotokopi Kartu Keluarga (3 Lembar)', keterangan: 'NIK orang tua/wali valid.' },
    { judul: 'Pas Foto Hitam Putih 3×4 (3 Lembar)', keterangan: 'Seragam sekolah asal.' }
  ],
  smk: [
    { judul: 'Biaya Registrasi Rp50.000', keterangan: 'Gratis khusus siswa berprestasi & yatim piatu.' },
    { judul: 'Formulir Pendaftaran', keterangan: 'Tercetak dari sistem SPMB Online / fisik.' },
    { judul: 'Fotokopi Ijazah / SKHUN (3 Lembar)', keterangan: 'Telah dilegalisir basah oleh kepala sekolah asal.' },
    { judul: 'Fotokopi NISN & Akta Kelahiran (3 Lembar)', keterangan: 'NISN tepat 10 digit terdaftar di Dapodik.' },
    { judul: 'Fotokopi Kartu Keluarga (3 Lembar)', keterangan: 'NIK orang tua/wali valid 16 digit.' },
    { judul: 'Pas Foto Hitam Putih 3×4 (3 Lembar)', keterangan: 'Seragam sekolah asal, latar rapi.' }
  ]
}
