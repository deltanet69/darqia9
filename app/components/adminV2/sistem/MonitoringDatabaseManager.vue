<script setup lang="ts">
// Monitoring Database — Supabase self-hosted di VPS.
// Data dari /api/admin/monitoring-db (file JSON collector di VPS, cron tiap menit).
// Polling 10 detik hanya selama halaman ini dibuka; khusus pemegang izin modul.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

interface Kontainer { nama: string; label: string; status: string; ramMb: number; batasMb: number; cpu: number }
interface Titik { t: string; epoch?: number; ramDbMb: number; cpuDb: number; koneksi: number }
interface DataMon {
  tersedia: boolean
  diperbarui?: string
  db?: { ukuran: string; koneksi: number; koneksiAktif: number; batasKoneksi: number; cacheHit: number; transaksi: number }
  kontainer?: Kontainer[]
  koneksiPerLayanan?: Array<{ layanan: string; koneksi: number; aktif: number }>
  queryLambat?: Array<{ waktu: string; durasiMs: number; query: string }>
  riwayat?: Titik[]
  backupTerakhir?: string
}

const data = ref<DataMon | null>(null)
const memuat = ref(true)
const galat = ref('')
let timer: ReturnType<typeof setInterval> | null = null

const muat = async () => {
  try {
    data.value = await $fetch<DataMon>('/api/admin/monitoring-db')
    galat.value = ''
  } catch (e: any) {
    galat.value = e?.data?.statusMessage || e?.statusMessage || 'Gagal memuat data monitoring.'
  } finally {
    memuat.value = false
  }
}
onMounted(() => { void muat(); timer = setInterval(() => void muat(), 5000) })

const rentang = ref(60)
const pilihanRentang = [5, 10, 15, 30, 60]
onBeforeUnmount(() => { if (timer) clearInterval(timer) })

const dbKontainer = computed(() => data.value?.kontainer?.find(k => k.nama === 'supabase-db'))
const semuaSehat = computed(() => !!data.value?.kontainer?.length && data.value.kontainer.every(k => k.status === 'healthy'))
const persen = (a: number, b: number) => b > 0 ? Math.min(100, Math.round(a / b * 100)) : 0
const angka = (n?: number) => (n ?? 0).toLocaleString('id-ID')
const desimal = (n?: number) => (n ?? 0).toFixed(1).replace('.', ',')

const titikRentang = computed<Titik[]>(() => {
  const semua = data.value?.riwayat || []
  const akhir = semua[semua.length - 1]?.epoch || 0
  return akhir
    ? semua.filter(t => (t.epoch || 0) >= akhir - rentang.value * 60)
    : semua.slice(-rentang.value)
})
const skala = (nilai: number[], minimum: number, langkah: number) =>
  Math.max(minimum, Math.ceil(Math.max(...nilai, 0) * 1.25 / langkah) * langkah)
const maksRam = computed(() => skala(titikRentang.value.map(t => t.ramDbMb), 500, 100))
const maksCpu = computed(() => skala(titikRentang.value.map(t => t.cpuDb), 10, 5))
const labelRam = computed(() => [0, 0.25, 0.5, 0.75, 1].map(f => Math.round(maksRam.value * f)))
const labelCpu = computed(() => [0, 0.25, 0.5, 0.75, 1].map(f => Math.round(maksCpu.value * f)))

const posisi = (t: Titik) => {
  const semua = data.value?.riwayat || []
  const akhir = semua[semua.length - 1]?.epoch || 0
  const awal = akhir - rentang.value * 60
  const x = akhir && t.epoch ? Math.max(0, Math.min(100, (t.epoch - awal) / (rentang.value * 60) * 100)) : 100
  return {
    x,
    yRam: 100 - Math.min(1, t.ramDbMb / maksRam.value) * 100,
    yCpu: 100 - Math.min(1, t.cpuDb / maksCpu.value) * 100
  }
}
const garis = (ambil: (p: ReturnType<typeof posisi>) => number) =>
  titikRentang.value.map(t => `${posisi(t).x.toFixed(2)},${ambil(posisi(t)).toFixed(2)}`).join(' ')
