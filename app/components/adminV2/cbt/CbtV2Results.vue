<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import AdminV2Icon from '../AdminV2Icon.vue'
import type { ExamItem, GradeType } from './cbtV2Data'
import { useAdminCbtData, type AssessmentSource } from '~/composables/useAdminCbtData'
import { rekapNilai, statusNilai, type NilaiPenugasan, type StatusNilai } from '~/utils/cbtNilai'
import { ujianNilaiDimuat } from '~/utils/adminCbtLoad'
import type { JawabanPenugasan } from '~/utils/cbtDetailJawaban'
import CbtV2DetailJawaban from './CbtV2DetailJawaban.vue'

interface Props {
  grade: GradeType
  source?: AssessmentSource
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (e: 'toast', msg: string): void
  (e: 'open-drawer', type: string, payload?: any): void
}>()

const sumber = props.source ?? 'cbt'
const cbtData = useAdminCbtData(sumber)

// 3 Modes: classes | students | detail — disimpan di URL agar Back persis.
// Mode lama 'essay' dialiaskan ke 'detail' agar tautan lama tidak rusak.
const routeHasil = useRoute()
const riwayatHasil = useRiwayatTampilan()
const kueriHasil = (k: string) => typeof routeHasil.query[k] === 'string' ? routeHasil.query[k] as string : ''
const selectedClassId = computed(() => kueriHasil('kelasHasil'))
const selectedExamId = computed({
  get: () => kueriHasil('ujianHasil'),
  set: (v: string) => riwayatHasil.dorong({ ujianHasil: v || undefined })
})
const resultMode = computed<'classes' | 'students' | 'detail'>(() => {
  const m = kueriHasil('hasil')
  if ((m === 'detail' || m === 'essay') && selectedStudent.value) return 'detail'
  return m === 'students' || m === 'detail' || m === 'essay' ? 'students' : 'classes'
})
const searchQuery = ref('')
const statusFilter = ref('all')

// Ujian jenjang ini dalam cakupan RBAC akun (urut terbaru dulu, dari useAdminCbtData).
const exams = computed(() => cbtData.exams.value.filter(e => e.grade === props.grade
  && (cbtData.dalamCakupanSaya(e.classId, e.subjectId) || cbtData.milikBankSaya(e))))
const examById = computed(() => new Map(exams.value.map(e => [e.id, e])))

type Baris = NilaiPenugasan & { exam: ExamItem, label: StatusNilai }
const rows = ref<NilaiPenugasan[]>([])
const memuat = ref(false)
const galat = ref('')
const baris = computed<Baris[]>(() => rows.value.flatMap((r) => {
  const exam = examById.value.get(r.examId)
  return exam ? [{ ...r, exam, label: statusNilai(r, exam.kkm, exam.status === 'Selesai') }] : []
}))

// Nilai TIDAK diunduh semua saat tab dibuka (173 ujian SMK = 12 RPC / 1,6 MB):
// kartu rombel tampil dari daftar ujian saja, nilai baru dimuat untuk rombel yang
// dibuka (atau semua ujian hanya saat Ekspor CSV jenjang diklik). Cache per ujian
// di useAdminCbtData membuat rombel yang pernah dibuka tampil seketika.
const gabungBaris = (baru: NilaiPenugasan[]) => {
  const ids = new Set(baru.map(r => r.examId))
  rows.value = [...rows.value.filter(r => !ids.has(r.examId)), ...baru]
}
const muat = async (ids: string[]) => {
  if (!ids.length) return
  if (!cbtData.nilaiSudahDimuat(ids)) memuat.value = true
  try {
    gabungBaris(await cbtData.loadNilai(ids, { onChunk: gabungBaris }))
    galat.value = ''
  } catch (e: any) {
    galat.value = e?.message ?? 'Nilai siswa gagal dimuat.'
  } finally {
    memuat.value = false
  }
}
const muatKelasTerpilih = () => void muat(ujianNilaiDimuat(selectedClassId.value, exams.value))
watch([selectedClassId, () => exams.value.map(e => e.id).join()], muatKelasTerpilih, { immediate: true })
onMounted(() => {
  void cbtData.load()
})

