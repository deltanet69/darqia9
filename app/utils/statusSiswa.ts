// Status & arsip siswa (keputusan user 18 Des 2026, preview disetujui).
// Nilai di database tidak berubah: 'Aktif' | 'Nonaktif' | 'Pindah' | 'Lulus'
// (+ 'Calon Siswa' milik SPMB, tidak masuk Data Siswa). Label UI memakai
// "Pindah Sekolah" / "Lulus/Alumni". Siswa non-aktif adalah arsip: data dan
// riwayatnya tetap tersimpan, hilang dari operasional lewat active=false.
// Kolom keterangan + tabel riwayat datang dari migrasi 0179; sebelum migrasi
// itu dijalankan user, ubah status tetap jalan (status + active saja) dan
// keterangan/riwayat dilewati dengan penanda jujur, bukan diklaim tersimpan.

export type StatusSiswa = 'Aktif' | 'Nonaktif' | 'Pindah' | 'Lulus'

export const STATUS_SISWA: { nilai: StatusSiswa, label: string, badge: string }[] = [
  { nilai: 'Aktif', label: 'Aktif', badge: 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]' },
  { nilai: 'Nonaktif', label: 'Nonaktif', badge: 'bg-[#F2F4F7] text-[#475467] border border-[#D0D5DD]' },
  { nilai: 'Pindah', label: 'Pindah Sekolah', badge: 'bg-[#FFFAEB] text-[#B54708] border border-[#FEDF89]' },
  { nilai: 'Lulus', label: 'Lulus/Alumni', badge: 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]' }
]

export const labelStatusSiswa = (status: unknown): string =>
  STATUS_SISWA.find(s => s.nilai === status)?.label ?? String(status ?? '—')

export const badgeStatusSiswa = (status: unknown): string =>
  STATUS_SISWA.find(s => s.nilai === status)?.badge
  ?? 'bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]'

// Tab Data Siswa: nilai 'all' = Semua (tanpa Calon Siswa, tetap disaring query).
export const TAB_STATUS_SISWA: { nilai: StatusSiswa | 'all', label: string }[] = [
  { nilai: 'Aktif', label: 'Aktif' },
  { nilai: 'Nonaktif', label: 'Nonaktif' },
  { nilai: 'Pindah', label: 'Pindah Sekolah' },
  { nilai: 'Lulus', label: 'Lulus/Alumni' },
  { nilai: 'all', label: 'Semua' }
]

export interface UbahStatusInput {
  statusBaru: StatusSiswa
  tanggalEfektif: string
  alasan?: string
  sekolahTujuan?: string
  nomorSurat?: string
}

const bersih = (v: unknown) => String(v ?? '').trim()

export function validasiUbahStatus(statusLama: string, input: UbahStatusInput): string | null {
  if (!STATUS_SISWA.some(s => s.nilai === input.statusBaru)) return 'Status baru tidak dikenal.'
  if (input.statusBaru === statusLama) return 'Status baru sama dengan status saat ini.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bersih(input.tanggalEfektif))) return 'Tanggal efektif wajib diisi.'
  // Sekolah tujuan + nomor surat pindah opsional (keputusan preview): tidak menghalangi simpan.
  return null
}

// Payload update tabel students. active SELALU turunan status supaya dua
// penanda tidak pernah berpisah. Kolom 0179 hanya ikut bila sudah ada di DB;
// kembali ke Aktif membersihkan keterangan keluar lama.
export function payloadUbahStatus(input: UbahStatusInput, kolom0179Ada: boolean): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    student_status: input.statusBaru,
    active: input.statusBaru === 'Aktif'
  }
  if (kolom0179Ada) {
    payload.status_date = bersih(input.tanggalEfektif) || null
    payload.status_reason = bersih(input.alasan) || null
    payload.transfer_school = input.statusBaru === 'Pindah' ? bersih(input.sekolahTujuan) || null : null
    payload.transfer_letter_no = input.statusBaru === 'Pindah' ? bersih(input.nomorSurat) || null : null
  }
  return payload
}

// Baris riwayat student_status_history (0179). diubah_oleh diisi pemanggil
// dari sesi login; default kolom juga auth.uid().
export function barisRiwayatStatus(studentId: string, statusLama: string, input: UbahStatusInput, diubahOleh?: string | null) {
  return {
    student_id: studentId,
    status_lama: statusLama || null,
    status_baru: input.statusBaru,
    tanggal_efektif: bersih(input.tanggalEfektif),
    alasan: bersih(input.alasan) || null,
    sekolah_tujuan: input.statusBaru === 'Pindah' ? bersih(input.sekolahTujuan) || null : null,
    nomor_surat: input.statusBaru === 'Pindah' ? bersih(input.nomorSurat) || null : null,
    ...(diubahOleh ? { diubah_oleh: diubahOleh } : {})
  }
}

// Yang boleh mengubah status: Superadmin + Admin TU (peran RBAC staff_adm).
// Akun yang belum ditugaskan peran mengikuti masa peralihan RBAC yang sudah
// berlaku (penegakan belum aktif); guru/wali (termasuk guru tanpa peran yang
// diperlakukan Guru Pengajar) selalu ditolak.
export function bolehUbahStatusSiswa(opts: {
  adalahSuperadmin: boolean
  kunciPeran: string | null | undefined
  penegakanAktif: boolean
}): boolean {
  if (opts.adalahSuperadmin) return true
  if (opts.kunciPeran === 'staff_adm') return true
  return !opts.penegakanAktif
}

// Impor mode replace: siswa lama yang tidak ada di file impor dinonaktifkan,
// KECUALI arsip Pindah/Lulus (labelnya tidak boleh tertimpa Nonaktif) dan
// Calon Siswa SPMB (bukan milik daftar operasional). Kehadiran di file juga
// dihitung per id (idDipertahankan, hasil cocok NIS/NISN): siswa yang
// NISN-nya berubah tetap hadir lewat NIS-nya, NISN lama yang absen dari file
// TIDAK boleh membuatnya Nonaktif (insiden 26 Des 2026).
export function idNonaktifImporReplace(
  siswaLama: { id: string, nisn: unknown, student_status?: unknown }[],
  nisnDipertahankan: string[],
  idDipertahankan: string[] = []
): string[] {
  const dipertahankan = new Set(nisnDipertahankan.map(v => bersih(v)))
  const idHadir = new Set(idDipertahankan)
  return siswaLama
    .filter(s => !idHadir.has(s.id) && !dipertahankan.has(bersih(s.nisn)))
    // Yang sudah Nonaktif tidak dinonaktifkan ulang: tanggal/alasan arsip
    // lamanya tidak boleh tertimpa dan riwayat tidak boleh bertambah.
    .filter(s => !['Pindah', 'Lulus', 'Calon Siswa', 'Nonaktif'].includes(String(s.student_status ?? '')))
    .map(s => s.id)
}
