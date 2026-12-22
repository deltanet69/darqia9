<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted } from 'vue'
import { isArabicText, renderKaTeXHtml } from '~/utils/cbtFormula'
import { kelompokCerita, pilihUnitAcak } from '~/utils/cbtCerita'
import { tugasTerpakai } from '~/utils/cbtNilai'
import AdminV2Icon from '../AdminV2Icon.vue'
import CbtV2ExamDetail from './CbtV2ExamDetail.vue'
import CbtV2ExamBulk from './CbtV2ExamBulk.vue'
import CbtV2ExamTimetable from './CbtV2ExamTimetable.vue'
import CbtV2ExamArchive from './CbtV2ExamArchive.vue'
import CbtV2SusulanTambahan from './CbtV2SusulanTambahan.vue'
import CbtV2RombelViolations from './CbtV2RombelViolations.vue'
import type { ExamItem, GradeType, CbtTabId } from './cbtV2Data'
import { barisMapelSusulan, kategoriSusulan, kelompokJadwalSusulan, opsiMapelSusulan, payloadPengawasPerRuangSusulan, rencanaPengawasRuangSusulan, statusJadwalSusulan, type BarisJadwalSusulan } from '~/utils/cbtSusulan'
import { useAdminCbtData, type AssessmentSource, type BarisSusulanKelas, type SesiSusulanTambahan } from '~/composables/useAdminCbtData'

interface Props {
  grade: GradeType
  exams: ExamItem[]
  source?: AssessmentSource
}

const props = defineProps<Props>()
const cbtData = useAdminCbtData(props.source ?? 'cbt')
// CBT PTS/PAS: buat/ubah/hapus ujian dan token peserta hanya Superadmin (tidak bisa dibuka lewat RBAC); lainnya hanya melihat.
// Ujian harian (LMS): RBAC sub-modul Daftar Ujian, dibatasi kelas+mapel yang diampu (bolehUjianKelas).
const bolehKelola = computed(() => cbtData.bolehKelolaUjian('ubah'))
const bolehBuat = computed(() => cbtData.bolehKelolaUjian('buat'))
const bolehHapus = computed(() => cbtData.bolehKelolaUjian('hapus'))
// LMS: kelas+mapel dibatasi jadwal mengajar akun (Superadmin semua), jam ujian = jam pelajaran, dan Superadmin bisa buat massal.
const lms = computed(() => props.source === 'ujian_harian')
const bolehUjianIni = (e: ExamItem) => cbtData.bolehUjianKelas(e.classId, e.subjectId)
const bulkOpen = ref(false)
const menuBuatOpen = ref(false)
const tambahanOpen = ref(false)
const sesiTambahanEdit = ref<SesiSusulanTambahan | null>(null)
const bukaTambahan = (sesi: SesiSusulanTambahan | null = null) => {
  menuBuatOpen.value = false
  sesiTambahanEdit.value = sesi
  tambahanOpen.value = true
}
const bulkKelas = ref('')
// CBT: buat ujian selalu lewat form mapel + banyak kelas (bisa satu kelas). LMS: wizard per kelas.
const bukaBuat = (kelas?: { id: string, classroom: string } | null) => {
  if (lms.value) return openCreateSchedule(kelas?.classroom)
  bulkKelas.value = kelas?.id ?? ''
  bulkOpen.value = true
}

const emit = defineEmits<{
  (e: 'switch-tab', tab: CbtTabId): void
  (e: 'open-drawer', type: string, payload?: any): void
  (e: 'toast', msg: string): void
  (e: 'copy-token', token: string): void
}>()

// Rombel, modal token, dan filter disimpan di URL: refresh tetap di halaman yang sama dan tombol kembali browser mundur satu langkah.
const route = useRoute()
const router = useRouter()
const kueri = (kunci: string) => typeof route.query[kunci] === 'string' ? route.query[kunci] as string : ''
const ubahKueri = (ubah: Record<string, string | undefined>, ganti = false) => {
  const query = { ...route.query, ...ubah }
  return ganti ? router.replace({ query }) : router.push({ query })
}
const rombelAktif = computed(() => kueri('rombel'))
const ujianDetail = computed(() => props.exams.find(e => e.id === kueri('ujian')) ?? null)
const isCreateModalOpen = ref(false)
const scheduleDialog = ref<HTMLElement | null>(null)
watch(isCreateModalOpen, async open => {
  if (open) { await nextTick(); scheduleDialog.value?.focus() }
})
const isSaving = ref(false)
const wizardStep = ref(1)
const soalMode = ref<'acak' | 'manual'>('acak')
const acakCount = ref(40)
const acakRolled = ref(false)
// Filter status tidak disimpan di URL: setiap membuka daftar selalu mulai dari semua ujian.
const statusFilter = ref<'semua' | 'siap' | 'berlangsung' | 'selesai'>('semua')
const searchQuery = ref(kueri('ujianCari'))
// Tiga tampilan di halaman daftar ujian: kartu rombel, time table jadwal seluruh
// rombel, atau arsip ujian (riwayat lengkap termasuk susulan yang sudah lewat;
// khusus CBT, LMS tetap dua tampilan).
const tampilan = useQueryRef('ujianTab', 'rombel', ['rombel', 'jadwal', 'arsip'] as const)
watch(searchQuery, cari => { void ubahKueri({ ujianStatus: undefined, ujianCari: cari || undefined }, true) })
const selectedQuestionIds = ref<string[]>([])
const selectionError = ref('')
const loadingSelection = ref(false)
const requestedQuestionIds = ref<string[] | null>(null)
let selectionRequest = 0

