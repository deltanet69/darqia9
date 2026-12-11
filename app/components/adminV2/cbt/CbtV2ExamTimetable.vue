<script setup lang="ts">
import { computed, ref } from 'vue'
import AdminV2Icon from '../AdminV2Icon.vue'
import type { ExamItem } from './cbtV2Data'
import { hitungBerlangsungTimetable, ringkasRuangPengawasSusulan } from '~/utils/cbtSusulan'
import {
  buildTimetableDays,
  formatSoalLabel,
  type ExamDaySchedule,
  type ExamSubjectGroup,
  type ExamTimeSlotGroup
} from '~/utils/cbtTimeTable'

interface Props {
  exams: ExamItem[]
  lms: boolean
  rombelMode: boolean
  bolehKelola: boolean
  bolehHapus: boolean
  bolehUjianIni: (exam: ExamItem) => boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (e: 'detail', examId: string): void
  (e: 'edit', exam: ExamItem): void
  (e: 'susulan', exam: ExamItem): void
  (e: 'edit-susulan', exam: ExamItem): void
  (e: 'remove-susulan', exam: ExamItem): void
  (e: 'edit-tambahan', exam: ExamItem): void
  (e: 'remove-tambahan', exam: ExamItem): void
  (e: 'remove', exam: ExamItem): void
  (e: 'open-rooms', exam: ExamItem): void
}>()

const hariPilihan = ref('')
const hariList = computed(() => buildTimetableDays(props.exams))
const hariAktif = computed(() => hariList.value.find(h => h.key === hariPilihan.value) ?? hariList.value[0] ?? null)

const expandedGroups = ref<Record<string, boolean>>({})
const groupKey = (dayKey: string, slotKey: string, mapelKey: string) => `${dayKey}::${slotKey}::${mapelKey}`
const isExpanded = (key: string) => !!expandedGroups.value[key]
const toggleGroup = (key: string) => {
  expandedGroups.value[key] = !expandedGroups.value[key]
}
const activeGroupKeys = computed(() =>
  hariAktif.value
    ? hariAktif.value.slots.flatMap(slot => slot.mapels.map(m => groupKey(hariAktif.value!.key, slot.key, m.key)))
    : []
)
const allExpanded = computed(() =>
  activeGroupKeys.value.length > 0 && activeGroupKeys.value.every(k => !!expandedGroups.value[k])
)
const toggleAll = () => {
  const next = !allExpanded.value
  const map = { ...expandedGroups.value }
  for (const k of activeGroupKeys.value) map[k] = next
  expandedGroups.value = map
}
// Susulan dihitung per sesi, bukan per rombel/ruang (satu sesi = 1 berlangsung).
const liveCount = (exams: ExamItem[]) => hitungBerlangsungTimetable(exams)

const statusKey = (status: ExamItem['status']) =>
  status === 'Berlangsung' ? 'berlangsung' : status === 'Selesai' ? 'selesai' : 'siap'

const statusLabel = (status: ExamItem['status']) =>
  status === 'Berlangsung' ? 'Sedang Berlangsung' : status === 'Selesai' ? 'Selesai' : 'Siap Tayang'

// Entri susulan sebelum jendelanya mulai berlabel Terjadwal (bukan Siap Tayang).
const statusLabelKartu = (e: ExamItem) =>
  (e.susulan || e.susulanTambahan) && e.status === 'Terjadwal' ? 'Terjadwal' : statusLabel(e.status)

const statusPillClass = (status: ExamItem['status']) => {
  const key = statusKey(status)
  if (key === 'berlangsung') return 'bg-emerald-50 border-emerald-200 text-emerald-700'
  if (key === 'siap') return 'bg-blue-50 border-blue-200 text-blue-700'
  return 'bg-slate-100 border-slate-200 text-slate-600'
}

const statusDotClass = (status: ExamItem['status']) => {
  const key = statusKey(status)
  if (key === 'berlangsung') return 'bg-emerald-500 animate-pulse'
  if (key === 'siap') return 'bg-[#1B5FD9]'
  return 'bg-slate-400'
}

const inisialNama = (nama?: string) =>
  (nama ?? '').trim().split(/\s+/).slice(0, 2).map(k => k[0]).join('').toUpperCase() || '?'