const classGroups = computed(() => cbtData.classes.value
  .filter(c => c.grade === props.grade && exams.value.some(e => e.classId === c.id))
  .map((c) => {
    // Ujian yang belum dimulai tidak dihitung agar progres "Dinilai" tidak tampak tertinggal.
    const milik = baris.value.filter(b => b.exam.classId === c.id && b.exam.status !== 'Terjadwal')
    const ujianKelas = exams.value.filter(e => e.classId === c.id)
    return {
      id: c.id, name: c.name, count: c.studentCount, jumlahUjian: ujianKelas.length,
      // Rekap hanya jujur sesudah nilai rombel ini benar-benar dimuat.
      dimuat: cbtData.nilaiSudahDimuat(ujianKelas.map(e => e.id)),
      ...rekapNilai(milik.map(b => ({ status: b.label, nilai: b.nilai })))
    }
  }))

const selectedClass = computed(() => cbtData.classes.value.find(c => c.id === selectedClassId.value)?.name ?? '')
const classExams = computed(() => exams.value.filter(e => e.classId === selectedClassId.value))

const filteredStudents = computed(() => {
  const q = searchQuery.value.toLowerCase().trim()
  const st = statusFilter.value
  return baris.value.filter(s => s.examId === selectedExamId.value
    && (!q || s.nama.toLowerCase().includes(q) || (s.nisn ?? '').includes(q) || (s.nis ?? '').includes(q))
    && (st === 'all' || s.label === st))
})

const openClassStudents = (classId: string) => {
  const ujianKelas = exams.value.filter(e => e.classId === classId)
  riwayatHasil.dorong({
    hasil: 'students',
    kelasHasil: classId,
    ujianHasil: (ujianKelas.find(e => e.status !== 'Terjadwal') ?? ujianKelas[0])?.id || undefined
  })
  searchQuery.value = ''
  statusFilter.value = 'all'
}

// Detail Jawaban: satu daftar semua soal siswa (PG, Isian, Interaktif, Esai) dari
// RPC cbt_jawaban_penugasan, dimuat lazy saat tombol diklik. Koreksi esai tetap memakai
// RPC cbt_koreksi_esai; skor persen 0-100 disimpan sebagai porsi bobot soal.
const selectedStudent = ref<Baris | null>(null)
const jawaban = ref<JawabanPenugasan[]>([])
const memuatJawaban = ref(false)
// Per ujian yang sedang dibuka: izin ubah global atau pengampu/pemilik bank ujian itu (0171).
const bolehKoreksi = computed(() => {
  const exam = selectedStudent.value?.exam ?? examById.value.get(selectedExamId.value)
  return exam ? cbtData.bolehKoreksiUjian(exam) : cbtData.bolehAksi('results', 'ubah', true)
})

const openDetailJawaban = async (student: Baris) => {
  selectedStudent.value = student
  riwayatHasil.dorong({ hasil: 'detail' })
  jawaban.value = []
  memuatJawaban.value = true
  try {
    jawaban.value = await cbtData.loadJawaban(student.id)
  } catch (e: any) {
    emit('toast', e?.message ?? 'Detail jawaban gagal dimuat.')
  } finally {
    memuatJawaban.value = false
  }
}

const simpanSkorEsai = async (questionId: string, persen: number) => {
  const s = selectedStudent.value
  if (!s) return
  await cbtData.koreksiEsai(s.id, questionId, persen / 100)
  // Segarkan nilai ujian siswa ini saja + daftar jawabannya, tetap di panel detail.
  const segar = await cbtData.loadNilai([s.examId], { paksa: true })
  rows.value = [...rows.value.filter(r => r.examId !== s.examId), ...segar]
  const baru = segar.find(r => r.id === s.id)
  if (baru) selectedStudent.value = { ...baru, exam: s.exam, label: statusNilai(baru, s.exam.kkm, s.exam.status === 'Selesai') }
  jawaban.value = await cbtData.loadJawaban(s.id, true)
}

