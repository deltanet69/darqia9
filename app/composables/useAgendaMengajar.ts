import { invalidasiCacheRaport } from './raportCache.ts'
import { invalidasiCacheAgenda } from './agendaCache.ts'

export type AgendaTab = 'pertemuan' | 'tugas' | 'ujian' | 'rekap'
export type AgendaMode = 'sementara' | 'akhir'
export type AttendanceStatus = 'H' | 'S' | 'I' | 'A'
export type ScoreType = 'tugas' | 'pts' | 'pas' | 'predikat' | 'sikap'

export interface AgendaBook {
  buku_id: string
  guru_id: string
  guru_nama: string
  mapel_id: string
  mapel_nama: string
  kelas_id: string
  kelas_nama: string
  jenjang: 'SMP' | 'SMK'
  kkm: number
  semester: 1 | 2
  tahun_ajaran: string
  pas_terbuka: boolean
  /** Pertemuan pertama yang dihitung ke nilai kehadiran (0146; belum ada = 1). */
  kehadiran_mulai_pertemuan?: number
  /** Peran buku dari agenda_context (0189): utama = guru jadwal sekarang;
   *  lama = buku guru sebelumnya untuk kelas+mapel yang sama (datanya ikut
   *  gabungan rapor, tetap bisa dibuka/dikoreksi). Belum ada = utama. */
  peran_buku?: 'utama' | 'lama'
}

export interface AgendaRekapRow {
  buku_id: string
  guru_id: string
  guru_nama: string
  mapel_nama: string
  kelas_nama: string
  jenjang: 'SMP' | 'SMK'
  jumlah_siswa: number
  pertemuan: number
  tugas: number
  pts_terisi: number
  pas_terisi: number
  kehadiran: number | null
  terakhir: string | null
}

export interface AgendaStudent {
  id: string
  nis: string | null
  nisn: string
  name: string
  gender: 'L' | 'P'
}

export interface AgendaMeeting {
  id: string
  buku_id: string
  pertemuan_ke: number
  tanggal: string
  topik: string
  kegiatan: string
}

export interface AgendaAttendance {
  id: string
  buku_id: string
  pertemuan_ke: number
  siswa_id: string
  status: Exclude<AttendanceStatus, 'H'>
}

export interface AgendaScore {
  id: string
  buku_id: string
  siswa_id: string
  jenis: ScoreType
  nomor: number | null
  /** Nilai efektif yang dipakai rekap/raport (penyesuaian guru bila ada). */
  nilai: string
  /** Nilai awal dari CBT/LMS (0146); null/belum ada bila belum ada sumber atau SQL belum dijalankan. */
  nilai_awal?: string | null
  /** true bila nilai efektif hasil penyesuaian manual guru/wali kelas (0146). */
  diubah_manual?: boolean
  sumber_exam_id?: string | null
  sumber_ujian_id?: string | null
}

export interface AgendaScoreBulkInput {
  siswa_id: string
  jenis: 'tugas' | 'pts' | 'pas'
  nomor: number | null
  baru: string
}

export interface AgendaTabData {
  students: AgendaStudent[]
  meetings: AgendaMeeting[]
  attendance: AgendaAttendance[]
  scores: AgendaScore[]
}

export interface AgendaCalculation {
  present: number
  meetingCount: number
  attendanceNormalized: number
  taskSum: number
  taskCount: number
  taskNormalized: number | null
  pts: number | null
  pas: number | null
  finalScore: number | null
  missing: 'Pertemuan' | 'Tugas' | 'PTS' | 'PAS' | ''
}

const roundOne = (value: number) => Math.round(value * 10) / 10

/** Cap TAMPILAN progres tugas (5): terisi di atas target sah, tampilan mentok 5/5. */
export const capTampilan = (terisi: number, target: number) => Math.min(Math.max(terisi, 0), target)

/** Progres pertemuan: penyebut mengikuti total riil buku, tidak mentok 20.
 *  Buku 22 pertemuan terisi 20 tampil 20/22; normal tetap /20. Murni tampilan —
 *  penyebut nilai kehadiran memang sudah jumlah riil. */
export const progresPertemuan = (terisi: number, total: number) => {
  const t = Math.max(Math.trunc(terisi) || 0, 0)
  return { terisi: t, target: Math.max(20, Math.trunc(total) || 0, t) }
}

