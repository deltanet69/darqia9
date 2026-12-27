<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import AdminV2Icon from '../../AdminV2Icon.vue'
import { calculateAgendaScore, useAgendaMengajar, type AgendaMode, type AgendaTabData } from '~/composables/useAgendaMengajar'
import { kkmEfektif } from '~/composables/raportCore'
import { tanggalWib } from '~/composables/dashboardCore'

// Nilai ASLI dari buku Agenda Mengajar (agenda_buku + agenda_nilai) — sumber yang sama dengan rekap guru.
// PTS/PAS CBT masuk otomatis ke buku agenda (migrasi 0107); rumus & KKM = calculateAgendaScore + KKM mapel.
interface Props {
  classId: string
  className: string
  academicYear: string
  jenjang?: 'smp' | 'smk'
}

const props = withDefaults(defineProps<Props>(), {
  jenjang: 'smk'
})

interface BukuKelas { id: string, mapel: string, guru: string, kkm: number }

const supabase = useSupabaseClient()
const agenda = useAgendaMengajar()
const semester = computed<1 | 2>(() => Number(tanggalWib().slice(5, 7)) >= 7 ? 1 : 2)

const buku = ref<BukuKelas[]>([])
const bukuId = ref('')
const data = ref<AgendaTabData>({ students: [], meetings: [], attendance: [], scores: [] })
const mode = ref<AgendaMode>('sementara')
const memuat = ref(false)
const galat = ref('')

const bukuAktif = computed(() => buku.value.find(b => b.id === bukuId.value) ?? null)
// Override KKM rombel (0170); tabel belum ada -> null, ketentuan tingkat-semester yang berlaku.
const kkmOverride = ref<number | null>(null)
const muatKkmOverride = async () => {
  kkmOverride.value = null
  if (!props.classId || !props.academicYear) return
  const { data, error } = await supabase.from('kkm_kelas' as any).select('kkm')
    .eq('kelas_id', props.classId).eq('tahun_ajaran', props.academicYear).eq('semester', semester.value).maybeSingle()
  // kkm boleh null (0176: rombel hanya diset min/maks-nya) -> ikut bawaan, bukan 0.
  if (!error && data && (data as any).kkm !== null && (data as any).kkm !== undefined) kkmOverride.value = Number((data as any).kkm)
}

const muatBuku = async () => {
  galat.value = ''
  if (!props.classId || !props.academicYear) { buku.value = []; return }
  const { data: rows, error } = await supabase
    .from('agenda_buku')
    .select('id, teachers(name), subjects(name, kkm)')
    .eq('kelas_id', props.classId)
    .eq('semester', semester.value)
    .eq('tahun_ajaran', props.academicYear)
  if (error) { galat.value = 'Buku nilai gagal dimuat: ' + error.message; return }
  buku.value = ((rows ?? []) as any[])
    .map(r => ({ id: r.id, mapel: r.subjects?.name ?? '—', guru: r.teachers?.name ?? 'Belum ada guru', kkm: Number(r.subjects?.kkm) || 75 }))
    .sort((a, b) => a.mapel.localeCompare(b.mapel))
  if (!buku.value.some(b => b.id === bukuId.value)) bukuId.value = buku.value[0]?.id ?? ''
}

let nomorMuat = 0
const muatNilai = async (diam = false) => {
  if (!bukuId.value) { data.value = { students: [], meetings: [], attendance: [], scores: [] }; return }
  const nomor = ++nomorMuat
  if (!diam) memuat.value = true
  try {
    const hasil = await agenda.loadTab(bukuId.value, 'rekap')
    if (nomor !== nomorMuat) return
    data.value = hasil
    galat.value = ''
  } catch (e: any) {
    if (nomor === nomorMuat) galat.value = 'Nilai gagal dimuat: ' + (e?.message || 'periksa koneksi.')
  } finally {
    if (nomor === nomorMuat) memuat.value = false
  }
}