const jumlahRuang = (e: ExamItem) => e.roomSupervisors?.length ?? 0
const jumlahPengawas = (e: ExamItem) =>
  new Set((e.roomSupervisors ?? []).map(item => item.supervisorId || item.supervisor).filter(Boolean)).size
const ringkasRuang = (e: ExamItem) => `${e.questionCount ?? e.questionIds?.length ?? 0} soal · ${jumlahRuang(e)} ruang · ${jumlahPengawas(e)} pengawas · ${e.participants} siswa`
const tampilRingkasRuang = (e: ExamItem) => !props.lms && (jumlahRuang(e) > 0 || !e.supervisor)

const gapText = (slots: ExamTimeSlotGroup[], idx: number): string | null => {
  if (idx <= 0) return null
  const curr = slots[idx]!
  const prevEnds = slots.slice(0, idx).map(s => s.endMs).filter(ms => ms > 0)
  if (!curr.startMs || !prevEnds.length) return null
  const maxPrevEnd = Math.max(...prevEnds)
  if (curr.startMs < maxPrevEnd) return 'Berlangsung paralel dengan sesi sebelumnya'
  const gap = Math.round((curr.startMs - maxPrevEnd) / 60_000)
  return gap > 0 ? `Jeda ${gap} menit` : null
}

const ringkasHariLabel = (mapelCount: number, sesiCount: number) =>
  props.rombelMode ? `${sesiCount} sesi` : `${mapelCount} mapel · ${sesiCount} rombel`

const lastEndText = (day: ExamDaySchedule) =>
  day.slots.reduce((best, s) => (s.endMs > best.endMs ? s : best), day.slots[0]!).selesai

const kunciKartu = (e: ExamItem) => e.susulanTambahan ? `tambahan::${e.susulanTambahan.slotId}` : e.susulan ? `${e.id}::susulan::${e.susulan.mulai}::${e.susulan.selesai}` : e.id
// Ruang + pengawas susulan (0154); jadwal lama tanpa ruang tidak menampilkan baris ini.
const ringkasRuangSusulan = (e: ExamItem) => e.susulan ? ringkasRuangPengawasSusulan(e.susulan.ruangan) : ''
const ringkasSiswaSusulan = (e: ExamItem) => {
  if (!e.susulan) return ''
  const nama = e.susulan.namaSiswa
  const daftar = nama.length && nama.length <= 3 ? ` · ${nama.join(', ')}` : ''
  return `${e.susulan.jumlah} siswa terjadwal${daftar}`
}

const ringkasTambahan = (e: ExamItem) => e.susulanTambahan
  ? `${e.name} · Jam ${e.susulanTambahan.jam} · ${e.susulanTambahan.jumlahKlaim} siswa sudah masuk · tanpa ruang`
  : ''
const extraDetail = (e: ExamItem, mapel: ExamSubjectGroup) => [
  !mapel.sameExamName ? e.name : '',
  !mapel.sameSoalLabel ? formatSoalLabel(e) : '',
  e.tugasKe ? `Nilai Tugas ke-${e.tugasKe}` : ''
].filter(Boolean).join(' · ')
</script>