// Nilai manual CBT (0192): jalan resmi menetapkan nilai akhir penugasan
// selesai (mis. jawaban hilang karena bug sistem) tanpa ujian ulang dan
// tanpa jawaban palsu. Hanya CBT; hak per ujian sama dengan koreksi esai
// (izin ubah Nilai Siswa atau pengampu), gerbang akhir di RPC server.
const manualTarget = ref<Baris | null>(null)
const manualNilai = ref<number | null>(null)
const manualAlasan = ref('')
const manualMenyimpan = ref(false)
const bolehNilaiManual = (s: Baris) => sumber === 'cbt' && s.status === 'selesai' && cbtData.bolehKoreksiUjian(s.exam)
const bukaNilaiManual = (s: Baris) => {
  manualTarget.value = s
  manualNilai.value = s.nilaiManual ?? s.nilai
  manualAlasan.value = s.alasanManual ?? ''
}
const tutupNilaiManual = () => {
  if (!manualMenyimpan.value) manualTarget.value = null
}
const simpanNilaiManual = async (hapus = false) => {
  const s = manualTarget.value
  if (!s) return
  const alasan = manualAlasan.value.trim()
  if (alasan.length < 5) {
    emit('toast', 'Alasan nilai manual wajib diisi (minimal 5 karakter).')
    return
  }
  if (!hapus && (manualNilai.value === null || !Number.isFinite(manualNilai.value) || manualNilai.value < 0 || manualNilai.value > 100)) {
    emit('toast', 'Nilai manual harus 0 sampai 100.')
    return
  }
  manualMenyimpan.value = true
  try {
    await cbtData.setNilaiManual(s.id, hapus ? null : manualNilai.value, alasan)
    const segar = await cbtData.loadNilai([s.examId], { paksa: true })
    rows.value = [...rows.value.filter(r => r.examId !== s.examId), ...segar]
    const baru = segar.find(r => r.id === s.id)
    if (baru && selectedStudent.value?.id === s.id) {
      selectedStudent.value = { ...baru, exam: s.exam, label: statusNilai(baru, s.exam.kkm, s.exam.status === 'Selesai') }
    }
    manualTarget.value = null
    emit('toast', hapus
      ? `Nilai manual ${s.nama} dihapus, kembali ke hitungan jawaban.`
      : `Nilai manual ${s.nama} tersimpan.`)
  } catch (e: any) {
    emit('toast', e?.message ?? 'Nilai manual gagal disimpan.')
  } finally {
    manualMenyimpan.value = false
  }
}

