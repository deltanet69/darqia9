<script setup lang="ts">
import { computed } from 'vue'
import AdminLineChart from '~/components/admin/AdminLineChart.vue'
import AdminDonutChart from '~/components/admin/AdminDonutChart.vue'
import AdminV2Icon from '../AdminV2Icon.vue'

interface Props {
  totalClasses: number
  loading?: boolean
  jenjang?: 'smp' | 'smk'
}

const props = withDefaults(defineProps<Props>(), {
  jenjang: 'smk'
})

const emit = defineEmits<{
  (e: 'go-daftar'): void
  (e: 'select-class', className: string): void
}>()

// Chart Data (Comparing Attendance vs Academic Score per Class)
const chartLabels = ['VII-A', 'VII-B', 'VIII-A', 'VIII-B', 'IX-A', 'IX-B', 'X RPL 1', 'X RPL 2', 'XI RPL 1', 'XI TKJ 1', 'XII RPL 1', 'XII TKJ 1']

const chartSeries = [
  { name: 'Kehadiran (%)', color: '#10B981', values: [94, 91, 95, 89, 96, 92, 94, 90, 95, 93, 97, 94] },
  { name: 'Rata-rata Nilai', color: '#1B5FD9', values: [84.2, 82.8, 85.1, 81.5, 86.4, 83.7, 85.5, 83.2, 86.9, 84.6, 88.3, 85.8] }
]

const rombelTooltipFooter = (i: number) => {
  const hadir = chartSeries[0]?.values[i]
  const nilai = chartSeries[1]?.values[i]
  if (hadir == null || nilai == null) return null
  const gap = hadir - nilai
  return { text: `Selisih kehadiran \u2212 nilai: ${gap.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} poin`, color: '#9FB3D9' }
}

// Donut Chart Segments (Major & Grade Distribution)
const donutSegments = [
  { label: 'RPL (SMK)', value: 140, color: '#1B5FD9' },
  { label: 'TKJ (SMK)', value: 70, color: '#6366F1' },
  { label: 'Kelas VII (SMP)', value: 70, color: '#10B981' },
  { label: 'Kelas VIII (SMP)', value: 70, color: '#F59E0B' },
  { label: 'Kelas IX (SMP)', value: 72, color: '#06B6D4' }
]

// Group Summary by Education Stage
const gradeGroupSummary = [
  {
    badge: 'SMK IT Attaqwa 9',
    title: 'Tingkat X, XI, XII (Kejuruan)',
    sub: 'Program RPL & Teknik Komputer Jaringan',
    classesCount: 6,
    totalStudents: 210,
    avgAttendance: 94.8,
    avgScore: 85.7,
    classList: ['X RPL 1', 'X RPL 2', 'XI RPL 1', 'XI TKJ 1', 'XII RPL 1', 'XII TKJ 1']
  },
  {
    badge: 'SMP IT Bina Cendekia',
    title: 'Tingkat VII & VIII (Menengah Pertama)',
    sub: 'Kurikulum IMTAQ & IPTEK Terpadu',
    classesCount: 4,
    totalStudents: 140,
    avgAttendance: 92.3,
    avgScore: 83.4,
    classList: ['VII-A', 'VII-B', 'VIII-A', 'VIII-B']
  },
  {
    badge: 'SMP IT Bina Cendekia',
    title: 'Tingkat IX (Tingkat Akhir SMP)',
    sub: 'Persiapan Ujian Akhir & SPMB Lanjutan',
    classesCount: 2,
    totalStudents: 72,
    avgAttendance: 94.0,
    avgScore: 85.1,
    classList: ['IX-A', 'IX-B']
  }
]
</script>

