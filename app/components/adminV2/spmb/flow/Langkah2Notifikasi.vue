<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { SpmbJenjangKey } from '~/composables/useSpmbAdmin'
import { JENIS_TEMPLATE, TAG_AKSES, TAG_TEMPLATE, type SpmbFlow, type Tpl, type WaLogRow } from '~/composables/useSpmbFlow'
import { FUNGSI_WA, dalamJamKirim, estimasiKirimWa, labelSumberWa, penjelasanGalatWa } from '~/utils/spmbFlowCore'
import PanelTahapAwal from './PanelTahapAwal.vue'

// Langkah 2 — Notifikasi WhatsApp dalam 3 tab (Template / Kirim WA / Log WA)
// supaya tidak menumpuk panjang ke bawah. Restruktur tampilan saja: logika
// kirim, antrean wa_outbox, dan log tetap di useSpmbFlow apa adanya.
const props = defineProps<{ flow: SpmbFlow, jenjang: SpmbJenjangKey }>()
const flow = props.flow
onMounted(() => { void flow.muatLog() })

const tab = ref<'template' | 'kirim' | 'log' | 'tahapawal'>('kirim')
const isiEl = ref<HTMLTextAreaElement | null>(null)

const warnaTpl = (t: Tpl) =>
  t.jenis === 'Pengingat' ? '#f59e0b'
    : t.jenis.startsWith('Alert') ? '#dc2626'
      : t.jenis.startsWith('Sistem') ? '#64748b'
        : '#2563eb'

const pill = {
  ok: 'bg-emerald-50 text-emerald-700',
  warn: 'bg-amber-50 text-amber-700',
  bad: 'bg-rose-50 text-rose-600',
  mut: 'bg-slate-100 text-slate-500',
  biru: 'bg-blue-50 text-[#123A7D]'
}
const pillAntrean = (k: string) => k === 'terkirim' ? pill.ok : k === 'gagal' ? pill.bad : k === 'batal' ? pill.mut : pill.warn
const labelAntrean = (k: string) => k === 'terkirim' ? 'Terkirim' : k === 'gagal' ? 'Gagal' : k === 'batal' ? 'Dibatalkan' : 'Dalam Antrean'
const ringkasJenis = (perJenis?: Record<string, number>) =>
  Object.entries(perJenis || {}).map(([label, n]) => `${label} ${n}×`).join(' · ')

// --- pagination bersama (client-side dari data yang sudah dimuat) ---
const nomorHalaman = (total: number, kini: number): Array<number | string> => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const set = [...new Set([1, 2, kini - 1, kini, kini + 1, total - 1, total].filter(n => n >= 1 && n <= total))].sort((a, b) => a - b)
  const out: Array<number | string> = []
  set.forEach((n, i) => { if (i && n - (set[i - 1] as number) > 1) out.push('…'); out.push(n) })
  return out
}
const kelasPg = (aktif: boolean) =>
  `min-w-9 rounded-lg border px-2.5 py-1.5 text-[13px] transition ${aktif ? 'border-[#123A7D] bg-[#123A7D] font-semibold text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`

// --- tab Kirim WA: pencarian + filter + pagination daftar calon ---
const FILTER_WA = [
  { id: 'semua', l: 'Semua' },
  { id: 'menunggu', l: 'Menunggu Verifikasi' },
  { id: 'belumtes', l: 'Belum Tes' },
  { id: 'diingatkan', l: 'Diingatkan tapi Belum Tes' },
  { id: 'belumwawancara', l: 'Belum Wawancara' },
  { id: 'terbayar', l: 'Terbayar' },
  { id: 'belumlunas', l: 'Lulus, Belum Lunas Tahap Awal' }
] as const
const cariWa = ref('')
const filterWa = ref<string>('semua')
const halamanWa = ref(1)
const perWa = ref(10)
watch([cariWa, filterWa, perWa], () => { halamanWa.value = 1 })

