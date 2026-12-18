// Pilihan TTD Orang Tua di rapor (keputusan user 18 Des 2026, preview
// disetujui): default Ayah; bila ayah sudah meninggal / tidak bisa tanda
// tangan, admin mengganti ke Ibu atau Wali dari listing rapor. Pilihan
// tersimpan per siswa di students.raport_ttd_orang_tua (migrasi 0180),
// ikut siswa lintas semester & tahun ajaran. Nama tercetak diambil dari
// master siswa: father_name / mother_name / guardian_name. Sebelum 0180
// dijalankan user, pilihan hanya berlaku sesi cetak itu (toast jujur di UI).

export type PilihanTtdOrangTua = 'ayah' | 'ibu' | 'wali'

export const PILIHAN_TTD_ORANG_TUA: { nilai: PilihanTtdOrangTua, label: string }[] = [
  { nilai: 'ayah', label: 'Ayah' },
  { nilai: 'ibu', label: 'Ibu' },
  { nilai: 'wali', label: 'Wali' }
]

export const labelPilihanTtd = (pilihan: unknown): string =>
  PILIHAN_TTD_ORANG_TUA.find(p => p.nilai === pilihan)?.label ?? 'Ayah'

// Nilai tidak dikenal / kosong / kolom belum ada = Ayah (perilaku lama).
export const normalisasiPilihanTtd = (nilai: unknown): PilihanTtdOrangTua =>
  nilai === 'ibu' || nilai === 'wali' ? nilai : 'ayah'

export interface NamaOrangTuaTtd {
  ayah?: string | null
  ibu?: string | null
  wali?: string | null
}

const bersih = (v: unknown) => String(v ?? '').trim()

export const namaPilihanTtd = (nama: NamaOrangTuaTtd, pilihan: PilihanTtdOrangTua): string =>
  bersih(pilihan === 'ayah' ? nama.ayah : pilihan === 'ibu' ? nama.ibu : nama.wali)

// Nama yang benar-benar tercetak di rapor: pilihan admin; bila nama pilihan
// itu kosong di master, jatuh berurutan ayah -> ibu -> wali supaya rapor
// tidak pernah kosong namanya (fallback=true, UI menandainya di listing).
export function namaTercetakTtd(
  nama: NamaOrangTuaTtd,
  pilihan: PilihanTtdOrangTua
): { nama: string, dari: PilihanTtdOrangTua, fallback: boolean } {
  const utama = namaPilihanTtd(nama, pilihan)
  if (utama) return { nama: utama, dari: pilihan, fallback: false }
  for (const p of ['ayah', 'ibu', 'wali'] as PilihanTtdOrangTua[]) {
    const n = namaPilihanTtd(nama, p)
    if (n) return { nama: n, dari: p, fallback: true }
  }
  return { nama: '', dari: pilihan, fallback: true }
}

// Deteksi nama ayah mengandung penanda almarhum, mis. "(Alm) Budi" /
// "Almarhum Budi". Hanya untuk badge peringatan di listing — tidak pernah
// mengganti pilihan otomatis, admin yang memutuskan.
export const ayahSudahAlm = (namaAyah: unknown): boolean =>
  /\b(alm|almarhum|almarhumah)\b/i.test(bersih(namaAyah))

// Yang boleh mengganti pilihan: Superadmin + Admin TU (staff_adm), pola
// yang sama dengan Ubah Status siswa. Penegakan RBAC belum aktif = jalur
// lama tetap boleh, supaya fitur tidak terkunci sebelum RBAC dinyalakan.
export function bolehUbahTtdOrangTua(opts: {
  adalahSuperadmin: boolean
  kunciPeran: string | null | undefined
  penegakanAktif: boolean
}): boolean {
  if (opts.adalahSuperadmin) return true
  if (opts.kunciPeran === 'staff_adm') return true
  return !opts.penegakanAktif
}