const csvSel = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
const exportCsv = async (classId: string | null) => {
  if (memuat.value) { emit('toast', 'Nilai masih dimuat, ekspor tunggu sampai selesai agar CSV tidak kepotong.'); return }
  // Ekspor jenjang memang butuh semua nilai: unduh saat diklik, bukan saat tab dibuka.
  await muat(classId
    ? exams.value.filter(e => e.classId === classId).map(e => e.id)
    : exams.value.map(e => e.id))
  if (galat.value) { emit('toast', galat.value); return }
  const list = classId ? baris.value.filter(b => b.exam.classId === classId) : baris.value
  const rows = list.map((s, i) => [
    i + 1,
    csvSel(s.nisn),
    csvSel(s.nama),
    csvSel(s.exam.classroom),
    csvSel(s.exam.subject),
    csvSel(s.exam.name),
    s.objektif,
    s.esaiSoal ? s.esai : '-',
    s.nilai ?? '',
    s.nilaiManual ?? '',
    s.exam.kkm,
    csvSel(s.label),
    csvSel(s.submittedAt ? new Date(s.submittedAt).toLocaleString('id-ID') : '')
  ].join(','))

  const csvContent = '\uFEFF' + [
    'No,NISN,Nama Siswa,Kelas,Mapel,Ujian,Nilai Objektif,Nilai Esai,Nilai Akhir,Nilai Manual,KKM,Status,Waktu Submit',
    ...rows
  ].join('\n')

  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([csvContent], { type: 'text/csv;charset=utf-8' }))
  link.download = `Nilai_${classId ? selectedClass.value || props.grade : props.grade}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(link.href)
  emit('toast', 'Rekap nilai CSV berhasil diunduh.')
}
</script>

<template>
  <div class="space-y-4">
    <!-- VIEW 1: REKAPITULASI ROMBEL (vbt-v4) -->
    <div v-if="resultMode === 'classes'" class="space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-1">
        <div>
          <h2 class="text-lg font-extrabold text-[#101828]">Nilai Siswa</h2>
          <p class="text-xs text-[#667085] mt-0.5">
            Rekap per rombel, termasuk koreksi esai dan status ketuntasan.
          </p>
        </div>
        <button
          type="button"
          class="px-4 py-2.5 rounded-full border border-[#E7EBF2] bg-white text-xs font-extrabold text-[#344054] hover:bg-[#F3F5F9] transition shadow-xs inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-wait"
          :disabled="memuat"
          @click="exportCsv(null)"
        >
          <AdminV2Icon name="download" :size="14" />
          <span>{{ memuat ? 'Memuat nilai…' : 'Ekspor CSV' }}</span>
        </button>
      </div>

      <p v-if="galat" class="p-3 rounded-xl bg-[#FDECEA] text-[#C43232] text-xs font-bold">{{ galat }}</p>
      <p v-else-if="memuat" class="text-xs font-semibold text-[#667085]">Mengunduh nilai rombel terpilih…</p>
      <p v-else-if="!classGroups.length" class="p-6 rounded-2xl border border-[#E7EBF2] bg-white text-center text-xs text-[#667085]">
        {{ cbtData.loading.value || memuat ? 'Memuat nilai siswa...' : 'Belum ada ujian pada jenjang ini.' }}
      </p>

      <!-- Class Cards Grid -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        <article
          v-for="c in classGroups"
          :key="c.id"
          role="button"
          tabindex="0"
          class="bg-white border border-[#E7EBF2] hover:border-[#1B5FD9] rounded-[18px] p-5 shadow-xs cursor-pointer transition hover:-translate-y-1 hover:shadow-md flex flex-col justify-between"
          @click="openClassStudents(c.id)"
          @keydown.enter="openClassStudents(c.id)"
        >
          <div>
            <div class="flex items-center justify-between mb-3.5">
              <span class="w-10 h-10 rounded-xl bg-[#E8F0FE] text-[#1B5FD9] flex items-center justify-center">
                <AdminV2Icon name="users" :size="20" />
              </span>
              <span
                class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full"
                :class="c.perluKoreksi > 0 ? 'bg-[#FEF4E5] text-[#AD6504]' : c.dinilai ? 'bg-[#E7F8F0] text-[#087C52]' : 'bg-[#EFF2F7] text-[#667085]'"
              >
                {{ !c.dimuat ? `${c.jumlahUjian} ujian` : c.perluKoreksi > 0 ? `${c.perluKoreksi} perlu koreksi` : c.dinilai ? 'Tuntas' : 'Belum ada nilai' }}
              </span>
            </div>

            <h3 class="text-base font-extrabold text-[#101828]">{{ c.name }}</h3>
            <p class="text-xs text-[#667085] mt-0.5 mb-3.5">
              {{ c.count }} siswa · {{ c.jumlahUjian }} ujian<template v-if="c.dimuat"> · rata-rata {{ c.rata ?? '-' }}</template>
            </p>

            <div v-if="c.dimuat" class="flex items-center gap-4 text-xs mb-3">
              <div>
                <b class="text-sm font-extrabold text-[#101828] block">{{ c.dinilai }}/{{ c.peserta }}</b>
                <span class="text-[10px] text-[#667085]">Dinilai</span>
              </div>
              <div>
                <b class="text-sm font-extrabold text-[#101828] block">{{ c.tuntas }}</b>
                <span class="text-[10px] text-[#667085]">Tuntas</span>
              </div>
            </div>

            <p v-else class="text-xs text-[#667085] mb-3">Nilai dimuat saat rombel dibuka.</p>
            <div v-if="c.dimuat" class="w-full h-1.5 rounded-full bg-[#EFF2F7] overflow-hidden">
              <div
                class="h-full bg-[#1B5FD9] rounded-full"
                :style="{ width: `${c.peserta ? Math.round((c.dinilai / c.peserta) * 100) : 0}%` }"
              />
            </div>
          </div>

          <div class="flex items-center justify-between pt-3 mt-4 border-t border-[#E7EBF2] text-xs font-bold text-[#1B5FD9]">
            <span>Buka daftar nilai</span>
            <AdminV2Icon name="arrow-right" :size="12" />
          </div>
        </article>
      </div>
    </div>

    <!-- VIEW 2: DAFTAR SISWA (STUDENTS) (vbt-v4) -->
    <div v-else-if="resultMode === 'students'" class="space-y-4">
      <button
        type="button"
        class="text-xs font-bold text-[#667085] hover:text-[#101828] inline-flex items-center gap-1.5 transition"
        @click="riwayatHasil.kembali({ hasil: undefined, kelasHasil: undefined, ujianHasil: undefined })"
      >
        <AdminV2Icon name="back" :size="12" />
        <span>Kembali ke rombel</span>
      </button>

      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-1">
        <div>
          <h2 class="text-lg font-extrabold text-[#101828]">
            Nilai Siswa · {{ selectedClass }}
          </h2>
          <p class="text-xs text-[#667085] mt-0.5">
            Periksa nilai objektif, esai, dan status ketuntasan.
          </p>
        </div>
        <button
          type="button"
          class="px-4 py-2 rounded-full border border-[#E7EBF2] bg-white text-xs font-extrabold text-[#344054] hover:bg-[#F3F5F9] transition shadow-xs inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-wait"
          :disabled="memuat"
          @click="exportCsv(selectedClassId)"
        >
          <AdminV2Icon name="download" :size="14" />
          <span>{{ memuat ? 'Memuat nilai…' : 'Ekspor CSV' }}</span>
        </button>
      </div>

      <!-- Toolstrip -->
      <section class="bg-white border border-[#E7EBF2] rounded-2xl p-3 shadow-xs flex flex-col sm:flex-row items-center gap-3">
        <select
          v-model="selectedExamId"
          aria-label="Pilih ujian"
          class="border border-[#E7EBF2] rounded-xl px-3 py-2 text-xs font-bold text-[#344054] bg-white outline-none cursor-pointer w-full sm:w-auto sm:max-w-xs"
        >
          <option v-for="e in classExams" :key="e.id" :value="e.id">
            {{ e.subject }} · {{ e.name }} · {{ e.date }}
          </option>
        </select>
        <div class="relative flex-1 w-full">
          <AdminV2Icon name="search" :size="15" class="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#98A2B3]" />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Cari nama, NIS, atau NISN"
            class="w-full bg-[#F9FAFC] border border-[#E7EBF2] rounded-xl pl-9 pr-3 py-2 text-xs text-[#101828] outline-none focus:bg-white focus:border-[#1B5FD9]"
          >
        </div>

        <select
          v-model="statusFilter"
          class="border border-[#E7EBF2] rounded-xl px-3 py-2 text-xs font-bold text-[#344054] bg-white outline-none cursor-pointer w-full sm:w-auto"
        >
          <option value="all">Semua Status</option>
          <option value="Tuntas">Tuntas</option>
          <option value="Remedial">Remedial</option>
          <option value="Perlu Koreksi">Perlu Koreksi</option>
          <option value="Belum Selesai">Belum Selesai</option>
          <option value="Tidak Ikut">Tidak Ikut</option>
        </select>
      </section>

      <!-- Table Card -->
      <section class="bg-white border border-[#E7EBF2] rounded-2xl overflow-hidden shadow-xs">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs min-w-[720px]">
            <thead class="bg-[#FAFBFC] border-b border-[#E7EBF2] text-[10px] uppercase font-extrabold text-[#667085] tracking-wider">
              <tr>
                <th class="py-3 px-4">Siswa</th>
                <th class="py-3 px-3">NISN</th>
                <th class="py-3 px-3 text-center">Nilai Objektif</th>
                <th class="py-3 px-3 text-center">Esai</th>
                <th class="py-3 px-3 text-center">Nilai Akhir</th>
                <th class="py-3 px-3 text-center">Status</th>
                <th class="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#EFF2F7]">
              <tr v-for="s in filteredStudents" :key="s.id" class="hover:bg-[#FAFCFF] transition">
                <td class="py-3 px-4">
                  <div class="cell-title font-extrabold text-[#101828]">{{ s.nama }}</div>
                  <div class="text-[10.5px] text-[#667085]">{{ s.exam.classroom }} · NIS {{ s.nis || '-' }}</div>
                </td>
                <td class="py-3 px-3 font-mono text-[#667085]">{{ s.nisn || '-' }}</td>
                <td class="py-3 px-3 text-center font-mono font-bold">{{ s.status === 'selesai' ? s.objektif : '-' }}</td>
                <td class="py-3 px-3 text-center">
                  <span v-if="!s.esaiSoal || s.status !== 'selesai'" class="text-[#98A2B3]">-</span>
                  <span v-else-if="s.menunggu" class="text-[#AD6504] italic text-[11px]">Belum dinilai</span>
                  <span v-else class="font-mono font-bold">{{ s.esai }}</span>
                </td>
                <td class="py-3 px-3 text-center font-mono font-extrabold text-sm">
                  <b>{{ s.nilai ?? '-' }}</b>
                </td>
                <td class="py-3 px-3 text-center">
                  <span
                    class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full"
                    :class="s.label === 'Tuntas'
                      ? 'bg-[#E7F8F0] text-[#087C52]'
                      : s.label === 'Remedial' || s.label === 'Tidak Ikut'
                        ? 'bg-[#FDECEA] text-[#C43232]'
                        : 'bg-[#FEF4E5] text-[#AD6504]'"
                  >
                    {{ s.label }}
                  </span>
                  <span
                    v-if="s.nilaiManual != null"
                    class="block mt-1 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FFFAEB] border border-[#FEDF89] text-[#B54708]"
                    :title="s.alasanManual || 'Nilai akhir ditetapkan manual'"
                  >
                    Nilai Manual
                  </span>
                </td>
                <td class="py-3 px-4 text-right whitespace-nowrap">
                  <button
                    v-if="bolehNilaiManual(s)"
                    type="button"
                    class="text-xs font-bold text-[#B54708] hover:underline inline-flex items-center gap-1 mr-3"
                    @click="bukaNilaiManual(s)"
                  >
                    <span>{{ s.nilaiManual != null ? 'Ubah Nilai Manual' : 'Nilai Manual' }}</span>
                  </button>
                  <button
                    v-if="s.status === 'selesai'"
                    type="button"
                    class="text-xs font-bold text-[#1B5FD9] hover:underline inline-flex items-center gap-1"
                    @click="openDetailJawaban(s)"
                  >
                    <span>Detail Jawaban</span>
                    <AdminV2Icon name="arrow-right" :size="12" />
                  </button>
                </td>
              </tr>
              <tr v-if="!filteredStudents.length">
                <td colspan="7" class="py-8 text-center text-xs text-[#667085]">
                  Siswa tidak ditemukan pada filter ini.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="p-3 border-t border-[#E7EBF2] bg-[#FAFBFC] text-xs text-[#667085]">
          Nilai = jumlah skor tiap soal (bobot 100 / jumlah soal) · KKM {{ classExams.find(e => e.id === selectedExamId)?.kkm ?? 75 }} · diperbarui otomatis tiap 15 detik
        </div>
      </section>
    </div>

    <!-- VIEW 3: DETAIL JAWABAN SATU SISWA (PG + ESAI SATU DAFTAR) -->
    <CbtV2DetailJawaban
      v-else-if="resultMode === 'detail' && selectedStudent"
      :nama="selectedStudent.nama"
      :kelas="selectedStudent.exam.classroom"
      :nisn="selectedStudent.nisn"
      :mapel="selectedStudent.exam.subject"
      :objektif="selectedStudent.objektif"
      :esai-nilai="selectedStudent.esai"
      :esai-soal="selectedStudent.esaiSoal"
      :menunggu="selectedStudent.menunggu"
      :nilai-akhir="selectedStudent.nilai"
      :nilai-manual="selectedStudent.nilaiManual"
      :alasan-manual="selectedStudent.alasanManual"
      :label="selectedStudent.label"
      :kkm="selectedStudent.exam.kkm"
      :daftar="jawaban"
      :memuat="memuatJawaban"
      :boleh-koreksi="bolehKoreksi"
      :simpan-esai="simpanSkorEsai"
      @toast="emit('toast', $event)"
      @kembali="riwayatHasil.kembali({ hasil: 'students' })"
    />

    <!-- MODAL NILAI MANUAL CBT (0192) -->
    <div
      v-if="manualTarget"
      class="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-3"
      @click.self="tutupNilaiManual"
    >
      <section class="bg-white rounded-2xl w-full max-w-md p-5 space-y-3 shadow-xl">
        <div>
          <h3 class="text-base font-extrabold text-[#101828]">Nilai Manual</h3>
          <p class="text-xs text-[#667085] mt-0.5">
            {{ manualTarget.nama }} · {{ manualTarget.exam.classroom }} · {{ manualTarget.exam.subject }}
          </p>
          <p class="text-xs text-[#667085] mt-2">
            Nilai dari jawaban tersimpan: <b class="text-[#101828]">{{ manualTarget.nilaiJawaban ?? manualTarget.nilai ?? '-' }}</b>.
            Nilai manual menimpa nilai akhir di Nilai Siswa dan Agenda, tercatat di Log Aktivitas.
            Jawaban siswa tidak diubah.
          </p>
        </div>
        <label class="block">
          <span class="block text-xs font-bold text-[#344054] mb-1">Nilai akhir (0-100)</span>
          <input
            v-model.number="manualNilai"
            type="number"
            min="0"
            max="100"
            step="0.01"
            class="w-full border border-[#E7EBF2] rounded-xl p-2.5 text-sm font-mono font-semibold text-[#101828] outline-none focus:border-[#1B5FD9]"
          >
        </label>
        <label class="block">
          <span class="block text-xs font-bold text-[#344054] mb-1">Alasan (wajib)</span>
          <textarea
            v-model="manualAlasan"
            rows="3"
            placeholder="Contoh: jawaban susulan tidak tersimpan karena bug sistem, siswa sudah ujian dan tidak ujian ulang. Nilai ditetapkan guru mapel."
            class="w-full border border-[#E7EBF2] rounded-xl p-2.5 text-sm text-[#101828] outline-none focus:border-[#1B5FD9]"
          />
        </label>
        <div class="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            :disabled="manualMenyimpan"
            class="px-4 py-2 rounded-xl bg-[#1B5FD9] hover:bg-[#1750B8] text-white text-xs font-bold shadow-sm disabled:opacity-60"
            @click="simpanNilaiManual(false)"
          >
            {{ manualMenyimpan ? 'Menyimpan...' : 'Simpan Nilai Manual' }}
          </button>
          <button
            v-if="manualTarget.nilaiManual != null"
            type="button"
            :disabled="manualMenyimpan"
            class="px-4 py-2 rounded-xl border border-[#F5B5B5] bg-white text-[#C43232] text-xs font-bold disabled:opacity-60"
            @click="simpanNilaiManual(true)"
          >
            Hapus nilai manual
          </button>
          <button
            type="button"
            :disabled="manualMenyimpan"
            class="px-4 py-2 rounded-xl border border-[#E7EBF2] bg-white text-[#344054] text-xs font-bold disabled:opacity-60"
            @click="tutupNilaiManual"
          >
            Batal
          </button>
        </div>
      </section>
    </div>
  </div>
</template>