<template>
  <div class="space-y-4">
    <template v-if="hariAktif">
      <!-- Pemilih Hari -->
      <div class="flex gap-2.5 overflow-x-auto pb-1 sm:flex-wrap [scrollbar-width:none]" role="group" aria-label="Pilih hari">
        <button
          v-for="h in hariList"
          :key="h.key"
          type="button"
          class="min-w-[148px] shrink-0 rounded-[14px] border-[1.5px] px-3.5 py-2.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B5FD9]/40"
          :class="h.key === hariAktif.key ? 'border-[#1B5FD9] bg-[#F5F9FF]' : 'border-[#E7EBF2] bg-white hover:border-[#B9D1F9]'"
          :aria-pressed="h.key === hariAktif.key"
          @click="hariPilihan = h.key"
        >
          <span class="block text-[10px] font-bold uppercase tracking-wider" :class="h.key === hariAktif.key ? 'text-[#1B5FD9]' : 'text-slate-400'">{{ h.chip.nama }}</span>
          <span class="mt-0.5 block text-[13.5px] font-bold text-slate-900">{{ h.chip.tgl }} {{ h.chip.bln }} {{ h.key.slice(0, 4) }}</span>
          <span class="mt-0.5 block text-[11px] text-slate-500 tabular-nums">{{ ringkasHariLabel(h.uniqueSubjects, h.totalSesi) }} · {{ h.chip.rentang }}</span>
        </button>
      </div>

      <!-- Panel Jadwal Hari Aktif -->
      <section class="overflow-hidden rounded-2xl border border-[#E7EBF2] bg-white shadow-xs">
        <div class="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFF2F7] px-4 py-3.5 sm:items-center sm:px-5">
          <div class="flex min-w-0 flex-1 basis-[220px] items-center gap-3">
            <div class="flex h-11 w-11 flex-none flex-col items-center justify-center rounded-xl bg-[#0A2A5C] leading-none text-white">
              <b class="text-base tabular-nums">{{ hariAktif.chip.tgl }}</b>
              <span class="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#BCD3F5]">{{ hariAktif.chip.bln }}</span>
            </div>
            <div class="min-w-0">
              <h3 class="text-sm font-bold text-slate-900">{{ hariAktif.label }}</h3>
              <p class="mt-0.5 text-xs text-slate-500 tabular-nums">
                Ujian pertama {{ hariAktif.slots[0]?.mulai ?? '-' }} &middot; ujian terakhir selesai {{ lastEndText(hariAktif) }}
              </p>
            </div>
          </div>
          <div class="flex shrink-0 flex-wrap items-center gap-2">
            <span class="rounded-full border border-[#E7EBF2] bg-[#F7F9FC] px-3 py-1 text-xs font-semibold text-slate-700 tabular-nums">
              {{ rombelMode ? `${hariAktif.totalSesi} sesi terjadwal` : `${hariAktif.uniqueSubjects} mapel · ${hariAktif.totalSesi} rombel` }}
            </span>
            <button
              v-if="!rombelMode && activeGroupKeys.length"
              type="button"
              class="min-h-8 rounded-full border border-[#E7EBF2] bg-white px-3 py-1 text-xs font-bold text-[#1B5FD9] transition-colors hover:border-[#B9D1F9] hover:bg-[#E8F0FE] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B5FD9]/40"
              @click="toggleAll"
            >
              {{ allExpanded ? 'Tutup semua' : 'Buka semua' }}
            </button>
          </div>
        </div>

        <div class="space-y-4 px-3.5 py-4 sm:space-y-0 sm:px-5 sm:pb-4 sm:pt-3">
          <template v-for="(slot, slotIdx) in hariAktif.slots" :key="slot.key">
            <!-- Pemisah Jeda hanya antar slot jam yang berbeda -->
            <div v-if="gapText(hariAktif.slots, slotIdx)" class="flex items-stretch gap-3.5" aria-hidden="true">
              <div class="hidden w-[66px] flex-none sm:block" />
              <div class="hidden w-3.5 flex-none justify-center sm:flex">
                <span class="w-0.5 bg-[#E2E8F0]" />
              </div>
              <div class="flex flex-1 items-center gap-2 py-0.5 text-[11px] font-semibold text-slate-400 sm:pb-1 sm:pt-2">
                <span class="h-px flex-1 bg-slate-200 sm:hidden" />
                <span>{{ gapText(hariAktif.slots, slotIdx) }}</span>
                <span class="h-px flex-1 bg-slate-200 sm:hidden" />
              </div>
            </div>

            <!-- Baris Slot Jam -->
            <div class="flex flex-col gap-2.5 sm:flex-row sm:gap-3.5">
              <!-- Header Jam Mobile (< 640px) -->
              <div class="flex items-center justify-between gap-2 rounded-xl border border-[#C9DCFB] bg-[#E8F0FE] px-3 py-2 sm:hidden">
                <div class="flex items-center gap-2">
                  <span class="h-2 w-2 rounded-full bg-[#1B5FD9]" />
                  <b class="text-sm font-bold text-[#0A2A5C] tabular-nums">{{ slot.mulai }} &ndash; {{ slot.selesai }}</b>
                </div>
                <span class="text-[11px] font-bold text-[#12459B] tabular-nums">
                  {{ rombelMode ? `${slot.totalSesi} sesi` : `${slot.mapels.length} mapel · ${slot.totalSesi} rombel` }}
                </span>
              </div>

              <!-- Rail Waktu Desktop (>= 640px) -->
              <div class="hidden w-[66px] flex-none pt-3 text-right sm:block">
                <b class="block text-[15px] font-bold text-[#0A2A5C] tabular-nums">{{ slot.mulai }}</b>
                <span class="text-[11px] text-slate-400 tabular-nums">&ndash; {{ slot.selesai }}</span>
              </div>
              <div class="hidden w-3.5 flex-none flex-col items-center sm:flex">
                <span v-if="slotIdx > 0" class="h-[17px] w-0.5 flex-none bg-[#E2E8F0]" />
                <span :class="slotIdx > 0 ? '' : 'mt-[17px]'" class="h-2.5 w-2.5 flex-none rounded-full bg-[#1B5FD9] ring-4 ring-[#E8F0FE]" />
                <span v-if="slotIdx < hariAktif.slots.length - 1" class="w-0.5 flex-1 bg-[#E2E8F0]" />
              </div>

              <!-- Konten Slot Jam -->
              <div class="min-w-0 flex-1 space-y-3 sm:py-1.5">
                <!-- MODE DETAIL 1 ROMBEL: langsung tampil kartu sesi milik rombel ini -->
                <template v-if="rombelMode">
                  <article
                    v-for="e in slot.mapels.flatMap(m => m.exams)"
                    :key="kunciKartu(e)"
                    class="rounded-xl border border-[#E7EBF2] bg-white p-3.5 transition-colors hover:border-[#B9D1F9]"
                  >
                    <div class="flex flex-wrap items-center gap-x-4 gap-y-2.5">
                      <div class="min-w-0 flex-1 basis-56">
                        <div class="flex flex-wrap items-center gap-2">
                          <b class="break-words text-sm font-bold text-slate-900">{{ e.subject }}</b>
                          <span v-if="e.susulan" class="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700">Ujian Susulan</span>
                          <span v-if="e.susulanTambahan" class="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10.5px] font-semibold text-[#12459B]">Ujian Susulan Tambahan</span>
                        </div>
                        <p class="mt-0.5 break-words text-[11px] font-medium text-slate-500">
                          {{ e.name }} &middot; {{ formatSoalLabel(e) }} &middot; {{ e.duration }} menit<template v-if="e.tugasKe"> &middot; Nilai Tugas ke-{{ e.tugasKe }}</template>
                        </p>
                        <p v-if="e.susulan" class="mt-0.5 break-words text-[11px] font-medium text-amber-700">{{ ringkasSiswaSusulan(e) }}</p>
                        <p v-if="e.susulanTambahan" class="mt-0.5 break-words text-[11px] font-medium text-[#12459B]">{{ ringkasTambahan(e) }}</p>
                        <p v-if="ringkasRuangSusulan(e)" class="mt-0.5 break-words text-[11px] font-medium text-slate-500">{{ ringkasRuangSusulan(e) }}</p>
                      </div>
                      <button
                        v-if="!e.susulan && !e.susulanTambahan && tampilRingkasRuang(e)"
                        type="button"
                        class="flex items-center gap-2 rounded-xl px-2 py-1 text-left transition-colors hover:bg-[#E8F0FE] cursor-pointer"
                        :aria-label="`Lihat rincian ruang dan pengawas ${e.subject} ${e.classroom}`"
                        @click="emit('open-rooms', e)"
                      >
                        <span class="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-[#E8F0FE] text-[#1B5FD9]"><AdminV2Icon name="bldg" :size="15" /></span>
                        <span class="text-xs"><b class="block font-semibold text-slate-800">{{ ringkasRuang(e) }}</b><span class="text-[11px] font-medium text-[#1B5FD9]">Rincian ruang</span></span>
                      </button>
                      <div v-else-if="!e.susulan" class="flex items-center gap-2">
                        <span class="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-[#E8F0FE] text-[10px] font-bold text-[#12459B]">{{ inisialNama(e.supervisor) }}</span>
                        <span class="text-xs"><b class="block font-semibold text-slate-800">{{ e.supervisor || 'Belum ditentukan' }}</b><span class="text-[11px] text-slate-400">{{ e.susulanTambahan ? 'Pengawas standby' : 'Pengawas' }} &middot; {{ e.participants }} siswa{{ e.susulanTambahan ? ' masuk' : '' }}</span></span>
                      </div>
                      <span class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold" :class="statusPillClass(e.status)">
                        <span class="h-1.5 w-1.5 rounded-full" :class="statusDotClass(e.status)" />{{ statusLabelKartu(e) }}
                      </span>
                      <div class="flex items-center gap-2">
                        <button v-if="!e.susulanTambahan" type="button" class="min-h-8 rounded-lg bg-blue-50 border border-blue-200/80 px-3 py-1 text-xs font-bold text-blue-700 hover:bg-blue-600 hover:text-white transition-colors cursor-pointer" @click="emit('detail', e.id)">Detail</button>
                        <button v-if="e.susulan && bolehKelola && bolehUjianIni(e)" type="button" class="min-h-8 px-1.5 text-xs font-bold text-slate-600 hover:text-[#1B5FD9] hover:underline cursor-pointer" @click="emit('edit-susulan', e)">Ubah</button>
                        <button v-if="e.susulan && bolehKelola && bolehUjianIni(e)" type="button" class="min-h-8 rounded-md px-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 hover:underline cursor-pointer" @click="emit('remove-susulan', e)">Hapus</button>
                        <button v-if="e.susulanTambahan && bolehKelola" type="button" class="min-h-8 px-1.5 text-xs font-bold text-slate-600 hover:text-[#1B5FD9] hover:underline cursor-pointer" @click="emit('edit-tambahan', e)">Ubah Sesi</button>
                        <button v-if="e.susulanTambahan && bolehKelola" type="button" class="min-h-8 rounded-md px-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 hover:underline cursor-pointer" @click="emit('remove-tambahan', e)">Hapus Sesi</button>
                        <button v-if="!e.susulan && !e.susulanTambahan && bolehKelola && bolehUjianIni(e)" type="button" class="min-h-8 px-1.5 text-xs font-bold text-slate-600 hover:text-[#1B5FD9] hover:underline cursor-pointer" @click="emit('edit', e)">Ubah</button>
                        <button v-if="!e.susulan && !e.susulanTambahan && bolehKelola && bolehUjianIni(e) && e.status !== 'Terjadwal'" type="button" class="min-h-8 px-1.5 text-xs font-bold text-[#B54708] hover:underline cursor-pointer" @click="emit('susulan', e)">Jam Tambahan</button>
                        <button v-if="!e.susulan && !e.susulanTambahan && bolehHapus && bolehUjianIni(e)" type="button" class="min-h-8 rounded-md px-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 hover:underline cursor-pointer" @click="emit('remove', e)">Hapus</button>
                      </div>
                    </div>
                  </article>
                </template>

                <!-- MODE TIME TABLE MULTI-ROMBEL: dikelompokkan per Mata Pelajaran (collapsable) -> Grid Kelas -->
                <template v-else>
                  <div
                    v-for="(mapel, mapelIdx) in slot.mapels"
                    :key="mapel.key"
                    :class="mapelIdx > 0 ? 'border-t border-slate-100 pt-3' : ''"
                  >
                    <!-- Header Mata Pelajaran (Tombol Collapse/Expand) -->
                    <button
                      type="button"
                      :aria-expanded="isExpanded(groupKey(hariAktif.key, slot.key, mapel.key))"
                      class="-mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-[#EFF2F7] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B5FD9]/40"
                      @click="toggleGroup(groupKey(hariAktif.key, slot.key, mapel.key))"
                    >
                      <div class="min-w-0 flex-1">
                        <div class="flex flex-wrap items-center gap-2">
                          <h4 class="break-words text-sm font-extrabold text-slate-900 sm:text-[15px]">{{ mapel.subject }}</h4>
                          <span
                            v-if="mapel.exams.some(e => e.susulan)"
                            class="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700"
                          >Ujian Susulan</span>
                          <span
                            v-if="mapel.exams.some(e => e.susulanTambahan)"
                            class="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10.5px] font-semibold text-[#12459B]"
                          >Ujian Susulan Tambahan</span>
                          <span
                            v-if="liveCount(mapel.exams) > 0"
                            class="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700"
                          >
                            <span class="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            <span>{{ liveCount(mapel.exams) }} berlangsung</span>
                          </span>
                        </div>
                        <p class="mt-0.5 break-words text-[11.5px] font-medium text-slate-500">
                          {{ mapel.duration }} menit<template v-if="mapel.sameSoalLabel"> &middot; {{ mapel.sameSoalLabel }}</template><template v-if="mapel.sameExamName"> &middot; {{ mapel.sameExamName }}</template>
                        </p>
                      </div>
                      <span
                        class="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold tabular-nums transition-colors"
                        :class="isExpanded(groupKey(hariAktif.key, slot.key, mapel.key))
                          ? 'border-[#1B5FD9] bg-[#E8F0FE] text-[#12459B]'
                          : 'border-[#E7EBF2] bg-[#F7F9FC] text-[#0A2A5C]'"
                      >
                        <span>{{ mapel.exams.some(e => e.susulanTambahan) ? '1 slot' : `${mapel.exams.length} rombel` }}</span>
                        <AdminV2Icon
                          name="chev"
                          :size="13"
                          class="transition-transform duration-200"
                          :class="isExpanded(groupKey(hariAktif.key, slot.key, mapel.key)) ? 'rotate-180 text-[#1B5FD9]' : 'text-slate-500'"
                        />
                      </span>
                    </button>

                    <!-- Grid Kartu Rombel (tampil saat dibuka) -->
                    <div
                      v-if="isExpanded(groupKey(hariAktif.key, slot.key, mapel.key))"
                      class="mt-2.5 grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3"
                    >
                      <article
                        v-for="e in mapel.exams"
                        :key="kunciKartu(e)"
                        class="flex flex-col justify-between gap-3 rounded-xl border border-[#E7EBF2] bg-[#F8FAFD] p-3.5 transition-colors hover:border-[#B9D1F9]"
                      >
                        <div class="space-y-2.5">
                          <!-- Baris 1: Nama Kelas + Status -->
                          <div class="flex items-start justify-between gap-2">
                            <span class="flex min-w-0 flex-wrap items-center gap-2">
                              <b class="break-words text-[15px] font-extrabold tracking-tight text-slate-900">{{ e.classroom }}</b>
                              <span v-if="e.susulan" class="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700">Ujian Susulan</span>
                          <span v-if="e.susulanTambahan" class="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10.5px] font-semibold text-[#12459B]">Ujian Susulan Tambahan</span>
                            </span>
                            <span class="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-bold" :class="statusPillClass(e.status)">
                              <span class="h-1.5 w-1.5 rounded-full" :class="statusDotClass(e.status)" />{{ statusLabelKartu(e) }}
                            </span>
                          </div>

                          <!-- Keterangan khusus bila berbeda antar kelas dalam grup ini -->
                          <p
                            v-if="extraDetail(e, mapel)"
                            class="break-words text-[11px] font-medium text-slate-500"
                          >
                            {{ extraDetail(e, mapel) }}
                          </p>
                          <p v-if="e.susulan" class="break-words text-[11px] font-medium text-amber-700">{{ ringkasSiswaSusulan(e) }}</p>
                          <p v-if="e.susulanTambahan" class="break-words text-[11px] font-medium text-[#12459B]">{{ ringkasTambahan(e) }}</p>
                          <p v-if="ringkasRuangSusulan(e)" class="break-words text-[11px] font-medium text-slate-500">{{ ringkasRuangSusulan(e) }}</p>

                          <!-- Ruang / Pengawas / Peserta -->
                          <button
                            v-if="!e.susulan && !e.susulanTambahan && tampilRingkasRuang(e)"
                            type="button"
                            class="-mx-1.5 flex w-[calc(100%+0.75rem)] items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-[#E8F0FE] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B5FD9]/40"
                            :aria-label="`Lihat rincian ruang dan pengawas ${e.subject} ${e.classroom}`"
                            @click="emit('open-rooms', e)"
                          >
                            <span class="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-[#E8F0FE] text-[#1B5FD9]"><AdminV2Icon name="bldg" :size="14" /></span>
                            <span class="min-w-0 text-xs">
                              <b class="block truncate font-semibold text-slate-800">{{ ringkasRuang(e) }}</b>
                              <span class="text-[11px] font-medium text-[#1B5FD9]">Rincian ruang</span>
                            </span>
                          </button>
                          <div v-else-if="!e.susulan" class="flex items-center gap-2">
                            <span class="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-[#E8F0FE] text-[10px] font-bold text-[#12459B]">{{ inisialNama(e.supervisor) }}</span>
                            <span class="min-w-0 text-xs">
                              <b class="block truncate font-semibold text-slate-800">{{ e.supervisor || 'Belum ditentukan' }}</b>
                              <span class="text-[11px] text-slate-400">{{ e.susulanTambahan ? 'Pengawas standby' : 'Pengawas' }} &middot; {{ e.participants }} siswa{{ e.susulanTambahan ? ' masuk' : '' }}</span>
                            </span>
                          </div>
                        </div>

                        <!-- Aksi Kartu -->
                        <div class="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                          <button
                            v-if="!e.susulanTambahan"
                            type="button"
                            class="min-h-8 rounded-lg border border-blue-200/80 bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 transition-colors hover:bg-blue-600 hover:text-white cursor-pointer"
                            @click="emit('detail', e.id)"
                          >
                            Detail
                          </button>
                          <div class="flex items-center gap-2">
                            <button
                              v-if="e.susulan && bolehKelola && bolehUjianIni(e)"
                              type="button"
                              class="min-h-8 px-1.5 text-xs font-bold text-slate-600 hover:text-[#1B5FD9] hover:underline cursor-pointer"
                              @click="emit('edit-susulan', e)"
                            >
                              Ubah
                            </button>
                            <button
                              v-if="e.susulan && bolehKelola && bolehUjianIni(e)"
                              type="button"
                              class="min-h-8 rounded-md px-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 hover:underline cursor-pointer"
                              @click="emit('remove-susulan', e)"
                            >
                              Hapus
                            </button>
                            <button v-if="e.susulanTambahan && bolehKelola" type="button" class="min-h-8 px-1.5 text-xs font-bold text-slate-600 hover:text-[#1B5FD9] hover:underline cursor-pointer" @click="emit('edit-tambahan', e)">Ubah Sesi</button>
                            <button v-if="e.susulanTambahan && bolehKelola" type="button" class="min-h-8 rounded-md px-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 hover:underline cursor-pointer" @click="emit('remove-tambahan', e)">Hapus Sesi</button>
                            <button
                              v-if="!e.susulan && !e.susulanTambahan && bolehKelola && bolehUjianIni(e)"
                              type="button"
                              class="min-h-8 px-1.5 text-xs font-bold text-slate-600 hover:text-[#1B5FD9] hover:underline cursor-pointer"
                              @click="emit('edit', e)"
                            >
                              Ubah
                            </button>
                            <button
                              v-if="!e.susulan && !e.susulanTambahan && bolehKelola && bolehUjianIni(e) && e.status !== 'Terjadwal'"
                              type="button"
                              class="min-h-8 px-1.5 text-xs font-bold text-[#B54708] hover:underline cursor-pointer"
                              @click="emit('susulan', e)"
                            >
                              Jam Tambahan
                            </button>
                            <button
                              v-if="!e.susulan && !e.susulanTambahan && bolehHapus && bolehUjianIni(e)"
                              type="button"
                              class="min-h-8 rounded-md px-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 hover:underline cursor-pointer"
                              @click="emit('remove', e)"
                            >
                              Hapus
                            </button>
                          </div>
                        </div>
                      </article>
                    </div>
                  </div>
                </template>
              </div>
            </div>
          </template>
        </div>
      </section>
    </template>

    <div v-else class="rounded-2xl border border-[#E7EBF2] bg-white p-8 text-center text-xs text-slate-500 shadow-xs">
      Tidak ada jadwal yang cocok dengan filter atau pencarian saat ini.
    </div>
  </div>
</template>