<template>
  <div class="space-y-6">
    <!-- 4 KARTU KPI EXECUTIVE OVERVIEW KELAS (SESUAI LUXURY CARD STYLING) -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <!-- KPI 1: Total Rombel Kelas (HERO BLUE/GREEN GRADIENT) -->
      <section
        class="rounded-[20px] p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-12px_rgba(27,95,217,0.3)] flex flex-col justify-between text-white transition-all min-h-[155px] relative overflow-hidden"
        :class="jenjang === 'smp'
          ? 'bg-gradient-to-br from-[#16A34A] via-[#15803D] to-[#14532D]'
          : 'bg-gradient-to-br from-[#1B5FD9] via-[#1651bd] to-[#0A2A5C]'"
      >
        <!-- Watermark Shield Icon -->
        <div class="absolute -right-5 -bottom-5 w-28 h-28 opacity-10 pointer-events-none text-white">
          <AdminV2Icon name="shield" :size="112" />
        </div>

        <div class="relative z-10">
          <div class="flex items-start justify-between gap-2">
            <span class="text-xs font-bold uppercase tracking-wider text-white/80">
              Total Rombel Kelas
            </span>
            <span class="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center text-white shrink-0">
              <AdminV2Icon name="layers" :size="16" />
            </span>
          </div>
          <div class="text-[26px] sm:text-[28px] font-black tracking-tight text-white mt-1.5 tabular-nums">
            {{ loading ? '…' : totalClasses }} Kelas
          </div>
        </div>

        <div class="relative z-10 pt-2 border-t border-white/15 mt-3 flex items-center justify-between text-xs text-white/80">
          <span class="font-medium">T.A 2026/2027 &middot; Semester Ganjil</span>
          <span class="text-[11px] font-bold bg-white/20 px-2 py-0.5 rounded-full text-white">100% Aktif</span>
        </div>
      </section>

      <!-- KPI 2: Total Kapasitas Siswa (WHITE CARD WITH EMERALD ACCENT) -->
      <section class="bg-white border border-[#E7EBF2] rounded-[20px] p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-12px_rgba(16,24,40,0.08)] hover:shadow-md transition-all flex flex-col justify-between min-h-[155px]">
        <div>
          <div class="flex items-start justify-between gap-2">
            <span class="text-xs font-bold uppercase tracking-wider text-slate-500">
              Total Kapasitas Siswa
            </span>
            <span class="w-8 h-8 rounded-xl bg-emerald-50 flex items-center justify-center text-[#12B76A] shrink-0">
              <AdminV2Icon name="users" :size="16" />
            </span>
          </div>
          <div class="text-[26px] sm:text-[28px] font-black tracking-tight text-emerald-700 mt-1.5 tabular-nums">
            422 Siswa
          </div>
        </div>

        <div class="pt-2 border-t border-slate-100 mt-3 flex items-center justify-between text-xs">
          <span class="text-slate-500 font-medium">241 Laki-laki &middot; 181 Perempuan</span>
          <span class="inline-flex items-center text-[11px] font-bold py-0.5 px-2 rounded-full text-[#12B76A] bg-[#E7F8F0]">
            98.5% Kuota
          </span>
        </div>
      </section>

      <!-- KPI 3: Wali Kelas Terisi (WHITE CARD WITH BLUE ACCENT) -->
      <section class="bg-white border border-[#E7EBF2] rounded-[20px] p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-12px_rgba(16,24,40,0.08)] hover:shadow-md transition-all flex flex-col justify-between min-h-[155px]">
        <div>
          <div class="flex items-start justify-between gap-2">
            <span class="text-xs font-bold uppercase tracking-wider text-slate-500">
              Wali Kelas Terisi
            </span>
            <span class="w-8 h-8 rounded-xl bg-blue-50 flex items-center justify-center text-[#1B5FD9] shrink-0">
              <AdminV2Icon name="user" :size="16" />
            </span>
          </div>
          <div class="text-[26px] sm:text-[28px] font-black tracking-tight text-[#1B5FD9] mt-1.5 tabular-nums">
            12 / 12 Guru
          </div>
        </div>

        <div class="pt-2 border-t border-slate-100 mt-3 flex items-center justify-between text-xs">
          <span class="text-slate-500 font-medium">Semua rombel punya wali</span>
          <span class="inline-flex items-center text-[11px] font-bold py-0.5 px-2 rounded-full text-blue-700 bg-blue-50">
            SK Terbit 100%
          </span>
        </div>
      </section>

      <!-- KPI 4: Rata-rata Kehadiran (WHITE CARD WITH PURPLE ACCENT) -->
      <section class="bg-white border border-[#E7EBF2] rounded-[20px] p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-12px_rgba(16,24,40,0.08)] hover:shadow-md transition-all flex flex-col justify-between min-h-[155px]">
        <div>
          <div class="flex items-start justify-between gap-2">
            <span class="text-xs font-bold uppercase tracking-wider text-slate-500">
              Rata-rata Kehadiran
            </span>
            <span class="w-8 h-8 rounded-xl bg-purple-50 flex items-center justify-center text-[#7C3AED] shrink-0">
              <AdminV2Icon name="clock" :size="16" />
            </span>
          </div>
          <div class="text-[26px] sm:text-[28px] font-black tracking-tight text-purple-700 mt-1.5 tabular-nums">
            94.2%
          </div>
        </div>

        <div class="pt-2 border-t border-slate-100 mt-3 flex items-center justify-between text-xs">
          <span class="text-slate-500 font-medium">Kehadiran harian terpantau</span>
          <span class="inline-flex items-center text-[11px] font-bold py-0.5 px-2 rounded-full text-purple-800 bg-purple-50 border border-purple-200">
            Status: Stabil
          </span>
        </div>
      </section>
    </div>

    <!-- Charts & Visualizations Row -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <!-- Attendance Trend Chart (2 Cols) -->
      <div class="lg:col-span-2 bg-white border border-[#E7EBF2] rounded-[20px] p-5 sm:p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-12px_rgba(16,24,40,0.08)] flex flex-col justify-between">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3.5 border-b border-[#F1F5F9]">
          <div>
            <div class="flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full bg-[#1B5FD9]" />
              <h3 class="text-sm font-extrabold text-[#101828] tracking-tight">Tingkat Kehadiran &amp; Rata-rata Nilai per Rombel</h3>
            </div>
            <p class="text-[11.5px] text-[#667085] mt-0.5">Komparasi performa kehadiran vs capaian akademik antar kelas</p>
          </div>
        </div>

        <!-- Line Chart Component -->
        <div class="py-3">
          <AdminLineChart
            :labels="chartLabels"
            :series="chartSeries"
            :y-format="(v) => `${Math.round(v)}`"
            :y-min="0"
            :y-max="100"
            :y-step="10"
            legend
            :tooltip-title="(i) => `Rombel ${chartLabels[i] ?? ''}`"
            :tooltip-sub="() => 'Kehadiran semester berjalan'"
            :tooltip-footer="rombelTooltipFooter"
          />
        </div>

        <div class="pt-3 border-t border-[#F1F5F9] grid grid-cols-3 gap-2 text-center text-xs">
          <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
            <span class="text-[11px] font-medium text-[#667085] block">Rombel Tertinggi</span>
            <b class="text-[#059669] font-mono text-sm font-bold">XII RPL 1 (97%)</b>
          </div>
          <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
            <span class="text-[11px] font-medium text-[#667085] block">Rata-rata Nilai Total</span>
            <b class="text-[#1B5FD9] font-mono text-sm font-bold">84.8 / 100</b>
          </div>
          <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
            <span class="text-[11px] font-medium text-[#667085] block">Rasio Gender L/P</span>
            <b class="text-[#101828] font-mono text-sm font-bold">57% : 43%</b>
          </div>
        </div>
      </div>

      <!-- Donut Composition Chart (1 Col) -->
      <div class="bg-white border border-[#E7EBF2] rounded-[20px] p-5 sm:p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-12px_rgba(16,24,40,0.08)] flex flex-col justify-between">
        <div class="pb-3.5 border-b border-[#F1F5F9]">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full bg-[#6366F1]" />
              <h3 class="text-sm font-extrabold text-[#101828] tracking-tight">Distribusi Jurusan &amp; Jenjang</h3>
            </div>
            <span class="text-xs font-mono font-bold text-[#667085]">Total: 422 Siswa</span>
          </div>
          <p class="text-[11.5px] text-[#667085] mt-0.5">Proporsi siswa per bidang keahlian</p>
        </div>

        <!-- Donut Chart -->
        <div class="py-3 flex flex-col items-center justify-center">
          <AdminDonutChart
            :segments="donutSegments"
            center-text="422"
            caption="Total Siswa"
          />
        </div>

        <!-- Legend Details -->
        <div class="space-y-1.5 pt-3 border-t border-[#F1F5F9] text-xs">
          <div
            v-for="seg in donutSegments"
            :key="seg.label"
            class="flex items-center justify-between py-1.5 px-2.5 rounded-xl hover:bg-slate-50 transition-colors"
          >
            <div class="flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full" :style="{ backgroundColor: seg.color }" />
              <span class="text-[#344054] font-medium">{{ seg.label }}</span>
            </div>
            <div class="flex items-center gap-2 font-mono">
              <b class="text-[#101828] font-bold">{{ seg.value }} Siswa</b>
              <span class="text-[11px] text-[#98A2B3]">({{ ((seg.value / 422) * 100).toFixed(1) }}%)</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Quick Class Grade Matrix (Bento Cards Preview) -->
    <div class="space-y-3.5">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-base font-extrabold text-[#101828] tracking-tight">Distribusi per Tingkat Pendidikan</h3>
          <p class="text-xs text-[#667085] mt-0.5">Ringkasan rombel dan capaian per tingkatan jenjang</p>
        </div>
        <button
          type="button"
          class="text-xs font-bold text-[#1B5FD9] hover:text-[#154EBC] flex items-center gap-1 transition-colors cursor-pointer"
          @click="emit('go-daftar')"
        >
          <span>Lihat Semua Rombel</span>
          <span>&rarr;</span>
        </button>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          v-for="grp in gradeGroupSummary"
          :key="grp.title"
          class="p-5 rounded-[20px] bg-white border border-[#E7EBF2] shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-12px_rgba(16,24,40,0.08)] hover:shadow-md hover:border-[#1B5FD9]/40 transition-all flex flex-col justify-between space-y-4"
        >
          <div class="flex items-start justify-between">
            <div>
              <span class="text-[10.5px] font-extrabold uppercase tracking-wider text-[#1B5FD9] block mb-0.5">{{ grp.badge }}</span>
              <h4 class="text-base font-extrabold text-[#101828]">{{ grp.title }}</h4>
              <p class="text-xs text-[#667085] mt-0.5 leading-relaxed">{{ grp.sub }}</p>
            </div>
            <span class="px-2.5 py-1 rounded-xl bg-[#EFF4FF] text-[#1B5FD9] font-bold text-xs flex items-center justify-center font-mono shrink-0">
              {{ grp.classesCount }} Rombel
            </span>
          </div>

          <div class="grid grid-cols-3 gap-2 bg-[#F8FAFC] border border-[#F1F5F9] p-3 rounded-xl text-center text-xs">
            <div>
              <b class="text-[#101828] font-mono font-bold block text-sm">{{ grp.totalStudents }}</b>
              <span class="text-[10.5px] text-[#667085]">Siswa</span>
            </div>
            <div>
              <b class="text-[#059669] font-mono font-bold block text-sm">{{ grp.avgAttendance }}%</b>
              <span class="text-[10.5px] text-[#667085]">Hadir</span>
            </div>
            <div>
              <b class="text-[#1B5FD9] font-mono font-bold block text-sm">{{ grp.avgScore }}</b>
              <span class="text-[10.5px] text-[#667085]">Nilai</span>
            </div>
          </div>

          <div class="flex flex-wrap gap-1.5 pt-1">
            <button
              v-for="cls in grp.classList"
              :key="cls"
              type="button"
              class="px-3 py-1.5 rounded-xl text-[12px] font-bold bg-[#EFF2F7] text-slate-700 hover:bg-[#1B5FD9] hover:text-white cursor-pointer transition-all shadow-2xs"
              @click="emit('select-class', cls)"
            >
              {{ cls }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
