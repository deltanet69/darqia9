// Cermin fungsi SQL bank_soal_boleh (migrasi 0066) + pengampu sub mapel produktif (0132). Database tetap penegak utamanya (RLS);
// fungsi ini hanya agar tombol Ubah/Hapus tidak muncul untuk bank yang memang akan ditolak.
type Jenjang = 'SMP' | 'SMK'

export interface AksesBankAkun {
  superadmin: boolean
  pimpinanJenjang: Jenjang[]
  guruId: string | null
  waliKelasIds: string[]
  // "kelasId:mapelId" bank Produktif 1/2 yang sub mapelnya diampu akun ini.
  produktifKunci?: string[]
}

// Akses penuh: pemilik, wali kelas, pimpinan, Superadmin.
export const bolehAksesBank = (akun: AksesBankAkun, bank: { ownerTeacherId?: string | null, classId?: string, grade: Jenjang }) =>
  akun.superadmin
  || akun.pimpinanJenjang.includes(bank.grade)
  || (!!bank.ownerTeacherId && bank.ownerTeacherId === akun.guruId)
  || (!!bank.classId && akun.waliKelasIds.includes(bank.classId))

// Hanya pengampu sub mapel: boleh membuka dan mengisi soal sub mapelnya, tidak boleh menghapus bank.
export const pengampuProduktifBank = (akun: AksesBankAkun, bank: { classId?: string, subjectId?: string }) =>
  !!bank.classId && !!bank.subjectId && !!akun.produktifKunci?.includes(`${bank.classId}:${bank.subjectId}`)
