import { computed } from 'vue'
import type { BankPackage, BankQuestionItem, ExamItem, GradeType, LiveStudent } from '~/components/adminV2/cbt/cbtV2Data'
import { parseButirKisi, teksDariButir, type ButirKisi } from '~/utils/kisiBloom'
import type { AksiRbac } from './rbacCore'
import { bolehAksesBank, pengampuProduktifBank, type AksesBankAkun } from '~/utils/cbtAksesBank'
import { blokJadwal, type BarisJadwal } from '~/utils/cbtJadwalUjian'
import type { NilaiPenugasan } from '~/utils/cbtNilai'
import type { JawabanPenugasan } from '~/utils/cbtDetailJawaban'
import { bolehKoreksiUjianMurni } from '~/utils/cbtKoreksiEsai'
import type { BarisJadwalSusulan, PengawasPerRuangSusulan, SlotSusulanTambahan } from '~/utils/cbtSusulan'
import type { SesiArsipSusulanTambahan } from '~/utils/cbtArsip'
import { barisAmpuProduktif, paketDariMapel, useProduktif, type DataProduktif } from './useProduktif'
import { perluMuatMaster, perluMuatPenuh } from '~/utils/adminCbtLoad'

export interface EsaiKoreksi {
  questionId: string
  nomor: number
  pertanyaan: string
  rubrik: string | null
  jawabanPasti: string | null
  jawaban: string | null
  skor: number | null
  bobot: number
}

export type AssessmentSource = 'cbt' | 'ujian_harian'
const questionRequests = new Map<AssessmentSource, Promise<void>>()
const bankDetailRequests = new Map<string, Promise<BankPackage | null>>()
const bankListRequests = new Map<string, Promise<void>>()
const indeksRequests = new Map<AssessmentSource, Promise<void>>()
const nilaiRequests = new Map<string, Promise<unknown>>()
const cacheJawaban = new Map<string, JawabanPenugasan[]>()
const jawabanRequests = new Map<string, Promise<JawabanPenugasan[]>>()
// Cache detail ujian per id: membuka detail mapel yang sama lagi tidak memicu query ulang selama masih segar.
const cacheMonitoring = new Map<string, { at: number, data: LiveStudent[] }>()
// Nama + NIS siswa jarang berubah: disimpan sekali, polling pelanggaran cukup satu query ringan.
const cacheMurid = new Map<string, { name: string, nis: string }>()

const assessmentTables = (source: AssessmentSource) => source === 'ujian_harian'
  ? { banks: 'ujian_harian_banks', questions: 'ujian_harian_questions', exams: 'ujian_harian', assignments: 'ujian_harian_assignments', answers: 'ujian_harian_answers', violations: 'ujian_harian_violations' }
  : { banks: 'question_banks', questions: 'questions', exams: 'exams', assignments: 'exam_assignments', answers: 'exam_answers', violations: 'exam_violations' }

export interface PelanggaranRombel {
  id: string
  examId: string
  studentId: string
  nama: string
  nis: string
  jenis: string
  waktu: string
  ke: number
  terkunci: boolean
  kode: string
  selesai: boolean
  assignmentId: string
  dipulihkan: boolean
}

export interface CbtClass {
  id: string
  name: string
  grade: GradeType
  major: string
  room: string
  academicYear: string
  studentCount: number
  boysCount: number
  girlsCount: number
  teacher: string
  homeroomTeacherId: string | null
  teacherNip: string
}

// Satu baris daftar susulan/remedial satu kelas (RPC cbt_admin_daftar_susulan).
// Agregat dihitung di database; klien hanya menerima siswa yang perlu susulan/remedial.
// roomId/roomName = ruang ujian siswa itu (0155): ruang susulan otomatis mengikuti
// ruang tersebut, null bila siswa belum dimasukkan ke ruang ujian.
export interface BarisSusulanKelas {
  assignmentId: string
  examId: string
  mapel: string
  namaUjian: string
  mulaiUjian: string
  nama: string
  nis: string
  status: string // belum_mulai | berlangsung | terkunci | selesai
  terjawab: number
  totalSoal: number
  nilai: number | null
  kkm: number
  menunggu: number
  pelanggaranTerbesar: number
  terkunciKe: number
  susulanMulai: string | null
  susulanSelesai: string | null
  roomId: string | null
  roomName: string | null
  // Dihentikan paksa Superadmin (0167): tetap kandidat susulan berlabel,
  // penjadwalannya keputusan Superadmin & panitia ujian.
  dihentikanPaksa: boolean
  hentiKategori: string | null
}

// Satu baris panel Hentikan Paksa (RPC cbt_admin_daftar_berlangsung, 0167).
export interface BarisBerlangsung {
  assignmentId: string
  examId: string
  nama: string
  nis: string
  kelas: string
  mapel: string
  namaUjian: string
  ruang: string | null
  mulaiUjian: string
  durasi: number
  startedAt: string | null
  terjawab: number
  totalSoal: number
  pelanggaran: number
  status: string
  dihentikanPaksa: boolean
  hentiKategori: string | null
  hentiAlasan: string | null
  hentiCatatan: string | null
  dihentikanPada: string | null
  hentiOleh: string | null
}

// Satu baris audit henti paksa (RPC cbt_admin_riwayat_henti, 0167).
export interface RiwayatHentiPaksa {
  id: string
  assignmentId: string
  aksi: 'henti' | 'pulihkan' | 'jadwal_susulan'
  kategori: string
  alasan: string
  catatan: string
  aktorNama: string
  aktif: boolean
  waktu: string
  nama: string
  kelas: string
  mapel: string
  namaUjian: string
}

// Sesi Ujian Susulan Tambahan (0157): Senin/Selasa Jam 1-3, mapel per slot
// ditentukan panitia, pengawas standby per slot, tanpa ruang.
export interface SlotSesiSusulanTambahan {
  id: string
  jam: number
  mulai: string
  selesai: string
  supervisorId: string | null
  supervisorName: string | null
  subjects: { id: string, name: string }[]
  jumlahKlaim: number
}
export interface SesiSusulanTambahan {
  id: string
  nama: string
  grade: GradeType
  slots: SlotSesiSusulanTambahan[]
}

export interface CbtTeacher {
  id: string
  nip: string
  name: string
  grade: 'SMP' | 'SMK' | 'Yayasan'
}

export interface CbtSubject {
  id: string
  code: string
  name: string
  grade: GradeType
  kkm: number
}

export interface CbtExamInput {
  id?: string
  name: string
  classId: string
  subjectId: string
  questionBankId: string
  questionIds: string[]
  supervisorId?: string
  startsAt: string
  duration: number
  token?: string
  acakPg?: boolean
  acakSingkat?: boolean
  acakEsai?: boolean
  jenis?: 'akhir' | 'tengah_semester' | 'harian' | 'pr' // CBT: akhir/tengah semester; LMS: harian/pr
  tugasKe?: number | null // LMS: nomor Nilai Tugas di Agenda Mengajar; null = tidak masuk nilai tugas
}

const isUuid = (value?: string) =>
  !!value && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)

const formatDate = (value: string) =>
  new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value))

const formatTime = (value: string, duration: number) => {
  const start = new Date(value)
  const end = new Date(start.getTime() + duration * 60_000)
  const formatter = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false })
  return `${formatter.format(start)} - ${formatter.format(end)}`
}

const examStatus = (status: string, startsAt: string, duration: number): ExamItem['status'] => {
  if (status === 'selesai') return 'Selesai'
  const now = Date.now()
  const start = new Date(startsAt).getTime()
  const end = start + duration * 60_000
  if (now >= start && now < end) return 'Berlangsung'
  if (now >= end) return 'Selesai'
  return 'Terjadwal'
}

