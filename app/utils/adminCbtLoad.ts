// Keputusan muat data admin CBT/LMS: master (kelas, guru, siswa, jadwal) dipisah dari
// data ujian (exams + ringkasan) agar halaman Manajemen Kelas tidak menarik data ujian.
// `loaded` hanya berarti data ujian penuh sudah dimuat; master saja tidak cukup untuk CBT.
export const perluMuatMaster = (masterLoaded: boolean, loaded: boolean, force: boolean) =>
  force || (!masterLoaded && !loaded)

export const perluMuatPenuh = (loaded: boolean, force: boolean) => force || !loaded

export type StatusMuatKelas = 'memuat' | 'galat' | 'kosong' | 'siap'

// Kosong asli hanya sesudah muat sukses; selama memuat/galat tanpa data bukan "0 rombel".
export const statusMuatKelas = (s: { loading: boolean, loaded: boolean, error: string | null, jumlah: number }): StatusMuatKelas =>
  s.jumlah > 0 ? 'siap'
    : s.loading ? 'memuat'
      : s.error ? 'galat'
        : s.loaded ? 'kosong' : 'memuat'

// Angka chip/indikator selama muat pertama tampil …, bukan 0 palsu.
export const labelAngkaMuat = (loading: boolean, loaded: boolean, nilai: number) =>
  loading && !loaded ? '…' : String(nilai)

// Tab Bank Soal hanya butuh master + daftar bank; ringkasan/exams 343 ujian tidak dimuat
// sampai tab yang menampilkannya dibuka. Monitoring segarkan ringan.
export const muatTabCbt = (tab: string): 'bank' | 'monitoring' | 'penuh' =>
  tab === 'bank' ? 'bank' : tab === 'monitoring' ? 'monitoring' : 'penuh'

// Tab Nilai Siswa: tanpa rombel terpilih tidak ada nilai yang diunduh (kartu rombel
// cukup daftar ujian); rombel dibuka -> hanya ujian rombel itu yang dimuat.
export const ujianNilaiDimuat = (kelasId: string, ujian: { id: string, classId: string }[]): string[] =>
  kelasId ? ujian.filter(e => e.classId === kelasId).map(e => e.id) : []