watch(() => [props.classId, props.academicYear], () => { void muatBuku(); void muatKkmOverride() }, { immediate: true })
watch(bukuId, () => {
  void muatNilai().then(() => {
    // Nilai akhir bila PAS sudah ada di buku ini, selain itu nilai sementara (sama dengan pilihan di Agenda Mengajar).
    mode.value = data.value.scores.some(s => s.jenis === 'pas' && s.nilai !== '') ? 'akhir' : 'sementara'
  })
})

// Segarkan diam-diam: nilai yang baru diisi guru / hasil PTS-PAS CBT ikut muncul tanpa muat ulang halaman.
let timer: ReturnType<typeof setInterval> | null = null
onMounted(() => { timer = setInterval(() => { void muatNilai(true) }, 30000) })
onBeforeUnmount(() => { if (timer) clearInterval(timer) })

const baris = computed(() => {
  const d = data.value
  const absen = new Set(d.attendance.map(a => `${a.siswa_id}:${a.pertemuan_ke}`))
  const teks = (siswaId: string, jenis: string) => d.scores.find(s => s.siswa_id === siswaId && s.jenis === jenis)?.nilai ?? ''
  const angka = (siswaId: string, jenis: 'pts' | 'pas') => { const v = teks(siswaId, jenis); return v === '' ? null : Number(v) }
  return d.students.map(st => ({
    siswa: st,
    predikat: teks(st.id, 'predikat'),
    hasil: calculateAgendaScore({
      present: d.meetings.filter(m => !absen.has(`${st.id}:${m.pertemuan_ke}`)).length,
      meetingCount: d.meetings.length,
      tasks: d.scores.filter(s => s.siswa_id === st.id && s.jenis === 'tugas' && s.nilai !== '').map(s => Number(s.nilai)),
      pts: angka(st.id, 'pts'),
      pas: angka(st.id, 'pas'),
      mode: mode.value
    })
  }))
})

const kkm = computed(() => kkmEfektif(kkmOverride.value, props.className, semester.value, bukuAktif.value?.kkm ?? 75))
const lengkap = computed(() => baris.value.filter(b => b.hasil.finalScore !== null))
const rataKelas = computed(() => {
  if (!lengkap.value.length) return null
  return Math.round(lengkap.value.reduce((n, b) => n + b.hasil.finalScore!, 0) / lengkap.value.length * 10) / 10
})
const tuntas = computed(() => lengkap.value.filter(b => b.hasil.finalScore! >= kkm.value).length)
const labelNilai = computed(() => mode.value === 'sementara' ? 'Nilai Sementara' : 'Nilai Akhir')