// Label dropdown kelas: selama context dimuat tampil "Memuat kelas…", bukan
// "Pilih kelas"/kosong palsu; teks kosong asli hanya sesudah muat selesai.
export const labelPilihKelas = (memuat: boolean, namaKelas?: string | null) =>
  namaKelas || (memuat ? 'Memuat kelas…' : 'Pilih kelas')
export const pesanKelasKosong = (memuat: boolean, jumlah: number) =>
  jumlah > 0 ? '' : memuat ? 'Memuat kelas…' : 'Tidak ada kelas dalam lingkup akun.'

// Bentuk buku dari agenda_context bisa kehilangan field (guru_id/guru_nama
// null, peran_buku belum ada sebelum SQL 0189). Normalisasi di pintu masuk
// agar halaman tidak pernah membaca null pada field string.
export const normalisasiBukuAgenda = (baris: any): AgendaBook => ({
  ...baris,
  buku_id: baris?.buku_id ?? '',
  guru_id: baris?.guru_id ?? '',
  guru_nama: baris?.guru_nama ?? '',
  mapel_id: baris?.mapel_id ?? '',
  mapel_nama: baris?.mapel_nama ?? '',
  kelas_id: baris?.kelas_id ?? '',
  kelas_nama: baris?.kelas_nama ?? '',
  kkm: Number(baris?.kkm ?? 75),
  peran_buku: baris?.peran_buku === 'lama' ? 'lama' : 'utama'
})

export interface OpsiMapelAgenda {
  /** Buku utama kelas+mapel (guru jadwal sekarang). */
  buku: AgendaBook
  /** Buku guru lama kelas+mapel yang sama; tetap bisa dibuka. */
  bukuLama: AgendaBook[]
}

/** Satu baris per kelas+mapel: buku utama di depan, buku dobel guru lama
 *  dikelompokkan di bawahnya (badge "+N buku lama"), tidak hilang. */
export const kelompokBukuAgenda = (books: AgendaBook[]): OpsiMapelAgenda[] => {
  const perKunci = new Map<string, AgendaBook[]>()
  for (const book of books) {
    const kunci = `${book.kelas_id}:${book.mapel_id}`
    const daftar = perKunci.get(kunci)
    if (daftar) daftar.push(book)
    else perKunci.set(kunci, [book])
  }
  return [...perKunci.values()]
    .map(daftar => {
      const buku = daftar.find(book => book.peran_buku !== 'lama') ?? daftar[0]!
      return {
        buku,
        bukuLama: daftar.filter(book => book !== buku)
          .sort((a, b) => a.guru_nama.localeCompare(b.guru_nama))
      }
    })
    .sort((a, b) => a.buku.mapel_nama.localeCompare(b.buku.mapel_nama))
}

/** Label buku terpilih; buku lama ditandai agar tidak tertukar buku utama. */
export const labelBukuAgenda = (book: AgendaBook | null | undefined): string =>
  !book ? '' : book.peran_buku === 'lama' ? `${book.mapel_nama} (buku lama)` : book.mapel_nama

// KKM itu per kelas: simpan wajib punya kelas_id dari sumber sah mana pun —
// buku aktif, pilihan kelas, opsi kelas senama, atau buku lain sekelas yang
// kelas_id-nya utuh. Kosong hanya bila semua sumber kosong (halaman lalu
// mencari ke tabel classes by nama, dan gagal pun harus berpesan, tidak diam).
export const kelasIdUntukKkm = (input: {
  buku?: Partial<AgendaBook> | null
  selectedClassId?: string | null
  classOptions?: Array<{ id?: string | null, name?: string | null }>
  books?: Array<Partial<AgendaBook>>
}): string => {
  const sah = (v: unknown) => typeof v === 'string' && v.trim() !== '' ? v : ''
  const dariBuku = sah(input.buku?.kelas_id)
  if (dariBuku) return dariBuku
  const dariPilihan = sah(input.selectedClassId)
  if (dariPilihan) return dariPilihan
  const nama = sah(input.buku?.kelas_nama)
  if (nama) {
    const opsi = (input.classOptions || []).find(item => item.name === nama && sah(item.id))
    if (opsi) return sah(opsi.id)
    const sekelas = (input.books || []).find(book => book.kelas_nama === nama && sah(book.kelas_id))
    if (sekelas) return sah(sekelas.kelas_id)
  }
  return ''
}