const localDateTime = (date: Date) => {
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

const emptyExam = () => ({
  id: '',
  name: '',
  classId: '',
  subjectId: '',
  questionBankId: '',
  startsAt: localDateTime(new Date(Date.now() + 86_400_000)),
  duration: 90,
  token: '',
  supervisorId: '',
  acakPg: true,
  acakSingkat: true,
  acakEsai: true,
  jenis: 'akhir' as 'akhir' | 'tengah_semester' | 'harian' | 'pr',
  tugasKe: null as number | null
})

const newExam = ref(emptyExam())
// LMS: nomor Nilai Tugas di Agenda Mengajar; nomor yang dipakai ujian lain di kelas+mapel+semester ini ditandai.
const tugasDipakai = computed(() => tugasTerpakai(props.exams, newExam.value))
const opsiTugas = computed(() => Array.from({ length: Math.max(5, ...tugasDipakai.value.keys(), newExam.value.tugasKe ?? 0) + 1 }, (_, i) => i + 1))
// Pengawas: guru jenjang ini + Yayasan. Bila daftar jenjang ini kosong (data guru belum berjenjang), semua guru aktif ditampilkan.
const pengawasOpsi = computed(() => {
  const sesuai = cbtData.teachers.value.filter(t => t.grade === props.grade || t.grade === 'Yayasan')
  return sesuai.length ? sesuai : cbtData.teachers.value
})
const currentExams = computed(() => props.exams.filter(exam => exam.grade === props.grade))
const statusKey = (e: { status: string }) => e.status === 'Berlangsung' ? 'berlangsung' : e.status === 'Selesai' ? 'selesai' : 'siap'
const statusLabel = (e: { status: string }) => e.status === 'Berlangsung' ? 'Sedang Berlangsung' : e.status === 'Selesai' ? 'Selesai' : 'Siap Tayang'
const filteredExams = computed(() => currentExams.value.filter(e => {
  if (statusFilter.value !== 'semua' && statusKey(e) !== statusFilter.value) return false
  const q = searchQuery.value.trim().toLowerCase()
  if (q && !(e.name + ' ' + e.subject + ' ' + e.classroom).toLowerCase().includes(q)) return false
  return true
}))
const gradeClasses = computed(() => cbtData.classes.value.filter(item => item.grade === props.grade))
const kelasOpsi = computed(() => gradeClasses.value.filter(c => cbtData.bolehUjianKelas(c.id)))
const gradePackages = computed(() => cbtData.bankPackages.value.filter(item => item.grade === props.grade))

// Ringkasan per rombel; rombel tanpa jadwal yang cocok tidak ditampilkan.
const urutWaktu = (a: ExamItem, b: ExamItem) => (a.startsAt ?? '').localeCompare(b.startsAt ?? '')
const rombelGroups = computed(() => gradeClasses.value
  .map(c => {
    const list = filteredExams.value.filter(e => e.classId === c.id).sort(urutWaktu)
    const status = list.some(e => e.status === 'Berlangsung') ? 'Berlangsung' : list.some(e => e.status === 'Terjadwal') ? 'Terjadwal' : 'Selesai'
    return { id: c.id, classroom: c.name, students: c.studentCount ?? 0, subjects: new Set(list.map(e => e.subjectId)).size, exams: list, status, next: list.find(e => e.status !== 'Selesai') }
  })
  .filter(g => g.exams.length))

const rombelDetail = computed(() => {
  const c = gradeClasses.value.find(item => item.id === rombelAktif.value)
  return c ? { id: c.id, classroom: c.name, students: c.studentCount ?? 0 } : null
})

const selectedMajor = ref('Semua')

const isToday = (startsAt?: string) => {
  if (!startsAt) return false
  const d = new Date(startsAt)
  const today = new Date()
  return (
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate()
  )
}

const mapelHariIni = (exams: ExamItem[]) => {
  const list = exams.filter(e => isToday(e.startsAt))
  const set = new Set(list.map(e => e.subjectId || e.subject))
  return set.size
}

const totalRombel = computed(() => rombelGroups.value.length)
const totalSesi = computed(() => filteredExams.value.length)
const sesiBerlangsung = computed(() => filteredExams.value.filter(e => e.status === 'Berlangsung').length)
const sesiSiap = computed(() => filteredExams.value.filter(e => e.status !== 'Berlangsung' && e.status !== 'Selesai').length)

const majorChips = computed(() => {
  const chips: { label: string; value: string; count: number }[] = [
    { label: 'Semua Rombel', value: 'Semua', count: rombelGroups.value.length }
  ]
  const seen = new Set<string>()
  for (const g of rombelGroups.value) {
    const parts = g.classroom.trim().split(/\s+/)
    const m = parts.length >= 2 ? parts[1].replace(/\d+$/, '') : parts[0]
    if (m && !seen.has(m)) {
      seen.add(m)
      const count = rombelGroups.value.filter(x => x.classroom.toUpperCase().includes(m.toUpperCase())).length
      chips.push({ label: m, value: m, count })
    }
  }
  return chips
})

watch(majorChips, chips => {
  if (selectedMajor.value !== 'Semua' && !chips.some(c => c.value === selectedMajor.value)) {
    selectedMajor.value = 'Semua'
  }
})

const filteredRombelGroups = computed(() => {
  if (selectedMajor.value === 'Semua') return rombelGroups.value
  return rombelGroups.value.filter(g => g.classroom.toUpperCase().includes(selectedMajor.value.toUpperCase()))
})

// Entri Ujian Susulan di time table: jendela susulan per siswa yang mendatang/berlangsung,
// dimuat dengan 1 query kecil (tanpa jawaban, tanpa auto-refresh). Kartu ujian aslinya di
// jadwal lama tidak berubah; entri susulan tampil pada tanggal/jam jendelanya sendiri.
const jadwalSusulanRows = ref<BarisJadwalSusulan[]>([])
const sesiTambahanRows = ref<SesiSusulanTambahan[]>([])
const muatJadwalSusulan = async () => {
  if (lms.value) return
  const [jadwal, tambahan] = await Promise.all([
    cbtData.jadwalSusulanMendatang(),
    cbtData.daftarSusulanTambahan(props.grade)
  ])
  jadwalSusulanRows.value = jadwal
  sesiTambahanRows.value = tambahan
}
onMounted(() => { void muatJadwalSusulan() })
const entriSusulan = computed<ExamItem[]>(() => {
  if (lms.value || !jadwalSusulanRows.value.length) return []
  const perId = new Map(currentExams.value.map(e => [e.id, e]))
  const sekarang = Date.now()
  const hasil: ExamItem[] = []
  for (const entri of kelompokJadwalSusulan(jadwalSusulanRows.value)) {
    const asli = perId.get(entri.examId)
    if (!asli) continue // di luar jenjang halaman ini
    const mulaiMs = Date.parse(entri.mulai)
    const selesaiMs = Date.parse(entri.selesai)
    if (!Number.isFinite(mulaiMs) || !Number.isFinite(selesaiMs)) continue
    hasil.push({
      ...asli,
      startsAt: entri.mulai,
      duration: Math.max(1, Math.round((selesaiMs - mulaiMs) / 60_000)),
      participants: entri.jumlah,
      status: statusJadwalSusulan(entri.mulai, entri.selesai, sekarang),
      susulan: { mulai: entri.mulai, selesai: entri.selesai, jumlah: entri.jumlah, namaSiswa: entri.namaSiswa, assignmentIds: entri.assignmentIds, classId: entri.classId || asli.classId || '', ruangan: entri.ruangan }
    })
  }
  return hasil
})
// Entri susulan mengikuti filter status + pencarian yang sama dengan daftar ujian.
const entriSusulanTampil = computed(() => entriSusulan.value.filter(e => {
  if (statusFilter.value !== 'semua' && statusKey(e) !== statusFilter.value) return false
  const q = searchQuery.value.trim().toLowerCase()
  if (q && !(e.name + ' ' + e.subject + ' ' + e.classroom + ' ' + (e.susulan?.ruangan.map(r => r.namaRuang + ' ' + r.namaPengawas).join(' ') ?? '')).toLowerCase().includes(q)) return false
  return true
}))

// Entri slot Ujian Susulan Tambahan: satu entri per slot jam per hari (bukan per
// ruang/rombel/siswa), mapel gabungan chip panitia, pengawas standby tampil di kartu.
const entriTambahan = computed<ExamItem[]>(() => {
  if (lms.value) return []
  const sekarang = Date.now()
  const hasil: ExamItem[] = []
  for (const sesi of sesiTambahanRows.value) {
    for (const slot of sesi.slots) {
      const mulaiMs = Date.parse(slot.mulai)
      const selesaiMs = Date.parse(slot.selesai)
      if (!Number.isFinite(mulaiMs) || !Number.isFinite(selesaiMs)) continue
      const mapel = slot.subjects.map(x => x.name)
      hasil.push({
        id: `tambahan-${slot.id}`,
        subjectId: `tambahan-${slot.id}`,
        startsAt: slot.mulai,
        name: sesi.nama,
        subject: mapel.join(' · ') || 'Susulan Tambahan',
        classroom: `Jam ${slot.jam}`,
        grade: props.grade,
        date: '', time: '',
        duration: Math.max(1, Math.round((selesaiMs - mulaiMs) / 60_000)),
        participants: slot.jumlahKlaim,
        status: statusJadwalSusulan(slot.mulai, slot.selesai, sekarang),
        average: 0, kkm: 75, token: '', collected: 0, doing: slot.jumlahKlaim,
        violations: 0,
        supervisor: slot.supervisorName ?? '',
        supervisorId: slot.supervisorId ?? undefined,
        susulanTambahan: {
          sesiId: sesi.id, slotId: slot.id, jam: slot.jam,
          mulai: slot.mulai, selesai: slot.selesai, mapel, jumlahKlaim: slot.jumlahKlaim
        }
      })
    }
  }
  return hasil.filter(e => {
    if (statusFilter.value !== 'semua' && statusKey(e) !== statusFilter.value) return false
    const q = searchQuery.value.trim().toLowerCase()
    if (q && !(e.name + ' ' + e.subject + ' ' + e.classroom + ' ' + e.supervisor).toLowerCase().includes(q)) return false
    return true
  })
})
const ubahSesiTambahan = (exam: ExamItem) => {
  const sesi = sesiTambahanRows.value.find(x => x.id === exam.susulanTambahan?.sesiId)
  if (sesi) bukaTambahan(sesi)
}
const hapusSesiTambahan = async (exam: ExamItem) => {
  const sesi = sesiTambahanRows.value.find(x => x.id === exam.susulanTambahan?.sesiId)
  if (!sesi) return
  if (!confirm(`Hapus sesi ${sesi.nama} (${sesi.slots.length} slot jam)?\n\nSiswa yang sudah mengklaim slot dilepas jadwal susulannya dan status asalnya dikembalikan. Ujian asli dan jawaban siswa tidak berubah.`)) return
  try {
    await cbtData.hapusSusulanTambahan(sesi.id)
    void muatJadwalSusulan()
    emit('toast', `Sesi ${sesi.nama} dihapus. Ujian asli dan jawaban siswa tidak berubah.`)
  } catch (e: any) {
    emit('toast', e instanceof Error ? e.message : 'Sesi susulan tambahan gagal dihapus.')
  }
}

// Sumber data untuk Time Table: mengikuti rombel aktif (jika sedang dibuka) atau filter jurusan pada tampilan semua rombel.
const timetableExams = computed(() => {
  const gabungan = [...filteredExams.value, ...entriSusulanTampil.value, ...entriTambahan.value]
  if (rombelDetail.value) return gabungan.filter(x => x.classId === rombelDetail.value!.id)
  if (selectedMajor.value === 'Semua') return gabungan
  const needle = selectedMajor.value.toUpperCase()
  return gabungan.filter(e => e.classroom.toUpperCase().includes(needle))
})

// Kartu ujian CBT cukup menampilkan ringkasan ruang/pengawas/siswa; nama pengawas per ruang ada di popup.
const ruangPengawasExam = ref<ExamItem | null>(null)
const ruangPengawasDialog = ref<HTMLElement | null>(null)
watch(ruangPengawasExam, async exam => {
  if (exam) { await nextTick(); ruangPengawasDialog.value?.focus() }
})
const jumlahRuang = (e: ExamItem) => e.roomSupervisors?.length ?? 0
const jumlahPengawas = (e: ExamItem) => new Set((e.roomSupervisors ?? []).map(item => item.supervisorId || item.supervisor).filter(Boolean)).size
const ringkasRuang = (e: ExamItem) => `${jumlahRuang(e)} ruang · ${jumlahPengawas(e)} pengawas · ${e.participants} siswa`

// Panel Pelanggaran Siswa (?pelanggaran=1) mencakup seluruh mapel rombel yang sedang dibuka.
const ujianRombel = computed(() => currentExams.value.filter(x => x.classId === rombelAktif.value))
// Badge = jumlah siswa unik yang melanggar di rombel ini (bukan jumlah kejadian), lintas mapel.
const jumlahPelanggaranRombel = computed(() => new Set(ujianRombel.value.flatMap(e => e.violatorIds ?? [])).size)

// Token peserta = token Kartu Ujian: dikelola di tab Kartu Ujian (pilih per siswa, cetak per siswa/terpilih), tersaring ke rombel ini.
const bukaTokenPeserta = () => {
  if (!rombelDetail.value) return
  void router.push({ query: { ...route.query, tab: 'cards', kelas: rombelDetail.value.classroom, rombel: undefined, token: undefined } })
}

const availablePackages = computed(() =>
  gradePackages.value.filter(pkg => !newExam.value.classId || pkg.classId === newExam.value.classId)
)

// Daftar mapel di Langkah 1 selalu dari Master Mapel jenjang ini — bukan dari
// bank soal. Rombel yang belum memiliki bank soal tetap dapat memilih mapel;
// ketiadaan banknya dijelaskan lewat subjectHasBank dan penjaga di goStep2.
// LMS: hanya mapel yang ada di Jadwal Pelajaran kelas itu (dan diampu akun ini, kecuali Superadmin).
const availableSubjects = computed(() =>
  cbtData.subjects.value.filter(item => item.grade === props.grade && (!lms.value
    || (cbtData.bolehUjianKelas(newExam.value.classId, item.id) && cbtData.jadwalUjian(newExam.value.classId, item.id).length)))
)
// Jadwal = tanggal & jam mulai + jam selesai; durasi = selisihnya. LMS: siswa selesai serentak di jam selesai (migrasi 0084);
// CBT: durasi penuh sejak siswa menekan Mulai.
const jamSelesai = ref('')
const jamAkhir = (startsAt: string, menit: number) => startsAt ? localDateTime(new Date(new Date(startsAt).getTime() + menit * 60_000)).slice(11, 16) : ''
const menitUjian = computed(() => {
  if (!newExam.value.startsAt || !jamSelesai.value) return 0
  const [h = 0, m = 0] = jamSelesai.value.split(':').map(Number)
  const mulai = new Date(newExam.value.startsAt)
  return Math.round((new Date(mulai.getFullYear(), mulai.getMonth(), mulai.getDate(), h, m).getTime() - mulai.getTime()) / 60_000)
})
watch(menitUjian, n => { if (n > 0) newExam.value.duration = n })

const subjectHasBank = computed(() =>
  !newExam.value.subjectId || availablePackages.value.some(pkg => pkg.subjectId === newExam.value.subjectId)
)

const selectedBank = computed(() => availablePackages.value.find(pkg => pkg.id === newExam.value.questionBankId))
const bankQuestions = computed(() => selectedBank.value?.questions ?? [])
const orderedQuestions = computed(() => selectedQuestionIds.value.map(id => bankQuestions.value.find(q => q.id === id)).filter(q => !!q))

const loadSelection = async (ids?: string[] | null) => {
  requestedQuestionIds.value = ids == null ? null : [...ids]
  const bankId = newExam.value.questionBankId
  if (!bankId) {
    selectedQuestionIds.value = ids == null ? [] : [...ids]
    selectionError.value = ''
    loadingSelection.value = false
    return
  }
  const request = ++selectionRequest
  loadingSelection.value = true
  selectionError.value = ''
  selectedQuestionIds.value = []
  try {
    await cbtData.loadBankQuestions(bankId)
    if (request !== selectionRequest) return
    selectedQuestionIds.value = ids == null ? bankQuestions.value.map(q => q.id) : [...ids]
  } catch (error) {
    if (request === selectionRequest) selectionError.value = error instanceof Error ? error.message : 'Soal gagal dimuat.'
  } finally {
    if (request === selectionRequest) loadingSelection.value = false
  }
}

// Soal cerita dipilih, dilepas, dan dipindah sebagai satu unit bersama semua sub-soalnya.
const unitDari = (id: string) => {
  const grup = bankQuestions.value.find(q => q.id === id)?.storyGroup
  return grup ? bankQuestions.value.filter(q => q.storyGroup === grup).map(q => q.id) : [id]
}
const toggleQuestion = (id: string) => {
  const unit = unitDari(id)
  selectedQuestionIds.value = selectedQuestionIds.value.includes(id)
    ? selectedQuestionIds.value.filter(item => !unit.includes(item))
    : [...selectedQuestionIds.value, ...unit.filter(item => !selectedQuestionIds.value.includes(item))]
}

const moveQuestion = (index: number, offset: number) => {
  const unit = kelompokCerita(selectedQuestionIds.value.map(id => ({ id, storyGroup: bankQuestions.value.find(q => q.id === id)?.storyGroup })))
  const asal = unit.findIndex(u => u.some(q => q.id === selectedQuestionIds.value[index]))
  const target = asal + Math.sign(offset)
  if (asal < 0 || target < 0 || target >= unit.length) return
  ;[unit[asal], unit[target]] = [unit[target]!, unit[asal]!]
  selectedQuestionIds.value = unit.flat().map(q => q.id)
}

watch(() => newExam.value.questionBankId, () => {
  acakRolled.value = false
  if (isCreateModalOpen.value) void loadSelection()
}, { flush: 'sync' })

const rollRandom = () => {
  const ids = bankQuestions.value.map(q => q.id)
  if (!ids.length) return
  const n = Math.max(1, Math.min(Math.floor(Number(acakCount.value)) || 1, ids.length))
  acakCount.value = n
  // Cerita tidak dipotong: jumlah terpilih bisa sedikit di bawah n (ditampilkan dari selectedQuestionIds).
  selectedQuestionIds.value = pilihUnitAcak([...bankQuestions.value].sort((a, b) => a.number - b.number), n, Math.random)
  acakRolled.value = true
}

const goStep2 = () => {
  if (!newExam.value.name.trim()) { emit('toast', 'Nama ujian wajib diisi.'); return }
  if (!newExam.value.classId || !newExam.value.subjectId) { emit('toast', 'Pilih rombel dan mata pelajaran dulu.'); return }
  if (!newExam.value.questionBankId) { emit('toast', 'Belum ada bank soal untuk mapel ini di rombel ini. Buat dulu di tab Bank Soal.'); return }
  wizardStep.value = 2
  if (soalMode.value === 'acak' && !acakRolled.value && bankQuestions.value.length) rollRandom()
}

const ringkasanJadwal = computed(() => newExam.value.startsAt
  ? new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(newExam.value.startsAt))
  : '-')
const ringkasanKelas = computed(() => gradeClasses.value.find(c => c.id === newExam.value.classId)?.name ?? '-')
const ringkasanMapel = computed(() => cbtData.subjects.value.find(s => s.id === newExam.value.subjectId)?.name ?? '-')

const syncPackage = () => {
  if (!availableSubjects.value.some(s => s.id === newExam.value.subjectId)) newExam.value.subjectId = ''
  const matching = availablePackages.value.find(pkg => pkg.subjectId === newExam.value.subjectId)
  newExam.value.questionBankId = matching?.id ?? ''
}

const openCreateSchedule = async (classroom?: string) => {
  // Daftar bank jenjang ini dimuat saat form dibuka, bukan saat halaman CBT dibuka.
  try { await cbtData.loadBanks(props.grade) } catch (e: any) { emit('toast', e instanceof Error ? e.message : 'Daftar bank soal gagal dimuat.'); return }
  const classItem = kelasOpsi.value.find(item => item.name === classroom)
    ?? kelasOpsi.value[0]
  newExam.value = emptyExam()
  if (lms.value) { newExam.value.jenis = 'harian'; newExam.value.duration = 45 }
  jamSelesai.value = jamAkhir(newExam.value.startsAt, newExam.value.duration)
  newExam.value.classId = classItem?.id ?? ''
  const firstPackage = gradePackages.value.find(pkg => pkg.classId === newExam.value.classId && availableSubjects.value.some(s => s.id === pkg.subjectId))
  newExam.value.subjectId = firstPackage?.subjectId ?? ''
  newExam.value.questionBankId = firstPackage?.id ?? ''
  wizardStep.value = 1
  soalMode.value = 'acak'
  acakRolled.value = false
  acakCount.value = 40
  isCreateModalOpen.value = true
  void loadSelection()
}

