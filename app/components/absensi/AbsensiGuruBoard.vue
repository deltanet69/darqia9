<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

// TV Absensi Guru — papan display seperti TV Absensi Siswa:
// jam realtime, statistik, dan kartu per guru (nama, jenjang/jabatan,
// jam masuk/keluar, status). Data ASLI dari /api/absensi/tv-guru
// (teachers + attendance), disegar tiap 15 detik.
interface GuruTv {
  id: string
  name: string
  nip: string
  grade: string
  position: string
  masuk: string | null
  keluar: string | null
  status: 'menunggu' | 'tepat' | 'terlambat' | 'alpa' | 'izin' | 'sakit'
}

const guru = ref<GuruTv[]>([])
const jam = ref('--:--:--')
const tanggalLine = ref('')
let clockTimer: any = null
let dataTimer: any = null

const stats = computed(() => {
  const total = guru.value.length
  const tepat = guru.value.filter(g => g.status === 'tepat').length
  const terlambat = guru.value.filter(g => g.status === 'terlambat').length
  const alpa = guru.value.filter(g => g.status === 'alpa').length
  const izinSakit = guru.value.filter(g => g.status === 'izin' || g.status === 'sakit').length
  const hadir = tepat + terlambat
  return { total, tepat, terlambat, alpa, izinSakit, hadir, pct: total ? Math.round((hadir / total) * 100) : 0 }
})

const urutan = computed(() => {
  const bobot: Record<string, number> = { tepat: 0, terlambat: 1, izin: 2, sakit: 2, menunggu: 3, alpa: 4 }
  return [...guru.value].sort((a, b) => (bobot[a.status] - bobot[b.status]) || a.name.localeCompare(b.name))
})

const pill = (st: GuruTv['status']) => {
  switch (st) {
    case 'tepat': return 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
    case 'terlambat': return 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
    case 'alpa': return 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
    case 'izin': return 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
    case 'sakit': return 'bg-violet-500/15 text-violet-300 border border-violet-500/30'
    default: return 'bg-transparent text-slate-400 border border-slate-700'
  }
}
const label = (st: GuruTv['status']) => ({ tepat: 'Tepat Waktu', terlambat: 'Terlambat', alpa: 'Alpa', izin: 'Izin', sakit: 'Sakit', menunggu: 'Menunggu' }[st])

const updateClock = () => {
  const now = new Date()
  jam.value = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(now).replace(/\./g, ':')
  tanggalLine.value = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now)
}

const muat = async () => {
  try {
    const res: any = await $fetch('/api/absensi/tv-guru')
    if (res && Array.isArray(res.teachers)) guru.value = res.teachers
  } catch { /* tampilkan data terakhir */ }
}

onMounted(() => {
  updateClock()
  clockTimer = setInterval(updateClock, 1000)
  void muat()
  dataTimer = setInterval(muat, 15000)
})
onBeforeUnmount(() => {
  if (clockTimer) clearInterval(clockTimer)
  if (dataTimer) clearInterval(dataTimer)
})
</script>

<template>
  <div class="h-screen max-h-screen overflow-hidden bg-[#040814] text-[#F4F7FD] font-sans antialiased p-3 sm:p-4 flex flex-col gap-3">
    <div class="max-w-[1920px] w-full mx-auto flex flex-col gap-3 flex-1 min-h-0">
      <!-- HEADER -->
      <div class="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/5 px-5 py-3.5">
        <div>
          <div class="text-[10px] font-bold tracking-[0.2em] text-blue-300 uppercase">Darqia 9 · Presensi Guru &amp; Staff</div>
          <h1 class="text-xl sm:text-2xl font-extrabold leading-tight">Absensi Guru Darqia Attaqwa</h1>
          <div class="text-[12px] text-slate-300 font-medium">{{ tanggalLine }}</div>
        </div>
        <div class="text-right shrink-0">
          <div class="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums">{{ jam }}</div>
          <div class="text-[11px] text-slate-300 font-medium">WIB · diperbarui otomatis</div>
        </div>
      </div>

      <!-- STATS -->
      <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div class="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
          <div class="text-[10.5px] font-bold text-slate-300 uppercase tracking-wider">Total Guru</div>
          <div class="text-[22px] font-extrabold mt-0.5">{{ stats.total }}</div>
        </div>
        <div class="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3">
          <div class="text-[10.5px] font-bold text-emerald-300 uppercase tracking-wider">Hadir</div>
          <div class="text-[22px] font-extrabold mt-0.5">{{ stats.hadir }} <span class="text-[13px] font-bold text-emerald-300">({{ stats.pct }}%)</span></div>
        </div>
        <div class="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
          <div class="text-[10.5px] font-bold text-slate-300 uppercase tracking-wider">Tepat Waktu</div>
          <div class="text-[22px] font-extrabold mt-0.5">{{ stats.tepat }}</div>
        </div>
        <div class="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
          <div class="text-[10.5px] font-bold text-slate-300 uppercase tracking-wider">Terlambat</div>
          <div class="text-[22px] font-extrabold mt-0.5">{{ stats.terlambat }}</div>
        </div>
        <div class="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
          <div class="text-[10.5px] font-bold text-slate-300 uppercase tracking-wider">Alpa / Izin / Sakit</div>
          <div class="text-[22px] font-extrabold mt-0.5">{{ stats.alpa }} / {{ stats.izinSakit }}</div>
        </div>
      </div>

      <!-- GRID GURU -->
      <div class="flex-1 min-h-0 overflow-y-auto rounded-2xl border border-white/10 bg-white/[0.03] p-3">
        <div v-if="!guru.length" class="h-full flex items-center justify-center text-slate-400 text-sm font-medium">Belum ada data guru aktif.</div>
        <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
          <div v-for="g in urutan" :key="g.id" class="rounded-xl border border-white/10 bg-[#0B1226] px-3.5 py-3 flex items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="font-bold text-[13.5px] truncate">{{ g.name }}</div>
              <div class="text-[11px] text-slate-400 font-medium truncate">{{ g.position }}<span v-if="g.grade"> · {{ g.grade }}</span><span v-if="g.nip"> · NIP {{ g.nip }}</span></div>
              <div class="text-[11px] text-slate-300 font-mono mt-0.5">Masuk {{ g.masuk || '--:--' }} · Pulang {{ g.keluar || '--:--' }}</div>
            </div>
            <span class="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0" :class="pill(g.status)">{{ label(g.status) }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