const garisRam = computed(() => garis(p => p.yRam))
const garisCpu = computed(() => garis(p => p.yCpu))
const areaRam = computed(() => {
  const r = titikRentang.value
  if (r.length < 2) return ''
  return `${posisi(r[0]).x.toFixed(2)},100 ${garisRam.value} ${posisi(r[r.length - 1]).x.toFixed(2)},100`
})

const ringkas = (ambil: (t: Titik) => number) => {
  const v = titikRentang.value.map(ambil)
  if (!v.length) return { kini: 0, maks: 0, rata: 0 }
  return { kini: v[v.length - 1], maks: Math.max(...v), rata: v.reduce((a, b) => a + b, 0) / v.length }
}
const ringkasRam = computed(() => ringkas(t => t.ramDbMb))
const ringkasCpu = computed(() => ringkas(t => t.cpuDb))

const labelWaktu = computed(() => {
  const r = titikRentang.value
  if (!r.length) return []
  const akhir = r[r.length - 1].epoch || 0
  return [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const e = akhir - rentang.value * 60 * (1 - f)
    return new Date(e * 1000).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false })
  })
})

const sorot = ref<number | null>(null)
const titikSorot = computed(() => sorot.value === null ? null : titikRentang.value[sorot.value] || null)
const gerakSorot = (e: MouseEvent) => {
  const r = titikRentang.value
  if (!r.length) return
  const kotak = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const persenX = (e.clientX - kotak.left) / kotak.width * 100
  let terdekat = 0
  let jarak = Infinity
  r.forEach((t, i) => {
    const d = Math.abs(posisi(t).x - persenX)
    if (d < jarak) { jarak = d; terdekat = i }
  })
  sorot.value = terdekat
}
</script>