export const calculateAgendaScore = (input: {
  present: number
  meetingCount: number
  tasks: number[]
  pts: number | null
  pas: number | null
  mode: AgendaMode
}): AgendaCalculation => {
  const attendanceNormalized = input.meetingCount > 0
    ? roundOne(input.present / input.meetingCount * 100)
    : 0
  const taskSum = input.tasks.reduce((total, score) => total + score, 0)
  const taskNormalized = input.tasks.length > 0 ? roundOne(taskSum / input.tasks.length) : null
  // Keputusan manajemen 27 Des 2026: patokan rekap Agenda Mengajar — salah
  // satu nilai kosong, nilai akhir otomatis kosong (strip). Komponen wajib:
  // Tugas (minimal 1 terisi) + PTS, dan pada fase akhir + PAS. Pertemuan/
  // Kehadiran TIDAK mengosongkan (catatannya hanya ada di sebagian data).
  // `missing` menyebut SEMUA komponen yang kurang, bukan hanya yang pertama.
  const kurang: string[] = []
  if (taskNormalized === null) kurang.push('Tugas')
  if (input.pts === null) kurang.push('PTS')
  if (input.mode === 'akhir' && input.pas === null) kurang.push('PAS')
  const missing = kurang.join(', ')

  // Komponen wajib belum lengkap -> tidak ada nilai akhir (bukan renormalisasi
  // komponen terisi, bukan dihitung 0). Lengkap -> rumus bobot seperti semula;
  // kehadiran tanpa catatan pertemuan tidak ikut bobot (dinormalisasi dari
  // komponen nilai yang lengkap).
  const komponen: [number, number][] = []
  if (input.meetingCount > 0) komponen.push([attendanceNormalized, 0.3])
  if (taskNormalized !== null) komponen.push([taskNormalized, 0.2])
  if (input.pts !== null) komponen.push([input.pts, input.mode === 'sementara' ? 0.5 : 0.1])
  if (input.mode === 'akhir' && input.pas !== null) komponen.push([input.pas, 0.4])
  const totalBobot = komponen.reduce((t, [, b]) => t + b, 0)
  const weighted = missing === '' && totalBobot > 0
    ? komponen.reduce((t, [v, b]) => t + v * b, 0) / totalBobot
    : null

  return {
    present: input.present,
    meetingCount: input.meetingCount,
    attendanceNormalized,
    taskSum,
    taskCount: input.tasks.length,
    taskNormalized,
    pts: input.pts,
    pas: input.pas,
    finalScore: weighted === null ? null : roundOne(weighted),
    missing
  }
}

