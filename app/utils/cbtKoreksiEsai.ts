// Izin koreksi esai per ujian (0171): pengampu ujian boleh mengoreksi walau izin global
// Nilai Siswa (results/ubah) perannya false — mis. wali_kelas & guru_pengajar di LMS.
// Cermin gerbang server cbt_pengampu_ujian: pengampu jadwal kelas+mapel (classSubjects sudah
// memuat baris produktif sub mapel), wali rombel ujian, atau pemilik bank soal ujian.
// Server tetap otoritas; ini hanya menentukan tombol tampil/tidak.
export interface KonteksKoreksiEsai {
  izinUbah: boolean
  guruId: string | null
  exam: { classId?: string | null; subjectId?: string | null; questionBankId?: string | null }
  jadwal: Array<{ class_id: string; subject_id: string; teacher_id?: string | null }>
  waliKelasIds: string[]
  bank: Array<{ id: string; ownerTeacherId?: string | null }>
}

export const bolehKoreksiUjianMurni = (k: KonteksKoreksiEsai): boolean => {
  if (k.izinUbah) return true
  if (!k.guruId) return false
  const { classId, subjectId, questionBankId } = k.exam
  const pengampu = !!classId && !!subjectId && k.jadwal.some(j =>
    j.class_id === classId && j.subject_id === subjectId
    && (String(j.teacher_id ?? '') === k.guruId || k.waliKelasIds.includes(classId)))
  const pemilikBank = !!questionBankId && k.bank.some(b => b.id === questionBankId && String(b.ownerTeacherId ?? '') === k.guruId)
  return pengampu || pemilikBank
}