export const useAdminCbtData = (source: AssessmentSource = 'cbt') => {
  const client = useSupabaseClient()
  const tables = assessmentTables(source)
  const stateKey = source === 'ujian_harian' ? 'ujian-harian' : 'cbt'
  const classes = useState<CbtClass[]>(`${stateKey}-master-classes`, () => [])
  const subjects = useState<CbtSubject[]>(`${stateKey}-master-subjects`, () => [])
  const classSubjects = useState<(BarisJadwal & { teacher_id?: string | null })[]>(`${stateKey}-class-subjects`, () => [])
  const produktifStore = useProduktif()
  const produktif = useState<DataProduktif>(`${stateKey}-produktif`, () => ({ siap: false, baris: [], mapelPaket: {} }))
  const rbac = useRbac()
  const teachers = useState<CbtTeacher[]>('admin-master-teachers', () => [])
  const bankPackages = useState<BankPackage[]>(`${stateKey}-bank-packages`, () => [])
  const exams = useState<ExamItem[]>(`${stateKey}-exams`, () => [])
  const loading = useState(`${stateKey}-data-loading`, () => false)
  const error = useState<string | null>(`${stateKey}-data-error`, () => null)
  const loaded = useState(`${stateKey}-data-loaded`, () => false)
  // Master saja (kelas/guru/siswa/jadwal) untuk halaman Manajemen Kelas: tanpa exams+ringkasan.
  // `loaded` di atas tetap khusus data ujian penuh, jadi kelas -> CBT tetap memuat ujian.
  const masterLoaded = useState(`${stateKey}-master-loaded`, () => false)
  const masterLoading = useState(`${stateKey}-master-loading`, () => false)
  const masterError = useState<string | null>(`${stateKey}-master-error`, () => null)
  const subjectsLoaded = useState(`${stateKey}-subjects-loaded`, () => false)
  // Jadwal penuh (hari+jam, untuk blok bentrok ujian) hanya dimuat load() penuh;
  // master ringan cukup kelas+mapel+guru.
  const jadwalPenuhLoaded = useState(`${stateKey}-jadwal-penuh-loaded`, () => false)
  const bankCountsLoaded = useState(`${stateKey}-bank-counts-loaded`, () => false)
  // Daftar bank dimuat malas per jenjang (loadBanks), bukan di load() halaman: membuka portal/
  // tab lain tidak lagi menarik semua bank + hitungan soal semua bank.
  const bankGradesLoaded = useState<string[]>(`${stateKey}-bank-grades-loaded`, () => [])
  const bankLoading = useState(`${stateKey}-bank-loading`, () => false)
  const loadedBankIds = useState<string[]>(`${stateKey}-loaded-bank-ids`, () => [])
  const questionsLoaded = useState(`${stateKey}-questions-loaded`, () => false)

  const questionsLoading = useState(`${stateKey}-questions-loading`, () => false)
  // PostgREST membatasi 1000 baris per permintaan; ambil bertahap agar hitungan siswa per kelas tidak terpotong.
  const fetchSiswaAktif = async () => {
    const pageQuery = (from: number, withCount = false) => client.from('students')
      .select('class_id, gender', withCount ? { count: 'exact' } : undefined).eq('active', true).order('id').range(from, from + 999)
    const first = await pageQuery(0, true)
    if (first.error) return { data: null, error: first.error }
    const rows: any[] = [...(first.data ?? [])]
    // Halaman berikutnya diambil paralel (total diketahui dari halaman pertama).
    const offsets: number[] = []
    for (let from = 1000; from < (first.count ?? 0); from += 1000) offsets.push(from)
    const rest = await Promise.all(offsets.map(from => pageQuery(from)))
    for (const page of rest) {
      if (page.error) return { data: null, error: page.error }
      rows.push(...(page.data ?? []))
    }
    return { data: rows, error: null }
  }
  const BANK_KOLOM = 'id, code, name, owner_teacher_id, classroom, subject, grade, difficulty, teacher_name, has_interactive, updated_at, class_id, subject_id'
  const BANK_KOLOM_DETAIL = 'id, code, name, description, kisi_kisi, owner_teacher_id, classroom, subject, grade, difficulty, teacher_name, has_interactive, updated_at, class_id, subject_id'
  const petaBank = (row: any, classById: Map<string, CbtClass>, subjectById: Map<string, CbtSubject>, questions: BankQuestionItem[], hitungan?: any): BankPackage => ({
    id: row.id,
    code: row.code,
    name: row.name || row.subject,
    description: row.description ?? undefined,
    kisiKisi: row.kisi_kisi ?? undefined,
    kisiButir: parseButirKisi(row.kisi_butir),
    ownerTeacherId: row.owner_teacher_id ?? null,
    classId: row.class_id,
    subjectId: row.subject_id,
    classroom: classById.get(row.class_id)?.name ?? row.classroom,
    subject: subjectById.get(row.subject_id)?.name ?? row.subject,
    grade: row.grade,
    difficulty: row.difficulty,
    teacherName: row.teacher_name,
    updatedAt: formatDate(row.updated_at),
    hasInteractive: row.has_interactive,
    questionCount: hitungan?.question_count ?? questions.length,
    formatCounts: hitungan ? { PG: hitungan.pg_count ?? 0, Isian: hitungan.isian_count ?? 0, Esai: hitungan.esai_count ?? 0, Interaktif: hitungan.interaktif_count ?? 0 } : undefined,
    questions
  })
  const memuatRingan = useState(`${stateKey}-data-loading-ringan`, () => false)

  // Query master bersama loadMaster() dan load() penuh. Produktif = 2 query kecil di dalamnya.
  const queryJadwal = (penuh: boolean) => client.from('class_schedules')
    .select(penuh ? 'class_id, subject_id, teacher_id, day_of_week, starts_at, ends_at' : 'class_id, subject_id, teacher_id')
    .eq('active', true)
  const queryMaster = (jadwalPenuh = false) => Promise.all([
    client.from('classes').select('id, name, grade, major, room, academic_year, homeroom_teacher_id, active').eq('active', true).order('name'),
    fetchSiswaAktif(),
    client.from('teachers').select('id, nip, name, grade, active').eq('active', true),
    queryJadwal(jadwalPenuh),
    produktifStore.muat()
  ])
  // Mapel saja (kecil, ber-cache sesi): tab Bank Soal tidak perlu load() penuh untuk ini.
  const loadSubjects = async () => {
    if (subjectsLoaded.value) return
    const { data, error: err } = await client.from('subjects').select('id, code, name, grade, kkm, active').eq('active', true).order('name')
    if (err) throw err
    subjects.value = (data ?? []).map((row: any) => ({ id: row.id, code: row.code, name: row.name, grade: row.grade, kkm: row.kkm }))
    subjectsLoaded.value = true
  }

  // Terapkan hasil master tanpa membatalkan data utama: query pendukung (jadwal/guru/siswa)
  // yang gagal tidak mengosongkan rombel yang sukses; galatnya dilaporkan lewat masterError.
  const terapkanMaster = (classResult: any, studentResult: any, teacherResult: any, scheduleResult: any, produktifData: DataProduktif) => {
    const galat = [classResult, studentResult, teacherResult, scheduleResult].find(r => r?.error)?.error
    masterError.value = galat ? (galat.message ?? 'Data rombel gagal dimuat.') : null
    produktif.value = produktifData
    if (!scheduleResult.error) {
      classSubjects.value = [...(scheduleResult.data ?? []), ...barisAmpuProduktif(produktifData, source)]
    } else if (!classSubjects.value.length) {
      classSubjects.value = barisAmpuProduktif(produktifData, source)
    }
    if (!teacherResult.error) {
      teachers.value = (teacherResult.data ?? []).map((row: any) => ({ id: row.id, nip: row.nip, name: row.name, grade: row.grade }))
    }
    if (!classResult.error) {
      const teacherById = new Map(teachers.value.map((row: any) => [row.id, row]))
      const lamaById = new Map(classes.value.map(item => [item.id, item]))
      const studentCounts = new Map<string, number>()
      const boysCounts = new Map<string, number>()
      for (const student of studentResult.error ? [] : studentResult.data ?? []) {
        if (!student.class_id) continue
        studentCounts.set(student.class_id, (studentCounts.get(student.class_id) ?? 0) + 1)
        if (student.gender === 'L') boysCounts.set(student.class_id, (boysCounts.get(student.class_id) ?? 0) + 1)
      }
      classes.value = (classResult.data ?? []).map((row: any) => {
        const lama = lamaById.get(row.id)
        const total = studentResult.error ? lama?.studentCount ?? 0 : studentCounts.get(row.id) ?? 0
        const laki = studentResult.error ? lama?.boysCount ?? 0 : boysCounts.get(row.id) ?? 0
        return {
          id: row.id, name: row.name, grade: row.grade, major: row.major ?? '', room: row.room ?? '',
          academicYear: row.academic_year, studentCount: total, boysCount: laki, girlsCount: total - laki,
          teacher: teacherById.get(row.homeroom_teacher_id)?.name ?? lama?.teacher ?? '',
          homeroomTeacherId: row.homeroom_teacher_id ?? null,
          teacherNip: teacherById.get(row.homeroom_teacher_id)?.nip ?? lama?.teacherNip ?? ''
        }
      })
      // Sukses penuh saja yang menandai master siap; galat sebagian boleh dicoba lagi.
      masterLoaded.value = !galat
    }
    return galat ?? null
  }

  // Halaman Manajemen Kelas/detail: master saja, tanpa exams/ringkasan/subjects.
  const loadMaster = async (force = false) => {
    if (masterLoading.value || !perluMuatMaster(masterLoaded.value, loaded.value, force)) {
      if (loaded.value) masterLoaded.value = true
      return
    }
    masterLoading.value = true
    if (force) masterError.value = null
    try {
      const [classResult, studentResult, teacherResult, scheduleResult, produktifData] = await queryMaster()
      terapkanMaster(classResult, studentResult, teacherResult, scheduleResult, produktifData)
      if (force) jadwalPenuhLoaded.value = false
      // Master berubah (mutasi rombel/siswa): nama/hitungan di exams lama tidak lagi segar,
      // halaman CBT berikutnya memuat penuh lagi. Halaman kelas tidak terpengaruh.
      if (force && loaded.value) loaded.value = false
    } catch (loadError: any) {
      masterError.value = loadError?.message ?? 'Data rombel gagal dimuat.'
    } finally {
      masterLoading.value = false
    }
  }

  // ringan = segarkan hanya yang berubah cepat (ujian, penugasan, pelanggaran); data master (kelas, mapel, siswa, guru,
  // bank, jadwal, pilihan soal ujian) dipakai dari state. Dipakai tab Monitoring yang menyegarkan tiap 15 detik.
  const load = async (force = false, ringan = false) => {
    if (loading.value || (ringan && memuatRingan.value) || !perluMuatPenuh(loaded.value, force)) return
    ringan = ringan && loaded.value
    if (ringan) memuatRingan.value = true
    else { loading.value = true; error.value = null }
    const lewati = Promise.resolve({ data: null, error: null }) as Promise<any>

    try {
      // Kolom jenis (0047) / tipe (0049) belum ada sebelum migrasi dijalankan; ulangi tanpa kolom itu.
      const kolomUjianDasar = 'id, name, class_id, subject_id, question_bank_id, grade, starts_at, duration_minutes, status, code, supervisor_id'
      const ambilUjian = (kolom: string) => client.from(tables.exams).select(kolom).order('starts_at', { ascending: false })
      // Tabel ikatan (soal per ujian & penugasan siswa) WAJIB diambil per halaman 1000 baris: satu query
      // tanpa paging terpotong diam-diam di batas 1000 baris PostgREST, sehingga jumlah soal dan peserta
      // per ujian tampil kurang dan berubah-ubah antar muatan — seolah soal ujian yang sudah dibuat berubah.
      const ambilSemua = async (tabel: string, kolom: string, urutan: string[]) => {
        const halaman = (from: number, withCount = false) => {
          let q = client.from(tabel).select(kolom, withCount ? { count: 'exact' } : undefined) as any
          for (const kolomUrut of urutan) q = q.order(kolomUrut)
          return q.range(from, from + 999) as Promise<any>
        }
        const pertama = await halaman(0, true)
        if (pertama.error) return pertama
        const offsets: number[] = []
        for (let from = 1000; from < (pertama.count ?? 0); from += 1000) offsets.push(from)
        const sisa = await Promise.all(offsets.map(from => halaman(from)))
        const gagal = sisa.find((page: any) => page.error)
        if (gagal?.error) return gagal
        return { data: [...(pertama.data ?? []), ...sisa.flatMap((page: any) => page.data ?? [])], error: null }
      }
      // Satu gelombang paralel: ringkasan RPC + master + subjects + exams sekaligus.
      // Bank soal TIDAK dimuat di sini: daftar bank jenjang aktif dimuat loadBanks() hanya saat
      // tab Bank Soal / form Buat Ujian dibuka, agar buka portal tidak memberatkan database.
      // Master/mapel yang sudah dimuat halaman lain (kelas/bank) tidak diunduh ulang;
      // yang kurang hanya jadwal penuh (hari+jam) untuk blok bentrok ujian.
      const perluMaster = !ringan && (force || !masterLoaded.value)
      const perluJadwalPenuh = !ringan && !perluMaster && !jadwalPenuhLoaded.value
      const [ringkasanResult, masterHasil, subjectResult, examAwal, jadwalPenuhResult] = await Promise.all([
        client.rpc('cbt_admin_ringkasan', { p_source: source }) as Promise<any>,
        perluMaster ? queryMaster(true) : Promise.resolve(null),
        ringan || (subjectsLoaded.value && !force) ? lewati : client.from('subjects').select('id, code, name, grade, kkm, active').eq('active', true).order('name'),
        ambilUjian(`${kolomUjianDasar}, ${source === 'cbt' ? 'jenis' : 'tipe, tugas_ke'}, acak_esai, acak_pg, acak_singkat`),
        perluJadwalPenuh ? queryJadwal(true) : lewati
      ]) as [any, any, any, any, any]
      const ringkasanAda = !ringkasanResult.error
      const [classResult, studentResult, teacherResult, scheduleResult, produktifData] = masterHasil
        ?? [{ data: null, error: null }, { data: null, error: null }, { data: null, error: null }, { data: null, error: null }, produktif.value]
      // Fallback deploy sebelum migrasi 0138 dijalankan: RPC belum ada -> jalur lama ambilSemua.
      let assignmentResult: any = { data: [], error: null }
      let selectionResult: any = { data: null, error: null }
      let violationResult: any = { data: [], error: null }
      let pengawasResult: any = { data: [], error: null }
      let ringkasanGalat: any = null
      if (!ringkasanAda) {
        if (/cbt_admin_ringkasan|PGRST202|does not exist|not find the function/i.test(String(ringkasanResult.error?.message || ringkasanResult.error?.code || ''))) {
          ;[assignmentResult, selectionResult, violationResult, pengawasResult] = await Promise.all([
            ambilSemua(tables.assignments, 'id, exam_id, student_id, status', ['id']),
            ringan ? lewati : ambilSemua(source === 'cbt' ? 'exam_questions' : 'ujian_harian_exam_questions', 'exam_id, question_id, position', ['exam_id', 'position', 'question_id']),
            client.from(tables.violations).select('assignment_id').eq('dipulihkan', false),
            source === 'cbt' ? ambilSemua('exam_room_exams', 'exam_id, room_id, supervisor_id, exam_rooms(name)', ['exam_id', 'room_id']) : lewati
          ])
        } else {
          ringkasanGalat = ringkasanResult.error
        }
      }

      const examResult = examAwal.error && /jenis|tipe|acak_|tugas_ke/i.test(String(examAwal.error.message || '')) ? await ambilUjian(kolomUjianDasar) : examAwal
      // Master diterapkan apa pun hasil ujian: galat exams/ringkasan tidak membatalkan rombel.
      const masterGalat = masterHasil ? terapkanMaster(classResult, studentResult, teacherResult, scheduleResult, produktifData) : null
      if (masterHasil && !scheduleResult.error) jadwalPenuhLoaded.value = true
      if (perluJadwalPenuh && !jadwalPenuhResult.error) {
        classSubjects.value = [...(jadwalPenuhResult.data ?? []), ...barisAmpuProduktif(produktif.value, source)]
        jadwalPenuhLoaded.value = true
      }
      const ujianGalat = [subjectResult, examResult, assignmentResult, selectionResult, violationResult]
        .find(result => result.error)?.error ?? ringkasanGalat
      const firstError = ujianGalat ?? masterGalat
      if (firstError && !ringan) error.value = firstError.message ?? 'Data CBT gagal dimuat.'
      // Exams lama dipertahankan bila query ujian/ringkasan gagal; tidak dikosongkan.
      if (ujianGalat) return
      if (!ringan && subjectResult.data && !subjectResult.error) {
        subjects.value = (subjectResult.data ?? []).map((row: any) => ({
          id: row.id, code: row.code, name: row.name, grade: row.grade, kkm: row.kkm
        }))
        subjectsLoaded.value = true
      }

      const teacherById = new Map(teachers.value.map((row: any) => [row.id, row]))
      const pengawasRuang = new Map<string, Set<string>>()
      const ruangPengawas = new Map<string, Map<string, { room: string, supervisor: string, supervisorId?: string }>>()
      const ringkasanByExam = new Map<string, any>((ringkasanAda ? ringkasanResult.data ?? [] : []).map((row: any) => [row.exam_id, row]))
      if (ringkasanAda) {
        for (const row of ringkasanResult.data ?? []) {
          const perRuang = new Map<string, { room: string, supervisor: string, supervisorId?: string }>()
          for (const item of row.room_supervisors ?? []) {
            if (item.supervisorId) {
              pengawasRuang.set(row.exam_id, (pengawasRuang.get(row.exam_id) ?? new Set()).add(item.supervisorId))
            }
            perRuang.set(item.room, {
              room: item.room ?? 'Ruang ujian',
              supervisor: item.supervisor ?? '',
              supervisorId: item.supervisorId ?? undefined
            })
          }
          ruangPengawas.set(row.exam_id, perRuang)
        }
      }
      for (const row of pengawasResult.error ? [] : pengawasResult.data ?? []) {
        if (row.supervisor_id) {
          pengawasRuang.set(row.exam_id, (pengawasRuang.get(row.exam_id) ?? new Set()).add(row.supervisor_id))
        }
        const perRuang = ruangPengawas.get(row.exam_id) ?? new Map()
        perRuang.set(row.room_id, {
          room: row.exam_rooms?.name ?? 'Ruang ujian',
          supervisor: row.supervisor_id ? teacherById.get(row.supervisor_id)?.name ?? '' : '',
          supervisorId: row.supervisor_id ?? undefined
        })
        ruangPengawas.set(row.exam_id, perRuang)
      }
      const namaPengawas = (row: any) => pengawasRuang.has(row.id)
        ? [...pengawasRuang.get(row.id)!].map(id => teacherById.get(id)?.name).filter(Boolean).join(', ')
        : teacherById.get(row.supervisor_id)?.name ?? ''
      const daftarRuangPengawas = (row: any) => [...(ruangPengawas.get(row.id)?.values() ?? [])]
        .sort((a, b) => a.room.localeCompare(b.room, 'id-ID', { numeric: true }))
      const classById = new Map(classes.value.map(item => [item.id, item]))
      const subjectById = new Map(subjects.value.map(item => [item.id, item]))
      // Mode ringan tidak mengambil pilihan soal ujian; pakai yang sudah ada (ujian yang baru muncul = semua soal sampai muat penuh).
      const pilihanLama = new Map(exams.value.map(item => [item.id, item.questionIds]))

      const assignments = new Map<string, { total: number; doing: number; collected: number }>()
      if (ringkasanAda) {
        for (const row of ringkasanResult.data ?? []) {
          assignments.set(row.exam_id, { total: row.participants ?? 0, doing: row.doing ?? 0, collected: row.collected ?? 0 })
        }
      }
      for (const row of assignmentResult.data ?? []) {
        const count = assignments.get(row.exam_id) ?? { total: 0, doing: 0, collected: 0 }
        count.total += 1
        if (row.status === 'berlangsung' || row.status === 'terkunci') count.doing += 1
        if (row.status === 'selesai') count.collected += 1
        assignments.set(row.exam_id, count)
      }
      const bankById = new Map(bankPackages.value.map(item => [item.id, item]))
      const assignmentById = new Map((assignmentResult.data ?? []).map((row: any) => [row.id, row]))
      const violationCounts = new Map<string, number>()
      const violatorsByExam = new Map<string, Set<string>>()
      if (ringkasanAda) {
        for (const row of ringkasanResult.data ?? []) {
          violationCounts.set(row.exam_id, row.violations ?? 0)
          violatorsByExam.set(row.exam_id, new Set(row.violator_ids ?? []))
        }
      }
      for (const row of violationResult.data ?? []) {
        const a: any = assignmentById.get(row.assignment_id)
        if (!a) continue
        violationCounts.set(a.exam_id, (violationCounts.get(a.exam_id) ?? 0) + 1)
        if (!violatorsByExam.has(a.exam_id)) violatorsByExam.set(a.exam_id, new Set())
        violatorsByExam.get(a.exam_id)!.add(a.student_id)
      }

      exams.value = (examResult.data ?? [])
        .filter((row: any) => row.status !== 'draf' && row.status !== 'dibatalkan')
        .map((row: any) => {
          const classItem = classById.get(row.class_id)
          const subjectItem = subjectById.get(row.subject_id)
          const counts = assignments.get(row.id) ?? { total: classItem?.studentCount ?? 0, doing: 0, collected: 0 }
          return {
            id: row.id,
            name: row.name,
            classId: row.class_id,
            subjectId: row.subject_id,
            questionBankId: row.question_bank_id,
            // Dari RPC ringkasan ID soal tidak dimuat; edit ujian memuat ID ujian itu saja (muatIdSoalUjian).
            questionIds: ringan
              ? pilihanLama.get(row.id) ?? null
              : ringkasanAda
                ? null
                : selectionResult.data?.some((item: any) => item.exam_id === row.id)
                  ? selectionResult.data.filter((item: any) => item.exam_id === row.id).map((item: any) => item.question_id)
                  : null,
            questionCount: ringkasanAda
              ? ringkasanByExam.get(row.id)?.question_count ?? 0
              : ringan
                ? pilihanLama.get(row.id)?.length
                : selectionResult.data?.filter((item: any) => item.exam_id === row.id).length ?? 0,
            subject: subjectItem?.name ?? '',
            classroom: classItem?.name ?? '',
            grade: row.grade,
            date: formatDate(row.starts_at),
            time: formatTime(row.starts_at, row.duration_minutes),
            startsAt: row.starts_at,
            duration: row.duration_minutes,
            participants: counts.total || classItem?.studentCount || 0,
            status: examStatus(row.status, row.starts_at, row.duration_minutes),
            average: 0,
            kkm: subjectItem?.kkm ?? 75,
            token: row.code,
            collected: counts.collected,
            doing: counts.doing,
            violations: violationCounts.get(row.id) ?? 0,
            violatorIds: [...(violatorsByExam.get(row.id) ?? [])],
            supervisor: namaPengawas(row),
            supervisorId: row.supervisor_id ?? '',
            roomSupervisors: daftarRuangPengawas(row),
            bankCode: bankById.get(row.question_bank_id)?.code ?? '',
            acakPg: row.acak_pg !== false,
            acakSingkat: row.acak_singkat !== false,
            acakEsai: row.acak_esai !== false,
            jenis: source === 'ujian_harian' ? (row.tipe ?? 'harian') : (row.jenis ?? 'akhir'),
            tugasKe: row.tugas_ke ?? null
          } as ExamItem
        })

      // Data ujian siap; master galat sebagian tidak menahan CBT, tapi muat berikutnya mencoba lagi.
      loaded.value = !masterGalat
      // Indeks soal TIDAK dimuat otomatis: ±9.700 baris di latar menjenuhkan database saat ujian.
      // Form Buat Ujian/Bank memuatnya sendiri saat dibuka.
    } catch (loadError: any) {
      // Gagal muat tidak boleh mengosongkan data yang sudah tampil (ringan maupun penuh).
      if (!ringan) error.value = loadError?.message ?? 'Data CBT gagal dimuat.'
    } finally {
      if (ringan) memuatRingan.value = false
      else loading.value = false
    }
  }

  // CBT: kolom unlock_code tertutup (migrasi 0088); kode buka hanya untuk pengawas jadwal di ruang siswa atau Superadmin.
  const kolomKode = source === 'cbt' ? '' : ', unlock_code'
  const isiKodeCbt = async (rows: any[]) => {
    const ids = source === 'cbt' ? rows.filter(row => row.locked).map(row => row.id) : []
    if (!ids.length) return
    let { data, error } = await client.rpc('cbt_kode_buka', { p_violation_ids: ids }) as { data: any[] | null, error: any }
    // Migrasi 0088 belum dijalankan (fungsi belum ada): kolom masih terbuka, baca langsung.
    if (error) ({ data } = await client.from(tables.violations).select('id, unlock_code').in('id', ids) as { data: any[] | null })
    const kode = new Map((data ?? []).map((row: any) => [row.id, row.unlock_code]))
    // RPC database hanya memberi kode ke Superadmin/pengawas ruang siswa. Akun berizin Manajemen
    // Ujian (mis. role Guru Pengajar) mengambil sisa kode lewat endpoint server bergerbang RBAC.
    const belumAda = ids.filter(id => !kode.get(id))
    // Endpoint membatasi 500 id per permintaan: kirim bertahap agar kode siswa yang
    // sedang terkunci tidak terpotong dan tampil strip di akun pengawas.
    for (let i = 0; i < belumAda.length; i += 100) {
      const hasil = await $fetch<any>('/api/admin/cbt/kode-buka', { method: 'POST', body: { ids: belumAda.slice(i, i + 100) } }).catch(() => null)
      for (const row of hasil?.kode ?? []) kode.set(row.id, row.unlock_code)
    }
    for (const row of rows) row.unlock_code = kode.get(row.id) ?? null
  }

  // umurMaksMs > 0: pakai hasil cache bila belum lewat umur itu (detail mapel). 0 = selalu ambil baru (tab Monitoring).
  // ID soal terpasang satu ujian saja, untuk form edit (load() tidak lagi memuat semua ID soal).
  const muatIdSoalUjian = async (examId: string): Promise<string[]> => {
    const { data, error } = await client.rpc('cbt_soal_id_ujian', { p_source: source, p_exam_id: examId }) as { data: any[] | null, error: any }
    if (error) throw new Error(error.message)
    return (data ?? []).map((row: any) => typeof row === 'string' ? row : row.cbt_soal_id_ujian ?? row.id).filter(Boolean)
  }

  // Muat daftar bank satu jenjang saja + hitungan soalnya. Dipanggil saat tab Bank Soal dibuka
  // atau form Buat Ujian (satuan/massal) dibuka; hasilnya di-cache per jenjang selama sesi.
  // Isi soal tetap per bank terpilih lewat loadBankQuestions.
  const loadBanks = (grade: GradeType, force = false): Promise<void> => {
    if (!force && bankGradesLoaded.value.includes(grade)) return Promise.resolve()
    const reqKey = `${source}:${grade}`
    const pending = bankListRequests.get(reqKey)
    if (pending) return pending
    const request = (async (): Promise<void> => {
      bankLoading.value = true
      try {
        await Promise.all([loadMaster(), loadSubjects()])
        const [bankResult, bankCountResult] = await Promise.all([
          client.from(tables.banks).select(BANK_KOLOM).eq('grade', grade).order('updated_at', { ascending: false }),
          // Total soal per bank cukup agregat RPC (0139). RPC belum ada -> total tampil 0.
          client.rpc('cbt_admin_bank_soal', { p_source: source })
        ])
        if (bankResult.error) throw bankResult.error
        const hitunganBank = new Map<string, any>((bankCountResult.error ? [] : bankCountResult.data ?? []).map((row: any) => [row.bank_id, row]))
        bankCountsLoaded.value = !bankCountResult.error
        const kelasById = new Map(classes.value.map(item => [item.id, item]))
        const mapelById = new Map(subjects.value.map(item => [item.id, item]))
        const lamaById = new Map(bankPackages.value.map(item => [item.id, item]))
        const segar = (bankResult.data ?? []).map((row: any) => {
          const lama = lamaById.get(row.id)
          const terpetakan = petaBank(row, kelasById, mapelById, lama?.questions ?? [], hitunganBank.get(row.id))
          // Detail yang sudah dimuat (deskripsi/kisi) tidak ikut kolom ringan; pertahankan.
          return lama ? { ...terpetakan, description: lama.description, kisiKisi: lama.kisiKisi, kisiButir: lama.kisiButir } : terpetakan
        })
        bankPackages.value = [...bankPackages.value.filter(item => item.grade !== grade), ...segar]
        if (!bankGradesLoaded.value.includes(grade)) bankGradesLoaded.value = [...bankGradesLoaded.value, grade]
      } finally {
        bankLoading.value = false
        bankListRequests.delete(reqKey)
      }
    })()
    bankListRequests.set(reqKey, request)
    return request
  }

  const loadMonitoring = async (exam: ExamItem, umurMaksMs = 0): Promise<LiveStudent[]> => {
    const kunci = `${source}:${exam.id}`
    const ada = cacheMonitoring.get(kunci)
    if (umurMaksMs > 0 && ada && Date.now() - ada.at < umurMaksMs) return ada.data
    // Kolom susulan (migrasi 0149) hanya ada di exam_assignments CBT; sebelum SQL-nya dijalankan
    // query jatuh ke kolom lama agar aplikasi tetap jalan.
    let ambilPenugasan = await client.from(tables.assignments)
      .select(source === 'cbt'
        ? 'id, student_id, status, started_at, submitted_at, susulan_mulai, susulan_selesai'
        : 'id, student_id, status, started_at, submitted_at')
      .eq('exam_id', exam.id)
    if (ambilPenugasan.error && source === 'cbt' && /susulan/.test(ambilPenugasan.error.message)) {
      ambilPenugasan = await client.from(tables.assignments)
        .select('id, student_id, status, started_at, submitted_at').eq('exam_id', exam.id)
    }
    const { data: assignments, error: assignmentError } = ambilPenugasan
    if (assignmentError) throw new Error(assignmentError.message)
    const sessions = assignments ?? []
    let rosterQuery = client.from('students').select('id, name, nis, nisn').eq('grade', exam.grade)
    rosterQuery = sessions.length
      ? rosterQuery.in('id', sessions.map((row: any) => row.student_id))
      : rosterQuery.eq('class_id', exam.classId).eq('active', true)
    const [roster, questions] = await Promise.all([
      rosterQuery.order('name'),
      // Lewat RPC: pengawas yang bukan pemilik bank tidak bisa membaca tabel soal (RLS 0066).
      client.rpc('cbt_soal_id_ujian', { p_source: source, p_exam_id: exam.id })
    ])
    if (roster.error || questions.error) throw new Error((roster.error || questions.error)!.message)
    const questionIds = new Set<string>(exam.questionIds ?? (questions.data ?? []).map((row: any) => typeof row === 'string' ? row : row.cbt_soal_id_ujian ?? row.id))
    const assignmentIds = sessions.map((row: any) => row.id)
    const ambilJawaban = async () => {
      const rows: any[] = []
      for (let from = 0; ; from += 1000) {
        const { data, error } = await client.from(tables.answers)
          .select('assignment_id, question_id, saved_at')
          .in('assignment_id', assignmentIds).not('answer', 'is', null)
          .order('assignment_id').order('question_id').range(from, from + 999)
        if (error) return { data: null, error }
        rows.push(...(data ?? []))
        if (!data || data.length < 1000) break
      }
      return { data: rows, error: null }
    }
    const [answers, violations] = assignmentIds.length ? await Promise.all([
      ambilJawaban(),
      client.from(tables.violations).select(`id, assignment_id, violation_type, occurred_at, occurrence, locked${kolomKode}`).in('assignment_id', assignmentIds).eq('dipulihkan', false)
    ]) : [{ data: [], error: null }, { data: [], error: null }]
    if (answers.error || violations.error) throw new Error((answers.error || violations.error)!.message)
    // Label Dihentikan Paksa (0167): satu query kecil baris audit aktif.
    // RLS hanya Superadmin yang bisa membaca; peran lain menerima kosong.
    // Sebelum migrasi 0167 jalan tabelnya belum ada: abaikan, label lama tetap.
    const dihentikanSet = new Set<string>()
    if (source === 'cbt' && assignmentIds.length) {
      const { data: hentiRows, error: hentiError } = await client.from('cbt_henti_paksa_log')
        .select('assignment_id').in('assignment_id', assignmentIds).eq('aktif', true)
      if (!hentiError) for (const row of hentiRows ?? []) dihentikanSet.add(row.assignment_id)
    }
    await isiKodeCbt(violations.data ?? [])
    const sessionByStudent = new Map(sessions.map((row: any) => [row.student_id, row]))
    const hasil: LiveStudent[] = (roster.data ?? []).map((student: any) => {
      const session: any = sessionByStudent.get(student.id)
      const saved = session ? (answers.data ?? []).filter((row: any) => row.assignment_id === session.id && questionIds.has(row.question_id)) : []
      const incidents = session ? (violations.data ?? []).filter((row: any) => row.assignment_id === session.id) : []
      const times = [session?.started_at, session?.submitted_at, ...saved.map((row: any) => row.saved_at), ...incidents.map((row: any) => row.occurred_at)]
        .filter(Boolean).sort()
      const lastTime = times.at(-1)
      const answered = saved
      return {
        id: student.id, name: student.name, nis: student.nis, nisn: student.nisn,
        assignmentId: session?.id, susulanMulai: session?.susulan_mulai ?? null, susulanSelesai: session?.susulan_selesai ?? null,
        progress: new Set(answered.map((row: any) => row.question_id)).size,
        total: questionIds.size,
        status: session && dihentikanSet.has(session.id) ? 'Dihentikan Paksa'
          : session?.status === 'selesai' ? 'Selesai' : session?.status === 'terkunci' ? 'Terkunci'
          : session?.status === 'berlangsung' ? 'Mengerjakan' : 'Belum mulai',
        violations: incidents.length,
        pelanggaran: incidents.map((row: any) => ({ id: row.id, jenis: row.violation_type, waktu: row.occurred_at, ke: row.occurrence, terkunci: !!row.locked, kode: row.unlock_code ?? '' })).sort((a: any, b: any) => a.ke - b.ke),
        // Kode buka kunci pelanggaran 1-2 yang masih terkunci; guru/pengawas membacakannya ke siswa.
        // Terkunci total: kode 1/2 tidak berlaku lagi (hanya Pulihkan ujian oleh Superadmin).
        kodeBuka: session?.status === 'terkunci' ? '' : incidents.filter((row: any) => row.locked && row.occurrence < 3).sort((a: any, b: any) => b.occurrence - a.occurrence)[0]?.unlock_code ?? '',
        lastActive: lastTime ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(lastTime)) : '-'
      }
    })
    cacheMonitoring.set(kunci, { at: Date.now(), data: hasil })
    if (cacheMonitoring.size > 40) cacheMonitoring.delete(cacheMonitoring.keys().next().value as string)
    return hasil
  }

  // Seluruh pelanggaran siswa di satu rombel (semua mapel), lengkap dengan kode buka untuk diberikan ke siswa.
  // Satu query: pelanggaran + penugasannya (join), difilter ujian rombel ini. Nama siswa dari cache.
  const loadPelanggaranRombel = async (examIds: string[]): Promise<PelanggaranRombel[]> => {
    if (!examIds.length) return []
    const t = tables.assignments
    const { data, error: e1 } = await client.from(tables.violations)
      .select(`id, assignment_id, violation_type, occurred_at, occurrence, locked${kolomKode}, dipulihkan, ${t}!inner(exam_id, student_id, status)`)
      .in(`${t}.exam_id`, examIds)
      .order('occurred_at', { ascending: false })
    if (e1) throw new Error(e1.message)
    const baris = (data ?? []) as any[]
    await isiKodeCbt(baris)
    const belumAda = [...new Set(baris.map(v => v[t]?.student_id).filter((id: string) => id && !cacheMurid.has(id)))]
    if (belumAda.length) {
      const { data: murid, error: e2 } = await client.from('students').select('id, name, nis').in('id', belumAda)
      if (e2) throw new Error(e2.message)
      for (const m of murid ?? []) cacheMurid.set(m.id, { name: m.name, nis: m.nis ?? '' })
    }
    return baris.map(v => {
      const a = v[t] ?? {}
      const m = cacheMurid.get(a.student_id)
      return {
        id: v.id, examId: a.exam_id ?? '', studentId: a.student_id ?? '', nama: m?.name ?? '-', nis: m?.nis ?? '',
        jenis: v.violation_type, waktu: v.occurred_at, ke: v.occurrence, terkunci: !!v.locked, kode: v.unlock_code ?? '',
        selesai: a.status === 'selesai', assignmentId: v.assignment_id, dipulihkan: !!v.dipulihkan
      }
    })
  }

  // Superadmin: buka lagi ujian yang terkunci total (mis. HP force close). Jawaban tetap, sisa waktu = saat terkunci.
  const pulihkanUjian = async (assignmentId: string): Promise<number> => {
    const { data, error: e } = await client.rpc('cbt_pulihkan_ujian', { p_source: source, p_assignment_id: assignmentId })
    if (e) throw new Error(e.message)
    return (data as { sisaDetik?: number })?.sisaDetik ?? 0
  }

  // Panel Manajemen Ujian (semua rombel, satu jenjang): muat RINGAN tanpa load() penuh.
  // Hanya mengambil: daftar ujian (kolom kecil) + pelanggaran terbaru (dibatasi) + semua pelanggaran
  // yang masih terkunci (berapa pun tanggalnya, supaya tidak ada kunci yang terlewat dari panel).
  // tanggal (YYYY-MM-DD, WIB): pelanggaran terbaru hanya tanggal itu; yang masih terkunci tetap
  // dimuat semua tanggal agar kode buka hari sebelumnya tidak hilang dari panel.
  const loadPelanggaranPanel = async (grade: GradeType, batas = 250, tanggal = ''): Promise<{
    baris: PelanggaranRombel[]
    ujian: Map<string, { nama: string, mapel: string, kelas: string }>
  }> => {
    const t = tables.assignments
    const [kelasRes, mapelRes, ujianRes] = await Promise.all([
      classes.value.length ? Promise.resolve({ data: classes.value, error: null }) : client.from('classes').select('id, name'),
      subjects.value.length ? Promise.resolve({ data: subjects.value, error: null }) : client.from('subjects').select('id, name'),
      client.from(tables.exams).select('id, name, class_id, subject_id').eq('grade', grade).not('status', 'in', '(draf,dibatalkan)')
    ])
    if (kelasRes.error || mapelRes.error || ujianRes.error) {
      throw new Error((kelasRes.error || mapelRes.error || ujianRes.error)!.message)
    }
    const kelasById = new Map((kelasRes.data ?? []).map((k: any) => [k.id, k.name as string]))
    const mapelById = new Map((mapelRes.data ?? []).map((m: any) => [m.id, m.name as string]))
    const ujian = new Map<string, { nama: string, mapel: string, kelas: string }>()
    for (const u of (ujianRes.data ?? []) as any[]) {
      ujian.set(u.id, { nama: u.name, mapel: mapelById.get(u.subject_id) ?? '-', kelas: kelasById.get(u.class_id) ?? '-' })
    }
    const examIds = [...ujian.keys()]
    if (!examIds.length) return { baris: [], ujian }
    const kolom = `id, assignment_id, violation_type, occurred_at, occurrence, locked${kolomKode}, dipulihkan, ${t}!inner(exam_id, student_id, status)`
    let qTerbaru = client.from(tables.violations).select(kolom).in(`${t}.exam_id`, examIds)
    if (/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      const selesai = new Date(tanggal + 'T00:00:00Z')
      selesai.setUTCDate(selesai.getUTCDate() + 1)
      qTerbaru = qTerbaru
        .gte('occurred_at', tanggal + 'T00:00:00+07:00')
        .lt('occurred_at', selesai.toISOString().slice(0, 10) + 'T00:00:00+07:00')
    }
    const [terbaru, terkunciRes] = await Promise.all([
      qTerbaru.order('occurred_at', { ascending: false }).limit(batas),
      client.from(tables.violations).select(kolom).in(`${t}.exam_id`, examIds)
        .eq('locked', true).order('occurred_at', { ascending: false }).limit(500)
    ])
    if (terbaru.error || terkunciRes.error) throw new Error((terbaru.error || terkunciRes.error)!.message)
    const gabung = new Map<string, any>()
    for (const v of [...(terkunciRes.data ?? []), ...(terbaru.data ?? [])]) gabung.set(v.id, v)
    const barisMentah = [...gabung.values()].sort((a, b) => String(b.occurred_at).localeCompare(String(a.occurred_at)))
    await isiKodeCbt(barisMentah)
    const belumAda = [...new Set(barisMentah.map(v => v[t]?.student_id).filter((id: string) => id && !cacheMurid.has(id)))]
    if (belumAda.length) {
      const { data: murid, error: e2 } = await client.from('students').select('id, name, nis').in('id', belumAda)
      if (e2) throw new Error(e2.message)
      for (const m of murid ?? []) cacheMurid.set(m.id, { name: m.name, nis: m.nis ?? '' })
    }
    const baris = barisMentah.map(v => {
      const a = v[t] ?? {}
      const m = cacheMurid.get(a.student_id)
      return {
        id: v.id, examId: a.exam_id ?? '', studentId: a.student_id ?? '', nama: m?.name ?? '-', nis: m?.nis ?? '',
        jenis: v.violation_type, waktu: v.occurred_at, ke: v.occurrence, terkunci: !!v.locked, kode: v.unlock_code ?? '',
        selesai: a.status === 'selesai', assignmentId: v.assignment_id, dipulihkan: !!v.dipulihkan
      }
    })
    return { baris, ujian }
  }

  // Panel Manajemen Ujian: admin membuka kunci langsung dari panel (tanpa siswa mengetik kode).
  // Gerbang hak di database: Superadmin atau pengawas yang bertugas di ruang siswa itu (migrasi 0092).
  const adminBukaKunci = async (assignmentId: string): Promise<number> => {
    const { data, error: e } = await client.rpc('cbt_admin_buka_kunci', { p_source: source, p_assignment_id: assignmentId })
    if (e) throw new Error(/cbt_admin_buka_kunci/.test(e.message) ? 'Jalankan migrasi 0092_manajemen_ujian_kebijakan.sql di Supabase SQL Editor.' : e.message)
    return (data as { dibuka?: number })?.dibuka ?? 0
  }

  // Panel Manajemen Ujian (Superadmin): reset kunci siswa. resetHitung = true mengembalikan
  // hitungan pelanggaran penugasan ini ke nol (semua pelanggaran jadi riwayat/dipulihkan).
  const adminResetPelanggaran = async (assignmentId: string, resetHitung: boolean): Promise<void> => {
    const { error: e } = await client.rpc('cbt_admin_reset_pelanggaran', { p_source: source, p_assignment_id: assignmentId, p_reset_hitung: resetHitung })
    if (e) throw new Error(/cbt_admin_reset_pelanggaran/.test(e.message) ? 'Jalankan migrasi 0092_manajemen_ujian_kebijakan.sql di Supabase SQL Editor.' : e.message)
  }

  // Hentikan Paksa CBT (migrasi 0167): hanya Superadmin, gerbang di RPC database
  // (cbt_superadmin dari profiles/RBAC, bukan user_metadata). Panelnya hanya CBT;
  // sumber LMS tidak pernah memanggil fungsi ini.
  const galatHenti = (pesan: string) =>
    /cbt_admin_(daftar_berlangsung|henti_paksa|pulihkan_henti|riwayat_henti)|cbt_henti_paksa_log|schema cache|does not exist/i.test(pesan)
      ? 'Fitur Hentikan Paksa belum aktif di database. Jalankan migrasi 0167_hentikan_paksa_cbt.sql di Supabase SQL Editor, lalu coba lagi.'
      : pesan
  const daftarBerlangsung = async (grade: GradeType): Promise<BarisBerlangsung[]> => {
    if (source !== 'cbt') return []
    const { data, error } = await client.rpc('cbt_admin_daftar_berlangsung', { p_grade: grade })
    if (error) throw new Error(galatHenti(error.message))
    return (Array.isArray(data) ? data : []) as BarisBerlangsung[]
  }
  const riwayatHentiPaksa = async (grade: GradeType): Promise<RiwayatHentiPaksa[]> => {
    if (source !== 'cbt') return []
    const { data, error } = await client.rpc('cbt_admin_riwayat_henti', { p_grade: grade, p_batas: 50 })
    if (error) throw new Error(galatHenti(error.message))
    return (Array.isArray(data) ? data : []) as RiwayatHentiPaksa[]
  }
  const hentiPaksa = async (assignmentId: string, kategori: string, catatan: string)
    : Promise<{ terjawab: number, totalSoal: number, menungguKoreksi: number }> => {
    if (source !== 'cbt') throw new Error('Hentikan paksa hanya untuk ujian CBT.')
    const { data, error } = await client.rpc('cbt_admin_henti_paksa', {
      p_assignment_id: assignmentId, p_kategori: kategori, p_catatan: catatan
    })
    if (error) throw new Error(galatHenti(error.message))
    cacheMonitoring.clear()
    const hasil = (data ?? {}) as { terjawab?: number, totalSoal?: number, menungguKoreksi?: number }
    return { terjawab: hasil.terjawab ?? 0, totalSoal: hasil.totalSoal ?? 0, menungguKoreksi: hasil.menungguKoreksi ?? 0 }
  }
  const pulihkanHentiPaksa = async (assignmentId: string, catatan: string)
    : Promise<{ sisaDetik: number, jendelaLewat: boolean }> => {
    if (source !== 'cbt') throw new Error('Pulihkan henti paksa hanya untuk ujian CBT.')
    const { data, error } = await client.rpc('cbt_admin_pulihkan_henti', {
      p_assignment_id: assignmentId, p_catatan: catatan
    })
    if (error) throw new Error(galatHenti(error.message))
    cacheMonitoring.clear()
    const hasil = (data ?? {}) as { sisaDetik?: number, jendelaLewat?: boolean }
    return { sisaDetik: hasil.sisaDetik ?? 0, jendelaLewat: !!hasil.jendelaLewat }
  }

  // Nilai Siswa: nilai asli per penugasan (rumus sama dengan hasil di aplikasi siswa, migrasi 0089).
  // Diunduh per potongan 15 ujian (2 berjalan bersamaan) dan ditampilkan progresif lewat onChunk:
  // satu RPC untuk seluruh ujian se-jenjang membuat database menghitung semua jawaban sekaligus
  // dalam satu permintaan raksasa (rawan timeout & layar kosong lama).
  // Cache per ujian di useState (bertahan lintas pindah tab/modul, tanpa batas waktu selama
  // sesi halaman admin yang sama): ujian yang sudah berhasil dimuat tidak diunduh ulang;
  // daftar ujian berubah pun hanya ujian baru yang diunduh. paksa = unduh ulang ujian yang
  // diminta saja (mis. sesudah koreksi esai), cache ujian lain tetap utuh. Ujian tanpa
  // penugasan tersimpan sebagai daftar kosong agar tidak diunduh ulang. Potongan yang gagal
  // tidak masuk cache, jadi kunjungan berikutnya mencoba lagi potongan itu saja.
  const cacheNilai = useState<Record<string, NilaiPenugasan[]>>(`${stateKey}-cache-nilai`, () => ({}))
  const loadNilai = (
    examIds: string[],
    opsi: { paksa?: boolean, onChunk?: (baris: NilaiPenugasan[]) => void } = {}
  ): Promise<NilaiPenugasan[]> => {
    if (!examIds.length) return Promise.resolve([])
    const perlu = opsi.paksa ? examIds : examIds.filter(id => !(id in cacheNilai.value))
    if (!perlu.length) return Promise.resolve(examIds.flatMap(id => cacheNilai.value[id] ?? []))
    // Permintaan yang sama sedang berjalan (pindah tab sebelum selesai, lalu kembali):
    // pakai permintaan itu, jangan unduh dobel.
    const kunciPermintaan = `${source}:${opsi.paksa ? 'paksa:' : ''}${[...perlu].sort().join(',')}`
    const sedang = import.meta.client === false ? undefined : nilaiRequests.get(kunciPermintaan)
    if (sedang) return sedang as Promise<NilaiPenugasan[]>
    const permintaan = (async (): Promise<NilaiPenugasan[]> => {
      const potongan: string[][] = []
      for (let i = 0; i < perlu.length; i += 15) potongan.push(perlu.slice(i, i + 15))
      let berikutnya = 0
      const pekerja = async () => {
        while (berikutnya < potongan.length) {
          const ids = potongan[berikutnya++]!
          const { data, error: e } = await client.rpc('cbt_rekap_nilai', { p_source: source, p_exam_ids: ids })
          if (e) throw new Error(/cbt_rekap_nilai/.test(e.message) ? 'Jalankan migrasi 0089_rekap_nilai_admin.sql di Supabase SQL Editor.' : e.message)
          const baris = (data ?? []) as NilaiPenugasan[]
          const perUjian: Record<string, NilaiPenugasan[]> = {}
          for (const id of ids) perUjian[id] = []
          for (const b of baris) (perUjian[b.examId] ??= []).push(b)
          cacheNilai.value = { ...cacheNilai.value, ...perUjian }
          opsi.onChunk?.(baris)
        }
      }
      await Promise.all([pekerja(), pekerja()])
      return examIds.flatMap(id => cacheNilai.value[id] ?? [])
    })()
    if (import.meta.client !== false) {
      nilaiRequests.set(kunciPermintaan, permintaan)
      permintaan.then(
        () => nilaiRequests.delete(kunciPermintaan),
        () => nilaiRequests.delete(kunciPermintaan)
      )
    }
    return permintaan
  }
  // Semua ujian ini sudah ada di cache sesi: tab Nilai bisa tampil tanpa indikator memuat.
  const nilaiSudahDimuat = (examIds: string[]) => examIds.length > 0 && examIds.every(id => id in cacheNilai.value)

  const loadEsai = async (assignmentId: string): Promise<EsaiKoreksi[]> => {
    const { data, error: e } = await client.rpc('cbt_esai_penugasan', { p_source: source, p_assignment_id: assignmentId })
    if (e) throw new Error(e.message)
    return (data ?? []) as EsaiKoreksi[]
  }

  // Detail Jawaban satu siswa: semua soal (PG, Isian, Interaktif, Esai) + jawaban + kunci,
  // dimuat lazy per penugasan saat tombol Detail Jawaban diklik (migrasi 0168). Gerbang izin
  // Nilai Siswa ditegakkan RPC di server; kunci tidak pernah dikirim ke siswa.
  // Cache sesi per penugasan: buka detail siswa yang sama lagi tampil seketika;
  // sesudah koreksi esai dipaksa segar dari pemanggilnya.
  const loadJawaban = (assignmentId: string, paksa = false): Promise<JawabanPenugasan[]> => {
    const kunci = `${source}:${assignmentId}`
    if (!paksa && cacheJawaban.has(kunci)) return Promise.resolve(cacheJawaban.get(kunci)!)
    const pending = jawabanRequests.get(kunci)
    if (pending && !paksa) return pending
    const request = (async () => {
      const { data, error: e } = await client.rpc('cbt_jawaban_penugasan', { p_source: source, p_assignment_id: assignmentId })
      if (e) throw new Error(/cbt_jawaban_penugasan/.test(e.message) ? 'Jalankan migrasi 0168_detail_jawaban_penilaian.sql di Supabase SQL Editor.' : e.message)
      const hasil = (data ?? []) as JawabanPenugasan[]
      cacheJawaban.set(kunci, hasil)
      return hasil
    })()
    jawabanRequests.set(kunci, request)
    request.then(() => jawabanRequests.delete(kunci), () => jawabanRequests.delete(kunci))
    return request
  }

  // skor 0..1 dari bobot soal.
  // Tanpa pra-cek izin global: pengampu ujian boleh koreksi walau results/ubah perannya false (0171);
  // gerbang server cbt_koreksi_esai yang memutuskan.
  const koreksiEsai = async (assignmentId: string, questionId: string, skor: number) => {
    const { error: e } = await client.rpc('cbt_koreksi_esai', { p_source: source, p_assignment_id: assignmentId, p_question_id: questionId, p_skor: skor })
    if (e) throw new Error(e.message)
  }

  // Nilai manual CBT (0192): nilai akhir penugasan selesai ditetapkan
  // Superadmin/guru mapel dengan alasan wajib, tanpa mengarang jawaban dan
  // tanpa ujian ulang (mis. jawaban hilang karena bug sistem). nilai null =
  // hapus, kembali ke hitungan jawaban. Gerbang hak ditegakkan RPC server;
  // sebelum migrasi dirun, pesan jujur menyebut file migrasinya.
  const setNilaiManual = async (assignmentId: string, nilai: number | null, alasan: string) => {
    const { data, error: e } = await client.rpc('cbt_set_nilai_manual', {
      p_assignment_id: assignmentId, p_nilai: nilai, p_alasan: alasan
    })
    if (e) throw new Error(/cbt_set_nilai_manual/.test(e.message)
      ? 'Jalankan migrasi 0192_nilai_manual_cbt.sql di Supabase SQL Editor.'
      : e.message)
    return data as { nilaiManual: number | null, alasanManual: string | null, nilaiJawaban: number, nilai: number }
  }

  // Indeks soal ringan (id, nomor, grup cerita per bank) untuk form Buat Ujian: tanpa teks/opsi/rubrik,
  // jadi daftar mapel & jumlah soal tampil tanpa menunggu isi seluruh bank soal.
  type IndeksSoal = { id: string, number: number, storyGroup?: string }
  const indeksSoal = useState<Record<string, IndeksSoal[]>>(`${stateKey}-indeks-soal`, () => ({}))
  const indeksLoaded = useState(`${stateKey}-indeks-loaded`, () => false)
  const muatIndeksSoal = (force = false): Promise<void> => {
    const pending = indeksRequests.get(source)
    if (pending) return pending
    if (indeksLoaded.value && !force) return Promise.resolve()
    const request = (async () => {
      try {
        const halaman = (from: number, withCount = false) => client.from(tables.questions)
          .select('id, bank_id, number, story_group', withCount ? { count: 'exact' } : undefined)
          .order('number').order('id').range(from, from + 999) as any
        const pertama = await halaman(0, true)
        if (pertama.error) throw pertama.error
        const offsets: number[] = []
        for (let from = 1000; from < (pertama.count ?? 0); from += 1000) offsets.push(from)
        const sisa = await Promise.all(offsets.map(from => halaman(from)))
        const gagal = sisa.find((page: any) => page.error)
        if (gagal?.error) throw gagal.error
        const peta: Record<string, IndeksSoal[]> = {}
        for (const row of [...(pertama.data ?? []), ...sisa.flatMap((page: any) => page.data ?? [])]) {
          (peta[row.bank_id] ??= []).push({ id: row.id, number: row.number, storyGroup: row.story_group ?? undefined })
        }
        indeksSoal.value = peta
        indeksLoaded.value = true
      } finally {
        indeksRequests.delete(source)
      }
    })()
    indeksRequests.set(source, request)
    return request
  }
  // Soal bank untuk Buat Ujian: isi lengkap bank dipakai bila sudah ada isinya (muatan penuh atau bank
  // yang baru disimpan dari editor — keduanya membawa soal walau questionsLoaded belum terpasang),
  // selama kosong pakai indeks ringan.
  const soalBank = (bank: BankPackage): IndeksSoal[] => bank.questions.length ? bank.questions : indeksSoal.value[bank.id] ?? []

  const mapQuestionRow = (row: any): BankQuestionItem => ({
    id: row.id,
    number: row.number,
    type: row.type,
    difficulty: row.difficulty,
    text: row.text,
    imageUrl: row.image_url ?? undefined,
    isRtl: row.is_rtl ?? false,
    isMultiSelect: row.is_multi_select,
    options: row.options ?? undefined,
    key: row.answer_key,
    rubric: row.rubric ?? undefined,
    rubricImageUrl: row.rubric_image_url ?? undefined,
    storyText: row.story_text ?? undefined,
    storyGroup: row.story_group ?? undefined,
    minKata: row.min_kata ?? 0,
    jawabanPasti: row.jawaban_pasti ?? undefined,
    subMapelId: row.sub_mapel_id ?? undefined,
    mediaType: row.media_type ?? undefined,
    mediaUrl: row.media_url ?? undefined,
    mediaFileName: row.media_file_name ?? undefined,
    interactiveAnswerType: row.interactive_answer_type ?? undefined
  })

  const selectKolomSoal = () => 'id, bank_id, number, type, difficulty, text, image_url, is_rtl, is_multi_select, options, answer_key, rubric, rubric_image_url, media_type, media_url, media_file_name, interactive_answer_type, story_text, story_group, min_kata, jawaban_pasti'
    + (source === 'cbt' ? ', sub_mapel_id' : '')

  // Indeks soal ringan (id, nomor, grup cerita) hanya untuk bank yang dipilih saat Buat Ujian Massal.
  const muatIndeksBank = async (bankIds: string[]): Promise<void> => {
    const perlu = [...new Set(bankIds.filter(Boolean))].filter((id) => {
      const bank = bankPackages.value.find(b => b.id === id)
      return !(bank?.questions.length) && !indeksSoal.value[id]
    })
    if (!perlu.length) return
    const halaman = (from: number, withCount = false) => client.from(tables.questions)
      .select('id, bank_id, number, story_group', withCount ? { count: 'exact' } : undefined)
      .in('bank_id', perlu).order('number').order('id').range(from, from + 999) as any
    const pertama = await halaman(0, true)
    if (pertama.error) throw new Error(pertama.error.message)
    const offsets: number[] = []
    for (let from = 1000; from < (pertama.count ?? 0); from += 1000) offsets.push(from)
    const sisa = await Promise.all(offsets.map(from => halaman(from)))
    const gagal = sisa.find((page: any) => page.error)
    if (gagal?.error) throw new Error(gagal.error.message)
    const peta: Record<string, IndeksSoal[]> = { ...indeksSoal.value }
    for (const id of perlu) peta[id] = []
    for (const row of [...(pertama.data ?? []), ...sisa.flatMap((page: any) => page.data ?? [])]) {
      (peta[row.bank_id] ??= []).push({ id: row.id, number: row.number, storyGroup: row.story_group ?? undefined })
    }
    indeksSoal.value = peta
  }

  // Muat isi satu bank saja (dipakai Detail/Edit Bank Soal & Pemilih Soal Ujian) agar ±19 rb soal tidak ikut ditarik.
  const loadBankQuestions = (bankId: string, force = false): Promise<BankPackage | null> => {
    if (!bankId) return Promise.resolve(null)
    const existing = bankPackages.value.find(item => item.id === bankId) ?? null
    if (!force && (questionsLoaded.value || loadedBankIds.value.includes(bankId) || (existing && existing.questions.length > 0 && existing.questionCount === undefined))) {
      return Promise.resolve(existing)
    }
    const reqKey = `${source}:${bankId}`
    const pending = bankDetailRequests.get(reqKey)
    if (pending) return pending
    const request = (async (): Promise<BankPackage | null> => {
      try {
        let kolomSoal = selectKolomSoal()
        const halaman = (from: number, withCount = false) => client.from(tables.questions)
          .select(kolomSoal, withCount ? { count: 'exact' } : undefined)
          .eq('bank_id', bankId).order('number').order('id').range(from, from + 999) as any
        const ambilDetail = existing?.description !== undefined && existing?.kisiKisi !== undefined
          ? Promise.resolve({ data: null, error: null })
          : client.from(tables.banks).select(BANK_KOLOM_DETAIL).eq('id', bankId).maybeSingle()
        let [pertama, detailRes] = await Promise.all([halaman(0, true), ambilDetail])
        if (pertama.error && /sub_mapel_id/.test(pertama.error.message || '')) {
          kolomSoal = kolomSoal.replace(', sub_mapel_id', '')
          pertama = await halaman(0, true)
        }
        if (pertama.error) throw pertama.error
        const offsets: number[] = []
        for (let from = 1000; from < (pertama.count ?? 0); from += 1000) offsets.push(from)
        const sisa = await Promise.all(offsets.map(from => halaman(from)))
        const gagal = sisa.find((page: any) => page.error)
        if (gagal?.error) throw gagal.error
        const loadedQuestions = [...(pertama.data ?? []), ...sisa.flatMap((page: any) => page.data ?? [])].map(mapQuestionRow)
        const formatCounts = {
          PG: loadedQuestions.filter(q => q.type === 'PG').length,
          Isian: loadedQuestions.filter(q => q.type === 'Isian').length,
          Esai: loadedQuestions.filter(q => q.type === 'Esai').length,
          Interaktif: loadedQuestions.filter(q => q.type === 'Interaktif').length
        }
        const detail = detailRes?.error ? null : detailRes?.data
        let updated: BankPackage | null = null
        bankPackages.value = bankPackages.value.map((pkg) => {
          if (pkg.id !== bankId) return pkg
          updated = {
            ...pkg,
            ...(detail ? { description: detail.description ?? undefined, kisiKisi: detail.kisi_kisi ?? undefined } : {}),
            questionCount: loadedQuestions.length,
            formatCounts,
            questions: loadedQuestions
          }
          return updated
        })
        if (!loadedBankIds.value.includes(bankId)) loadedBankIds.value = [...loadedBankIds.value, bankId]
        return updated
      } catch (loadError: any) {
        throw new Error(loadError?.message ?? 'Isi bank soal gagal dimuat.')
      } finally {
        bankDetailRequests.delete(reqKey)
      }
    })()
    bankDetailRequests.set(reqKey, request)
    return request
  }

  const loadQuestions = (force = false): Promise<void> => {
    const pending = questionRequests.get(source)
    if (pending) return pending
    if (questionsLoaded.value && !force) return Promise.resolve()
    const request = (async () => {
    questionsLoading.value = true
    try {
      // Supabase membatasi 1000 baris per permintaan: tanpa paging, bank soal di atas 1000 butir terpotong diam-diam.
      // Label sub mapel produktif (0132) hanya di bank CBT; sebelum migrasi dijalankan, muat tanpa kolom itu.
      let kolomSoal = selectKolomSoal()
      const halaman = (from: number, withCount = false) => client
        .from(tables.questions)
        .select(kolomSoal, withCount ? { count: 'exact' } : undefined)
        .order('number').order('id').range(from, from + 999) as any
      let pertama = await halaman(0, true)
      if (pertama.error && /sub_mapel_id/.test(pertama.error.message || '')) {
        kolomSoal = kolomSoal.replace(', sub_mapel_id', '')
        pertama = await halaman(0, true)
      }
      if (pertama.error) throw pertama.error
      const offsets: number[] = []
      for (let from = 1000; from < (pertama.count ?? 0); from += 1000) offsets.push(from)
      const sisa = await Promise.all(offsets.map(from => halaman(from)))
      const gagal = sisa.find(page => page.error)
      if (gagal?.error) throw gagal.error
      const data = [...(pertama.data ?? []), ...sisa.flatMap(page => page.data ?? [])]

      const questionsByBank = new Map<string, BankQuestionItem[]>()
      for (const row of data ?? []) {
        const list = questionsByBank.get(row.bank_id) ?? []
        list.push(mapQuestionRow(row))
        questionsByBank.set(row.bank_id, list)
      }
      bankPackages.value = bankPackages.value.map(pkg => ({ ...pkg, questions: questionsByBank.get(pkg.id) ?? [] }))
      questionsLoaded.value = true
      error.value = null
    } catch (loadError: any) {
      error.value = loadError?.message ?? 'Isi bank soal gagal dimuat.'
      throw new Error(error.value!)
    } finally {
      questionsLoading.value = false
      questionRequests.delete(source)
    }
    })()
    questionRequests.set(source, request)
    return request
  }

  // Bank soal: Superadmin bebas; guru hanya pada kelas+mapel yang ia ajar menurut jadwal,
  // atau mapel terjadwal di kelas yang ia walikan. Tanpa subjectId = cek tingkat kelas.
  const adalahSuperadmin = rbac.adalahSuperadmin
  // CBT PTS/PAS: ujian dan token peserta hanya dikelola Superadmin (guru/wali kelas hanya bank soal + pemantauan). Ujian harian (LMS) tidak dibatasi.
  // RBAC per sub-modul (rbacupdate.md): peran yang ditugaskan mengikuti matriks RBAC; akun yang belum
  // ditugaskan tetap memakai aturan lama (argumen `lama`).
  const modulRbac = source === 'ujian_harian' ? 'LMS' : 'Manajemen CBT'
  const bolehAksi = (sub: string, aksi: AksiRbac, lama: boolean) => rbac.bolehAksi(modulRbac, sub, aksi, lama)
  // CBT (PTS/PAS): hanya Superadmin, tidak bisa dibuka lewat RBAC (sama dengan trigger guard_exams_superadmin, 0072).
  const bolehKelolaUjian = (aksi: AksiRbac = 'ubah') => source === 'cbt' ? adalahSuperadmin.value : bolehAksi('exams', aksi, true)
  const wajibKelolaUjian = (aksi: AksiRbac) => {
    if (!bolehKelolaUjian(aksi)) throw new Error(`Peran Anda tidak memiliki izin ${aksi} di Daftar Ujian ${modulRbac}.`)
  }
  // Cakupan 'sendiri': hanya kelas+mapel yang diampu menurut jadwal, atau mapel terjadwal di kelas yang ia walikan.
  const cakupanSendiri = computed(() => rbac.cakupanSaya(modulRbac) === 'sendiri')
  const ajarSaya = (classId?: string | null, subjectId?: string | null) => {
    const saya = rbac.state.value.subjekSaya
    if (!saya || !classId) return false
    const wali = classes.value.some(item => item.id === classId && item.homeroomTeacherId && String(item.homeroomTeacherId) === saya)
    return classSubjects.value.some(item => item.class_id === classId
      && (!subjectId || item.subject_id === subjectId)
      && (wali || (item.teacher_id && String(item.teacher_id) === saya)))
  }
  const dalamCakupanSaya = (classId?: string | null, subjectId?: string | null) => !cakupanSendiri.value || ajarSaya(classId, subjectId)
  // Koreksi esai per ujian (0171): izin ubah global ATAU pengampu jadwal/wali rombel/pemilik bank ujian itu.
  const bolehKoreksiUjian = (exam: ExamItem) => bolehKoreksiUjianMurni({
    izinUbah: bolehAksi('results', 'ubah', true),
    guruId: aksesBankSaya.value.guruId,
    exam,
    jadwal: classSubjects.value,
    waliKelasIds: aksesBankSaya.value.waliKelasIds,
    bank: bankPackages.value
  })
  // Ujian dari bank milik sendiri tetap tampil di Nilai Siswa walau di luar cakupan jadwal (0171).
  const milikBankSaya = (exam: ExamItem) => {
    const guruId = aksesBankSaya.value.guruId
    return !!guruId && !!exam.questionBankId
      && bankPackages.value.some(b => b.id === exam.questionBankId && String(b.ownerTeacherId ?? '') === guruId)
  }
  // Bank milik guru lain: hanya pemilik, wali kelas kelas itu, pimpinan (jenjang penugasannya), dan Superadmin (RLS 0066).
  const aksesBankSaya = computed<AksesBankAkun>(() => {
    const guruId = rbac.tertautGuru.value ? rbac.state.value.subjekSaya : null
    return {
      superadmin: adalahSuperadmin.value,
      pimpinanJenjang: ['ketua_yayasan', 'kepala_sekolah', 'wakil_kepala_sekolah'].includes(rbac.peranSaya.value?.kunci ?? '') ? rbac.penugasanSaya.value?.jenjang ?? [] : [],
      guruId,
      waliKelasIds: guruId ? classes.value.filter(item => item.homeroomTeacherId && String(item.homeroomTeacherId) === guruId).map(item => item.id) : [],
      produktifKunci: guruId && source === 'cbt'
        ? barisAmpuProduktif(produktif.value, 'cbt').filter(b => String(b.teacher_id) === guruId).map(b => `${b.class_id}:${b.subject_id}`)
        : []
    }
  })
  // Bank Produktif 1/2: sub mapel kelas itu + apakah akun ini boleh mengisi soal berlabel sub mapel tersebut.
  // Kosong = bukan bank Produktif (atau pembagian sub mapel belum diatur).
  const subMapelBank = (classId?: string | null, subjectId?: string | null, bank?: BankPackage) => {
    let paket = source === 'cbt' ? paketDariMapel(produktif.value, subjectId) : null
    // Bank lama Produktif masih memakai mapel induk (mis. "Produktif AK"), bukan mapel paket
    // "Produktif 1/2". Saat bank itu diedit, paketnya dikenali dari label soal yang sudah ada,
    // lalu dari nama bank ("... Produktif 1 ..."), agar label sub mapel tetap bisa diatur.
    if (!paket && source === 'cbt' && bank && classId) {
      const barisKelas = produktif.value.baris.filter(b => b.kelas_id === classId && (!subjectId || b.induk_mapel_id === subjectId))
      const dariLabel = bank.questions
        .map(q => barisKelas.find(b => b.mapel_id === q.subMapelId)?.paket)
        .find((p): p is 1 | 2 => p === 1 || p === 2)
      const dariNama = /produktif\s*([12])/i.exec(bank.name)?.[1]
      const tebakan = dariLabel ?? (dariNama ? Number(dariNama) as 1 | 2 : null)
      if (tebakan && barisKelas.some(b => b.paket === tebakan)) paket = tebakan
    }
    if (!paket || !classId) return []
    const penuh = adalahSuperadmin.value || (bank ? bolehAksesBank(aksesBankSaya.value, bank) : false)
    const saya = aksesBankSaya.value.guruId
    return produktif.value.baris
      .filter(b => b.kelas_id === classId && b.paket === paket)
      .map(b => ({
        id: b.mapel_id,
        name: subjects.value.find(s => s.id === b.mapel_id)?.name ?? '—',
        milik: penuh || (!!saya && String(b.guru_id) === saya)
      }))
  }
  // Guru membuat bank hanya di kelas+mapel yang jadwalnya memang menugaskan dia (bukan sekadar wali kelas).
  const mengampuSaya = (classId?: string | null, subjectId?: string | null) => {
    const saya = aksesBankSaya.value.guruId
    return !!saya && !!classId && classSubjects.value.some(item => item.class_id === classId
      && (!subjectId || item.subject_id === subjectId) && item.teacher_id && String(item.teacher_id) === saya)
  }
  // Superadmin: semua. Bank yang sudah ada (argumen bank): pemilik, wali kelas, atau pimpinan (sama dengan RLS 0066/0069).
  // Membuat / memindahkan bank (tanpa argumen bank): hanya kelas+mapel yang diampu.
  const bolehKelolaBank = (classId?: string | null, subjectId?: string | null, bank?: BankPackage) => {
    if (adalahSuperadmin.value) return true
    if (bank) return bolehAksesBank(aksesBankSaya.value, bank) || pengampuProduktifBank(aksesBankSaya.value, bank)
    return mengampuSaya(classId, subjectId)
  }
  // Ujian LMS: Superadmin semua kelas+mapel; guru & wali kelas hanya kelas+mapel yang jadwalnya menugaskan akunnya (sama dengan 0071).
  // CBT tetap memakai cakupan RBAC.
  const bolehUjianKelas = (classId?: string | null, subjectId?: string | null) => source === 'ujian_harian'
    ? adalahSuperadmin.value || mengampuSaya(classId, subjectId)
    : dalamCakupanSaya(classId, subjectId)
  // Sub mapel produktif memakai jam mapel produktif jadwalnya (mis. "Produktif AK"); mapel itu sendiri tidak lagi
  // dipakai di kelas yang sudah dibagi sub mapel (nilai tugasnya masuk ke buku sub mapel).
  const jadwalUjian = (classId: string, subjectId: string) => {
    const baris = produktif.value.baris.filter(b => b.kelas_id === classId)
    if (baris.some(b => b.induk_mapel_id === subjectId)) return []
    const induk = baris.find(b => b.mapel_id === subjectId)?.induk_mapel_id
    return blokJadwal(classSubjects.value, classId, induk || subjectId)
  }
  // Guru penyusun bawaan = akun yang login. Superadmin tanpa data guru dicatat sebagai "Superadmin"
  // (agar bisa menyusun bank soal atas namanya sendiri); akun lain tanpa data guru dikosongkan.
  const namaPenyusunSaya = computed(() => rbac.namaAkun.value || (adalahSuperadmin.value ? 'Superadmin' : ''))

  const saveBankPackage = async (pkg: BankPackage, expectedGrade: GradeType = pkg.grade) => {
    const classItem = classes.value.find(item => item.id === pkg.classId || (item.grade === pkg.grade && item.name === pkg.classroom))
    const subjectItem = subjects.value.find(item => item.id === pkg.subjectId || (item.grade === pkg.grade && item.name === pkg.subject))
    if (!classItem || !subjectItem) throw new Error('Kelas atau mata pelajaran tidak lagi tersedia.')
    const bankLama = bankPackages.value.find(item => item.id === pkg.id)
    if (!bolehAksi('bank', bankLama ? 'ubah' : 'buat', true)) throw new Error(`Peran Anda tidak memiliki izin ${bankLama ? 'ubah' : 'buat'} di Bank Soal ${modulRbac}.`)
    const dipindah = !bankLama || bankLama.classId !== classItem.id || bankLama.subjectId !== subjectItem.id
    if ((dipindah && !bolehKelolaBank(classItem.id, subjectItem.id)) || (bankLama && !bolehKelolaBank(bankLama.classId, bankLama.subjectId, bankLama))) {
      throw new Error('Anda hanya dapat mengelola bank soal milik Anda sendiri, pada kelas dan mata pelajaran yang Anda ampu.')
    }
    if (pkg.grade !== expectedGrade || classItem.grade !== expectedGrade || subjectItem.grade !== expectedGrade) {
      throw new Error('Jenjang bank soal, kelas, dan mata pelajaran harus sesuai dengan jenjang yang dipilih.')
    }
    const existingBank = bankPackages.value.find(item => item.id === pkg.id)
    if (existingBank && existingBank.grade !== expectedGrade) throw new Error('Bank soal berasal dari jenjang lain.')
    const classHasSchedule = classSubjects.value.some(item => item.class_id === classItem.id)
    if (!adalahSuperadmin.value && classHasSchedule
      && (!existingBank || existingBank.classId !== classItem.id || existingBank.subjectId !== subjectItem.id)
      && !classSubjects.value.some(item => item.class_id === classItem.id && item.subject_id === subjectItem.id)) {
      throw new Error('Mata pelajaran belum terdaftar pada jadwal kelas yang dipilih.')
    }
    const keys = classItem.grade === 'SMP' ? ['A', 'B', 'C', 'D'] : ['A', 'B', 'C', 'D', 'E']
    for (const question of pkg.questions) {
      if (question.type !== 'PG' && !(question.type === 'Interaktif' && ['PG', 'PG_Multi'].includes(question.interactiveAnswerType || ''))) continue
      if (question.options?.length !== keys.length || question.options.some((option, index) => option.key !== keys[index] || !option.text.trim())) {
        throw new Error(`Pilihan ganda ${expectedGrade} wajib memiliki ${keys.length} opsi terisi (${keys.join('–')}).`)
      }
      const answers = Array.isArray(question.key) ? question.key : [question.key]
      if (!answers.length || answers.some(answer => !keys.includes(answer))) throw new Error('Kunci pilihan ganda tidak sesuai dengan opsi jawaban.')
    }
    if (classItem.grade !== subjectItem.grade) throw new Error('Jenjang kelas dan mata pelajaran tidak sesuai.')
    const name = (pkg.name || '').trim()
    if (!name) throw new Error('Nama bank soal wajib diisi.')
    // Pemilik = guru penyusun. Superadmin menyusun atas nama guru yang dipilih; selain itu pemilik lama tetap / akun yang login.
    const guruPenyusun = adalahSuperadmin.value ? teachers.value.filter(item => item.name.trim().toLowerCase() === (pkg.teacherName || '').trim().toLowerCase()) : []
    const pemilik = adalahSuperadmin.value
      // Nama penyusun bebas ditulis. Cocok tepat satu guru: dia pemiliknya. Nama tidak diubah: pemilik lama tetap.
      // Nama di luar data guru: tanpa pemilik (hanya terlihat Superadmin, pimpinan, dan wali kelas).
      ? (guruPenyusun.length === 1 ? guruPenyusun[0]!.id
        : bankLama && bankLama.teacherName.trim().toLowerCase() === (pkg.teacherName || '').trim().toLowerCase() ? bankLama.ownerTeacherId ?? null : null)
      : bankLama ? bankLama.ownerTeacherId ?? null : aksesBankSaya.value.guruId
    // Tanpa pemilik, bank baru tidak akan terlihat lagi oleh pembuatnya sendiri.
    if (!bankLama && !pemilik && !bolehAksesBank(aksesBankSaya.value, { ownerTeacherId: null, classId: classItem.id, grade: classItem.grade })) {
      throw new Error('Akun Anda belum tertaut ke data guru, jadi bank soal tidak bisa dicatat sebagai milik Anda. Hubungi admin.')
    }

    const payload: Record<string, any> = {
      code: pkg.code,
      name,
      description: source === 'ujian_harian' ? (pkg.description || '').trim() || null : null,
      owner_teacher_id: pemilik,
      classroom: classItem.name,
      subject: subjectItem.name,
      grade: classItem.grade,
      difficulty: pkg.difficulty,
      // Selain Superadmin, penyusun tidak bisa diganti: bank lama tetap, bank baru = akun yang login.
      teacher_name: adalahSuperadmin.value ? pkg.teacherName : (bankLama?.teacherName || namaPenyusunSaya.value),
      has_interactive: pkg.questions.some(question => question.type === 'Interaktif'),
      class_id: classItem.id,
      subject_id: subjectItem.id,
      updated_at: new Date().toISOString()
    }
    // Id bank & soal baru ditetapkan sekali di sini (disimpan ke objeknya) agar percobaan ulang setelah
    // koneksi terputus menimpa data yang sama, bukan membuat bank soal ganda.
    if (!isUuid(pkg.id)) pkg.id = crypto.randomUUID()
    payload.id = pkg.id
    for (const question of pkg.questions) if (!isUuid(question.id)) question.id = crypto.randomUUID()

    const rows = pkg.questions.map((question, index) => ({
        id: question.id,
        number: index + 1,
        type: question.type,
        text: question.text,
        image_url: question.imageUrl ?? null,
        is_rtl: question.isRtl ?? false,
        difficulty: question.difficulty,
        is_multi_select: !!question.isMultiSelect,
        options: question.options ?? null,
        answer_key: question.key,
        rubric: question.rubric ?? null,
        rubric_image_url: question.rubricImageUrl ?? null,
        story_text: question.storyGroup ? question.storyText ?? null : null,
        story_group: question.storyGroup ?? null,
        min_kata: question.type === 'Esai' ? Math.max(0, Math.floor(question.minKata ?? 0)) : 0,
        jawaban_pasti: question.type === 'Esai' ? question.jawabanPasti?.trim() || null : null,
        sub_mapel_id: question.subMapelId || null,
        media_type: question.mediaType ?? null,
        media_url: question.mediaUrl ?? null,
        media_file_name: question.mediaFileName ?? null,
        interactive_answer_type: question.interactiveAnswerType ?? null
      }))
    // Koneksi lemot/putus sesaat ("Failed to fetch"): coba lagi otomatis 2x; aman karena id sudah tetap.
    const putus = (pesan?: string) => /failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(pesan || '')
    let hasil = await client.rpc('save_assessment_bank', { source, bank_data: payload, question_data: rows })
    for (let coba = 1; coba <= 2 && hasil.error && putus(hasil.error.message); coba++) {
      await new Promise(resolve => setTimeout(resolve, 1500 * coba))
      hasil = await client.rpc('save_assessment_bank', { source, bank_data: payload, question_data: rows })
    }
    if (hasil.error) {
      throw new Error(putus(hasil.error.message)
        ? 'Koneksi ke server terputus saat menyimpan. Periksa internet lalu tekan Konfirmasi dan Simpan sekali lagi (soal tidak akan tergandakan).'
        : hasil.error.message)
    }
    const bankId = hasil.data
    // Bank soal sudah tersimpan; gagal memuat ulang daftar tidak boleh membuatnya tampak gagal.
    // Cukup ambil satu baris bank ini; soalnya sudah ada di pkg (tidak perlu memuat ulang seluruh bank & soal).
    try {
      const { data: row, error: bankError } = await client.from(tables.banks).select(BANK_KOLOM_DETAIL).eq('id', bankId).single()
      if (bankError) throw bankError
      const savedQuestions = pkg.questions.map((question, index) => ({ ...question, number: index + 1 }))
      const tersimpan = petaBank(row, new Map(classes.value.map(item => [item.id, item])), new Map(subjects.value.map(item => [item.id, item])),
        savedQuestions, {
          question_count: savedQuestions.length,
          pg_count: savedQuestions.filter(q => q.type === 'PG').length,
          isian_count: savedQuestions.filter(q => q.type === 'Isian').length,
          esai_count: savedQuestions.filter(q => q.type === 'Esai').length,
          interaktif_count: savedQuestions.filter(q => q.type === 'Interaktif').length
        })
      if (!loadedBankIds.value.includes(bankId)) loadedBankIds.value = [...loadedBankIds.value, bankId]
      bankPackages.value = bankPackages.value.some(item => item.id === bankId)
        ? bankPackages.value.map(item => item.id === bankId ? tersimpan : item)
        : [tersimpan, ...bankPackages.value]
    } catch { /* daftar disegarkan saat halaman dibuka ulang */ }
    return bankId
  }

  const simpanKisiKisi = async (bankId: string, teks: string) => {
    const { error: e } = await client.from(tables.banks).update({ kisi_kisi: teks.trim() || null }).eq('id', bankId).select('id').single()
    if (e) throw new Error(e.message)
    bankPackages.value = bankPackages.value.map(item => item.id === bankId ? { ...item, kisiKisi: teks.trim() || undefined } : item)
  }


  const pesanMigrasiKisi = 'Kolom kisi_butir belum ada. Jalankan migrasi 0095_kisi_bloom.sql di Supabase terlebih dahulu.'
  // Butir kisi-kisi Bloom dimuat terpisah dari BANK_KOLOM agar daftar bank tetap jalan sebelum migrasi 0095.
  const muatKisiButir = async (bankId: string) => {
    const { data, error: e } = await client.from(tables.banks).select('kisi_butir').eq('id', bankId).maybeSingle()
    if (e) throw new Error(/kisi_butir/i.test(e.message) ? pesanMigrasiKisi : e.message)
    const butir = parseButirKisi(data?.kisi_butir)
    bankPackages.value = bankPackages.value.map(item => item.id === bankId ? { ...item, kisiButir: butir } : item)
    return butir
  }

  const simpanKisiButir = async (bankId: string, butirMentah: ButirKisi[]) => {
    const butir = parseButirKisi(butirMentah)
    const teks = teksDariButir(butir)
    const { error: e } = await client.from(tables.banks).update({ kisi_butir: butir, kisi_kisi: teks || null }).eq('id', bankId).select('id').single()
    if (e) throw new Error(/kisi_butir/i.test(e.message) ? pesanMigrasiKisi : e.message)
    bankPackages.value = bankPackages.value.map(item => item.id === bankId ? { ...item, kisiButir: butir, kisiKisi: teks || undefined } : item)
  }

  const deleteBankPackage = async (id: string, grade?: GradeType) => {
    const bank = bankPackages.value.find(item => item.id === id)
    if (!bank || (grade && bank.grade !== grade)) throw new Error('Bank soal tidak tersedia pada jenjang yang dipilih.')
    if (!bolehAksi('bank', 'hapus', true)) throw new Error(`Peran Anda tidak memiliki izin hapus di Bank Soal ${modulRbac}.`)
    if (!adalahSuperadmin.value && !bolehAksesBank(aksesBankSaya.value, bank)) throw new Error('Anda hanya dapat menghapus bank soal milik Anda.')
    const { error: deleteError } = await client.from(tables.banks).delete().eq('id', id).eq('grade', grade ?? bank.grade).select('id').single()
    if (deleteError) throw new Error(deleteError.message)
    await load(true)
  }

  // muatUlang = false: pemanggil yang menyimpan banyak ujian sekaligus memuat ulang daftar sekali di akhir.
  const saveExam = async (input: CbtExamInput, muatUlang = true) => {
    wajibKelolaUjian(input.id ? 'ubah' : 'buat')
    const lama = input.id ? exams.value.find(item => item.id === input.id) : undefined
    if (!bolehUjianKelas(input.classId, input.subjectId) || (lama && !bolehUjianKelas(lama.classId, lama.subjectId))) {
      throw new Error(source === 'ujian_harian'
        ? 'Anda hanya dapat membuat ujian untuk kelas dan mata pelajaran yang Anda ampu di Jadwal Pelajaran.'
        : 'Cakupan peran Anda hanya kelas dan mata pelajaran yang Anda ampu.')
    }
    const classItem = classes.value.find(item => item.id === input.classId)
    const subjectItem = subjects.value.find(item => item.id === input.subjectId)
    const bank = bankPackages.value.find(item => item.id === input.questionBankId)
    if (!classItem || !subjectItem || !bank) throw new Error('Kelas, mata pelajaran, atau bank soal tidak tersedia.')
    if (classItem.grade !== subjectItem.grade || bank.classId !== classItem.id || bank.subjectId !== subjectItem.id) {
      throw new Error('Bank soal harus sesuai dengan kelas dan mata pelajaran ujian.')
    }
    // Validasi terhadap sumber yang sama dengan yang dipakai penyusun daftar soal (soalBank):
    // isi lengkap bank bila sudah termuat, selain itu indeks ringan. Memvalidasi hanya ke bank.questions
    // menolak semua soal dari indeks selama isi lengkap belum termuat, walau banknya berisi soal.
    const soalTersedia = soalBank(bank)
    if (!input.questionIds.length || new Set(input.questionIds).size !== input.questionIds.length
      || input.questionIds.some(id => !soalTersedia.some(question => question.id === id))) {
      throw new Error('Pilih minimal satu soal yang tersedia di bank ujian, tanpa duplikasi.')
    }
    if (!Number.isFinite(Number(input.duration)) || Number(input.duration) <= 0 || !Number.isFinite(new Date(input.startsAt).getTime())) {
      throw new Error('Waktu mulai dan durasi ujian harus valid.')
    }

    const token = (input.token || Math.random().toString(36).slice(2, 8)).toUpperCase()
    const payload = {
      ...(input.id ? { id: input.id } : {}),
      code: token,
      name: input.name,
      grade: classItem.grade,
      class_id: classItem.id,
      subject_id: subjectItem.id,
      question_bank_id: bank.id,
      supervisor_id: input.supervisorId || null,
      starts_at: new Date(input.startsAt).toISOString(),
      duration_minutes: input.duration,
      updated_at: new Date().toISOString()
    }

    const { data: savedExamId, error: saveError } = await client.rpc('save_assessment_exam', {
      source,
      exam_data: payload,
      question_ids: input.questionIds
    })
    if (saveError) throw new Error(saveError.message)
    // Penugasan + token peserta dibuat otomatis untuk siswa kelas ini. Tanpa penugasan, ujian tidak tampil di
    // aplikasi siswa, jadi kegagalannya wajib dilaporkan (ujian tetap tersimpan; bisa diulang dari panel Token Peserta).
    let tokenError: string | null = null
    if (typeof savedExamId === 'string' && savedExamId) {
      const { error: issueError } = await client.rpc('issue_exam_tokens', { target_exam_id: savedExamId, source })
      if (issueError) tokenError = issueError.message
      const { error: esaiError } = await client.from(tables.exams)
        .update({ acak_esai: input.acakEsai !== false, acak_pg: input.acakPg !== false, acak_singkat: input.acakSingkat !== false })
        .eq('id', savedExamId)
      if (esaiError) {
        await load(true)
        throw new Error('Ujian tersimpan, tetapi pilihan acak soal belum tersimpan. Jalankan migrasi 0060_perbaikan_ujian_13nov.sql di Supabase SQL Editor.')
      }
      // Jenis ujian: CBT = Akhir / Tengah Semester (migrasi 0047); LMS = Harian / PR di Rumah (migrasi 0049).
      if (input.jenis) {
        const { error: jenisError } = source === 'cbt'
          ? await client.from('exams').update({ jenis: input.jenis }).eq('id', savedExamId)
          : await client.from('ujian_harian').update({ tipe: input.jenis }).eq('id', savedExamId)
        if (jenisError) {
          await load(true)
          throw new Error(`Ujian tersimpan, tetapi jenis ujian belum tersimpan. Jalankan migrasi ${source === 'cbt' ? '0047_cbt_siswa_app' : '0049_ujian_harian_pr_kode_buka'}.sql di Supabase SQL Editor.`)
        }
      }
      // LMS: nilai siswa masuk Nilai Tugas ke-N di Agenda Mengajar (trigger 0090 menyinkronkan nilainya).
      if (source === 'ujian_harian' && input.tugasKe !== undefined) {
        const { error: tugasError } = await client.from('ujian_harian').update({ tugas_ke: input.tugasKe || null }).eq('id', savedExamId)
        if (tugasError) {
          await load(true)
          throw new Error(/tugas_ke/.test(tugasError.message)
            ? 'Ujian tersimpan, tetapi nomor tugas belum tersimpan. Jalankan migrasi 0090_ujian_harian_nilai_tugas.sql di Supabase SQL Editor.'
            : `Ujian tersimpan, tetapi nomor tugas belum tersimpan: ${tugasError.message}`)
        }
      }
    }
    if (tokenError) {
      await load(true)
      throw new Error(`Ujian tersimpan, tetapi peserta belum ditugaskan sehingga ujian belum tampil di aplikasi siswa (${tokenError}). Klik Ubah pada ujian ini lalu simpan lagi untuk menugaskan peserta.`)
    }
    if (muatUlang) await load(true)
    return token
  }

  const tambahJamSusulan = async (examId: string, mulai: Date, sampai: Date): Promise<void> => {
    wajibKelolaUjian('ubah')
    if (!Number.isFinite(mulai.getTime()) || !Number.isFinite(sampai.getTime()) || sampai.getTime() <= mulai.getTime()) {
      throw new Error('Jam selesai susulan harus setelah jam mulai susulan.')
    }
    if (sampai.getTime() <= Date.now()) {
      throw new Error('Jam selesai susulan harus setelah jam sekarang.')
    }
    const ujian = exams.value.find(item => item.id === examId)
    if (!ujian) throw new Error('Ujian tidak ditemukan.')
    if (!bolehUjianKelas(ujian.classId, ujian.subjectId)) {
      throw new Error('Cakupan peran Anda hanya kelas dan mata pelajaran yang Anda ampu.')
    }
    const { error } = await client.from(tables.exams)
      .update({
        starts_at: mulai.toISOString(),
        duration_minutes: Math.round((sampai.getTime() - mulai.getTime()) / 60_000),
        updated_at: new Date().toISOString()
      })
      .eq('id', ujian.id)
    if (error) throw new Error(error.message)
    await load(true)
  }

  // Daftar susulan/remedial satu kelas: TEPAT 1 request RPC agregat, tanpa
  // loadMonitoring per ujian dan tanpa menarik baris jawaban ke klien. Hanya siswa yang perlu
  // susulan/remedial yang kembali dari database, lengkap dengan ruang ujian tiap siswa
  // (roomId/roomName, 0155) untuk grup ruang otomatis — tanpa query ruang terpisah.
  const daftarSusulanKelas = async (classId: string): Promise<BarisSusulanKelas[]> => {
    wajibKelolaUjian('ubah')
    if (source !== 'cbt') throw new Error('Ujian susulan hanya untuk ujian CBT.')
    const { data, error } = await client.rpc('cbt_admin_daftar_susulan', { p_class_id: classId })
    if (error) {
      throw new Error(/cbt_admin_daftar_susulan|schema cache|does not exist/i.test(error.message)
        ? 'Ruang otomatis susulan belum aktif di database. Jalankan migrasi 0155 di Supabase SQL Editor, lalu coba lagi.'
        : error.message)
    }
    const baris = (Array.isArray(data) ? data : []) as BarisSusulanKelas[]
    // RPC versi lama (sebelum 0155) tidak mengembalikan roomId sama sekali: jangan
    // tampilkan semua siswa sebagai "Belum ada ruang", minta migrasi 0155 dijalankan.
    if (baris.length && !('roomId' in baris[0])) {
      throw new Error('Ruang otomatis susulan belum aktif di database. Jalankan migrasi 0155 di Supabase SQL Editor, lalu coba lagi.')
    }
    return baris.map(b => ({
      ...b, roomId: b.roomId ?? null, roomName: b.roomName ?? null,
      dihentikanPaksa: !!b.dihentikanPaksa, hentiKategori: b.hentiKategori ?? null
    }))
  }

  // Susulan per siswa dicentang (migrasi 0149+0153): hanya penugasan terpilih yang diberi jendela
  // susulan, boleh lintas mapel dalam satu kelas; jadwal asli ujian tidak diubah. Yang boleh:
  // seluruh siswa yang belum menyelesaikan ujian (belum ikut, jawaban belum utuh walau sudah
  // terkumpul, remedial, terkunci 1-2, terkumpul paksa ke-3). Server menolak batch bila ada
  // siswa selesai lengkap tuntas atau selesai lengkap menunggu koreksi esai.
  // Siswa selesai yang dijadwalkan dibuka lagi oleh server. Mengembalikan jumlah terjadwal.
  // Ruang susulan otomatis dari ruang ujian tiap siswa — server yang menurunkan ruangnya
  // (0155), klien hanya mengirim pengawas per ruang [{roomId, supervisorId}]. supervisorId
  // boleh null HANYA bila ruang+jendela beririsan sudah punya pengawas susulan — server
  // mewarisinya. Pengawas berbeda untuk ruang+jendela yang sama ditolak server dengan
  // menyebut nama pengawas terjadwal; siswa tanpa ruang juga ditolak server.
  const jadwalSusulanSiswa = async (assignmentIds: string[], mulai: Date, sampai: Date, pengawasPerRuang: PengawasPerRuangSusulan[]): Promise<number> => {
    wajibKelolaUjian('ubah')
    if (source !== 'cbt') throw new Error('Susulan per siswa hanya untuk ujian CBT.')
    if (!assignmentIds.length) throw new Error('Pilih minimal satu siswa untuk dijadwalkan susulan.')
    if (!Number.isFinite(mulai.getTime()) || !Number.isFinite(sampai.getTime()) || sampai.getTime() <= mulai.getTime()) {
      throw new Error('Jam selesai susulan harus setelah jam mulai susulan.')
    }
    if (sampai.getTime() <= Date.now()) {
      throw new Error('Jam selesai susulan harus setelah jam sekarang.')
    }
    if (!pengawasPerRuang.length || pengawasPerRuang.some(p => !p.roomId)) {
      throw new Error('Siswa tercentang belum ada ruang ujian. Masukkan siswa tersebut ke ruang ujian dulu, lalu jadwalkan susulan lagi.')
    }
    const { data, error } = await client.rpc('cbt_admin_jadwal_susulan', {
      p_assignment_ids: assignmentIds, p_mulai: mulai.toISOString(), p_selesai: sampai.toISOString(),
      p_pengawas_per_ruang: pengawasPerRuang.map(p => ({ roomId: p.roomId, supervisorId: p.supervisorId || null }))
    })
    if (error) {
      throw new Error(/cbt_admin_jadwal_susulan|schema cache|does not exist|p_pengawas_per_ruang|p_room_id|p_supervisor_id/i.test(error.message)
        ? 'Ruang otomatis & pengawas per ruang susulan belum aktif di database. Jalankan migrasi 0155 di Supabase SQL Editor, lalu simpan lagi.'
        : error.message)
    }
    cacheMonitoring.clear()
    return typeof data === 'number' ? data : assignmentIds.length
  }

  // Jendela susulan mendatang/berlangsung untuk time table Daftar Ujian: TEPAT 1 query kecil
  // (hanya penugasan yang susulan_selesai-nya belum lewat, kolom seperlunya + nama/kelas siswa;
  // id penugasan ikut agar Ubah/Hapus entri tepat sasaran). Tanpa query jawaban, tanpa
  // auto-refresh. Kolom susulan belum ada (0149 belum jalan) atau query gagal: kembalikan
  // kosong agar daftar ujian tetap jalan tanpa entri susulan.
  const jadwalSusulanMendatang = async (): Promise<BarisJadwalSusulan[]> => {
    if (source !== 'cbt') return []
    // Tetap tepat 1 query: ruang/pengawas (0154) ikut sebagai embed nama + id-nya
    // (id untuk mode Ubah + pewarisan pengawas di modal, tanpa query tambahan).
    const ambil = (kolom: string) => client
      .from('exam_assignments')
      .select(kolom)
      .not('susulan_mulai', 'is', null)
      .gte('susulan_selesai', new Date().toISOString())
      .order('susulan_mulai')
      .limit(1000)
    let { data, error } = await ambil('id, exam_id, susulan_mulai, susulan_selesai, susulan_room_id, susulan_supervisor_id, students(name, class_id), ruang:exam_rooms!susulan_room_id(name), pengawas:teachers!susulan_supervisor_id(name)')
    if (error && /susulan_room_id|susulan_supervisor_id|exam_rooms|teachers/i.test(error.message)) {
      // Sebelum 0154 jalan: kolom ruang/pengawas belum ada, ulangi query lama agar
      // entri susulan tetap tampil di timetable (tanpa ruang/pengawas).
      ;({ data, error } = await ambil('id, exam_id, susulan_mulai, susulan_selesai, students(name, class_id)'))
    }
    if (error) return []
    return (data ?? []).map((row: any) => {
      const siswa = Array.isArray(row.students) ? row.students[0] : row.students
      const ruang = Array.isArray(row.ruang) ? row.ruang[0] : row.ruang
      const pengawas = Array.isArray(row.pengawas) ? row.pengawas[0] : row.pengawas
      return {
        assignmentId: row.id,
        examId: row.exam_id,
        classId: siswa?.class_id ?? '',
        susulanMulai: row.susulan_mulai,
        susulanSelesai: row.susulan_selesai,
        namaSiswa: siswa?.name ?? '',
        susulanRoomId: row.susulan_room_id ?? null,
        namaRuang: ruang?.name ?? null,
        susulanSupervisorId: row.susulan_supervisor_id ?? null,
        namaPengawas: pengawas?.name ?? null
      }
    })
  }

  // Batalkan jendela susulan penugasan terpilih (migrasi 0151): server HANYA mengosongkan
  // susulan_mulai/susulan_selesai penugasan yang disebut. Baris exams (jadwal asli, durasi,
  // status, token), jawaban, nilai, dan status penugasan tidak disentuh sama sekali.
  const hapusSusulanSiswa = async (assignmentIds: string[]): Promise<number> => {
    wajibKelolaUjian('ubah')
    if (source !== 'cbt') throw new Error('Susulan per siswa hanya untuk ujian CBT.')
    if (!assignmentIds.length) return 0
    const { data, error } = await client.rpc('cbt_admin_hapus_susulan', {
      p_assignment_ids: assignmentIds
    })
    if (error) {
      throw new Error(/cbt_admin_hapus_susulan|schema cache|does not exist/i.test(error.message)
        ? 'Hapus susulan belum aktif di database. Jalankan migrasi 0151_hapus_susulan.sql di Supabase SQL Editor.'
        : error.message)
    }
    cacheMonitoring.clear()
    return typeof data === 'number' ? data : assignmentIds.length
  }

  // --- Ujian Susulan Tambahan (0157) ---
  const galatTambahan = (pesan: string) =>
    /susulan_tambahan|schema cache|does not exist/i.test(pesan)
      ? 'Ujian Susulan Tambahan belum aktif di database. Jalankan migrasi 0157_susulan_tambahan.sql di Supabase SQL Editor (sesudah 0156), lalu coba lagi.'
      : pesan

  // Daftar sesi+slot mendatang untuk timetable: 1 RPC kecil. Sebelum 0157 jalan
  // kembalikan kosong agar Daftar Ujian tetap normal.
  const daftarSusulanTambahan = async (grade: GradeType): Promise<SesiSusulanTambahan[]> => {
    if (source !== 'cbt') return []
    const { data, error } = await client.rpc('cbt_admin_daftar_susulan_tambahan', { p_grade: grade })
    if (error) return []
    return (Array.isArray(data) ? data : []) as SesiSusulanTambahan[]
  }

  // Jendela susulan per siswa yang SUDAH LEWAT untuk Arsip Ujian: pasangan
  // jadwalSusulanMendatang (yang menyembunyikan jendela lewat dari time table).
  // Dimuat malas hanya saat tab Arsip dibuka; 1 query kecil terbaru dulu,
  // tanpa jawaban siswa. Gagal/kolom belum ada: kosong, arsip lain tetap jalan.
  const jadwalSusulanArsip = async (): Promise<BarisJadwalSusulan[]> => {
    if (source !== 'cbt') return []
    const ambil = (kolom: string) => client
      .from('exam_assignments')
      .select(kolom)
      .not('susulan_mulai', 'is', null)
      .lt('susulan_selesai', new Date().toISOString())
      .order('susulan_mulai', { ascending: false })
      .limit(1000)
    let { data, error } = await ambil('id, exam_id, susulan_mulai, susulan_selesai, susulan_room_id, susulan_supervisor_id, students(name, class_id), ruang:exam_rooms!susulan_room_id(name), pengawas:teachers!susulan_supervisor_id(name)')
    if (error && /susulan_room_id|susulan_supervisor_id|exam_rooms|teachers/i.test(error.message)) {
      ;({ data, error } = await ambil('id, exam_id, susulan_mulai, susulan_selesai, students(name, class_id)'))
    }
    if (error) return []
    return (data ?? []).map((row: any) => {
      const siswa = Array.isArray(row.students) ? row.students[0] : row.students
      const ruang = Array.isArray(row.ruang) ? row.ruang[0] : row.ruang
      const pengawas = Array.isArray(row.pengawas) ? row.pengawas[0] : row.pengawas
      return {
        assignmentId: row.id,
        examId: row.exam_id,
        classId: siswa?.class_id ?? '',
        susulanMulai: row.susulan_mulai,
        susulanSelesai: row.susulan_selesai,
        namaSiswa: siswa?.name ?? '',
        susulanRoomId: row.susulan_room_id ?? null,
        namaRuang: ruang?.name ?? null,
        susulanSupervisorId: row.susulan_supervisor_id ?? null,
        namaPengawas: pengawas?.name ?? null
      }
    })
  }

  // Arsip Susulan Tambahan (0184): SEMUA sesi+slot jenjang ini termasuk yang
  // sudah lewat dan slot kosong, + agregat klaim/selesai/esai/rata-rata per
  // slot. RPC daftar timetable (0157) memfilter slot lewat, jadi arsip butuh
  // RPC baca sendiri. SQL belum di-run: belumAktif=true agar UI menampilkan
  // penanda jelas (bukan gagal diam-diam); gate Superadmin: pesan diteruskan.
  const daftarArsipSusulanTambahan = async (grade: GradeType): Promise<{
    sesi: SesiArsipSusulanTambahan[], belumAktif: boolean, pesan?: string
  }> => {
    if (source !== 'cbt') return { sesi: [], belumAktif: false }
    const { data, error } = await client.rpc('cbt_admin_arsip_susulan_tambahan', { p_grade: grade })
    if (error) {
      if (/cbt_admin_arsip_susulan_tambahan|schema cache|does not exist|PGRST202/i.test(error.message)) {
        return { sesi: [], belumAktif: true }
      }
      return { sesi: [], belumAktif: false, pesan: error.message }
    }
    return { sesi: (Array.isArray(data) ? data : []) as SesiArsipSusulanTambahan[], belumAktif: false }
  }

  const simpanSusulanTambahan = async (input: {
    id?: string | null, nama: string, grade: GradeType, slots: SlotSusulanTambahan[]
  }): Promise<string> => {
    wajibKelolaUjian('ubah')
    if (source !== 'cbt') throw new Error('Ujian susulan tambahan hanya untuk ujian CBT.')
    const { data, error } = await client.rpc('cbt_admin_simpan_susulan_tambahan', {
      p_sesi_id: input.id || null, p_nama: input.nama, p_grade: input.grade,
      p_slots: input.slots.map(sl => ({
        id: sl.id || null, jam: sl.jam, mulai: sl.mulai, selesai: sl.selesai,
        supervisorId: sl.supervisorId, subjectIds: sl.subjectIds
      }))
    })
    if (error) throw new Error(galatTambahan(error.message))
    cacheMonitoring.clear()
    return String(data ?? '')
  }

  const hapusSusulanTambahan = async (sesiId: string): Promise<number> => {
    wajibKelolaUjian('ubah')
    if (source !== 'cbt') throw new Error('Ujian susulan tambahan hanya untuk ujian CBT.')
    const { data, error } = await client.rpc('cbt_admin_hapus_susulan_tambahan', { p_sesi_id: sesiId })
    if (error) throw new Error(galatTambahan(error.message))
    cacheMonitoring.clear()
    return typeof data === 'number' ? data : 0
  }

  const deleteExam = async (id: string) => {
    wajibKelolaUjian('hapus')
    const ujian = exams.value.find(item => item.id === id)
    if (ujian && !bolehUjianKelas(ujian.classId, ujian.subjectId)) throw new Error('Anda hanya dapat menghapus ujian di kelas dan mata pelajaran yang Anda ampu.')
    const { error: deleteError } = await client.from(tables.exams).delete().eq('id', id)
    if (deleteError) throw deleteError
    await load(true)
  }

  const saveClass = async (input: { id?: string; name: string; grade: GradeType; major: string; room: string; homeroomTeacherId: string }) => {
    const { data: teacher, error: teacherError } = await client
      .from('teachers')
      .select('id')
      .eq('id', input.homeroomTeacherId)
      .eq('active', true)
      .maybeSingle()
    if (teacherError) throw teacherError
    if (!teacher) throw new Error('Wali kelas harus dipilih dari Data Guru aktif.')

    const payload = {
      name: input.name.trim(),
      grade: input.grade,
      major: input.major.trim() || null,
      room: input.room.trim() || null,
      homeroom_teacher_id: teacher.id,
      academic_year: '2026/2027',
      updated_at: new Date().toISOString()
    }
    const query = input.id
      ? client.from('classes').update(payload).eq('id', input.id)
      : client.from('classes').insert(payload)
    const { error: saveError } = await query
    if (saveError) throw saveError
    await loadMaster(true)
  }

  const archiveClass = async (id: string) => {
    const classItem = classes.value.find(item => item.id === id)
    if (classItem?.studentCount) throw new Error('Rombel yang masih memiliki siswa tidak dapat diarsipkan.')

    const { error: archiveError } = await client
      .from('classes')
      .update({ active: false, updated_at: new Date().toISOString() })
      .eq('id', id)
    if (archiveError) throw archiveError
    await loadMaster(true)
  }

  const gradeClasses = (grade: GradeType) => computed(() => classes.value.filter(item => item.grade === grade))
  const gradeSubjects = (grade: GradeType) => computed(() => subjects.value.filter(item => item.grade === grade))
  const gradePackages = (grade: GradeType) => computed(() => bankPackages.value.filter(item => item.grade === grade))
  const gradeExams = (grade: GradeType) => computed(() => exams.value.filter(item => item.grade === grade))

  return {
    adalahSuperadmin,
    bolehKelolaBank,
    // Pemilik, wali kelas, pimpinan, Superadmin (bukan sekadar pengampu sub mapel): boleh menghapus bank.
    aksesPenuhBank: (bank: BankPackage) => adalahSuperadmin.value || bolehAksesBank(aksesBankSaya.value, bank),
    subMapelBank,
    produktif,
    simpanKisiKisi,
    muatKisiButir,
    simpanKisiButir,
    bolehKelolaUjian,
    bolehUjianKelas,
    jadwalUjian,
    bolehAksi,
    dalamCakupanSaya,
    ajarSaya,
    bolehKoreksiUjian,
    milikBankSaya,
    namaPenyusunSaya,
    classes,
    subjects,
    classSubjects,
    teachers,
    bankPackages,
    exams,
    loading,
    error,
    loaded,
    masterLoaded,
    masterLoading,
    masterError,
    loadMaster,
    loadSubjects,
    questionsLoading,
    bankCountsLoaded,
    bankLoading,
    loadBanks,
    loadQuestions,
    loadBankQuestions,
    muatIndeksSoal,
    muatIndeksBank,
    soalBank,
    indeksLoaded,
    questionsLoaded,
    loadMonitoring,
    muatIdSoalUjian,
    loadPelanggaranRombel,
    loadNilai,
    nilaiSudahDimuat,
    loadEsai,
    loadJawaban,
    koreksiEsai,
    setNilaiManual,
    pulihkanUjian,
    adminBukaKunci,
    adminResetPelanggaran,
    daftarBerlangsung,
    riwayatHentiPaksa,
    hentiPaksa,
    pulihkanHentiPaksa,
    loadPelanggaranPanel,
    load,
    saveBankPackage,
    deleteBankPackage,
    saveExam,
    tambahJamSusulan,
    daftarSusulanKelas,
    jadwalSusulanSiswa,
    jadwalSusulanMendatang,
    jadwalSusulanArsip,
    hapusSusulanSiswa,
    daftarSusulanTambahan,
    daftarArsipSusulanTambahan,
    simpanSusulanTambahan,
    hapusSusulanTambahan,
    deleteExam,
    saveClass,
    archiveClass,
    gradeClasses,
    gradeSubjects,
    gradePackages,
    gradeExams
  }
}