const openEditSchedule = async (exam: ExamItem) => {
  try { await cbtData.loadBanks(props.grade) } catch (e: any) { emit('toast', e instanceof Error ? e.message : 'Daftar bank soal gagal dimuat.'); return }
  isCreateModalOpen.value = false
  newExam.value = {
    id: exam.id,
    name: exam.name,
    classId: exam.classId ?? '',
    subjectId: exam.subjectId ?? '',
    questionBankId: exam.questionBankId ?? '',
    startsAt: exam.startsAt ? localDateTime(new Date(exam.startsAt)) : localDateTime(new Date()),
    duration: exam.duration,
    token: exam.token,
    supervisorId: exam.supervisorId ?? '',
    acakPg: exam.acakPg !== false,
    acakSingkat: exam.acakSingkat !== false,
    acakEsai: exam.acakEsai !== false,
    jenis: exam.jenis ?? (props.source === 'ujian_harian' ? 'harian' : 'akhir'),
    tugasKe: exam.tugasKe ?? null
  }
  jamSelesai.value = jamAkhir(newExam.value.startsAt, newExam.value.duration)
  wizardStep.value = 1
  soalMode.value = 'manual'
  acakRolled.value = true
  isCreateModalOpen.value = true
  // questionIds null (dari RPC ringkasan): muat ID soal ujian ini saja. loadSelection(null) berarti
  // semua soal bank, jadi tidak boleh dipakai untuk edit agar soal terpasang tidak berubah diam-diam.
  if (exam.questionIds) void loadSelection(exam.questionIds)
  else {
    loadingSelection.value = true
    void cbtData.muatIdSoalUjian(exam.id)
      .then(ids => loadSelection(ids))
      .catch((error: any) => {
        loadingSelection.value = false
        selectionError.value = error instanceof Error ? error.message : 'Soal ujian gagal dimuat.'
      })
  }
}

const draftKey = () => `cbt-ujian-draf:${props.source ?? 'cbt'}:${props.grade}`
watch([isCreateModalOpen, newExam, wizardStep, soalMode, acakCount, selectedQuestionIds, acakRolled], () => {
  try {
    if (!isCreateModalOpen.value) sessionStorage.removeItem(draftKey())
    else sessionStorage.setItem(draftKey(), JSON.stringify({ exam: newExam.value, step: wizardStep.value, mode: soalMode.value, acak: acakCount.value, rolled: acakRolled.value, ids: selectedQuestionIds.value }))
  } catch { /* penyimpanan peramban tidak tersedia: formulir tetap jalan tanpa draf */ }
}, { deep: true })

// Draf dipulihkan sekali, setelah data kelas dan bank soal tersedia agar pilihan dropdown terisi.
onMounted(() => {
  // Ada draf form ujian: daftar bank dimuat agar draf bisa dipulihkan; tanpa draf tidak dimuat.
  try { if (sessionStorage.getItem(draftKey())) void cbtData.loadBanks(props.grade).catch(() => {}) } catch { /* abaikan */ }
  let pulih = false
  watch(() => cbtData.bankPackages.value.length, jumlah => {
    if (pulih || !jumlah) return
    pulih = true
    let draf: any = null
    try { draf = JSON.parse(sessionStorage.getItem(draftKey()) || 'null') } catch { /* draf rusak diabaikan */ }
    if (!draf?.exam) return
    newExam.value = draf.exam
    jamSelesai.value = jamAkhir(newExam.value.startsAt, newExam.value.duration)
    wizardStep.value = draf.step === 2 ? 2 : 1
    soalMode.value = draf.mode === 'manual' ? 'manual' : 'acak'
    acakCount.value = Number(draf.acak) || 40
    acakRolled.value = !!draf.rolled
    isCreateModalOpen.value = true
    void loadSelection(Array.isArray(draf.ids) && draf.ids.length ? draf.ids : null).then(() => { acakRolled.value = !!draf.rolled })
  }, { immediate: true })
})

const saveSchedule = async () => {
  if (isSaving.value || loadingSelection.value || selectionError.value) return
  if (!newExam.value.name.trim()) {
    emit('toast', 'Nama ujian wajib diisi.')
    return
  }
  if (!newExam.value.classId || !newExam.value.subjectId || !newExam.value.questionBankId) {
    emit('toast', 'Pilih kelas, mata pelajaran, dan bank soal yang sesuai.')
    return
  }
  if (!selectedQuestionIds.value.length) {
    emit('toast', 'Pilih minimal satu soal untuk ujian.')
    return
  }
  if (!newExam.value.startsAt || menitUjian.value < 1) {
    emit('toast', 'Isi tanggal, jam mulai, dan jam selesai ujian. Jam selesai harus setelah jam mulai.')
    return
  }
  const bentrok = newExam.value.tugasKe ? tugasDipakai.value.get(newExam.value.tugasKe) : undefined
  if (lms.value && bentrok) {
    emit('toast', `Nilai Tugas ke-${newExam.value.tugasKe} untuk kelas dan mapel ini sudah dipakai ujian "${bentrok}" di semester yang sama.`)
    return
  }
  // Satu kelas tidak boleh punya dua ujian yang jamnya beririsan — penjaga yang sama seperti
  // Buat Massal (di sana kelas yang bentrok dilewati; di form satuan ini simpan ditolak).
  const mulaiBaru = new Date(newExam.value.startsAt).getTime()
  const selesaiBaru = mulaiBaru + menitUjian.value * 60_000
  const tabrakan = cbtData.exams.value.find(e => e.id !== newExam.value.id && e.classId === newExam.value.classId && e.startsAt
    && new Date(e.startsAt).getTime() < selesaiBaru && mulaiBaru < new Date(e.startsAt).getTime() + e.duration * 60_000)
  if (tabrakan) {
    emit('toast', `Jadwal bentrok: kelas ini sudah punya ujian "${tabrakan.name}" di jam yang beririsan (${tabrakan.time}). Geser jamnya atau pilih kelas lain.`)
    return
  }
  isSaving.value = true
  try {
    await cbtData.saveExam({
      ...newExam.value,
      name: newExam.value.name.trim(),
      questionIds: selectedQuestionIds.value,
      token: newExam.value.token || undefined
    })
    isCreateModalOpen.value = false
    emit('toast', 'Ujian berhasil ditayangkan. Token peserta (satu token untuk seluruh mapel) diterbitkan untuk siswa yang eligible.')
  } catch (saveError) {
    emit('toast', saveError instanceof Error ? saveError.message : 'Jadwal ujian gagal disimpan.')
  } finally { isSaving.value = false }
}

// Jam tambahan susulan untuk ujian yang sudah terlewat: jadwal asli tidak diubah, hanya batas
// akhir jendela ujian diperpanjang. Hanya berlaku untuk ujian yang dipilih (kelas + mapel itu
// saja), bukan semua kelas dalam sesi yang sama.
const susulanExam = ref<ExamItem | null>(null)
const susulanMulai = ref('')
const susulanSampai = ref('')
const susulanSaving = ref(false)
const bukaSusulan = (exam: ExamItem) => {
  susulanExam.value = exam
  // Bawaan: malam ini jam 20.00-21.15 bila belum lewat, selain itu mulai sekarang selama 75 menit.
  const mulai = new Date()
  mulai.setHours(20, 0, 0, 0)
  if (mulai.getTime() <= Date.now()) mulai.setTime(Date.now())
  susulanMulai.value = localDateTime(mulai)
  susulanSampai.value = localDateTime(new Date(mulai.getTime() + 75 * 60_000))
}
const simpanSusulan = async () => {
  if (!susulanExam.value || susulanSaving.value) return
  const mulai = new Date(susulanMulai.value)
  const sampai = new Date(susulanSampai.value)
  if (!susulanMulai.value || !susulanSampai.value || !Number.isFinite(mulai.getTime()) || !Number.isFinite(sampai.getTime()) || sampai.getTime() <= mulai.getTime()) {
    emit('toast', 'Isi jam mulai dan jam selesai susulan, jam selesai harus setelah jam mulai.')
    return
  }
  if (sampai.getTime() <= Date.now()) {
    emit('toast', 'Jam selesai susulan harus setelah jam sekarang.')
    return
  }
  susulanSaving.value = true
  try {
    await cbtData.tambahJamSusulan(susulanExam.value.id, mulai, sampai)
    const kelas = susulanExam.value.classroom
    const mapel = susulanExam.value.subject
    susulanExam.value = null
    const jam = (d: Date) => d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':')
    emit('toast', `Jam tambahan aktif untuk kelas ${kelas} mapel ${mapel}: ${jam(mulai)}-${jam(sampai)}. Sebelum jam mulai siswa belum bisa masuk.`)
  } catch (e: any) {
    emit('toast', e instanceof Error ? e.message : 'Jam tambahan gagal disimpan.')
  } finally { susulanSaving.value = false }
}

// Ujian Susulan (migrasi 0149+0150): tombol di header Daftar Ujian. Susunan modal dari user:
// 1 set waktu susulan, 2 pilih kelas, 3 pilih mapel, 4 pilih list siswa (mapel tidak menumpuk).
// Hanya yang dicentang bisa masuk jendela susulan; jadwal asli tidak diubah, jawaban dilanjutkan.
// Aturan 11 Des: semua yang belum menyelesaikan ujian boleh dicentang, termasuk sudah
// terkumpul tapi jawaban belum utuh dan terkumpul paksa pelanggaran ke-3 (SQL 0153).
// Langkah 5 pengawas per ruang susulan (0155): ruang TIDAK dipilih manual — otomatis
// dari ruang ujian tiap siswa tercentang (Ahmad di Ruang 03 -> susulan Ruang 03).
// Siswa tercentang dikelompokkan per ruang otomatisnya, pengawas diset SEKALI per
// ruang. Bila ruang+jendela beririsan sudah punya pengawas susulan (mis. X AK sudah
// dibuat, XI TSM menyusul di ruang sama), pengawas terwarisi otomatis dari data
// susulan mendatang yang sudah termuat — tanpa query tambahan.
// Load ringan: membuka modal 0 request, memilih kelas tepat 1 RPC agregat per kelas
// (ruang tiap siswa ikut di barisnya; guru dari daftar yang sudah termuat), memilih
// mapel/centang siswa/pengawas 0 request, simpan tepat 1 RPC.
const susulanOpen = ref(false)
const susulanKelasId = ref('')
const susulanMapelId = ref('')
const susulanList = ref<BarisSusulanKelas[]>([])
const susulanLoading = ref(false)
const susulanSiswaSaving = ref(false)
const susulanTerpilih = ref<string[]>([])
const susulanSiswaMulai = ref('')
const susulanSiswaSampai = ref('')
// Pilihan guru pengawas per ruang otomatis (roomId -> teacherId), dari daftar guru
// yang sudah termuat di halaman — 0 request tambahan.
const susulanPengawasPerRuang = ref<Record<string, string>>({})
// Mode ubah dari entri time table: penugasan yang semula terjadwal pada jendela itu.
// Simpan hanya menyentuh jendela susulan penugasan (jadwal RPC + hapus RPC 0151);
// baris ujian asli, jawaban, dan nilai tidak pernah diubah dari sini.
const susulanEdit = ref<{ assignmentIds: string[], subject: string } | null>(null)
const kategoriBaris = (s: BarisSusulanKelas) => kategoriSusulan({
  status: s.status, progress: s.terjawab, total: s.totalSoal,
  pelanggaranTerbesar: s.pelanggaranTerbesar, terkunciKe: s.terkunciKe,
  nilai: s.nilai, kkm: s.kkm, menunggu: s.menunggu, dihentikanPaksa: s.dihentikanPaksa
})
const susulanOpsiMapel = computed(() => {
  const opsi = opsiMapelSusulan(susulanList.value)
  // Mode ubah: mapel entri tetap tampil sebagai opsi walau daftar kelas tidak memuatnya lagi.
  if (susulanEdit.value && susulanMapelId.value && !opsi.some(o => o.examId === susulanMapelId.value)) {
    opsi.unshift({ examId: susulanMapelId.value, mapel: susulanEdit.value.subject, namaUjian: '', mulaiUjian: '', jumlah: susulanEdit.value.assignmentIds.length })
  }
  return opsi
})
const susulanBarisTampil = computed(() => barisMapelSusulan(susulanList.value, susulanMapelId.value))
const susulanEligibleTampil = computed(() => susulanBarisTampil.value.filter(s => kategoriBaris(s).eligible))
const susulanSemuaTampilTerpilih = computed(() =>
  susulanEligibleTampil.value.length > 0
  && susulanEligibleTampil.value.every(s => susulanTerpilih.value.includes(s.assignmentId)))