const eksporCsv = () => {
  if (!bukuAktif.value) return
  const sel = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const kepala = ['No', 'Nama Siswa', 'NISN', 'Kehadiran', 'Tugas', 'PTS', ...(mode.value === 'akhir' ? ['PAS'] : []), labelNilai.value, 'Predikat', 'Status']
  const isi = baris.value.map((b, i) => [
    i + 1, b.siswa.name, b.siswa.nisn, b.hasil.attendanceNormalized, b.hasil.taskNormalized ?? '', b.hasil.pts ?? '',
    ...(mode.value === 'akhir' ? [b.hasil.pas ?? ''] : []),
    b.hasil.finalScore ?? '', b.predikat,
    b.hasil.finalScore === null ? `Belum Lengkap (${b.hasil.missing})` : b.hasil.finalScore >= kkm.value ? 'Tuntas' : 'Belum Tuntas'
  ].map(sel).join(','))
  const judul = `Nilai ${bukuAktif.value.mapel} - Rombel ${props.className} - Semester ${semester.value} ${props.academicYear} - KKM ${kkm.value}`
  const blob = new Blob(['﻿' + [sel(judul), kepala.map(sel).join(','), ...isi].join('\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `Nilai_${props.className}_${bukuAktif.value.mapel}.csv`.replace(/[^\w.-]+/g, '_')
  a.click()
  URL.revokeObjectURL(a.href)
}
</script>

<template>
  <div class="bg-white border border-[#E7EBF2] rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] space-y-4">
    <!-- Header with Subject Filter & Export -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#F1F5F9]">
      <div>
        <h4 class="text-sm font-extrabold text-[#101828]">
          Penilaian Siswa Rombel {{ className }}
        </h4>
        <p class="text-xs text-[#667085] mt-0.5">
          Dari buku Agenda Mengajar · Semester {{ semester }} {{ academicYear }}
          <template v-if="bukuAktif"> · Guru: {{ bukuAktif.guru }}</template>
        </p>
        <p class="text-xs text-[#667085] mt-0.5">
          {{ mode === 'sementara' ? 'Kehadiran × 30% + Tugas × 20% + PTS × 50%' : 'Kehadiran × 30% + Tugas × 20% + PTS × 10% + PAS × 40%' }} &bull; KKM {{ kkm }}
        </p>
      </div>

      <div class="flex items-center gap-2 flex-wrap">
        <select
          v-model="bukuId"
          :disabled="!buku.length"
          aria-label="Mata pelajaran"
          class="px-3 py-1.5 text-xs font-bold bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-[#344054] focus:outline-none cursor-pointer"
        >
          <option v-if="!buku.length" value="">Belum ada mapel</option>
          <option v-for="b in buku" :key="b.id" :value="b.id">{{ b.mapel }}{{ buku.filter(x => x.mapel === b.mapel).length > 1 ? ` — ${b.guru}` : '' }}</option>
        </select>

        <div class="inline-flex rounded-xl border border-[#E2E8F0] p-0.5 bg-[#F8FAFC]" role="group" aria-label="Jenis nilai">
          <button
            v-for="m in (['sementara', 'akhir'] as const)"
            :key="m"
            type="button"
            class="px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer"
            :class="mode === m ? 'bg-white text-[#101828] shadow-xs' : 'text-[#667085]'"
            :aria-pressed="mode === m"
            @click="mode = m"
          >
            {{ m === 'sementara' ? 'Sementara' : 'Akhir' }}
          </button>
        </div>

        <NuxtLink
          to="/adminV2/agenda-mengajar"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#EFF4FF] hover:bg-[#D1E0FF] text-[#1B5FD9] transition cursor-pointer shadow-xs"
        >
          <AdminV2Icon name="plus" :size="13" />
          <span>Input di Agenda Mengajar</span>
        </NuxtLink>

        <button
          type="button"
          :disabled="!baris.length"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white transition cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
          :class="jenjang === 'smp' ? 'bg-[#16A34A] hover:bg-[#15803D]' : 'bg-[#1B5FD9] hover:bg-[#154EBC]'"
          @click="eksporCsv"
        >
          <AdminV2Icon name="dl" :size="13" />
          <span>Ekspor Excel (CSV)</span>
        </button>
      </div>
    </div>

    <p v-if="galat" class="text-xs font-semibold text-[#D92D20] bg-[#FEF3F2] border border-[#FECDCA] rounded-xl px-3 py-2">{{ galat }}</p>

    <!-- Summary KPI Mini Banner -->
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
      <div class="p-3 rounded-xl bg-[#F8FAFC] border border-[#F1F5F9]">
        <span class="text-[11px] font-semibold text-[#667085] block">Kriteria Ketuntasan (KKM)</span>
        <b class="text-lg font-mono font-bold text-[#101828] block mt-0.5">{{ kkm }} / 100</b>
      </div>
      <div class="p-3 rounded-xl bg-[#F8FAFC] border border-[#F1F5F9]">
        <span class="text-[11px] font-semibold text-[#667085] block">Rata-rata {{ labelNilai }}</span>
        <b class="text-lg font-mono font-bold text-[#1B5FD9] block mt-0.5">{{ rataKelas ?? '—' }}</b>
      </div>
      <div class="p-3 rounded-xl bg-[#E7F6ED] border border-[#A6E9C5]">
        <span class="text-[11px] font-semibold text-[#14532D] block">Tuntas KKM</span>
        <b class="text-lg font-mono font-bold text-[#166534] block mt-0.5">{{ tuntas }} Siswa</b>
      </div>
      <div class="p-3 rounded-xl bg-[#FEF3F2] border border-[#FECDCA]">
        <span class="text-[11px] font-semibold text-[#912018] block">Belum Tuntas · Belum Lengkap</span>
        <b class="text-lg font-mono font-bold text-[#D92D20] block mt-0.5">{{ lengkap.length - tuntas }} · {{ baris.length - lengkap.length }} Siswa</b>
      </div>
    </div>

    <div v-if="!buku.length && !galat" class="py-10 text-center text-xs text-[#667085]">
      Belum ada buku nilai untuk rombel ini di semester {{ semester }} {{ academicYear }}.
      Buku dibuat otomatis dari Jadwal Pelajaran (guru + mapel + kelas).
    </div>
    <div v-else-if="memuat && !baris.length" class="py-10 text-center text-xs text-[#667085]">Memuat nilai…</div>

    <!-- Grade Table -->
    <div v-else class="overflow-x-auto">
      <table class="w-full text-left text-xs">
        <thead class="bg-[#F8FAFC] text-[#475467] uppercase tracking-wider font-bold border-b border-[#E7EBF2] text-[10.5px]">
          <tr>
            <th class="py-2.5 px-3">No</th>
            <th class="py-2.5 px-3">Nama Siswa</th>
            <th class="py-2.5 px-3 font-mono">NISN</th>
            <th class="py-2.5 px-3 font-mono text-center">Kehadiran (30%)</th>
            <th class="py-2.5 px-3 font-mono text-center">Tugas (20%)</th>
            <th class="py-2.5 px-3 font-mono text-center">PTS ({{ mode === 'sementara' ? '50%' : '10%' }})</th>
            <th v-if="mode === 'akhir'" class="py-2.5 px-3 font-mono text-center">PAS (40%)</th>
            <th class="py-2.5 px-3 font-mono text-center">{{ labelNilai }}</th>
            <th class="py-2.5 px-3">Predikat</th>
            <th class="py-2.5 px-3 text-right">Status KKM</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-[#F1F5F9] font-medium text-[#344054]">
          <tr
            v-for="(row, idx) in baris"
            :key="row.siswa.id"
            class="hover:bg-[#F8FAFC] transition-colors"
          >
            <td class="py-2.5 px-3 font-mono text-[#98A2B3]">{{ idx + 1 }}</td>
            <td class="py-2.5 px-3 font-bold text-[#101828]">{{ row.siswa.name }}</td>
            <td class="py-2.5 px-3 font-mono text-xs">{{ row.siswa.nisn }}</td>
            <td class="py-2.5 px-3 font-mono text-center" :title="`${row.hasil.present}/${row.hasil.meetingCount} pertemuan`">{{ row.hasil.meetingCount ? row.hasil.attendanceNormalized : '—' }}</td>
            <td class="py-2.5 px-3 font-mono text-center" :title="`${row.hasil.taskCount} tugas`">{{ row.hasil.taskNormalized ?? '—' }}</td>
            <td class="py-2.5 px-3 font-mono text-center">{{ row.hasil.pts ?? '—' }}</td>
            <td v-if="mode === 'akhir'" class="py-2.5 px-3 font-mono text-center">{{ row.hasil.pas ?? '—' }}</td>
            <td class="py-2.5 px-3 font-mono font-extrabold text-center text-[#1B5FD9] text-sm">
              {{ row.hasil.finalScore ?? '—' }}
            </td>
            <td class="py-2.5 px-3 max-w-[180px] truncate" :title="row.predikat">{{ row.predikat || '—' }}</td>
            <td class="py-2.5 px-3 text-right">
              <span
                class="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold whitespace-nowrap"
                :class="row.hasil.finalScore === null ? 'bg-[#F2F4F7] text-[#475467]' : row.hasil.finalScore >= kkm ? 'bg-[#E7F6ED] text-[#166534]' : 'bg-[#FEF3F2] text-[#D92D20]'"
              >
                {{ row.hasil.finalScore === null ? `Belum Lengkap (${row.hasil.missing})` : row.hasil.finalScore >= kkm ? 'Tuntas' : 'Belum Tuntas' }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
