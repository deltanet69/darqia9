<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  hariTanggalIndonesia, saringRekapKehadiran,
  type FilterRekapKehadiran, type RaportSiswa, type RekapKehadiranSiswa,
  type StatusAbsen, type UrutRekapKehadiran
} from '~/composables/raportCore'

// Tab Rekap Kehadiran: rincian Sakit/Izin/Alpa per siswa dari Agenda
// Mengajar, angka sama persis rapor/leger. Bahasa desain Apple: satu
// permukaan putih, grouped list hairline, hierarki tipografi, warna
// status hanya pada kata/titik. Tetap terbaca guru senior: isi >=15px,
// subjudul >=14px, seluruh baris siswa bisa ditekan.
const props = defineProps<{
  siswa: RaportSiswa[]
  rekap: Record<string, RekapKehadiranSiswa>
  className: string
  loading: boolean
  error: string
}>()
const emit = defineEmits<{ (e: 'coba-lagi'): void }>()

const filter = ref<FilterRekapKehadiran>('semua')
const cari = ref('')
const urut = ref<UrutRekapKehadiran>('nama')
const terbuka = ref<Set<string>>(new Set())

const kosong: RekapKehadiranSiswa = {
  hari: { sakit: 0, izin: 0, alpa: 0 }, persen: { sakit: 0, izin: 0, alpa: 0 },
  rincian: [], perMapel: [], bersih: true
}
const daftar = computed(() => saringRekapKehadiran(
  props.siswa.map(s => ({ ...s, rekap: props.rekap[s.id] ?? kosong })),
  filter.value, cari.value, urut.value
))

const LABEL: Record<StatusAbsen, string> = { A: 'Alpa', S: 'Sakit', I: 'Izin' }
// Warna status Apple: hanya untuk kata dan titik, tanpa latar badge.
const WARNA_TEKS: Record<StatusAbsen, string> = {
  A: 'text-[#D70015]', S: 'text-[#B25000]', I: 'text-[#0066CC]'
}
const WARNA_TITIK: Record<StatusAbsen, string> = {
  A: 'bg-[#FF3B30]', S: 'bg-[#FF9500]', I: 'bg-[#007AFF]'
}
const FILTER: { nilai: FilterRekapKehadiran; label: string }[] = [
  { nilai: 'semua', label: 'Semua' },
  { nilai: 'alpa', label: 'Alpa' },
  { nilai: 'sakit', label: 'Sakit' },
  { nilai: 'izin', label: 'Izin' }
]

const alihBuka = (id: string) => {
  const baru = new Set(terbuka.value)
  if (baru.has(id)) baru.delete(id)
  else baru.add(id)
  terbuka.value = baru
}

// Ringkasan status satu baris tenang: hanya status yang ada, mis.
// "Alpa 1 · Sakit 2 hari". Persen tampil di kepala rincian.
const ringkasStatus = (r: RekapKehadiranSiswa) => ([
  { status: 'A' as StatusAbsen, hari: r.hari.alpa },
  { status: 'S' as StatusAbsen, hari: r.hari.sakit },
  { status: 'I' as StatusAbsen, hari: r.hari.izin }
].filter(x => x.hari > 0))

const persenStatus = (r: RekapKehadiranSiswa) => ringkasStatus(r)
  .map(x => `${LABEL[x.status]} ${x.hari} hari (${x.status === 'A' ? r.persen.alpa : x.status === 'S' ? r.persen.sakit : r.persen.izin}%)`)
  .join(' · ')

const perMapelTeks = (r: RekapKehadiranSiswa) => r.perMapel
  .map(m => `${m.mapel} ${[
    m.alpa ? `Alpa ${m.alpa}×` : '',
    m.sakit ? `Sakit ${m.sakit}×` : '',
    m.izin ? `Izin ${m.izin}×` : ''
  ].filter(Boolean).join(', ')}`)
  .join(' · ')

// Rincian ikut tersaring filter status: hanya hari yang memuat tanda
// status itu (tanda lain hari yang sama tetap ditampilkan sebagai catatan).
const rincianTampil = (r: RekapKehadiranSiswa) => filter.value === 'semua'
  ? r.rincian
  : r.rincian.filter(h => h.tanda.some(t => t.status === ({ alpa: 'A', sakit: 'S', izin: 'I' } as const)[filter.value as 'alpa' | 'sakit' | 'izin']))
</script>