export const useAgendaMengajar = () => {
  const client = useSupabaseClient()
  const user = useSupabaseUser()

  // @nuxtjs/supabase v2: useSupabaseUser() mengembalikan klaim JWT, ID pengguna ada di `sub`
  // (bukan `id` seperti objek user lama). Pola yang sama dipakai useRbac/CbtV2Bank.
  const requireUserId = () => {
    const id = (user.value as any)?.id ?? (user.value as any)?.sub
    if (!id) throw new Error('Sesi pengguna tidak tersedia.')
    return id as string
  }

  // grade null = semua jenjang (buku pribadi guru yang mengajar di SMP dan SMK).
  const loadBooks = async (academicYear: string, semester: 1 | 2, grade: 'SMP' | 'SMK' | null) => {
    const { data, error } = await client.rpc('agenda_context', {
      target_tahun_ajaran: academicYear,
      target_semester: semester,
      target_grade: grade
    })
    if (error) throw error
    return ((data || []) as any[]).map(normalisasiBukuAgenda)
  }

  // Hanya Superadmin: RPC menolak akun lain.
  const loadRekap = async (academicYear: string, semester: 1 | 2, grade: 'SMP' | 'SMK') => {
    const { data, error } = await client.rpc('agenda_rekap', {
      target_tahun_ajaran: academicYear,
      target_semester: semester,
      target_grade: grade
    })
    if (error) throw error
    return (data || []) as AgendaRekapRow[]
  }

  const loadTab = async (bookId: string, tab: AgendaTab) => {
    const { data, error } = await client.rpc('agenda_tab_data', {
      target_buku_id: bookId,
      target_tab: tab
    })
    if (error) throw error
    return data as unknown as AgendaTabData
  }

  const saveMeeting = async (bookId: string, meeting: Pick<AgendaMeeting, 'pertemuan_ke' | 'tanggal' | 'topik' | 'kegiatan'>) => {
    const { error } = await client.from('agenda_pertemuan').upsert({
      buku_id: bookId,
      pertemuan_ke: meeting.pertemuan_ke,
      tanggal: meeting.tanggal,
      topik: meeting.topik,
      kegiatan: meeting.kegiatan,
      updated_by: requireUserId()
    }, { onConflict: 'buku_id,pertemuan_ke' })
    if (error) throw error
    invalidasiCacheRaport(); invalidasiCacheAgenda()
  }

  const saveAttendance = async (
    bookId: string,
    meetingNumber: number,
    studentId: string,
    status: AttendanceStatus
  ) => {
    if (status === 'H') {
      const { error } = await client
        .from('agenda_kehadiran')
        .delete()
        .eq('buku_id', bookId)
        .eq('pertemuan_ke', meetingNumber)
        .eq('siswa_id', studentId)
      if (error) throw error
      invalidasiCacheRaport(); invalidasiCacheAgenda()
      return
    }

    const { data, error } = await client.from('agenda_kehadiran').upsert({
      buku_id: bookId,
      pertemuan_ke: meetingNumber,
      siswa_id: studentId,
      status,
      updated_by: requireUserId()
    }, { onConflict: 'buku_id,pertemuan_ke,siswa_id' }).select('id')
    if (error) throw error
    if (!data?.length) throw new Error('Kehadiran tidak tersimpan. Muat ulang halaman lalu coba lagi.')
    invalidasiCacheRaport(); invalidasiCacheAgenda()
  }

  // Nilai manual adalah lapisan penyesuaian di atas nilai awal CBT/LMS: baris sumber tidak dihapus
  // dan nilai awalnya tetap tersimpan (nilai_awal, 0146). Mengosongkan nilai yang punya nilai awal
  // mengembalikan nilai efektif ke nilai awal; mengosongkan nilai bersumber tanpa nilai awal ditolak
  // agar nilai hasil ujian tidak hilang sebelum SQL 0146 dijalankan.
  const saveScore = async (
    bookId: string,
    studentId: string,
    type: ScoreType,
    value: string,
    number: number | null = null,
    asal?: Pick<AgendaScore, 'nilai_awal' | 'sumber_exam_id' | 'sumber_ujian_id'>
  ) => {
    if (!value.trim()) {
      if (asal?.nilai_awal) {
        let request = client
          .from('agenda_nilai')
          .update({ nilai: asal.nilai_awal, diubah_manual: false, updated_by: requireUserId() } as any)
          .eq('buku_id', bookId)
          .eq('siswa_id', studentId)
          .eq('jenis', type)
        request = number === null ? request.is('nomor', null) : request.eq('nomor', number)
        const { data, error } = await request.select('id')
        if (error) throw error
        if (!data?.length) throw new Error('Nilai tidak tersimpan. Muat ulang halaman lalu coba lagi.')
        invalidasiCacheRaport(); invalidasiCacheAgenda()
        return
      }
      if (asal?.sumber_exam_id || asal?.sumber_ujian_id) {
        throw new Error('Nilai awal dari ujian tidak dapat dikosongkan. Isi nilai penyesuaiannya, atau kosongkan setelah SQL 0146 dijalankan untuk kembali ke nilai awal.')
      }
      let request = client
        .from('agenda_nilai')
        .delete()
        .eq('buku_id', bookId)
        .eq('siswa_id', studentId)
        .eq('jenis', type)
      request = number === null ? request.is('nomor', null) : request.eq('nomor', number)
      const { error } = await request
      if (error) throw error
      invalidasiCacheRaport(); invalidasiCacheAgenda()
      return
    }

    const payload: Record<string, unknown> = {
      buku_id: bookId,
      siswa_id: studentId,
      jenis: type,
      nomor: number,
      nilai: value.trim(),
      // Penyesuaian manual guru/wali: sinkron CBT/LMS berikutnya tidak boleh menimpanya (0146).
      diubah_manual: true,
      updated_by: requireUserId()
    }
    let { data, error } = await client.from('agenda_nilai')
      .upsert(payload as any, { onConflict: 'buku_id,siswa_id,jenis,nomor' }).select('id')
    // Sebelum SQL 0146 dijalankan kolom diubah_manual belum ada: ulangi tanpa kolom itu.
    if (error && /diubah_manual/.test(error.message || '')) {
      delete payload.diubah_manual
      ;({ data, error } = await client.from('agenda_nilai')
        .upsert(payload as any, { onConflict: 'buku_id,siswa_id,jenis,nomor' }).select('id'))
    }
    if (error) throw error
    if (!data?.length) throw new Error('Nilai tidak tersimpan. Muat ulang halaman lalu coba lagi.')
    invalidasiCacheRaport(); invalidasiCacheAgenda()
  }

  // Impor Excel: sel yang berubah disimpan per potongan 50 baris, bukan satu
  // upsert raksasa. Policy RLS agenda dievaluasi per baris, jadi satu request
  // 390 sel menabrak timeout gateway/statement (22 Des 2026, XII AK Bahasa
  // Inggris); per potongan tiap request jauh di bawah batas dan guru melihat
  // progresnya. Potongan yang kena timeout dipecah dua dan dicoba lagi
  // (idempoten, kunci upsert sama), jadi file sebesar apa pun tetap masuk
  // bahkan sebelum SQL 0185 dijalankan.
  // Payload tidak menyentuh nilai_awal/sumber, jadi nilai awal CBT tetap utuh
  // dan nilai impor berlaku sebagai penyesuaian guru (diubah_manual).
  const saveScoresBulk = async (
    bookId: string,
    perubahan: AgendaScoreBulkInput[],
    onProgress?: (tersimpan: number, total: number) => void
  ) => {
    if (!perubahan.length) return
    const updatedBy = requireUserId()
    const payload = perubahan.map(p => ({
      buku_id: bookId,
      siswa_id: p.siswa_id,
      jenis: p.jenis,
      nomor: p.nomor,
      nilai: p.baru,
      diubah_manual: true,
      updated_by: updatedBy
    }))
    let tersimpan = 0
    const simpanPotongan = async (potongan: typeof payload): Promise<void> => {
      let { data, error } = await client.from('agenda_nilai')
        .upsert(potongan as any, { onConflict: 'buku_id,siswa_id,jenis,nomor' }).select('id')
      if (error && /diubah_manual/.test(error.message || '')) {
        const tanpaManual = potongan.map(({ diubah_manual: _abaikan, ...sisa }) => sisa)
        ;({ data, error } = await client.from('agenda_nilai')
          .upsert(tanpaManual as any, { onConflict: 'buku_id,siswa_id,jenis,nomor' }).select('id'))
      }
      if (error || !data || data.length !== potongan.length) {
        const layakPecah = !error
          || /timeout|57014|504|failed to fetch|network/i.test(`${error.code || ''} ${error.message || ''}`)
        if (layakPecah && potongan.length > 10) {
          const tengah = Math.ceil(potongan.length / 2)
          await simpanPotongan(potongan.slice(0, tengah))
          await simpanPotongan(potongan.slice(tengah))
          return
        }
        throw error || new Error('Nilai impor tidak tersimpan seluruhnya. Muat ulang halaman lalu coba lagi.')
      }
      tersimpan += potongan.length
      onProgress?.(tersimpan, payload.length)
    }
    try {
      for (let i = 0; i < payload.length; i += 50) {
        await simpanPotongan(payload.slice(i, i + 50))
      }
    } catch (error: any) {
      // Sebagian sudah masuk: beri tahu persis berapa, sisanya cukup impor
      // ulang file yang sama (sel yang sudah sama dilewati pratinjau).
      if (tersimpan > 0) {
        throw new Error(`${tersimpan} dari ${payload.length} nilai sudah tersimpan. Impor ulang file yang sama untuk menyimpan sisanya. (${error?.message || 'simpan gagal'})`)
      }
      throw error
    }
    invalidasiCacheRaport(); invalidasiCacheAgenda()
  }

  // Pengaturan mulai hitung kehadiran per buku (0146). Sebelum SQL dijalankan panggilan ini gagal
  // dengan pesan apa adanya dan tampilan tetap memakai bawaan pertemuan ke-1.
  const saveKehadiranMulai = async (bookId: string, mulai: number) => {
    const { data, error } = await client
      .from('agenda_buku')
      .update({ kehadiran_mulai_pertemuan: mulai } as any)
      .eq('id', bookId)
      .select('id')
    if (error) throw error
    if (!data?.length) throw new Error('Pengaturan kehadiran tidak tersimpan. Muat ulang halaman lalu coba lagi.')
    invalidasiCacheRaport(); invalidasiCacheAgenda()
  }

  const loadIntegrityReport = async () => {
    const { data, error } = await client.rpc('agenda_integrity_report')
    if (error) throw error
    return (data || []) as Array<{ pemeriksaan: string; jumlah: number }>
  }

  return {
    loadBooks,
    loadRekap,
    loadTab,
    saveMeeting,
    saveAttendance,
    saveScore,
    saveScoresBulk,
    saveKehadiranMulai,
    loadIntegrityReport
  }
}