const susulanTerpilihMapelLain = computed(() => {
  const tampil = new Set(susulanBarisTampil.value.map(s => s.assignmentId))
  return susulanTerpilih.value.filter(id => !tampil.has(id)).length
})
// Baris siswa tercentang (semua mapel) untuk grup ruang otomatis langkah 5. Mode
// Ubah: penugasan entri yang tidak ada lagi di daftar kelas memakai ruang entri itu
// (ruang susulan terjadwalnya), agar pengawas per ruang tetap terisi awal.
const susulanBarisTerpilih = computed(() => {
  const terpilih = new Set(susulanTerpilih.value)
  const baris = susulanList.value
    .filter(s => terpilih.has(s.assignmentId))
    .map(s => ({ assignmentId: s.assignmentId, nama: s.nama, roomId: s.roomId, roomName: s.roomName }))
  const ketemu = new Set(baris.map(s => s.assignmentId))
  const edit = susulanEdit.value
  if (edit) {
    const terjadwal = new Map(jadwalSusulanRows.value.map(r => [r.assignmentId, r]))
    for (const id of susulanTerpilih.value) {
      if (!ketemu.has(id)) {
        const r = terjadwal.get(id)
        baris.push({ assignmentId: id, nama: '', roomId: r?.susulanRoomId || null, roomName: r?.namaRuang || null })
      }
    }
  }
  return baris
})
// Grup ruang otomatis + pengawas warisan per ruang (entri sendiri dikecualikan saat
// mode Ubah). Murni dari data termuat: daftar kelas + susulan mendatang timetable.
const susulanRencanaRuang = computed(() => {
  const mulai = new Date(susulanSiswaMulai.value)
  const sampai = new Date(susulanSiswaSampai.value)
  const valid = Number.isFinite(mulai.getTime()) && Number.isFinite(sampai.getTime())
  return rencanaPengawasRuangSusulan(
    susulanBarisTerpilih.value, jadwalSusulanRows.value,
    valid ? mulai.toISOString() : '', valid ? sampai.toISOString() : '',
    susulanEdit.value?.assignmentIds ?? []
  )
})
const susulanTanpaRuang = computed(() => susulanRencanaRuang.value.find(g => !g.roomId) ?? null)
// Chip ringkasan mengikuti mapel terpilih saja, agar angka tidak tercampur total kelas.
const susulanChip = computed(() => {
  const n = { belumUjian: 0, belumLengkap: 0, remedial: 0, terkunci: 0, terkumpulPaksa: 0, perluKoreksi: 0 }
  for (const s of susulanBarisTampil.value) {
    const k = kategoriBaris(s).kategori
    if (k === 'belum-ujian') n.belumUjian++
    else if (k === 'belum-lengkap') n.belumLengkap++
    else if (k === 'remedial') n.remedial++
    else if (k === 'perlu-koreksi') n.perluKoreksi++
    else if (k === 'terkunci') n.terkunci++
    else if (k === 'terkumpul-paksa') n.terkumpulPaksa++
  }
  return n
})
const fmtJadwalSusulan = (iso?: string | null) => iso
  ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(':', '.')
  : ''
const bukaUjianSusulan = () => {
  susulanEdit.value = null
  susulanOpen.value = true
  susulanKelasId.value = ''
  susulanMapelId.value = ''
  susulanList.value = []
  susulanTerpilih.value = []
  susulanPengawasPerRuang.value = {}
  const mulai = new Date()
  mulai.setHours(20, 0, 0, 0)
  if (mulai.getTime() <= Date.now()) mulai.setTime(Date.now())
  susulanSiswaMulai.value = localDateTime(mulai)
  susulanSiswaSampai.value = localDateTime(new Date(mulai.getTime() + 75 * 60_000))
}
const pilihKelasSusulan = async () => {
  // Ganti kelas manual = keluar dari mode ubah entri (sasaran ubah tidak lagi jelas).
  susulanEdit.value = null
  susulanList.value = []
  susulanMapelId.value = ''
  susulanTerpilih.value = []
  susulanPengawasPerRuang.value = {}
  if (!susulanKelasId.value) return
  susulanLoading.value = true
  try {
    susulanList.value = await cbtData.daftarSusulanKelas(susulanKelasId.value)
  } catch (e: any) {
    emit('toast', e instanceof Error ? e.message : 'Daftar susulan kelas gagal dimuat.')
  } finally { susulanLoading.value = false }
}
// Pilih semua hanya untuk mapel yang sedang tampil; centang mapel lain tetap tersimpan.
const togglePilihSemuaSusulan = (el: HTMLInputElement) => {
  const tampil = susulanEligibleTampil.value.map(s => s.assignmentId)
  susulanTerpilih.value = el.checked
    ? [...new Set([...susulanTerpilih.value, ...tampil])]
    : susulanTerpilih.value.filter(id => !tampil.includes(id))
}
// Ubah entri susulan dari time table: modal yang sama, terisi awal jam/kelas/mapel/siswa
// entri itu. Load ringan sama seperti alur buat: tepat 1 RPC daftar kelas.
const bukaUbahSusulan = async (exam: ExamItem) => {
  if (!exam.susulan || susulanLoading.value) return
  susulanEdit.value = {
    assignmentIds: [...exam.susulan.assignmentIds], subject: exam.subject
  }
  susulanSiswaMulai.value = localDateTime(new Date(exam.susulan.mulai))
  susulanSiswaSampai.value = localDateTime(new Date(exam.susulan.selesai))
  susulanKelasId.value = exam.susulan.classId || exam.classId || ''
  susulanMapelId.value = exam.id
  susulanTerpilih.value = [...exam.susulan.assignmentIds]
  // Ruang otomatis dari siswa; pengawas per ruang terisi awal dari entri ini.
  susulanPengawasPerRuang.value = Object.fromEntries(
    exam.susulan.ruangan.filter(r => r.roomId && r.supervisorId).map(r => [r.roomId, r.supervisorId]))
  susulanList.value = []
  susulanOpen.value = true
  if (!susulanKelasId.value) return
  susulanLoading.value = true
  try {
    susulanList.value = await cbtData.daftarSusulanKelas(susulanKelasId.value)
    // Siswa terjadwal yang tidak lagi ada di daftar (mis. sudah tuntas) dilepas dari centang;
    // bila tidak ada satu pun yang ketemu, centang dipertahankan apa adanya.
    const adaDiDaftar = new Set(susulanList.value.map(s => s.assignmentId))
    const ketemu = susulanTerpilih.value.filter(id => adaDiDaftar.has(id))
    if (ketemu.length) susulanTerpilih.value = ketemu
  } catch (e: any) {
    susulanOpen.value = false
    susulanEdit.value = null
    emit('toast', e instanceof Error ? e.message : 'Daftar susulan kelas gagal dimuat.')
  } finally { susulanLoading.value = false }
}
// Hapus entri susulan: hanya membatalkan jendela susulan siswa entri itu (RPC 0151).
// Ujian asli, jawaban, nilai, dan status penugasan tidak berubah.
const hapusEntriSusulan = async (exam: ExamItem) => {
  if (!exam.susulan) return
  const jam = `${fmtJadwalSusulan(exam.susulan.mulai)}–${fmtJadwalSusulan(exam.susulan.selesai)}`
  if (!confirm(`Hapus Ujian Susulan ${exam.subject} kelas ${exam.classroom} (${jam}, ${exam.susulan.jumlah} siswa)?\n\nHanya jadwal susulan siswa tersebut yang dibatalkan. Ujian asli dan jawaban siswa tidak berubah.`)) return
  try {
    await cbtData.hapusSusulanSiswa(exam.susulan.assignmentIds)
    void muatJadwalSusulan() // entri hilang dari time table, tanpa load penuh
    emit('toast', `Ujian Susulan ${exam.subject} kelas ${exam.classroom} dihapus. Ujian asli dan jawaban siswa tidak berubah.`)
  } catch (e: any) {
    emit('toast', e instanceof Error ? e.message : 'Ujian susulan gagal dihapus.')
  }
}
const simpanSusulanSiswa = async () => {
  if (!susulanOpen.value || susulanSiswaSaving.value) return
  const mulai = new Date(susulanSiswaMulai.value)
  const sampai = new Date(susulanSiswaSampai.value)
  if (!susulanTerpilih.value.length && !susulanEdit.value) { emit('toast', 'Centang minimal satu siswa untuk dijadwalkan susulan.'); return }
  if (!susulanSiswaMulai.value || !susulanSiswaSampai.value || !Number.isFinite(mulai.getTime()) || !Number.isFinite(sampai.getTime()) || sampai.getTime() <= mulai.getTime()) {
    emit('toast', 'Isi jam mulai dan jam selesai susulan, jam selesai harus setelah jam mulai.')
    return
  }
  if (sampai.getTime() <= Date.now()) { emit('toast', 'Jam selesai susulan harus setelah jam sekarang.'); return }
  if (susulanTerpilih.value.length && susulanTanpaRuang.value) {
    const g = susulanTanpaRuang.value
    const nama = g.namaSiswa.slice(0, 5).join(', ')
    const sisa = g.jumlah - Math.min(g.namaSiswa.length, 5)
    emit('toast', `${g.jumlah} siswa tercentang belum ada ruang ujian${nama ? ` (${nama}${sisa > 0 ? `, dan ${sisa} lainnya` : ''})` : ''}. Masukkan siswa tersebut ke ruang ujian dulu, lalu jadwalkan susulan lagi — ruang susulan otomatis mengikuti ruang ujian siswa.`)
    return
  }
  const ruangBelumPengawas = susulanRencanaRuang.value.filter(g => g.roomId && !g.warisan && !susulanPengawasPerRuang.value[g.roomId])
  if (susulanTerpilih.value.length && ruangBelumPengawas.length) {
    emit('toast', `Pilih guru pengawas untuk ${ruangBelumPengawas.map(g => g.namaRuang).join(', ')} dulu (langkah 5 · Pengawas per ruang susulan), agar tidak ada susulan tanpa pengawas.`)
    return
  }
  susulanSiswaSaving.value = true
  try {
    const kelas = gradeClasses.value.find(c => c.id === susulanKelasId.value)?.name ?? ''
    // Mode ubah: siswa semula terjadwal yang centangnya dilepas dibatalkan jendelanya dulu
    // (RPC 0151; bila belum jalan, gagal di sini sebelum ada perubahan apa pun).
    const dilepas = susulanEdit.value
      ? susulanEdit.value.assignmentIds.filter(id => !susulanTerpilih.value.includes(id))
      : []
    if (dilepas.length) await cbtData.hapusSusulanSiswa(dilepas)
    // Pengawas per ruang otomatis; ruang ber-warisan dikirim supervisorId null,
    // server mewarisi pengawas ruang+jendela itu dan menurunkan ruang tiap siswa.
    const jumlah = susulanTerpilih.value.length
      ? await cbtData.jadwalSusulanSiswa(
          susulanTerpilih.value, mulai, sampai,
          payloadPengawasPerRuangSusulan(susulanRencanaRuang.value, susulanPengawasPerRuang.value)
        )
      : 0
    const modeUbah = !!susulanEdit.value
    const ringkasRuang = susulanRencanaRuang.value.filter(g => g.roomId).map(g => {
      const namaPengawas = g.warisan?.namaPengawas
        || pengawasOpsi.value.find(t => t.id === susulanPengawasPerRuang.value[g.roomId])?.name || ''
      return `${g.namaRuang} ${g.jumlah} siswa${namaPengawas ? `, pengawas ${namaPengawas}` : ''}`
    }).join('; ')
    const ruangPengawas = ringkasRuang ? ` · ${ringkasRuang}` : ''
    susulanOpen.value = false
    susulanEdit.value = null
    void muatJadwalSusulan() // entri susulan langsung ter-update di time table, tanpa load penuh
    emit('toast', modeUbah
      ? `Perubahan Ujian Susulan kelas ${kelas} tersimpan: ${jumlah} siswa terjadwal ${fmtJadwalSusulan(mulai.toISOString())}–${fmtJadwalSusulan(sampai.toISOString())}${ruangPengawas}${dilepas.length ? `, ${dilepas.length} siswa dibatalkan susulannya` : ''}. Ujian asli dan jawaban siswa tidak berubah.`
      : `${jumlah} siswa kelas ${kelas} terjadwal susulan ${fmtJadwalSusulan(mulai.toISOString())}–${fmtJadwalSusulan(sampai.toISOString())}${ruangPengawas}. Hanya siswa terpilih yang bisa masuk.`)
  } catch (e: any) {
    emit('toast', e instanceof Error ? e.message : 'Jadwal susulan gagal disimpan.')
  } finally { susulanSiswaSaving.value = false }
}

const removeSchedule = async (exam: ExamItem) => {
  if (!confirm(`Hapus ujian ${exam.name}?`)) return
  try {
    await cbtData.deleteExam(exam.id)
    emit('toast', 'Ujian berhasil dihapus.')
  } catch (deleteError) {
    emit('toast', deleteError instanceof Error ? deleteError.message : 'Ujian gagal dihapus.')
  }
}

</script>