<template>
  <div class="min-w-0">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 class="text-[22px] leading-7 font-semibold text-blue-950">Monitoring Database</h1>
        <p class="mt-1 text-[13px] text-slate-500">Supabase self-hosted di VPS · db.darqiaattaqwa.sch.id</p>
      </div>
      <div class="flex items-center gap-3">
        <span v-if="data?.tersedia" class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-medium" :class="semuaSehat ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'">
          <span class="h-1.5 w-1.5 rounded-full bg-current" />
          {{ semuaSehat ? 'Semua container sehat' : 'Ada container tidak sehat' }}
        </span>
        <span v-if="data?.diperbarui" class="text-[12.5px] text-slate-500">update {{ data.diperbarui }}</span>
        <button type="button" class="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12.5px] font-medium text-slate-700 transition hover:border-[#175cd3] hover:text-[#175cd3]" @click="muat">Segarkan</button>
      </div>
    </div>

    <div v-if="memuat" class="mt-6 rounded-2xl border border-slate-200 bg-white p-6 text-[13px] text-slate-500">Memuat data monitoring…</div>
    <div v-else-if="galat" class="mt-6 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-[13px] text-rose-700">{{ galat }}</div>
    <div v-else-if="!data?.tersedia" class="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
      <p class="text-[14px] font-medium text-slate-800">Data monitoring belum tersedia di server ini.</p>
      <p class="mt-1 text-[13px] text-slate-500">Collector di VPS belum menulis file monitoring, atau halaman ini dibuka di lingkungan dev. Di VPS produksi data muncul otomatis tiap menit.</p>
    </div>

    <template v-else>
      <div class="mt-5 grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
        <div class="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5">
          <p class="truncate text-[12px] text-slate-500">RAM Database</p>
          <p class="mt-1 text-[19px] font-semibold text-slate-900">{{ angka(dbKontainer?.ramMb) }} MB</p>
          <p class="text-[12px] text-slate-500">dari batas {{ angka(dbKontainer?.batasMb) }} MB</p>
        </div>
        <div class="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5">
          <p class="truncate text-[12px] text-slate-500">CPU Database</p>
          <p class="mt-1 text-[19px] font-semibold text-slate-900">{{ desimal(dbKontainer?.cpu) }}%</p>
          <p class="text-[12px] text-slate-500">2 vCPU VPS</p>
        </div>
        <div class="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5">
          <p class="truncate text-[12px] text-slate-500">Koneksi</p>
          <p class="mt-1 text-[19px] font-semibold text-slate-900">{{ angka(data.db?.koneksi) }}</p>
          <p class="text-[12px] text-slate-500">{{ angka(data.db?.koneksiAktif) }} aktif · batas {{ angka(data.db?.batasKoneksi) }}</p>
        </div>
        <div class="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5">
          <p class="truncate text-[12px] text-slate-500">Cache Hit</p>
          <p class="mt-1 text-[19px] font-semibold text-slate-900">{{ desimal(data.db?.cacheHit) }}%</p>
          <p class="text-[12px] text-slate-500">shared_buffers 2 GB</p>
        </div>
        <div class="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5">
          <p class="truncate text-[12px] text-slate-500">Ukuran Database</p>
          <p class="mt-1 text-[19px] font-semibold text-slate-900">{{ data.db?.ukuran || '—' }}</p>
          <p class="text-[12px] text-slate-500">{{ angka(data.db?.transaksi) }} transaksi</p>
        </div>
        <div class="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5">
          <p class="truncate text-[12px] text-slate-500">Backup Terakhir</p>
          <p class="mt-1 truncate text-[19px] font-semibold text-slate-900">{{ data.backupTerakhir || '—' }}</p>
          <p class="text-[12px] text-slate-500">harian 02.00 · 14 hari</p>
        </div>
      </div>

      <div class="mt-2.5 grid min-w-0 gap-2.5 xl:grid-cols-[1.6fr_1fr]">
        <section class="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 class="text-[14.5px] font-semibold text-slate-900">Memory &amp; CPU Database</h2>
              <p class="mb-2.5 text-[12.5px] text-slate-500">{{ rentang }} menit terakhir · titik tiap 10 detik</p>
            </div>
            <div class="flex overflow-hidden rounded-lg border border-slate-200">
              <button v-for="p in pilihanRentang" :key="p" type="button" class="px-2.5 py-1 text-[12px] font-medium transition" :class="rentang === p ? 'bg-[#175cd3] text-white' : 'bg-white text-slate-600 hover:bg-slate-50'" @click="rentang = p">{{ p }}m</button>
            </div>
          </div>
          <div class="mb-3 grid grid-cols-2 gap-2.5">
            <div class="rounded-lg bg-blue-50 px-3 py-2">
              <p class="text-[12px] font-medium text-[#175cd3]">RAM Database</p>
              <p class="text-[13px] text-slate-700">kini <b class="font-semibold text-slate-900">{{ angka(ringkasRam.kini) }} MB</b> · puncak {{ angka(ringkasRam.maks) }} MB · rata-rata {{ angka(Math.round(ringkasRam.rata)) }} MB</p>
            </div>
            <div class="rounded-lg bg-emerald-50 px-3 py-2">
              <p class="text-[12px] font-medium text-emerald-700">CPU Database</p>
              <p class="text-[13px] text-slate-700">kini <b class="font-semibold text-slate-900">{{ desimal(ringkasCpu.kini) }}%</b> · puncak {{ desimal(ringkasCpu.maks) }}% · rata-rata {{ desimal(ringkasCpu.rata) }}%</p>
            </div>
          </div>

          <div class="flex min-w-0">
            <div class="flex w-11 shrink-0 flex-col justify-between py-0 pr-1.5 text-right text-[11px] leading-none text-[#175cd3]">
              <span v-for="v in [...labelRam].reverse()" :key="'r' + v">{{ v }}</span>
            </div>
            <div class="relative h-[260px] min-w-0 flex-1 cursor-crosshair" @mousemove="gerakSorot" @mouseleave="sorot = null">
              <svg viewBox="0 0 100 100" class="block h-full w-full" preserveAspectRatio="none" aria-hidden="true">
                <line v-for="f in [0, 25, 50, 75, 100]" :key="f" x1="0" :y1="f" x2="100" :y2="f" stroke="#eaecf0" stroke-width="0.3" vector-effect="non-scaling-stroke" />
                <polygon v-if="areaRam" :points="areaRam" fill="#175cd3" opacity="0.08" />
                <polyline v-if="garisRam" :points="garisRam" fill="none" stroke="#175cd3" stroke-width="2" vector-effect="non-scaling-stroke" />
                <polyline v-if="garisCpu" :points="garisCpu" fill="none" stroke="#12b76a" stroke-width="2" vector-effect="non-scaling-stroke" />
                <line v-if="titikSorot" :x1="posisi(titikSorot).x" y1="0" :x2="posisi(titikSorot).x" y2="100" stroke="#98a2b3" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" />
              </svg>
              <template v-if="titikSorot">
                <span class="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#175cd3] shadow" :style="{ left: posisi(titikSorot).x + '%', top: posisi(titikSorot).yRam + '%' }" />
                <span class="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#12b76a] shadow" :style="{ left: posisi(titikSorot).x + '%', top: posisi(titikSorot).yCpu + '%' }" />
                <div class="pointer-events-none absolute top-2 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-[12px] leading-5 text-white shadow-lg" :style="{ left: Math.min(88, Math.max(12, posisi(titikSorot).x)) + '%' }">
                  <p class="font-medium">{{ titikSorot.t }} WIB</p>
                  <p><span class="mr-1 inline-block h-2 w-2 rounded-[2px] bg-[#84adff]" />RAM {{ angka(titikSorot.ramDbMb) }} MB</p>
                  <p><span class="mr-1 inline-block h-2 w-2 rounded-[2px] bg-[#32d583]" />CPU {{ desimal(titikSorot.cpuDb) }}% · {{ titikSorot.koneksi }} koneksi</p>
                </div>
              </template>
            </div>
            <div class="flex w-9 shrink-0 flex-col justify-between py-0 pl-1.5 text-[11px] leading-none text-emerald-700">
              <span v-for="v in [...labelCpu].reverse()" :key="'c' + v">{{ v }}%</span>
            </div>
          </div>
          <div class="ml-11 mr-9 mt-1.5 flex justify-between text-[11px] text-slate-500">
            <span v-for="(w, i) in labelWaktu" :key="i">{{ w }}</span>
          </div>
          <div class="mt-2 flex flex-wrap gap-4 text-[12px] text-slate-500">
            <span><span class="mr-1 inline-block h-2 w-2 rounded-[2px] bg-[#175cd3]" />RAM terpakai — skala kiri (MB), batas container {{ angka(dbKontainer?.batasMb) }} MB</span>
            <span><span class="mr-1 inline-block h-2 w-2 rounded-[2px] bg-[#12b76a]" />CPU — skala kanan (%)</span>
            <span>Arahkan kursor ke grafik untuk nilai per waktu</span>
          </div>
        </section>

        <section class="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
          <h2 class="text-[14.5px] font-semibold text-slate-900">Koneksi per Layanan</h2>
          <p class="mb-2.5 text-[12.5px] text-slate-500">Siapa yang lagi pegang koneksi ke Postgres</p>
          <div class="min-w-0 overflow-x-auto">
            <table class="w-full border-collapse text-[13px]">
              <thead><tr class="border-b border-slate-200 text-left text-[12px] font-medium text-slate-500">
                <th class="px-2 py-1.5 font-medium">Layanan</th><th class="px-2 py-1.5 text-right font-medium">Koneksi</th><th class="px-2 py-1.5 text-right font-medium">Aktif</th>
              </tr></thead>
              <tbody>
                <tr v-for="k in data.koneksiPerLayanan || []" :key="k.layanan" class="border-b border-slate-100 last:border-0">
                  <td class="whitespace-nowrap px-2 py-1.5">{{ k.layanan }}</td>
                  <td class="px-2 py-1.5 text-right tabular-nums">{{ k.koneksi }}</td>
                  <td class="px-2 py-1.5 text-right tabular-nums">{{ k.aktif }}</td>
                </tr>
                <tr v-if="!(data.koneksiPerLayanan || []).length"><td colspan="3" class="px-2 py-2 text-slate-500">Tidak ada koneksi tercatat.</td></tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section class="mt-2.5 min-w-0 rounded-xl border border-slate-200 bg-white p-4">
        <h2 class="text-[14.5px] font-semibold text-slate-900">Container Supabase</h2>
        <p class="mb-2.5 text-[12.5px] text-slate-500">Status, RAM, dan CPU tiap layanan</p>
        <div class="min-w-0 overflow-x-auto">
          <table class="w-full border-collapse text-[13px]">
            <thead><tr class="border-b border-slate-200 text-left text-[12px] font-medium text-slate-500">
              <th class="px-2 py-1.5 font-medium">Layanan</th><th class="px-2 py-1.5 font-medium">Status</th>
              <th class="px-2 py-1.5 text-right font-medium">RAM</th><th class="w-[130px] px-2 py-1.5" />
              <th class="px-2 py-1.5 text-right font-medium">CPU</th>
            </tr></thead>
            <tbody>
              <tr v-for="k in data.kontainer || []" :key="k.nama" class="border-b border-slate-100 last:border-0">
                <td class="whitespace-nowrap px-2 py-1.5">{{ k.label }}</td>
                <td class="whitespace-nowrap px-2 py-1.5">
                  <span class="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-medium" :class="k.status === 'healthy' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'">
                    <span class="h-1.5 w-1.5 rounded-full bg-current" />{{ k.status === 'healthy' ? 'sehat' : k.status }}
                  </span>
                </td>
                <td class="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{{ angka(k.ramMb) }} / {{ angka(k.batasMb) }} MB</td>
                <td class="px-2 py-1.5"><div class="h-[5px] min-w-[70px] overflow-hidden rounded-full bg-slate-100"><div class="h-full rounded-full bg-[#175cd3]" :style="{ width: persen(k.ramMb, k.batasMb) + '%' }" /></div></td>
                <td class="px-2 py-1.5 text-right tabular-nums">{{ desimal(k.cpu) }}%</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="mt-2.5 min-w-0 rounded-xl border border-slate-200 bg-white p-4">
        <h2 class="text-[14.5px] font-semibold text-slate-900">Query Aktif Terlama</h2>
        <p class="mb-2.5 text-[12.5px] text-slate-500">Query yang sedang berjalan di atas 1 detik saat data diambil</p>
        <div class="min-w-0 overflow-x-auto">
          <table class="w-full border-collapse text-[13px]">
            <thead><tr class="border-b border-slate-200 text-left text-[12px] font-medium text-slate-500">
              <th class="px-2 py-1.5 text-right font-medium">Durasi</th><th class="px-2 py-1.5 font-medium">Query</th>
            </tr></thead>
            <tbody>
              <tr v-for="(q, i) in data.queryLambat || []" :key="i" class="border-b border-slate-100 last:border-0">
                <td class="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{{ angka(q.durasiMs) }} ms</td>
                <td class="min-w-[220px] break-words px-2 py-1.5 font-mono text-[12.5px]">{{ q.query }}</td>
              </tr>
              <tr v-if="!(data.queryLambat || []).length"><td colspan="2" class="px-2 py-2 text-slate-500">Tidak ada query lambat yang sedang berjalan.</td></tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>