const barisTampil = computed(() => {
  const q = cariWa.value.trim().toLowerCase()
  return flow.baris.filter((b) => {
    if (filterWa.value === 'menunggu' && (b.bayar || b.ditolak)) return false
    if (filterWa.value === 'terbayar' && !b.bayar) return false
    if (filterWa.value === 'belumtes' && b.tes) return false
    if (filterWa.value === 'diingatkan' && (b.tes || (b.riw?.pengingat || 0) < 1)) return false
    if (filterWa.value === 'belumwawancara' && b.waw?.status === 'Selesai') return false
    if (filterWa.value === 'belumlunas' && (b.keputusan !== 'Lulus' || flow.keuMap[b.id]?.tahap1 === 'Lunas')) return false
    if (q && !`${b.r.s_nama} ${b.r.o_nama} ${b.id} ${b.r.o_hp}`.toLowerCase().includes(q)) return false
    return true
  })
})
const totalHalamanWa = computed(() => Math.max(1, Math.ceil(barisTampil.value.length / perWa.value)))
const halamanWaAman = computed(() => Math.min(halamanWa.value, totalHalamanWa.value))
const barisHalaman = computed(() =>
  barisTampil.value.slice((halamanWaAman.value - 1) * perWa.value, halamanWaAman.value * perWa.value))
const semuaHalamanTerpilih = computed(() =>
  barisHalaman.value.length > 0 && barisHalaman.value.every(b => flow.pilihWa.has(b.id)))
const toggleHalamanIni = (on: boolean) => barisHalaman.value.forEach(b => flow.toggleWa(b.id, on))
const pilihSemuaFilter = () => barisTampil.value.forEach(b => flow.toggleWa(b.id, true))
const gantiTemplateKirim = (id: string) => {
  const t = flow.templates.find(x => x.id === id)
  if (t) flow.pilihTpl(t)
}

// --- tab Log WA ---
const TAB_LOG = [
  { id: 'semua', l: 'Semua Log' }, { id: 'antre', l: 'Antrean' },
  { id: 'terkirim', l: 'Terkirim' }, { id: 'gagal', l: 'Gagal' }
] as const
const hitungTab = (id: string) => {
  const r = flow.logRingkas
  if (!r) return 0
  return id === 'semua' ? r.total : (r as any)[id] || 0
}
let cariTimer: ReturnType<typeof setTimeout> | undefined
const ketikCari = (v: string) => {
  clearTimeout(cariTimer)
  cariTimer = setTimeout(() => flow.cariLog(v), 400)
}
const sumberBaris = (r: WaLogRow) => [labelSumberWa(r.sumber), r.dikirimOleh].filter(Boolean).join(' · ')
const namaFungsi = (id: string) => FUNGSI_WA.find(f => f.id === id)?.nama || id

const halamanLog = ref(1)
const perLog = ref(10)
watch([perLog, () => flow.logTab, () => flow.logFungsi, () => flow.logTemplate, () => flow.logRentang, () => flow.logCari],
  () => { halamanLog.value = 1 })
const totalHalamanLog = computed(() => Math.max(1, Math.ceil(flow.logBaris.length / perLog.value)))
const halamanLogAman = computed(() => Math.min(halamanLog.value, totalHalamanLog.value))
// Baris halaman ini dikelompokkan per hari (urut server dipertahankan).
const logPerHari = computed(() => {
  const mulai = (halamanLogAman.value - 1) * perLog.value
  const potong = flow.logBaris.slice(mulai, mulai + perLog.value)
    .map((r, i) => ({ r, urut: mulai + i + 1 }))
  const grup: Array<{ hari: string, rows: typeof potong }> = []
  for (const item of potong) {
    const hari = labelHari(item.r.terkirim_at || item.r.dibuat_at)
    const g = grup[grup.length - 1]
    if (g && g.hari === hari) g.rows.push(item)
    else grup.push({ hari, rows: [item] })
  }
  return grup
})
function labelHari(iso: string | null | undefined): string {
  if (!iso) return 'Tanpa tanggal'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Tanpa tanggal'
  const teks = d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const hariIni = new Date(); hariIni.setHours(0, 0, 0, 0)
  const tgl = new Date(d); tgl.setHours(0, 0, 0, 0)
  const selisih = Math.round((hariIni.getTime() - tgl.getTime()) / 86400000)
  return selisih === 0 ? `Hari ini — ${teks}` : selisih === 1 ? `Kemarin — ${teks}` : teks
}
const jamSaja = (iso: string | null | undefined) => {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace(':', '.')
}
</script>