<template>
  <section class="text-[15px] leading-normal text-[#1D1D1F]" aria-label="Rekap Kehadiran">
    <header class="px-1">
      <h2 class="text-[23px] font-semibold tracking-tight">
        Rekap Kehadiran
      </h2>
      <p class="text-[14px] text-[#6E6E73] mt-0.5">
        <template v-if="className">Kelas {{ className }} · </template>{{ siswa.length }} siswa · Sakit, Izin, dan Alpa dari Agenda Mengajar guru
      </p>
    </header>

    <div v-if="loading" class="mt-5 bg-white rounded-[18px] px-6 py-14 text-center">
      <p class="text-[16px] font-semibold">
        Memuat rekap kehadiran…
      </p>
      <p class="text-[14px] text-[#6E6E73] mt-1">
        Mohon tunggu sebentar.
      </p>
    </div>

    <div v-else-if="error" class="mt-5 bg-white rounded-[18px] px-6 py-12 text-center">
      <p class="text-[16px] font-semibold text-[#D70015]">
        Rekap kehadiran gagal dimuat
      </p>
      <p class="text-[14px] text-[#6E6E73] mt-1">
        {{ error }}
      </p>
      <button
        type="button"
        class="mt-3 min-h-[44px] px-4 text-[15px] font-medium text-[#0066CC] cursor-pointer"
        @click="emit('coba-lagi')"
      >
        Coba lagi
      </button>
    </div>

    <template v-else>
      <!-- Segmented control + pencarian, tanpa panel berkotak -->
      <div class="mt-5 flex flex-col gap-3">
        <div class="flex bg-[#F5F5F7] rounded-[10px] p-[2px]" role="group" aria-label="Saring status kehadiran">
          <button
            v-for="f in FILTER"
            :key="f.nilai"
            type="button"
            class="flex-1 min-h-[42px] rounded-[8px] text-[15px] cursor-pointer transition-colors"
            :class="filter === f.nilai
              ? 'bg-white font-semibold shadow-[0_1px_4px_rgba(0,0,0,0.10)]'
              : 'font-medium text-[#1D1D1F]'"
            :aria-pressed="filter === f.nilai"
            @click="filter = f.nilai"
          >
            {{ f.label }}
          </button>
        </div>
        <div class="flex items-center gap-2">
          <label class="relative flex-1 min-w-0">
            <svg class="absolute left-3.5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-[#86868B]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" /><path d="m20 20-3.8-3.8" />
            </svg>
            <input
              v-model="cari"
              type="text"
              placeholder="Cari nama siswa"
              aria-label="Cari nama siswa"
              class="w-full min-h-[44px] pl-10 pr-4 text-[15px] bg-[#F5F5F7] rounded-full outline-none focus:bg-white focus:ring-2 focus:ring-[#0066CC]/40 placeholder:text-[#86868B]"
            >
          </label>
          <label class="relative shrink-0">
            <select
              v-model="urut"
              aria-label="Urutan siswa"
              class="appearance-none min-h-[44px] pl-2 pr-6 text-[15px] font-medium text-[#0066CC] bg-transparent outline-none cursor-pointer"
            >
              <option value="nama">
                Urut: Nama
              </option>
              <option value="alpa">
                Urut: Alpa terbanyak
              </option>
              <option value="sakit">
                Urut: Sakit terbanyak
              </option>
              <option value="izin">
                Urut: Izin terbanyak
              </option>
            </select>
            <svg class="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 w-4 h-4 text-[#0066CC]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </label>
        </div>
        <p v-if="daftar.length !== siswa.length" class="px-1 text-[14px] text-[#6E6E73]">
          Menampilkan {{ daftar.length }} dari {{ siswa.length }} siswa.
        </p>
      </div>

      <p v-if="!daftar.length" class="mt-4 bg-white rounded-[18px] px-6 py-12 text-center text-[15px] text-[#6E6E73]">
        Tidak ada siswa yang cocok dengan saringan ini.
      </p>

      <!-- Grouped list: satu wadah putih, baris dipisah hairline -->
      <ul v-else class="mt-4 bg-white rounded-[18px] divide-y divide-[#E8E8ED] overflow-hidden">
        <li v-for="s in daftar" :key="s.id">
          <component
            :is="s.rekap.bersih ? 'div' : 'button'"
            :type="s.rekap.bersih ? undefined : 'button'"
            class="w-full text-left px-5 py-4 min-h-[64px] flex items-center gap-3"
            :class="s.rekap.bersih ? '' : 'cursor-pointer'"
            :aria-expanded="s.rekap.bersih ? undefined : terbuka.has(s.id)"
            @click="!s.rekap.bersih && alihBuka(s.id)"
          >
            <span class="flex-1 min-w-0">
              <span class="block text-[16px] font-semibold leading-snug break-words">{{ s.name }}</span>
              <span class="block text-[14px] text-[#6E6E73] mt-0.5">
                <template v-if="s.peringkat">Peringkat {{ s.peringkat }}</template><template v-if="s.peringkat && s.kehadiranKbm !== null"> · </template><template v-if="s.kehadiranKbm !== null">Kehadiran {{ String(s.kehadiranKbm).replace('.', ',') }}%</template>
              </span>
              <!-- Ringkasan status di bawah nama pada layar sempit -->
              <span v-if="!s.rekap.bersih" class="sm:hidden block text-[15px] tabular-nums mt-1" aria-hidden="true">
                <template v-for="(x, i) in ringkasStatus(s.rekap)" :key="x.status">
                  <span v-if="i" class="text-[#C7C7CC]"> · </span><span :class="WARNA_TEKS[x.status]">{{ LABEL[x.status] }} {{ x.hari }}</span>
                </template><span class="text-[#6E6E73]"> hari</span>
              </span>
            </span>
            <span v-if="s.rekap.bersih" class="shrink-0 text-[15px] font-medium text-[#248A3D]">
              Lengkap
            </span>
            <template v-else>
              <span class="hidden sm:block shrink-0 text-[15px] tabular-nums whitespace-nowrap">
                <template v-for="(x, i) in ringkasStatus(s.rekap)" :key="x.status">
                  <span v-if="i" class="text-[#C7C7CC]"> · </span><span :class="WARNA_TEKS[x.status]">{{ LABEL[x.status] }} {{ x.hari }}</span>
                </template><span class="text-[#6E6E73]"> hari</span>
              </span>
              <svg
                class="shrink-0 w-[18px] h-[18px] text-[#C7C7CC] motion-safe:transition-transform motion-safe:duration-200"
                :class="terbuka.has(s.id) ? 'rotate-90' : ''"
                viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
              >
                <path d="m9 6 6 6-6 6" />
              </svg>
            </template>
          </component>

          <!-- Rincian menyatu di bawah baris, tanpa kartu dalam kartu -->
          <div
            v-if="!s.rekap.bersih"
            class="grid motion-safe:transition-[grid-template-rows] motion-safe:duration-200 motion-safe:ease-out"
            :class="terbuka.has(s.id) ? '[grid-template-rows:1fr]' : '[grid-template-rows:0fr]'"
          >
            <div class="overflow-hidden" :inert="!terbuka.has(s.id) || undefined">
              <div class="px-5 pb-5">
                <p class="text-[14px] text-[#6E6E73] tabular-nums">
                  {{ persenStatus(s.rekap) }} dari 120 hari efektif, sama dengan rapor dan leger.
                </p>
                <ul class="mt-1 divide-y divide-[#E8E8ED]">
                  <li
                    v-for="(h, i) in rincianTampil(s.rekap)"
                    :key="`${h.tanggal ?? 'tanpa-tanggal'}-${i}`"
                    class="flex gap-3 py-3"
                  >
                    <span class="mt-[7px] shrink-0 w-2 h-2 rounded-full" :class="WARNA_TITIK[h.status]" aria-hidden="true" />
                    <div class="min-w-0">
                      <p class="text-[15px] leading-snug">
                        <span class="font-semibold" :class="WARNA_TEKS[h.status]">{{ LABEL[h.status] }}</span>
                        <span class="font-semibold"> · {{ h.tanggal ? hariTanggalIndonesia(h.tanggal) : 'Tanggal belum diisi guru' }}</span>
                      </p>
                      <p v-for="(t, j) in h.tanda" :key="j" class="text-[14px] text-[#6E6E73] mt-0.5">
                        {{ t.mapel }}<template v-if="t.guru"> · {{ t.guru }}</template> · Pertemuan ke-{{ t.pertemuanKe }}<template v-if="t.status !== h.status"> · <span :class="WARNA_TEKS[t.status]">ditandai {{ LABEL[t.status] }}</span></template>
                      </p>
                      <p v-if="h.bentrok" class="text-[14px] text-[#6E6E73] mt-0.5">
                        Tanda guru berbeda-beda di hari yang sama; yang dihitung di rapor adalah {{ LABEL[h.status] }}.
                      </p>
                      <p v-else-if="h.tanda.length > 1" class="text-[14px] text-[#6E6E73] mt-0.5">
                        {{ h.tanda.length }} mata pelajaran di hari yang sama, dihitung 1 hari.
                      </p>
                    </div>
                  </li>
                </ul>
                <p class="pt-3 text-[14px] text-[#6E6E73]">
                  Per mata pelajaran: {{ perMapelTeks(s.rekap) }}
                </p>
              </div>
            </div>
          </div>
        </li>
      </ul>
    </template>
  </section>
</template>