<template>
  <div class="space-y-4">
    <!-- DETAIL SATU UJIAN: daftar siswa + pelanggaran -->
    <CbtV2ExamDetail v-if="ujianDetail" :key="ujianDetail.id" :exam="ujianDetail" :source="source ?? 'cbt'" @back="ubahKueri({ ujian: undefined })" @toast="emit('toast', $event)" />
    <p v-else-if="kueri('ujian')" class="rounded-2xl border border-[#E7EBF2] bg-white p-8 text-center text-xs text-[#667085]">Memuat ujian&hellip; <button type="button" class="font-bold text-[#1B5FD9] underline" @click="ubahKueri({ ujian: undefined })">Kembali ke Daftar Ujian</button></p>

    <!-- DAFTAR UJIAN: RINGKASAN ROMBEL -> JADWAL PER ROMBEL -->
    <div v-else class="space-y-5">
      <!-- Tombol Kembali jika sedang membuka rombel tertentu -->
      <button v-if="rombelAktif" type="button" class="inline-flex min-h-11 items-center gap-2 text-xs font-black text-slate-600 hover:text-blue-600 transition-colors cursor-pointer" @click="ubahKueri({ rombel: undefined, token: undefined })">
        <AdminV2Icon name="back" :size="14" />
        <span>Kembali ke Seluruh Rombel</span>
      </button>

      <!-- Header Halaman: Judul, Deskripsi & Tombol Aksi -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 class="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span>Daftar Ujian</span>
            <span v-if="rombelDetail" class="text-[#1B5FD9]">&middot; {{ rombelDetail.classroom }}</span>
          </h2>
          <p class="text-xs text-slate-500 font-medium mt-0.5">
            {{ rombelDetail ? `Kelola jadwal sesi ujian, token peserta, dan monitoring pelanggaran untuk ${rombelDetail.classroom}.` : 'Manajemen jadwal sesi ujian per rombel belajar dan time table terstruktur.' }}
          </p>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <button
            v-if="rombelDetail && bolehKelola"
            type="button"
            class="px-4 py-2.5 rounded-xl bg-white border border-[#E7EBF2] hover:border-blue-400 hover:bg-blue-50/50 text-[#1B5FD9] text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer active:scale-95"
            @click="bukaTokenPeserta"
          >
            <AdminV2Icon name="key" :size="13" />
            <span>Token Peserta</span>
          </button>

          <button
            v-if="rombelDetail"
            type="button"
            class="relative px-4 py-2.5 rounded-xl bg-white border text-xs font-bold inline-flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer active:scale-95"
            :class="jumlahPelanggaranRombel ? 'border-rose-200 text-rose-700 bg-rose-50/60 hover:bg-rose-100' : 'border-[#E7EBF2] text-slate-700 hover:border-blue-500'"
            @click="ubahKueri({ pelanggaran: '1' })"
          >
            <AdminV2Icon name="alert" :size="13" />
            <span>Pelanggaran Siswa</span>
            <span
              v-if="jumlahPelanggaranRombel"
              class="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1.5 rounded-full bg-rose-600 text-white text-[10px] font-black leading-5 text-center tabular-nums shadow-xs"
            >
              {{ jumlahPelanggaranRombel > 99 ? '99+' : jumlahPelanggaranRombel }}
            </span>
          </button>

          <button
            v-if="lms && bolehBuat && cbtData.adalahSuperadmin.value"
            type="button"
            class="px-4 py-2.5 rounded-xl bg-white border border-[#E7EBF2] hover:border-blue-400 text-[#1B5FD9] text-xs font-bold transition-all shadow-2xs inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
            @click="bulkKelas = ''; bulkOpen = true"
          >
            <AdminV2Icon name="grid" :size="13" />
            <span>Buat Ujian Banyak Kelas</span>
          </button>

          <!-- CBT: Buat Ujian membuka 3 pilihan (baru / susulan / susulan tambahan). -->
          <div v-if="!lms && (bolehBuat || bolehKelola)" class="relative">
            <button
              type="button"
              class="px-5 py-2.5 rounded-xl bg-[#101828] hover:bg-black text-white text-xs font-bold transition-all shadow-sm inline-flex items-center gap-2 cursor-pointer active:scale-95"
              aria-haspopup="menu" :aria-expanded="menuBuatOpen"
              @click="menuBuatOpen = !menuBuatOpen" @keydown.esc="menuBuatOpen = false"
            >
              <AdminV2Icon name="plus" :size="14" />
              <span>{{ rombelDetail ? 'Tambah Ujian' : 'Buat Ujian' }}</span>
              <AdminV2Icon name="chev" :size="13" />
            </button>
            <template v-if="menuBuatOpen">
              <button type="button" class="fixed inset-0 z-30 cursor-default" aria-label="Tutup menu Buat Ujian" @click="menuBuatOpen = false" />
              <div class="absolute right-0 z-40 mt-2 w-[min(320px,86vw)] rounded-2xl border border-[#E7EBF2] bg-white p-1.5 shadow-xl" role="menu">
                <button v-if="bolehBuat" type="button" role="menuitem" class="block w-full rounded-xl px-3 py-2.5 text-left hover:bg-[#F3F5F9] cursor-pointer" @click="menuBuatOpen = false; bukaBuat(rombelDetail)">
                  <b class="block text-[13px] font-bold text-slate-900">Buat Ujian Baru</b>
                  <span class="block text-[11px] font-medium text-slate-500">Seperti sekarang — ujian reguler per kelas + mapel</span>
                </button>
                <button v-if="bolehKelola" type="button" role="menuitem" class="block w-full rounded-xl px-3 py-2.5 text-left hover:bg-[#FFFBF2] cursor-pointer" @click="menuBuatOpen = false; bukaUjianSusulan()">
                  <b class="block text-[13px] font-bold text-slate-900">Buat Ujian Susulan</b>
                  <span class="block text-[11px] font-medium text-slate-500">Seperti sekarang — per kelas, ruang mengikuti ruang siswa</span>
                </button>
                <button v-if="bolehKelola" type="button" role="menuitem" class="block w-full rounded-xl px-3 py-2.5 text-left hover:bg-[#EFF6FF] cursor-pointer" @click="bukaTambahan()">
                  <b class="block text-[13px] font-bold text-[#1B5FD9]">Buat Ujian Susulan Tambahan</b>
                  <span class="block text-[11px] font-medium text-slate-500">Senin &amp; Selasa Jam 1/2/3 — mapel tiap jam ditentukan panitia, tanpa ruang</span>
                </button>
              </div>
            </template>
          </div>

          <button
            v-if="lms && bolehBuat"
            type="button"
            class="px-5 py-2.5 rounded-xl bg-[#101828] hover:bg-black text-white text-xs font-bold transition-all shadow-sm inline-flex items-center gap-2 cursor-pointer active:scale-95"
            @click="bukaBuat(rombelDetail)"
          >
            <AdminV2Icon name="plus" :size="14" />
            <span>{{ rombelDetail ? 'Tambah Ujian' : 'Buat Ujian' }}</span>
          </button>
        </div>
      </div>

      <!-- Strip Identitas & Status Operasional Terpadu (Sleek & Konsisten dengan Portal Admin) -->
      <div v-if="!rombelDetail" class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E7EBF2] bg-white px-4 py-2.5 text-xs text-slate-600 shadow-[0_1px_2px_rgba(16,24,40,0.03)]">
        <div class="flex items-center gap-2 min-w-0">
          <span class="flex h-2 w-2 rounded-full shrink-0" :class="props.grade === 'SMP' ? 'bg-[#16A34A]' : 'bg-[#1B5FD9]'" />
          <span class="font-bold text-slate-800 shrink-0">{{ props.grade === 'SMK' ? 'SMK IT Attaqwa 9' : 'SMP IT BCA' }}</span>
          <span class="text-slate-300">&middot;</span>
          <span class="text-slate-500 truncate">Tahun Ajaran 2026/2027</span>
        </div>
        <div class="flex items-center gap-3 text-[11.5px] font-semibold text-slate-500">
          <span><b class="text-slate-900 font-bold">{{ totalRombel }}</b> Rombel Ujian</span>
          <span class="text-slate-300">&middot;</span>
          <span><b class="text-slate-900 font-bold">{{ totalSesi }}</b> Sesi Terjadwal</span>
          <template v-if="sesiBerlangsung > 0">
            <span class="text-slate-300">&middot;</span>
            <span class="text-emerald-700 font-bold flex items-center gap-1.5 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>{{ sesiBerlangsung }} Sesi Sedang Ujian</span>
            </span>
          </template>
        </div>
      </div>

      <!-- Segmented Control Switcher & Filters Toolbar -->
      <div v-if="!rombelDetail" class="space-y-3 pt-1">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <!-- Switcher Mode View -->
          <div class="grid w-full rounded-xl bg-[#EFF2F7] p-1 gap-1 border border-[#E7EBF2] sm:inline-flex sm:w-auto" :class="lms ? 'grid-cols-2' : 'grid-cols-3'" role="tablist" aria-label="Tampilan daftar ujian">
            <button
              type="button"
              role="tab"
              :aria-selected="tampilan === 'rombel'"
              class="px-3 sm:px-4 py-2 rounded-lg text-[11.5px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer"
              :class="tampilan === 'rombel' ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80' : 'text-slate-500 hover:text-slate-800'"
              @click="tampilan = 'rombel'"
            >
              <AdminV2Icon name="grid" :size="13" class="shrink-0" />
              <span>Daftar Ujian Rombel</span>
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="tampilan === 'jadwal'"
              class="px-3 sm:px-4 py-2 rounded-lg text-[11.5px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer"
              :class="tampilan === 'jadwal' ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80' : 'text-slate-500 hover:text-slate-800'"
              @click="tampilan = 'jadwal'"
            >
              <AdminV2Icon name="calendar" :size="13" class="shrink-0" />
              <span>Jadwal Ujian (Time Table)</span>
            </button>
            <button
              v-if="!lms"
              type="button"
              role="tab"
              :aria-selected="tampilan === 'arsip'"
              class="px-3 sm:px-4 py-2 rounded-lg text-[11.5px] sm:text-xs font-bold transition-all flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer"
              :class="tampilan === 'arsip' ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80' : 'text-slate-500 hover:text-slate-800'"
              @click="tampilan = 'arsip'"
            >
              <AdminV2Icon name="cal" :size="13" class="shrink-0" />
              <span>Arsip Ujian</span>
            </button>
          </div>

          <!-- Filter Status & Search Input (arsip punya filter sendiri) -->
          <div v-if="tampilan !== 'arsip'" class="flex flex-wrap items-center gap-2 flex-1 sm:flex-nowrap sm:max-w-md sm:ml-auto">
            <div class="relative w-full sm:w-44 shrink-0">
              <select
                v-model="statusFilter"
                aria-label="Filter status ujian"
                class="w-full border border-[#E7EBF2] rounded-xl px-3.5 py-2 text-xs font-bold text-slate-700 bg-white outline-none focus:border-[#1B5FD9] shadow-2xs cursor-pointer"
              >
                <option value="semua">Semua status</option>
                <option value="siap">Siap Tayang</option>
                <option value="berlangsung">Sedang Berlangsung</option>
                <option value="selesai">Sudah Selesai</option>
              </select>
            </div>
            <div class="relative min-w-[180px] flex-1">
              <input
                v-model="searchQuery"
                type="text"
                placeholder="Cari rombel atau mapel..."
                class="w-full border border-[#E7EBF2] rounded-xl pl-9 pr-4 py-2 text-xs font-medium text-slate-900 bg-white outline-none focus:border-[#1B5FD9] shadow-2xs"
              >
              <svg class="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            </div>
          </div>
        </div>

        <!-- Filter Chips (Kategori Jurusan) -->
        <div v-if="tampilan !== 'arsip' && majorChips.length > 2" class="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          <span class="text-[11px] font-extrabold text-[#98A2B3] shrink-0 mr-1 uppercase tracking-wider">Kategori:</span>
          <button
            v-for="chip in majorChips"
            :key="chip.value"
            type="button"
            class="px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-2 cursor-pointer"
            :class="selectedMajor === chip.value
              ? 'bg-[#101828] text-white shadow-xs'
              : 'bg-[#EFF2F7] text-[#475467] hover:bg-[#E2E8F0]'"
            @click="selectedMajor = chip.value"
          >
            <span>{{ chip.label }}</span>
            <span
              class="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold"
              :class="selectedMajor === chip.value ? 'bg-white/20 text-white' : 'bg-[#E2E8F0] text-[#344054]'"
            >
              {{ chip.count }}
            </span>
          </button>
        </div>
      </div>

      <!-- VIEW 1: KARTU ROMBEL (HIGH CRAFT, INFORMATIF, BEBAS AI SLOP) -->
      <div v-if="!rombelDetail && (tampilan === 'rombel' || (lms && tampilan === 'arsip'))">
        <div v-if="filteredRombelGroups.length" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          <article
            v-for="g in filteredRombelGroups"
            :key="g.id"
            class="bg-white border border-[#E7EBF2] hover:border-[#1B5FD9] rounded-2xl p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04),0_6px_16px_-6px_rgba(16,24,40,0.06)] hover:shadow-[0_8px_24px_-4px_rgba(27,95,217,0.12)] -translate-y-0 hover:-translate-y-0.5 transition-all duration-200 group flex flex-col justify-between cursor-pointer"
            @click="ubahKueri({ rombel: g.id })"
          >
            <!-- 1. Nama Kelas & 2. Status -->
            <div class="flex items-center justify-between gap-3 mb-4">
              <h3 class="text-xl font-black text-slate-900 group-hover:text-[#1B5FD9] transition-colors tracking-tight">
                {{ g.classroom }}
              </h3>

              <!-- 2. Status -->
              <span
                class="text-[11px] font-black px-2.5 py-1 rounded-full border shadow-2xs shrink-0 flex items-center gap-1.5"
                :class="statusKey(g.status) === 'berlangsung'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : statusKey(g.status) === 'siap'
                    ? 'bg-blue-50 border-blue-200 text-blue-700'
                    : 'bg-slate-100 border-slate-200 text-slate-600'"
              >
                <span
                  class="w-1.5 h-1.5 rounded-full"
                  :class="statusKey(g.status) === 'berlangsung'
                    ? 'bg-emerald-500 animate-pulse'
                    : statusKey(g.status) === 'siap'
                      ? 'bg-blue-600'
                      : 'bg-slate-400'"
                />
                <span>{{ statusLabel(g.status) }}</span>
              </span>
            </div>

            <!-- 3, 4, 5: Informasi Utama Sesuai Kebutuhan -->
            <div class="border-t border-slate-100 pt-3.5 space-y-2.5">
              <!-- 3. Jadwal Ujian Hari Ini -->
              <div class="flex items-center justify-between text-xs">
                <span class="text-slate-500 font-medium flex items-center gap-2">
                  <AdminV2Icon name="cal" :size="14" class="text-blue-600 shrink-0" />
                  <span>Ujian Hari Ini</span>
                </span>
                <b
                  class="tabular-nums"
                  :class="mapelHariIni(g.exams) > 0 ? 'text-blue-700 font-black' : 'text-slate-400 font-bold'"
                >
                  {{ mapelHariIni(g.exams) > 0 ? `${mapelHariIni(g.exams)} Pelajaran` : '0 Pelajaran' }}
                </b>
              </div>

              <!-- 4. Berapa Sesi Ujian -->
              <div class="flex items-center justify-between text-xs">
                <span class="text-slate-500 font-medium flex items-center gap-2">
                  <AdminV2Icon name="clock" :size="14" class="text-indigo-600 shrink-0" />
                  <span>Sesi Ujian</span>
                </span>
                <b class="text-slate-900 font-black tabular-nums">
                  {{ g.exams.length }} Sesi
                </b>
              </div>

              <!-- 5. Berapa Jumlah Siswa -->
              <div class="flex items-center justify-between text-xs">
                <span class="text-slate-500 font-medium flex items-center gap-2">
                  <AdminV2Icon name="user" :size="14" class="text-slate-500 shrink-0" />
                  <span>Jumlah Siswa</span>
                </span>
                <b class="text-slate-900 font-black tabular-nums">
                  {{ g.students }} Siswa
                </b>
              </div>
            </div>
          </article>
        </div>

        <div v-else class="rounded-2xl border border-[#E7EBF2] bg-white p-10 text-center shadow-xs">
          <div class="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center mb-3">
            <AdminV2Icon name="grid" :size="20" />
          </div>
          <h3 class="text-base font-bold text-slate-800">Belum Ada Ujian yang Cocok</h3>
          <p class="text-xs text-slate-500 mt-1 max-w-sm mx-auto mb-4">
            Tidak ada rombel ujian yang sesuai dengan filter atau kata kunci pencarian.
          </p>
          <button
            v-if="bolehBuat"
            type="button"
            class="px-5 py-2.5 rounded-xl bg-[#101828] hover:bg-black text-white text-xs font-bold transition-all cursor-pointer"
            @click="bukaBuat()"
          >
            + Buat Ujian Baru
          </button>
        </div>
      </div>

      <!-- VIEW 2: TIME TABLE PER HARI TERPILIH (JAM -> MAPEL -> ROMBEL) -->
      <CbtV2ExamTimetable
        v-if="rombelDetail || tampilan === 'jadwal'"
        :exams="timetableExams"
        :lms="lms"
        :rombel-mode="!!rombelDetail"
        :boleh-kelola="bolehKelola"
        :boleh-hapus="bolehHapus"
        :boleh-ujian-ini="bolehUjianIni"
        @detail="ubahKueri({ ujian: $event })"
        @edit="openEditSchedule($event)"
        @susulan="bukaSusulan($event)"
        @edit-susulan="bukaUbahSusulan($event)"
        @remove-susulan="hapusEntriSusulan($event)"
        @edit-tambahan="ubahSesiTambahan($event)"
        @remove-tambahan="hapusSesiTambahan($event)"
        @remove="removeSchedule($event)"
        @open-rooms="ruangPengawasExam = $event"
      />

      <!-- VIEW 3: ARSIP UJIAN & RIWAYAT SUSULAN (khusus CBT) -->
      <CbtV2ExamArchive
        v-if="!rombelDetail && !lms && tampilan === 'arsip'"
        :grade="props.grade"
        :exams="currentExams"
        :muat-susulan-arsip="cbtData.jadwalSusulanArsip"
        :muat-tambahan-arsip="cbtData.daftarArsipSusulanTambahan"
        @detail="ubahKueri({ ujian: $event })"
        @lihat-nilai="emit('switch-tab', 'results')"
        @toast="emit('toast', $event)"
      />
    </div>

    <!-- POPUP JAM TAMBAHAN SUSULAN -->
    <Teleport to="body">
      <div
        v-if="susulanExam"
        class="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-label="Jam tambahan ujian susulan"
        @click.self="susulanExam = null"
        @keydown.esc="susulanExam = null"
      >
        <div class="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl space-y-4">
          <div>
            <h3 class="text-base font-extrabold text-[#101828]">Jam Tambahan Susulan</h3>
            <p class="text-xs text-[#667085] mt-1">Kelas <b>{{ susulanExam.classroom }}</b> &middot; Mapel <b>{{ susulanExam.subject }}</b> &middot; hanya ujian ini yang diperpanjang</p>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <label class="block space-y-1.5">
              <span class="text-xs font-bold text-[#344054]">Susulan mulai</span>
              <input v-model="susulanMulai" type="datetime-local" class="w-full min-h-11 border border-[#E7EBF2] rounded-xl p-2.5 text-xs text-[#101828] outline-none focus:border-[#1B5FD9]">
            </label>
            <label class="block space-y-1.5">
              <span class="text-xs font-bold text-[#344054]">Susulan selesai</span>
              <input v-model="susulanSampai" type="datetime-local" class="w-full min-h-11 border border-[#E7EBF2] rounded-xl p-2.5 text-xs text-[#101828] outline-none focus:border-[#1B5FD9]">
            </label>
          </div>
          <p class="text-[11px] leading-relaxed text-[#667085]">
            Ujian hanya aktif dari jam mulai sampai jam selesai di atas; sebelum jam mulai siswa belum bisa masuk. Soal dan jawaban tidak berubah. Siswa yang sudah mengumpulkan tidak bisa ikut lagi; yang belum mulai bisa mulai pada rentang tersebut.
          </p>
          <div class="flex items-center justify-end gap-2">
            <button type="button" class="px-4 py-2 rounded-xl border border-[#E7EBF2] text-xs font-bold text-[#344054] hover:bg-[#F3F5F9]" @click="susulanExam = null">Batal</button>
            <button type="button" :disabled="susulanSaving" class="px-5 py-2 rounded-xl bg-[#101828] hover:bg-[#1E293B] text-white text-xs font-bold shadow-sm disabled:opacity-60" @click="simpanSusulan">
              {{ susulanSaving ? 'Menyimpan...' : 'Aktifkan Jam Tambahan' }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- POPUP UJIAN SUSULAN: 1 set waktu -> 2 pilih kelas -> 3 pilih mapel -> 4 pilih list siswa -> 5 pengawas per ruang otomatis -->
    <Teleport to="body">
      <div
        v-if="susulanOpen"
        class="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-3 sm:p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-label="Ujian susulan per siswa"
        @click.self="susulanOpen = false"
        @keydown.esc="susulanOpen = false"
      >
        <div class="w-full max-w-2xl min-w-0 rounded-3xl bg-white p-4 sm:p-5 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto">
          <div>
            <h3 class="text-base font-semibold text-[#101828]">{{ susulanEdit ? 'Ubah Ujian Susulan' : 'Ujian Susulan' }}</h3>
            <p class="text-xs text-[#667085] mt-1">{{ susulanEdit ? 'Ubah jam atau centang siswa susulan ini. Siswa yang centangnya dilepas dibatalkan susulannya; ujian asli dan jawaban siswa tidak berubah.' : 'Set waktu, pilih kelas dan mapel, lalu centang siswa yang perlu susulan/remedial. Hanya siswa yang dicentang bisa masuk jendela susulan.' }}</p>
          </div>
          <div class="space-y-1.5">
            <span class="block text-xs font-semibold text-[#344054]">1 · Set waktu ujian susulan</span>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label class="block space-y-1.5 min-w-0">
                <span class="text-xs font-medium text-[#667085]">Susulan mulai</span>
                <input v-model="susulanSiswaMulai" type="datetime-local" class="w-full min-w-0 min-h-11 border border-[#E7EBF2] rounded-xl p-2.5 text-xs text-[#101828] outline-none focus:border-[#1B5FD9]">
              </label>
              <label class="block space-y-1.5 min-w-0">
                <span class="text-xs font-medium text-[#667085]">Susulan selesai</span>
                <input v-model="susulanSiswaSampai" type="datetime-local" class="w-full min-w-0 min-h-11 border border-[#E7EBF2] rounded-xl p-2.5 text-xs text-[#101828] outline-none focus:border-[#1B5FD9]">
              </label>
            </div>
          </div>
          <label class="block space-y-1.5">
            <span class="text-xs font-semibold text-[#344054]">2 · Pilih kelas</span>
            <select
              v-model="susulanKelasId"
              class="w-full min-w-0 min-h-11 border border-[#E7EBF2] rounded-xl px-3 text-sm font-medium text-[#101828] bg-white outline-none focus:border-[#1B5FD9]"
              @change="pilihKelasSusulan"
            >
              <option value="">— Pilih kelas —</option>
              <option v-for="c in gradeClasses" :key="c.id" :value="c.id">{{ c.name }}</option>
            </select>
          </label>
          <label class="block space-y-1.5">
            <span class="text-xs font-semibold text-[#344054]">3 · Pilih mapel</span>
            <select
              v-model="susulanMapelId"
              class="w-full min-w-0 min-h-11 border border-[#E7EBF2] rounded-xl px-3 text-sm font-medium text-[#101828] bg-white outline-none focus:border-[#1B5FD9] disabled:opacity-60"
              :disabled="!susulanKelasId || susulanLoading || !susulanOpsiMapel.length"
            >
              <option value="">— Pilih mapel —</option>
              <option v-for="o in susulanOpsiMapel" :key="o.examId" :value="o.examId">{{ o.mapel }} · {{ fmtJadwalSusulan(o.mulaiUjian) }} ({{ o.jumlah }} siswa)</option>
            </select>
          </label>
          <div class="space-y-2.5">
            <span class="block text-xs font-semibold text-[#344054]">4 · Pilih list siswa</span>
            <div v-if="susulanLoading" class="py-8 text-center text-xs font-medium text-[#667085]">Memuat daftar susulan kelas…</div>
            <p v-else-if="!susulanKelasId" class="py-6 text-center text-xs font-medium text-[#667085]">Pilih kelas dulu, lalu pilih mapelnya.</p>
            <p v-else-if="!susulanList.length" class="py-6 text-center text-xs font-medium text-[#667085]">Tidak ada siswa kelas ini yang perlu susulan/remedial. Semua sudah selesai tuntas.</p>
            <p v-else-if="!susulanMapelId" class="py-6 text-center text-xs font-medium text-[#667085]">Pilih mapel dulu untuk melihat list siswanya.</p>
            <template v-else>
              <div class="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                <span v-if="susulanChip.belumUjian" class="rounded-full bg-[#EEF3FB] px-2.5 py-1 text-[#12459B]">Belum ujian {{ susulanChip.belumUjian }}</span>
                <span v-if="susulanChip.belumLengkap" class="rounded-full bg-[#FFF4E0] px-2.5 py-1 text-[#9A5B00]">Belum lengkap {{ susulanChip.belumLengkap }}</span>
                <span v-if="susulanChip.remedial" class="rounded-full bg-[#FDECEC] px-2.5 py-1 text-[#B42318]">Remedial {{ susulanChip.remedial }}</span>
                <span v-if="susulanChip.terkunci" class="rounded-full bg-[#F1F3F7] px-2.5 py-1 text-[#475467]">Terkunci {{ susulanChip.terkunci }}</span>
                <span v-if="susulanChip.terkumpulPaksa" class="rounded-full bg-[#FDECEC] px-2.5 py-1 text-[#B42318]">Terkumpul paksa {{ susulanChip.terkumpulPaksa }}</span>
                <span v-if="susulanChip.perluKoreksi" class="rounded-full bg-[#F3EFFF] px-2.5 py-1 text-[#5B3FA8]">Perlu koreksi {{ susulanChip.perluKoreksi }}</span>
              </div>
              <label class="flex items-center gap-2.5 text-xs font-semibold text-[#344054] cursor-pointer">
                <input
                  type="checkbox"
                  class="h-4 w-4 accent-[#1B5FD9]"
                  :checked="susulanSemuaTampilTerpilih"
                  :disabled="!susulanEligibleTampil.length"
                  @change="togglePilihSemuaSusulan($event.target as HTMLInputElement)"
                >
                Pilih semua yang boleh susulan ({{ susulanEligibleTampil.length }} dari {{ susulanBarisTampil.length }})
              </label>
              <p v-if="susulanTerpilihMapelLain" class="text-[11px] font-medium text-[#1B5FD9]">+ {{ susulanTerpilihMapelLain }} siswa terpilih dari mapel lain.</p>
              <div class="max-h-[42dvh] overflow-y-auto rounded-2xl border border-[#E7EBF2]">
                <ul class="divide-y divide-[#EEF2F7] px-3">
                  <li v-for="s in susulanBarisTampil" :key="s.assignmentId">
                    <label class="flex items-start gap-3 py-2.5" :class="kategoriBaris(s).eligible || susulanTerpilih.includes(s.assignmentId) ? 'cursor-pointer' : 'opacity-70'">
                      <input
                        v-model="susulanTerpilih"
                        type="checkbox"
                        class="mt-0.5 h-4 w-4 shrink-0 accent-[#1B5FD9]"
                        :value="s.assignmentId"
                        :disabled="!kategoriBaris(s).eligible && !susulanTerpilih.includes(s.assignmentId)"
                      >
                      <span class="min-w-0 flex-1">
                        <span class="block truncate text-sm font-medium text-[#101828]">{{ s.nama }} <span class="text-xs font-normal text-[#98A2B3]">{{ s.nis }}</span></span>
                        <span
                          class="block text-xs font-medium"
                          :class="kategoriBaris(s).kategori === 'terkumpul-paksa' || kategoriBaris(s).kategori === 'remedial' ? 'text-[#B42318]' : kategoriBaris(s).kategori === 'terkunci' || kategoriBaris(s).kategori === 'belum-lengkap' ? 'text-[#9A5B00]' : 'text-[#667085]'"
                        >{{ kategoriBaris(s).label }}</span>
                        <span class="block text-xs font-medium" :class="s.roomId ? 'text-[#667085]' : 'text-[#B42318]'">{{ s.roomName || (s.roomId ? 'Ruang ujian' : 'Belum ada ruang') }}</span>
                        <span v-if="s.susulanMulai && s.susulanSelesai" class="block text-xs font-medium text-[#1B5FD9]">
                          Sudah terjadwal susulan: {{ fmtJadwalSusulan(s.susulanMulai) }}–{{ fmtJadwalSusulan(s.susulanSelesai) }}
                        </span>
                      </span>
                    </label>
                  </li>
                </ul>
              </div>
            </template>
          </div>
          <div class="space-y-2.5">
            <span class="block text-xs font-semibold text-[#344054]">5 · Pengawas per ruang susulan</span>
            <p v-if="!susulanTerpilih.length" class="text-xs font-medium text-[#667085]">Centang siswa dulu — ruang susulan otomatis mengikuti ruang ujian tiap siswa, lalu pengawas diset sekali per ruang.</p>
            <div v-else class="space-y-2">
              <div
                v-for="g in susulanRencanaRuang"
                :key="g.roomId || 'tanpa-ruang'"
                class="rounded-2xl border p-3 space-y-2"
                :class="g.roomId ? 'border-[#E7EBF2]' : 'border-[#F5C6C0] bg-[#FEF3F2]'"
              >
                <p class="text-sm font-medium text-[#101828]">{{ g.namaRuang }} <span class="text-xs font-normal text-[#667085]">· {{ g.jumlah }} siswa</span></p>
                <p v-if="!g.roomId" class="text-xs font-medium text-[#B42318]">
                  {{ g.namaSiswa.join(', ') }} belum dimasukkan ke ruang ujian. Masukkan siswa tersebut ke ruang ujian dulu — susulan tidak bisa disimpan sebelum ada ruangnya.
                </p>
                <p v-else-if="g.warisan" class="flex min-h-11 items-center rounded-xl border border-[#B9D1F9] bg-[#F5F9FF] px-3 text-sm font-medium text-[#101828]">
                  Pengawas: {{ g.warisan.namaPengawas || 'sudah terjadwal' }} · sudah terjadwal di ruang ini
                </p>
                <select
                  v-else
                  :value="susulanPengawasPerRuang[g.roomId] ?? ''"
                  @change="susulanPengawasPerRuang[g.roomId] = ($event.target as HTMLSelectElement).value"
                  class="w-full min-w-0 min-h-11 border border-[#E7EBF2] rounded-xl px-3 text-sm font-medium text-[#101828] bg-white outline-none focus:border-[#1B5FD9]"
                  :aria-label="`Guru pengawas ${g.namaRuang}`"
                >
                  <option value="">— Pilih pengawas {{ g.namaRuang }} —</option>
                  <option v-for="t in pengawasOpsi" :key="t.id" :value="t.id">{{ t.name }}</option>
                </select>
              </div>
            </div>
            <p class="text-[11px] font-medium text-[#667085]">Ruang otomatis dari ruang ujian tiap siswa, tidak dipilih manual. Pengawas diset sekali untuk semua siswa di ruang itu; bila ruang pada jam beririsan sudah ada pengawas susulan, pengawasnya terisi otomatis.</p>
          </div>
          <p class="text-[11px] leading-relaxed text-[#667085]">
            Jawaban tersimpan dilanjutkan, jadwal asli ujian tidak diubah. Siswa yang sudah terkumpul dibuka lagi dan nilai barunya menimpa saat mengumpulkan ulang, termasuk yang terkumpul paksa pelanggaran ke-3.
          </p>
          <div class="flex items-center justify-end gap-2">
            <button type="button" class="px-4 py-2 rounded-xl border border-[#E7EBF2] text-xs font-semibold text-[#344054] hover:bg-[#F3F5F9]" @click="susulanOpen = false">Batal</button>
            <button type="button" :disabled="susulanSiswaSaving || susulanLoading || (!susulanTerpilih.length && !susulanEdit)" class="px-5 py-2 rounded-xl bg-[#101828] hover:bg-[#1E293B] text-white text-xs font-semibold shadow-sm disabled:opacity-60" @click="simpanSusulanSiswa">
              {{ susulanSiswaSaving ? 'Menyimpan...' : susulanEdit ? `Simpan Perubahan (${susulanTerpilih.length})` : `Jadwalkan Susulan (${susulanTerpilih.length})` }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- POPUP RINCIAN RUANG & PENGAWAS -->
    <Teleport to="body">
      <div
        v-if="ruangPengawasExam"
        ref="ruangPengawasDialog"
        tabindex="-1"
        class="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-label="Rincian ruang dan pengawas ujian"
        @click.self="ruangPengawasExam = null"
        @keydown.esc="ruangPengawasExam = null"
      >
        <div class="max-h-[90dvh] w-full max-w-md overflow-hidden rounded-2xl border border-[#E7EBF2] bg-white shadow-2xl">
          <div class="flex items-start justify-between gap-3 border-b border-[#E7EBF2] px-5 py-4">
            <div class="min-w-0">
              <h3 class="truncate text-sm font-extrabold text-[#101828]">{{ ruangPengawasExam.subject }} · {{ ruangPengawasExam.classroom }}</h3>
              <p class="mt-0.5 text-xs text-[#98A2B3]">{{ ruangPengawasExam.date }}, {{ ruangPengawasExam.time }} · {{ ringkasRuang(ruangPengawasExam) }}</p>
            </div>
            <button
              type="button"
              class="flex h-8 w-8 flex-none items-center justify-center rounded-lg text-[#667085] hover:bg-[#EFF2F7]"
              aria-label="Tutup rincian ruang"
              @click="ruangPengawasExam = null"
            >
              <AdminV2Icon name="x" :size="16" />
            </button>
          </div>
          <div class="max-h-[65dvh] overflow-y-auto px-5 py-2">
            <div v-if="ruangPengawasExam.roomSupervisors?.length" class="divide-y divide-[#EFF2F7]">
              <div v-for="(item, idx) in ruangPengawasExam.roomSupervisors" :key="`${item.room}-${idx}`" class="flex items-center justify-between gap-4 py-2.5">
                <span class="text-[13px] font-semibold text-slate-800">{{ item.room }}</span>
                <span class="text-right text-[13px]" :class="item.supervisor ? 'text-slate-600' : 'text-[#98A2B3]'">{{ item.supervisor || 'Belum ditentukan' }}</span>
              </div>
            </div>
            <p v-else class="py-6 text-center text-xs text-[#98A2B3]">Ujian ini belum terhubung ke ruang ujian.</p>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- CREATE SCHEDULE MODAL -->
    <Teleport to="body">
      <div
        v-if="isCreateModalOpen"
        ref="scheduleDialog"
        tabindex="-1"
        class="fixed inset-0 z-[100] overflow-y-auto flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-label="Penjadwalan ujian"
        @keydown.esc="!isSaving && (isCreateModalOpen = false)"
      >
        <div class="bg-white rounded-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto shadow-2xl border border-[#E7EBF2]">
          <div class="p-5 border-b border-[#E7EBF2] flex items-center justify-between">
            <div>
              <span class="text-[10px] font-extrabold uppercase text-[#1B5FD9] tracking-wider">{{ wizardStep === 1 ? 'Langkah 1 dari 2 · Buat Ujian' : 'Langkah 2 dari 2 · Jadwal & Soal' }}</span>
              <h3 class="text-base font-extrabold text-[#101828] mt-0.5">{{ newExam.id ? 'Ubah Ujian' : 'Buat Ujian' }}</h3>
            </div>
            <button
              type="button"
              class="w-8 h-8 rounded-lg hover:bg-[#EFF2F7] flex items-center justify-center text-[#667085]"
              @click="isCreateModalOpen = false"
            >
              <AdminV2Icon name="x" :size="16" />
            </button>
          </div>

          <div class="p-5 space-y-3.5 text-xs">
            <div class="p-3 rounded-xl bg-[#E8F0FE] text-[#0A2A5C] flex items-center gap-2 font-semibold">
              <AdminV2Icon name="cal" :size="16" class="shrink-0" />
              <span>{{ source === 'ujian_harian' ? 'Bank Soal LMS untuk ujian harian.' : 'Bank Soal CBT untuk PTS/PAS.' }} Satu token per siswa berlaku untuk seluruh mata pelajaran ujian, dibuat otomatis saat ujian ditayangkan.</span>
            </div>

            <div v-if="wizardStep === 1" class="space-y-3.5">
              <div>
                <label class="block font-bold text-[#344054] mb-1">Nama Ujian *</label>
                <input v-model="newExam.name" type="text" placeholder="Contoh: Penilaian Tengah Semester Informatika" class="w-full border border-[#E7EBF2] rounded-xl p-2.5 text-xs text-[#101828] outline-none focus:border-[#1B5FD9]">
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block font-bold text-[#344054] mb-1">Rombel</label>
                  <select v-model="newExam.classId" class="w-full border border-[#E7EBF2] rounded-xl p-2.5 text-xs text-[#101828] bg-white outline-none" @change="syncPackage">
                    <option value="" disabled>Pilih rombel</option>
                    <option v-for="c in kelasOpsi" :key="c.id" :value="c.id">{{ c.name }}</option>
                  </select>
                </div>
                <div>
                  <label class="block font-bold text-[#344054] mb-1">Mata Pelajaran</label>
                  <select v-model="newExam.subjectId" @change="syncPackage" class="w-full border border-[#E7EBF2] rounded-xl p-2.5 text-xs text-[#101828] bg-white outline-none">
                    <option value="" disabled>Pilih mata pelajaran</option>
                    <option v-for="s in availableSubjects" :key="s.id" :value="s.id">{{ s.name }}</option>
                  </select>
                </div>
                <p v-if="lms && !kelasOpsi.length" class="sm:col-span-2 p-3 rounded-xl bg-[#FEF4E5] text-[#7A4A03] font-semibold">Akun Anda belum punya jadwal mengajar di jenjang ini. Ujian hanya bisa dibuat untuk kelas dan mapel yang Anda ampu di Jadwal Pelajaran.</p>
                <p v-else-if="lms && newExam.classId && !availableSubjects.length" class="sm:col-span-2 p-3 rounded-xl bg-[#FEF4E5] text-[#7A4A03] font-semibold">Belum ada mapel di Jadwal Pelajaran rombel ini yang bisa Anda ujikan.</p>
                <p v-if="!subjectHasBank" class="sm:col-span-2 p-3 rounded-xl bg-[#FEF4E5] text-[#7A4A03] font-semibold">Belum ada bank soal untuk mapel ini di rombel ini. Buat dulu bank soalnya di tab Bank Soal — ujian belum dapat dilanjutkan ke jadwal sebelum bank soal tersedia.</p>
              </div>
              <div v-if="source === 'ujian_harian'">
                <label class="block font-bold text-[#344054] mb-1">Jenis Ujian</label>
                <select v-model="newExam.jenis" class="w-full border border-[#E7EBF2] rounded-xl p-2.5 text-xs text-[#101828] bg-white outline-none">
                  <option value="harian">Ujian Harian (diawasi, kode buka dari guru/pengawas)</option>
                  <option value="pr">PR di Rumah (kode buka muncul acak)</option>
                </select>
              </div>
              <div v-if="source === 'ujian_harian'">
                <label for="exam-tugas" class="block font-bold text-[#344054] mb-1">Masuk Nilai Tugas (Agenda Mengajar)</label>
                <select id="exam-tugas" v-model="newExam.tugasKe" class="w-full border border-[#E7EBF2] rounded-xl p-2.5 text-xs text-[#101828] bg-white outline-none">
                  <option :value="null">Tidak dimasukkan ke nilai tugas</option>
                  <option v-for="n in opsiTugas" :key="n" :value="n" :disabled="tugasDipakai.has(n)">
                    Tugas ke-{{ n }}{{ tugasDipakai.has(n) ? ` · dipakai "${tugasDipakai.get(n)}"` : '' }}
                  </option>
                </select>
                <p class="mt-1 text-[11px] text-[#667085]">Nilai akhir siswa otomatis masuk ke Nilai Tugas ini setelah dikumpulkan dan esainya selesai dikoreksi.</p>
              </div>
              <div v-else>
                <label class="block font-bold text-[#344054] mb-1">Jenis Ujian</label>
                <select v-model="newExam.jenis" class="w-full border border-[#E7EBF2] rounded-xl p-2.5 text-xs text-[#101828] bg-white outline-none">
                  <option value="akhir">Ujian Akhir</option>
                  <option value="tengah_semester">Ujian Tengah Semester</option>
                </select>
              </div>
              <p v-if="!lms" class="p-3 rounded-xl bg-[#F6F8FC] text-[#43506B] font-semibold">Pengawas ujian CBT ditugaskan per ruang di Ruang Ujian, menu Jadwal Ujian.</p>
              <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block font-bold text-[#344054] mb-1">Pengawas</label>
                  <select v-model="newExam.supervisorId" class="w-full border border-[#E7EBF2] rounded-xl p-2.5 text-xs text-[#101828] bg-white outline-none">
                    <option value="">Belum ditentukan</option>
                    <option v-for="t in pengawasOpsi" :key="t.id" :value="t.id">{{ t.name }}{{ t.grade !== grade && t.grade !== 'Yayasan' ? ` (${t.grade})` : '' }}</option>
                  </select>
                </div>
              </div>
              <p class="p-3 rounded-xl bg-[#F6F8FC] text-[#43506B] font-semibold">Di langkah ini belum ada jadwal dan soal — keduanya dikerjakan di langkah berikutnya.</p>
            </div>

            <div v-else class="space-y-3.5">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label for="exam-mulai" class="block font-bold text-[#344054] mb-1">Tanggal dan Jam Mulai</label>
                  <input id="exam-mulai" v-model="newExam.startsAt" type="datetime-local" class="w-full min-h-11 border border-[#E7EBF2] rounded-xl p-2.5 text-xs text-[#101828] outline-none focus:border-[#1B5FD9]">
                </div>
                <div>
                  <label for="exam-selesai" class="block font-bold text-[#344054] mb-1">Jam Selesai</label>
                  <input id="exam-selesai" v-model="jamSelesai" type="time" class="w-full min-h-11 border border-[#E7EBF2] rounded-xl p-2.5 text-xs text-[#101828] outline-none focus:border-[#1B5FD9]">
                  <p class="mt-1 text-[11px]" :class="menitUjian > 0 ? 'text-[#667085]' : 'text-[#B42318]'">{{ menitUjian < 1 ? 'Jam selesai harus setelah jam mulai.' : lms ? 'Semua siswa selesai serentak di jam ini.' : 'Siswa mendapat waktu ujian penuh sejak menekan Mulai.' }}</p>
                </div>
                <div>
                  <label for="exam-waktu" class="block font-bold text-[#344054] mb-1">Waktu Ujian (menit)</label>
                  <input id="exam-waktu" :value="menitUjian > 0 ? menitUjian : ''" type="number" min="1" class="w-full min-h-11 border border-[#E7EBF2] rounded-xl p-2.5 text-xs text-[#101828] outline-none focus:border-[#1B5FD9]" @input="jamSelesai = jamAkhir(newExam.startsAt, Number(($event.target as HTMLInputElement).value) || 0)">
                  <p class="mt-1 text-[11px] text-[#667085]">Jam selesai menyesuaikan otomatis.</p>
                </div>
                <div>
                  <label class="block font-bold text-[#344054] mb-1">Token Peserta</label>
                  <input value="Satu token untuk seluruh mapel, dibuat otomatis" readonly class="w-full border border-[#E7EBF2] rounded-xl p-2.5 text-xs text-[#667085] bg-[#F6F8FC] outline-none">
                </div>
              </div>
              <div>
                <label for="exam-bank" class="block font-bold text-[#344054] mb-1">{{ source === 'ujian_harian' ? 'Bank Soal LMS (ujian harian)' : 'Bank Soal CBT (PTS/PAS)' }}</label>
                <select id="exam-bank" v-model="newExam.questionBankId" class="w-full min-h-11 border border-[#E7EBF2] rounded-xl p-2.5 bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1B5FD9]">
                  <option value="" disabled>Pilih bank soal</option>
                  <option v-for="pkg in availablePackages.filter(p => p.subjectId === newExam.subjectId)" :key="pkg.id" :value="pkg.id">{{ pkg.name }}{{ pkg.description ? ` · ${pkg.description}` : '' }} ({{ pkg.questions.length || pkg.questionCount || 0 }} soal)</option>
                </select>
              </div>
              <div class="flex rounded-xl bg-[#EEF1F6] p-1 gap-1">
                <button type="button" class="flex-1 px-3 py-2 rounded-lg text-xs font-extrabold" :class="soalMode === 'acak' ? 'bg-white text-[#101828] shadow-xs' : 'text-[#667085]'" @click="soalMode = 'acak'">Acak oleh Sistem</button>
                <button type="button" class="flex-1 px-3 py-2 rounded-lg text-xs font-extrabold" :class="soalMode === 'manual' ? 'bg-white text-[#101828] shadow-xs' : 'text-[#667085]'" @click="soalMode = 'manual'">Pilih Sendiri</button>
              </div>
              <div v-if="soalMode === 'acak'" class="space-y-2.5 rounded-xl border border-[#E7EBF2] p-3">
                <div class="flex items-end gap-2">
                  <div class="flex-1">
                    <label class="block font-bold text-[#344054] mb-1">Berapa soal yang dipakai</label>
                    <input v-model="acakCount" type="number" min="1" :max="bankQuestions.length || 1" class="w-full border border-[#E7EBF2] rounded-xl p-2.5 text-xs text-[#101828] outline-none">
                  </div>
                  <button type="button" class="px-4 py-2.5 rounded-xl bg-[#1B5FD9] text-white text-xs font-extrabold" @click="rollRandom">Acak Soal</button>
                </div>
                <p class="font-bold text-[#0A2A5C]" aria-live="polite">{{ selectedQuestionIds.length }} soal terpasang dari {{ bankQuestions.length }} soal di bank</p>
                <p v-if="loadingSelection" role="status">Memuat soal&hellip;</p>
                <div v-else-if="selectionError" role="alert" class="text-[#B42318]">{{ selectionError }} <button type="button" class="min-h-11 px-2 underline" @click="loadSelection(requestedQuestionIds)">Muat ulang soal</button></div>
                <div v-else class="flex flex-wrap gap-1.5">
                  <span v-for="q in orderedQuestions" :key="q.id" class="px-2 py-1 rounded-lg bg-[#E8F0FE] text-[#0A2A5C] font-bold">Soal {{ q.number }}</span>
                </div>
                <p class="text-[#667085]">Hasil acakan tersimpan untuk ujian ini dan terkunci setelah disimpan. Masih bisa diacak ulang sebelum itu.</p>
                <p v-if="bankQuestions.some(q => q.storyGroup)" class="text-[#667085]">Soal cerita selalu ikut utuh bersama semua pertanyaannya, jadi jumlahnya bisa sedikit di bawah angka yang diminta.</p>
              </div>
              <fieldset v-if="soalMode === 'manual'" class="min-w-0 space-y-2 rounded-xl border border-[#E7EBF2] p-3">
              <legend class="px-1 font-bold text-[#344054]">Pemilihan soal</legend>
              <p aria-live="polite" class="font-bold text-[#0A2A5C]">{{ selectedQuestionIds.length }} dari {{ bankQuestions.length }} soal terpilih</p>
              <p v-if="loadingSelection" role="status">Memuat soal…</p>
              <div v-else-if="selectionError" role="alert" class="text-[#B42318]">
                {{ selectionError }}
                <button type="button" class="min-h-11 px-2 underline" @click="loadSelection(requestedQuestionIds)">Muat ulang soal</button>
              </div>
              <template v-else>
                <label class="flex min-h-11 items-center gap-2 font-bold">
                  <input type="checkbox" :checked="bankQuestions.length > 0 && selectedQuestionIds.length === bankQuestions.length" :indeterminate="selectedQuestionIds.length > 0 && selectedQuestionIds.length < bankQuestions.length" :disabled="!bankQuestions.length" @change="selectedQuestionIds = ($event.target as HTMLInputElement).checked ? bankQuestions.map(q => q.id) : []">
                  Pilih semua
                </label>
                <div class="max-h-56 overflow-y-auto divide-y divide-[#E7EBF2]">
                  <label v-for="q in bankQuestions" :key="q.id" class="flex min-h-11 items-start gap-2 py-3">
                    <input type="checkbox" class="mt-1 shrink-0" :aria-label="`Pilih soal ${q.number}`" :checked="selectedQuestionIds.includes(q.id)" @change="toggleQuestion(q.id)">
                    <span class="shrink-0 font-bold">{{ q.number }}.</span>
                    <span class="min-w-0 flex-1 overflow-x-auto break-words" :dir="q.isRtl || isArabicText(q.text) ? 'rtl' : 'ltr'" v-html="renderKaTeXHtml(q.text)" />
                  </label>
                </div>
                <p v-if="!bankQuestions.length" class="text-[#667085]">Belum ada soal di bank yang dipilih.</p>
                <div v-if="orderedQuestions.length" class="border-t border-[#E7EBF2] pt-3">
                  <p class="font-bold text-[#344054]">Urutan soal siswa</p>
                  <ol class="max-h-48 overflow-y-auto">
                    <li v-for="(q, index) in orderedQuestions" :key="q.id" class="flex items-center justify-between gap-2 py-1">
                      <span>{{ index + 1 }}. Soal bank nomor {{ q.number }}</span>
                      <span class="flex shrink-0 gap-1">
                        <button type="button" class="min-h-11 rounded-lg border px-2 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1B5FD9]" :aria-label="`Naikkan soal ${q.number}`" :disabled="index === 0" @click="moveQuestion(index, -1)">Naik</button>
                        <button type="button" class="min-h-11 rounded-lg border px-2 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1B5FD9]" :aria-label="`Turunkan soal ${q.number}`" :disabled="index === orderedQuestions.length - 1" @click="moveQuestion(index, 1)">Turun</button>
                      </span>
                    </li>
                  </ol>
                </div>
              </template>
            </fieldset>
              <fieldset class="p-3 rounded-xl border border-[#E7EBF2]">
                <legend class="px-1 font-bold text-[#344054]">Acak urutan soal</legend>
                <p class="text-[#667085]">Jenis yang dicentang diacak berbeda untuk tiap siswa: urutan soal, dan untuk PG juga urutan pilihan jawabannya. Jenis yang tidak dicentang mengikuti susunan guru.</p>
                <div class="mt-2 flex flex-wrap gap-x-5 gap-y-2">
                  <label class="inline-flex min-h-11 items-center gap-2 cursor-pointer"><input v-model="newExam.acakPg" type="checkbox" class="h-4 w-4 accent-[#1B5FD9]"><span class="font-semibold text-[#344054]">Pilihan Ganda</span></label>
                  <label class="inline-flex min-h-11 items-center gap-2 cursor-pointer"><input v-model="newExam.acakEsai" type="checkbox" class="h-4 w-4 accent-[#1B5FD9]"><span class="font-semibold text-[#344054]">Esai</span></label>
                </div>
                <p class="mt-1 text-[#667085]">Soal cerita selalu ikut utuh: pertanyaannya tetap berurutan di bawah ceritanya dan tidak tercampur dengan cerita lain. Soal Interaktif (audio/video) selalu sesuai urutan guru.</p>
              </fieldset>
              <div class="rounded-xl bg-[#101828] text-[#C9D6F2] p-4 space-y-1.5">
                <p class="font-extrabold text-white">Ringkasan Ujian</p>
                <div class="flex justify-between gap-3"><span>Nama</span><b class="text-white text-right">{{ newExam.name || '-' }}</b></div>
                <div class="flex justify-between gap-3"><span>Mapel &middot; Rombel</span><b class="text-white text-right">{{ ringkasanMapel }} &middot; {{ ringkasanKelas }}</b></div>
                <div class="flex justify-between gap-3"><span>Jadwal</span><b class="text-white text-right">{{ ringkasanJadwal }}</b></div>
                <div class="flex justify-between gap-3"><span>Soal</span><b class="text-white text-right">{{ selectedQuestionIds.length }} soal ({{ soalMode === 'acak' ? 'diacak sistem' : 'pilih sendiri' }})</b></div>
              </div>
            </div>
          </div>

          <div class="p-4 border-t border-[#E7EBF2] bg-[#FAFBFC] flex items-center justify-between gap-2">
            <button v-if="wizardStep === 2" type="button" class="px-4 py-2 rounded-xl border border-[#E7EBF2] text-xs font-bold text-[#344054] hover:bg-white" @click="wizardStep = 1">Kembali</button>
            <span v-else></span>
            <div class="flex items-center gap-2">
              <button type="button" class="px-4 py-2 rounded-xl border border-[#E7EBF2] text-xs font-bold text-[#344054] hover:bg-white" @click="isCreateModalOpen = false">Batal</button>
              <button v-if="wizardStep === 1" type="button" class="px-5 py-2 rounded-xl bg-[#101828] hover:bg-[#1E293B] text-white text-xs font-bold shadow-sm" @click="goStep2">Lanjut ke Jadwal &amp; Soal</button>
              <button v-else type="button" class="px-5 py-2 rounded-xl bg-[#101828] hover:bg-[#1E293B] text-white text-xs font-bold shadow-sm" @click="saveSchedule" :disabled="isSaving || loadingSelection || !!selectionError || !selectedQuestionIds.length">{{ isSaving ? 'Menyimpan…' : (newExam.id ? 'Simpan Perubahan' : 'Simpan & Tayangkan') }}</button>
            </div>
          </div>
        </div>
      </div>
    </Teleport>

    <CbtV2ExamBulk v-if="bulkOpen" :grade="grade" :source="source ?? 'cbt'" :class-id="bulkKelas" @close="bulkOpen = false" @toast="emit('toast', $event)" />

    <CbtV2SusulanTambahan
      v-if="tambahanOpen" :grade="grade" :sesi-awal="sesiTambahanEdit"
      @close="tambahanOpen = false" @toast="emit('toast', $event)" @saved="muatJadwalSusulan"
    />

    <CbtV2RombelViolations
      v-if="kueri('pelanggaran') && rombelDetail"
      :classroom="rombelDetail.classroom"
      :exams="ujianRombel"
      :source="source ?? 'cbt'"
      @close="ubahKueri({ pelanggaran: undefined })"
      @toast="emit('toast', $event)"
    />
  </div>
</template>