<template>
  <section class="min-w-0 rounded-2xl border border-slate-200 bg-white p-5">
    <h2 class="text-[17px] font-semibold">Notifikasi WhatsApp</h2>
    <p class="mt-1 text-[13.5px] text-slate-500">Pilih template, centang wali yang mau dikirimi. Pesan terkirim satu per satu (jeda 15–30 detik, pukul 06.00–21.00 WIB) supaya nomor sekolah aman dari banned.</p>

    <!-- statistik ringkas dari data yang sudah dimuat -->
    <div class="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
      <div class="rounded-xl border border-slate-200 px-3 py-2"><p class="text-xl font-semibold">{{ flow.templates.length }}</p><p class="text-xs text-slate-500">Template aktif</p></div>
      <div class="rounded-xl border border-slate-200 px-3 py-2"><p class="text-xl font-semibold">{{ flow.baris.length }}</p><p class="text-xs text-slate-500">Calon siswa {{ jenjang }}</p></div>
      <div class="rounded-xl border border-slate-200 px-3 py-2"><p class="text-xl font-semibold text-amber-600">{{ flow.logRingkas?.antre ?? 0 }}</p><p class="text-xs text-slate-500">WA dalam antrean</p></div>
      <div class="rounded-xl border border-slate-200 px-3 py-2"><p class="text-xl font-semibold text-rose-600">{{ flow.logRingkas?.gagal ?? 0 }}</p><p class="text-xs text-slate-500">WA gagal — perlu dicek</p></div>
    </div>

    <!-- tab utama -->
    <div class="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1.5 sm:grid-cols-4" role="tablist" aria-label="Bagian Notifikasi WA">
      <button type="button" role="tab" :aria-selected="tab === 'template'" class="min-w-0 rounded-xl px-3 py-2.5 text-left transition" :class="tab === 'template' ? 'bg-white shadow-sm' : 'hover:bg-white/60'" @click="tab = 'template'">
        <span class="flex items-center justify-between gap-2 text-sm font-semibold">1 · Template <span class="rounded-full px-2 py-0.5 text-xs font-medium" :class="tab === 'template' ? pill.biru : pill.mut">{{ flow.templates.length }}</span></span>
        <span class="mt-0.5 hidden text-xs font-normal text-slate-500 sm:block">Isi pesan, jarang diubah</span>
      </button>
      <button type="button" role="tab" :aria-selected="tab === 'kirim'" class="min-w-0 rounded-xl px-3 py-2.5 text-left transition" :class="tab === 'kirim' ? 'bg-white shadow-sm' : 'hover:bg-white/60'" @click="tab = 'kirim'">
        <span class="flex items-center justify-between gap-2 text-sm font-semibold">2 · Kirim WA <span class="rounded-full px-2 py-0.5 text-xs font-medium" :class="tab === 'kirim' ? pill.biru : pill.mut">{{ flow.baris.length }}</span></span>
        <span class="mt-0.5 hidden text-xs font-normal text-slate-500 sm:block">Pilih wali, lalu kirim</span>
      </button>
      <button type="button" role="tab" :aria-selected="tab === 'log'" class="min-w-0 rounded-xl px-3 py-2.5 text-left transition" :class="tab === 'log' ? 'bg-white shadow-sm' : 'hover:bg-white/60'" @click="tab = 'log'">
        <span class="flex items-center justify-between gap-2 text-sm font-semibold">3 · Log WA <span class="rounded-full px-2 py-0.5 text-xs font-medium" :class="tab === 'log' ? pill.biru : pill.mut">{{ flow.logRingkas?.total ?? flow.logTotal }}</span></span>
        <span class="mt-0.5 hidden text-xs font-normal text-slate-500 sm:block">Antrean, terkirim, gagal</span>
      </button>
      <button type="button" role="tab" :aria-selected="tab === 'tahapawal'" class="min-w-0 rounded-xl px-3 py-2.5 text-left transition" :class="tab === 'tahapawal' ? 'bg-white shadow-sm' : 'hover:bg-white/60'" @click="tab = 'tahapawal'">
        <span class="flex items-center justify-between gap-2 text-sm font-semibold">4 · Tahap Awal <span class="rounded-full px-2 py-0.5 text-xs font-medium" :class="tab === 'tahapawal' ? pill.biru : pill.mut">Setingan</span></span>
        <span class="mt-0.5 hidden text-xs font-normal text-slate-500 sm:block">Nominal, batas &amp; cara bayar</span>
      </button>
    </div>

    <!-- ===== TAB TEMPLATE ===== -->
    <div v-if="tab === 'template'" class="mt-5 grid min-w-0 items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <div class="min-w-0">
        <button
          v-for="t in flow.templates" :key="t.id" type="button"
          class="mb-2 flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm transition"
          :class="flow.tplPilihId === t.id ? 'border-[#123A7D] bg-blue-50' : 'border-slate-200 hover:border-slate-300'"
          @click="flow.pilihTpl(t)"
        >
          <span class="h-2.5 w-2.5 flex-none rounded-full" :style="{ background: warnaTpl(t) }" />
          <span class="min-w-0 flex-1">
            <span class="block truncate">{{ t.nama }}</span>
            <span class="block text-xs text-slate-500">{{ t.jenis }}</span>
          </span>
          <span class="flex-none rounded-full px-2 py-0.5 text-xs font-medium" :class="t.kunci ? pill.warn : pill.biru">{{ t.kunci ? 'Sistem' : 'Umum' }}</span>
          <span v-if="flow.tplPilihId === t.id" class="flex-none rounded-full bg-[#123A7D] px-2 py-0.5 text-xs font-medium text-white">Dipakai</span>
        </button>
        <button type="button" class="w-full rounded-xl border border-dashed border-slate-300 px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50" @click="flow.tplBaru()">+ Buat Template Baru</button>
        <p class="mt-2 text-xs text-slate-400">Template bertanda Sistem dipakai otomatis oleh tombol-tombol di Tes &amp; Wawancara dan Keputusan (kirim link tes, kabar hasil) — isinya tetap boleh diubah di sini.</p>
      </div>
      <div class="min-w-0">
        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label class="text-sm" for="spmb-tpl-nama">Nama Template</label>
            <input id="spmb-tpl-nama" v-model="flow.tplForm.nama" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Contoh: Pengingat Jadwal Tes">
          </div>
          <div>
            <label class="text-sm" for="spmb-tpl-jenis">Jenis</label>
            <select id="spmb-tpl-jenis" v-model="flow.tplForm.jenis" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option v-for="j in JENIS_TEMPLATE" :key="j">{{ j }}</option>
            </select>
          </div>
        </div>
        <p class="mt-3 text-sm font-medium">Isi Pesan <span class="font-normal text-slate-500">— klik tombol kode untuk menyisipkan data otomatis</span></p>
        <div class="mt-2 flex flex-wrap gap-1.5">
          <button
            v-for="tag in (['akses_portal', 'tahap_awal_lunas'].includes(flow.tplTerpilih?.kunci || '') ? [...TAG_TEMPLATE, ...TAG_AKSES] : TAG_TEMPLATE)" :key="tag" type="button"
            class="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 font-mono text-xs text-[#123A7D] transition hover:bg-blue-100"
            @click="flow.sisipTag(tag, isiEl)"
          >{{ tag }}</button>
        </div>
        <textarea ref="isiEl" v-model="flow.tplForm.isi" rows="8" aria-label="Isi pesan" class="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <div class="mt-2 flex flex-wrap gap-2">
          <button type="button" class="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1D4FD0]" @click="flow.simpanTpl()">Simpan Template</button>
          <button v-if="flow.tplTerpilih && !flow.tplTerpilih.kunci" type="button" class="rounded-lg border border-rose-200 px-4 py-2 text-sm font-medium text-rose-600 transition hover:bg-rose-50" @click="flow.hapusTpl()">Hapus Template</button>
        </div>
      </div>
    </div>

    <!-- ===== TAB KIRIM WA ===== -->
    <div v-else-if="tab === 'kirim'" class="mt-5 min-w-0">
      <div class="flex flex-wrap gap-2">
        <div class="min-w-0 basis-64">
          <label class="text-sm" for="spmb-wa-template">Template yang dikirim</label>
          <select id="spmb-wa-template" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" :value="flow.tplPilihId || ''" @change="gantiTemplateKirim(($event.target as HTMLSelectElement).value)">
            <option value="" disabled>Template baru — simpan dulu di tab Template</option>
            <option v-for="t in flow.templates" :key="t.id" :value="t.id">{{ t.nama }}</option>
          </select>
        </div>
        <div class="min-w-0 flex-1 basis-56">
          <label class="text-sm" for="spmb-wa-cari">Cari anak / wali / no. pendaftaran</label>
          <input id="spmb-wa-cari" v-model="cariWa" type="search" placeholder="Ketik nama…" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
        </div>
      </div>
      <p v-if="flow.tplBerubah" class="mt-2 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700">Isi template sudah diubah tapi belum disimpan — yang terkirim adalah versi yang tersimpan. <button type="button" class="font-semibold underline" @click="tab = 'template'">Buka tab Template untuk menyimpan</button></p>

      <div class="mt-3 flex flex-wrap items-center gap-1.5">
        <button
          v-for="f in FILTER_WA" :key="f.id" type="button"
          class="rounded-full border px-3 py-1.5 text-xs font-medium transition"
          :class="filterWa === f.id ? 'border-[#123A7D] bg-[#123A7D] text-white' : f.id === 'diingatkan' ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'"
          @click="filterWa = f.id"
        >{{ f.l }}</button>
      </div>

      <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
        <label class="flex items-center gap-2">
          <input type="checkbox" class="h-4 w-4 accent-[#123A7D]" :checked="semuaHalamanTerpilih" @change="toggleHalamanIni(($event.target as HTMLInputElement).checked)">
          Pilih semua di halaman ini
        </label>
        <button type="button" class="font-medium text-[#2563EB] disabled:opacity-50" :disabled="!barisTampil.length" @click="pilihSemuaFilter">Pilih semua hasil filter ({{ barisTampil.length }})</button>
        <span class="text-slate-500">{{ flow.pilihWa.size ? `${flow.pilihWa.size} wali terpilih (termasuk dari halaman lain)` : 'Belum ada yang dipilih' }}</span>
      </div>

      <div class="mt-2 min-w-0 overflow-x-auto rounded-xl border border-slate-200">
        <table class="tabel-kartu w-full min-w-[940px] text-left text-sm font-normal">
          <thead>
            <tr class="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <th class="w-10 px-3 py-2.5" />
              <th class="px-2 py-2.5 font-medium">Anak</th>
              <th class="px-2 py-2.5 font-medium">Wali &amp; WA</th>
              <th class="px-2 py-2.5 font-medium">Pendaftaran &amp; Berkas</th>
              <th class="px-2 py-2.5 font-medium">Tes &amp; Wawancara</th>
              <th class="px-3 py-2.5 font-medium">Riwayat WA</th>
              <th class="px-3 py-2.5 font-medium">Kartu Tes</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="b in barisHalaman" :key="b.id" class="border-t border-slate-100 align-top">
              <td class="px-3 py-3"><input type="checkbox" class="h-4 w-4 accent-[#123A7D]" :aria-label="`Pilih ${b.r.s_nama}`" :checked="flow.pilihWa.has(b.id)" @change="flow.toggleWa(b.id, ($event.target as HTMLInputElement).checked)"></td>
              <td data-label="Anak" class="px-2 py-3">
                {{ b.r.s_nama }}
                <span class="block text-xs text-slate-400">{{ b.id }} · Gel. {{ b.gel }}</span>
              </td>
              <td data-label="Wali &amp; WA" class="px-2 py-3">
                {{ b.r.o_nama }}
                <span class="block text-xs text-slate-400">{{ b.r.o_hp }}</span>
              </td>
              <td data-label="Pendaftaran" class="px-2 py-3">
                <span class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="b.bayar ? pill.ok : b.ditolak ? pill.bad : pill.warn">{{ b.bayar ? 'Terbayar' : b.ditolak ? 'Ditolak' : 'Menunggu Verifikasi' }}</span>
                <span class="mt-1 block text-xs text-slate-500">{{ b.berkas }}/5 berkas</span>
              </td>
              <td data-label="Tes &amp; Wawancara" class="px-2 py-3">
                <span class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="b.tes ? pill.ok : pill.bad">{{ b.tes ? `Sudah Tes · Skor ${b.tes.skor}` : 'Belum Tes' }}</span>
                <span class="mt-1 block">
                  <span class="inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="b.waw?.status === 'Selesai' ? pill.ok : pill.mut">{{ b.waw?.status === 'Selesai' ? `Sudah Wawancara · ${b.waw.skor ?? '—'}` : b.waw?.status === 'Terjadwal' ? 'Wawancara Terjadwal' : 'Belum Wawancara' }}</span>
                </span>
              </td>
              <td data-label="Riwayat WA" class="px-3 py-3 text-[13px]">
                <template v-if="b.riw && b.riw.total">
                  {{ b.riw.terakhirLabel }} · {{ flow.fmtWaktu(b.riw.terakhirWaktu) }}
                  <span v-if="ringkasJenis(b.riw.perJenis)" class="block text-xs text-slate-400">{{ ringkasJenis(b.riw.perJenis) }}</span>
                </template>
                <span v-else class="text-slate-400">Belum pernah dikirimi WA</span>
                <span v-if="!b.tes && (b.riw?.pengingat || 0) >= 1" class="mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pill.warn">Sudah diingatkan {{ b.riw?.pengingat }}× — belum tes juga</span>
              </td>
              <td class="px-3 py-3"><button type="button" class="whitespace-nowrap rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#1D4FD0]" @click="flow.cetakKartu([b.id], true)">Unduh Kartu</button></td>
            </tr>
            <tr v-if="!barisHalaman.length"><td colspan="7" class="px-4 py-8 text-center text-slate-400">{{ flow.baris.length ? 'Tidak ada calon yang cocok dengan pencarian/filter ini.' : `Belum ada pendaftar ${jenjang}.` }}</td></tr>
          </tbody>
        </table>
      </div>

      <!-- pagination daftar kirim -->
      <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-slate-500">
        <label class="flex items-center gap-2">Tampil
          <select v-model.number="perWa" aria-label="Baris per halaman" class="rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
            <option :value="10">10</option><option :value="20">20</option><option :value="50">50</option>
          </select> per halaman
        </label>
        <span>{{ barisTampil.length ? `Menampilkan ${(halamanWaAman - 1) * perWa + 1}–${Math.min(halamanWaAman * perWa, barisTampil.length)} dari ${barisTampil.length}` : 'Tidak ada data' }}</span>
        <span class="flex-1" />
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" :class="kelasPg(false)" :disabled="halamanWaAman <= 1" aria-label="Halaman sebelumnya" @click="halamanWa = halamanWaAman - 1">‹</button>
          <template v-for="(n, i) in nomorHalaman(totalHalamanWa, halamanWaAman)" :key="i">
            <span v-if="n === '…'" class="px-1">…</span>
            <button v-else type="button" :class="kelasPg(n === halamanWaAman)" @click="halamanWa = n as number">{{ n }}</button>
          </template>
          <button type="button" :class="kelasPg(false)" :disabled="halamanWaAman >= totalHalamanWa" aria-label="Halaman berikutnya" @click="halamanWa = halamanWaAman + 1">›</button>
        </div>
      </div>

      <!-- bar kirim melayang: centang lintas halaman tidak hilang -->
      <div v-if="flow.pilihWa.size" class="sticky bottom-3 z-20 mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg">
        <span class="min-w-0">Kirim <b>{{ flow.tplTerpilih?.nama || flow.tplForm.nama || 'template' }}</b> ke <b>{{ flow.pilihWa.size }} wali</b> · perkiraan {{ flow.estimasiWa }}</span>
        <span class="flex-1" />
        <button type="button" class="rounded-lg border border-white/30 px-3 py-2 font-medium transition hover:bg-white/10" @click="flow.pilihCepat('kosong')">Kosongkan</button>
        <button type="button" class="rounded-lg border border-white/30 px-3 py-2 font-medium transition hover:bg-white/10" @click="flow.cetakKartu([...flow.pilihWa])">Cetak Kartu Tes ({{ flow.pilihWa.size }})</button>
        <button type="button" :disabled="flow.sedangKirimTahapAwal" class="rounded-lg border border-amber-300/60 px-3 py-2 font-medium text-amber-100 transition hover:bg-white/10 disabled:opacity-50" @click="flow.kirimTahapAwal([...flow.pilihWa], 'tagihan')">Tagihan Tahap Awal</button>
        <button type="button" :disabled="flow.sedangKirimTahapAwal" class="rounded-lg border border-amber-300/60 px-3 py-2 font-medium text-amber-100 transition hover:bg-white/10 disabled:opacity-50" @click="flow.kirimTahapAwal([...flow.pilihWa], 'pengingat')">Pengingat Tahap Awal</button>
        <button type="button" :disabled="flow.mengirimWa" class="rounded-lg bg-[#128C4B] px-4 py-2 font-semibold transition hover:bg-[#0F7A41] disabled:opacity-50" @click="flow.kirimWa()">{{ flow.mengirimWa ? 'Memproses…' : `Kirim WA Sekarang (${flow.pilihWa.size})` }}</button>
      </div>
      <p v-else class="mt-3 text-xs text-slate-500">Centang penerima dulu — pilihan tidak hilang saat pindah halaman. Setelah klik Kirim, pesan masuk antrean dan dikirim otomatis satu per satu (jeda acak 15–30 detik, pukul 06.00–21.00 WIB).</p>
    </div>

    <!-- ===== TAB SETINGAN PEMBAYARAN TAHAP AWAL ===== -->
    <PanelTahapAwal v-else-if="tab === 'tahapawal'" :flow="flow" />

    <!-- ===== TAB LOG WA ===== -->
    <div v-else class="mt-5 min-w-0">
      <div class="flex flex-wrap items-center gap-2">
        <h3 class="text-[15px] font-semibold">Log &amp; Antrean WA</h3>
        <span class="rounded-full px-2.5 py-0.5 text-xs font-medium" :class="dalamJamKirim() ? pill.ok : pill.warn">{{ dalamJamKirim() ? 'Jam kirim aktif' : 'Menunggu jam kirim' }} · 06.00–21.00 WIB · jeda 15–30 dtk</span>
        <span class="flex-1" />
        <button type="button" :disabled="flow.logMemuat" class="text-xs font-medium text-[#2563EB] disabled:opacity-50" @click="flow.muatLog()">{{ flow.logMemuat ? 'Memuat…' : 'Segarkan' }}</button>
      </div>

      <div class="mt-3 flex flex-wrap gap-1.5">
        <button v-for="t in TAB_LOG" :key="t.id" type="button" class="rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition" :class="flow.logTab === t.id ? 'border-[#123A7D] bg-[#123A7D] text-white' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'" @click="flow.setLogTab(t.id)">{{ t.l }} <span class="font-normal opacity-75">({{ hitungTab(t.id) }})</span></button>
      </div>
      <div class="mt-2 flex min-w-0 gap-1.5 overflow-x-auto pb-1">
        <button type="button" class="flex-none rounded-full border px-3 py-1 text-[12.5px] transition" :class="flow.logFungsi === 'semua' ? 'border-blue-200 bg-blue-50 font-semibold text-[#123A7D]' : 'border-slate-200 bg-slate-50 text-slate-600'" @click="flow.setLogFungsi('semua')">Semua fungsi</button>
        <button v-for="f in FUNGSI_WA" :key="f.id" type="button" class="flex-none rounded-full border px-3 py-1 text-[12.5px] transition" :class="flow.logFungsi === f.id ? 'border-blue-200 bg-blue-50 font-semibold text-[#123A7D]' : 'border-slate-200 bg-slate-50 text-slate-600'" @click="flow.setLogFungsi(f.id)">{{ f.nama }}</button>
      </div>
      <div class="mt-2 flex flex-wrap gap-2">
        <input type="search" aria-label="Cari log WA" placeholder="Cari nama anak, no. pendaftaran, atau nomor WA…" class="min-w-0 flex-1 basis-52 rounded-lg border border-slate-300 px-3 py-2 text-sm" @input="ketikCari(($event.target as HTMLInputElement).value)">
        <select aria-label="Filter template" class="min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm" :value="flow.logTemplate" @change="flow.setLogTemplate(($event.target as HTMLSelectElement).value)">
          <option value="">Semua template</option>
          <option v-for="t in flow.logTemplateOpsi" :key="t.kunci" :value="t.kunci">{{ t.label }} ({{ t.total }})</option>
        </select>
        <select aria-label="Filter waktu" class="min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm" :value="flow.logRentang" @change="flow.setLogRentang(($event.target as HTMLSelectElement).value)">
          <option value="semua">Semua waktu</option>
          <option value="hari">Hari ini</option>
          <option value="7hari">7 hari terakhir</option>
        </select>
      </div>

      <!-- log terkelompok per hari, berhalaman -->
      <template v-for="g in logPerHari" :key="g.hari">
        <p class="mt-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{{ g.hari }}<span class="flex-1 border-t border-slate-200" /></p>
        <div class="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
          <div v-for="{ r, urut } in g.rows" :key="r.id" class="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
            <span v-if="flow.logTab === 'antre'" class="font-semibold text-amber-600">#{{ urut }}</span>
            <span class="w-12 flex-none text-xs text-slate-400">{{ jamSaja(r.terkirim_at || r.dibuat_at) }}</span>
            <span class="min-w-0">
              <span class="font-medium">{{ r.nama }}</span>
              <span class="block text-xs text-slate-400">{{ r.reg_id }} · {{ r.tujuan }}<template v-if="sumberBaris(r)"> · {{ sumberBaris(r) }}</template></span>
            </span>
            <span class="min-w-0">
              <span class="rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pill.biru">{{ r.label }}</span>
              <span class="block text-xs text-slate-400">{{ namaFungsi(r.fungsi) }}<template v-if="r.batchId"> · batch</template><template v-if="r.percobaan > 1"> · percobaan {{ r.percobaan }}×</template><template v-if="r.ulangDari"> · kirim ulang dari log #{{ r.ulangDari }}</template><template v-if="flow.logTab === 'antre'"> · masuk {{ flow.fmtWaktu(r.dibuat_at) }} · perkiraan terkirim {{ estimasiKirimWa(urut) }}{{ dalamJamKirim() ? '' : ' sesudah jam kirim dibuka' }}</template></span>
            </span>
            <span v-if="r.lampiranAda" class="rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pill.mut">lampiran</span>
            <span class="flex-1" />
            <span class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pillAntrean(r.keadaan)">{{ labelAntrean(r.keadaan) }}</span>
            <button type="button" class="rounded-lg border border-slate-200 px-3 py-1 text-[12.5px] font-semibold text-[#123A7D] transition hover:bg-slate-50" @click="flow.toggleIsiLog(r.id)">{{ flow.logIsiBuka.has(r.id) ? 'Tutup isi' : 'Lihat isi' }}</button>
            <button v-if="r.keadaan === 'gagal' && r.fungsi !== 'akses'" type="button" :disabled="flow.logUlangId === r.id" class="rounded-lg bg-[#128C4B] px-3 py-1 text-[12.5px] font-semibold text-white transition hover:bg-[#0F7A41] disabled:opacity-50" @click="flow.kirimUlangLog(r)">{{ flow.logUlangId === r.id ? 'Mengantrekan…' : 'Kirim ulang' }}</button>
            <div v-if="r.keadaan === 'gagal'" class="w-full rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-[12.5px] text-rose-900">
              <b>Kenapa gagal:</b> {{ penjelasanGalatWa(r.galat) }}
              <code v-if="r.galat" class="mt-1 block break-words text-[11.5px] text-rose-700">Detail teknis: {{ r.galat }}</code>
            </div>
            <pre v-if="flow.logIsiBuka.has(r.id)" class="w-full whitespace-pre-wrap break-words rounded-lg bg-slate-50 px-3 py-2 font-sans text-[12.5px] text-slate-600">{{ r.isi }}</pre>
          </div>
        </div>
      </template>
      <p v-if="!logPerHari.length" class="mt-3 rounded-xl border border-slate-200 px-4 py-6 text-center text-sm text-slate-400">
        {{ flow.logMemuat ? 'Memuat log WA…' : flow.logTab === 'antre' ? 'Antrean kosong — tidak ada pesan menunggu giliran. Di luar jam 06.00–21.00 WIB antrean menunggu jam kirim.' : 'Tidak ada log WA yang cocok dengan filter ini.' }}
      </p>

      <!-- pagination log -->
      <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-slate-500">
        <label class="flex items-center gap-2">Tampil
          <select v-model.number="perLog" aria-label="Log per halaman" class="rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
            <option :value="10">10</option><option :value="20">20</option><option :value="50">50</option>
          </select> per halaman
        </label>
        <span>{{ flow.logBaris.length ? `Menampilkan ${(halamanLogAman - 1) * perLog + 1}–${Math.min(halamanLogAman * perLog, flow.logBaris.length)} dari ${flow.logBaris.length} termuat` : 'Tidak ada data' }}<template v-if="flow.logTotal > flow.logBaris.length"> (total {{ flow.logTotal }} di server)</template></span>
        <span class="flex-1" />
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" :class="kelasPg(false)" :disabled="halamanLogAman <= 1" aria-label="Halaman log sebelumnya" @click="halamanLog = halamanLogAman - 1">‹</button>
          <template v-for="(n, i) in nomorHalaman(totalHalamanLog, halamanLogAman)" :key="i">
            <span v-if="n === '…'" class="px-1">…</span>
            <button v-else type="button" :class="kelasPg(n === halamanLogAman)" @click="halamanLog = n as number">{{ n }}</button>
          </template>
          <button type="button" :class="kelasPg(false)" :disabled="halamanLogAman >= totalHalamanLog" aria-label="Halaman log berikutnya" @click="halamanLog = halamanLogAman + 1">›</button>
        </div>
      </div>

      <button v-if="flow.logBaris.length < flow.logTotal" type="button" :disabled="flow.logMemuat" class="mt-3 w-full rounded-xl border border-dashed border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#123A7D] transition hover:bg-slate-50 disabled:opacity-50" @click="flow.muatLog(true)">
        {{ flow.logMemuat ? 'Memuat…' : `Muat 50 log berikutnya dari server (${flow.logBaris.length} dari ${flow.logTotal} termuat)` }}
      </button>
      <p class="mt-2 text-xs text-slate-400">Semua jalur WA SPMB tercatat di sini: pendaftaran otomatis, perubahan status, kirim massal, link tes, hasil, dan akses portal. Isi sensitif seperti kata sandi portal tetap disensor di log.</p>
    </div>
  </section>
</template>
