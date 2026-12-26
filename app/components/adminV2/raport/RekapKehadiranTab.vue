<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  hariTanggalIndonesia, saringRekapKehadiran,
  type FilterRekapKehadiran, type RaportSiswa, type RekapKehadiranSiswa,
  type StatusAbsen, type UrutRekapKehadiran
} from '~/composables/raportCore'

// Tab Rekap Kehadiran: rincian Sakit/Izin/Alpa per siswa dari Agenda
// Mengajar, angka sama persis rapor/leger. Dirancang untuk guru senior:
// huruf besar (>=15px, nama >=17px), status ditulis penuh, tombol lega,
// satu siswa satu kartu, tanpa tabel rapat.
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

const LABEL: Record<StatusAbsen, string> = { A: 'ALPA', S: 'SAKIT', I: 'IZIN' }
const LABEL_KECIL: Record<StatusAbsen, string> = { A: 'Alpa', S: 'Sakit', I: 'Izin' }
const WARNA: Record<StatusAbsen, string> = {
  A: 'bg-[#FEF3F2] text-[#912018] border-[#FECDCA]',
  S: 'bg-[#FFFAEB] text-[#93370D] border-[#FEDF89]',
  I: 'bg-[#EFF4FF] text-[#1849A9] border-[#B2CCFF]'
}
const FILTER: { nilai: FilterRekapKehadiran; label: string }[] = [
  { nilai: 'semua', label: 'Semua siswa' },
  { nilai: 'alpa', label: 'Alpa saja' },
  { nilai: 'sakit', label: 'Sakit saja' },
  { nilai: 'izin', label: 'Izin saja' }
]

const alihBuka = (id: string) => {
  const baru = new Set(terbuka.value)
  if (baru.has(id)) baru.delete(id)
  else baru.add(id)
  terbuka.value = baru
}

// Rincian ikut tersaring filter status: hanya hari yang memuat tanda
// status itu (tanda lain hari yang sama tetap ditampilkan sebagai catatan).
const rincianTampil = (r: RekapKehadiranSiswa) => filter.value === 'semua'
  ? r.rincian
  : r.rincian.filter(h => h.tanda.some(t => t.status === ({ alpa: 'A', sakit: 'S', izin: 'I' } as const)[filter.value as 'alpa' | 'sakit' | 'izin']))
</script>

<template>
  <section class="space-y-4 text-[15px] leading-relaxed text-[#101828]" aria-label="Rekap Kehadiran">
    <div>
      <h2 class="text-[22px] font-extrabold">
        Rekap Kehadiran {{ className ? `Kelas ${className}` : '' }}
      </h2>
      <p class="text-[15px] text-[#344054] mt-1">
        Rincian Sakit, Izin, dan Alpa tiap siswa dari Agenda Mengajar guru.
        Angka hari dan persennya sama dengan yang tercetak di rapor dan leger.
        Tekan tombol <b>Lihat rincian</b> pada nama siswa untuk melihat tanggal dan mata pelajarannya.
      </p>
    </div>

    <div v-if="loading" class="bg-white border border-[#E7EBF2] rounded-3xl px-6 py-14 text-center">
      <p class="text-[17px] font-bold">
        Memuat rekap kehadiran…
      </p>
      <p class="text-[15px] text-[#475467] mt-1">
        Mohon tunggu sebentar.
      </p>
    </div>

    <div v-else-if="error" class="bg-[#FEF3F2] border border-[#FECDCA] rounded-3xl px-6 py-10 text-center">
      <p class="text-[17px] font-bold text-[#912018]">
        Rekap kehadiran gagal dimuat
      </p>
      <p class="text-[15px] text-[#912018] mt-1">
        {{ error }}
      </p>
      <button
        type="button"
        class="mt-4 min-h-[48px] px-6 rounded-2xl bg-[#B42318] text-white text-[16px] font-bold cursor-pointer"
        @click="emit('coba-lagi')"
      >
        Coba lagi
      </button>
    </div>

    <template v-else>
      <!-- Filter besar, mudah ditekan -->
      <div class="bg-white border border-[#E7EBF2] rounded-3xl p-4 sm:p-5 space-y-3">
        <div class="flex flex-wrap gap-2.5" role="group" aria-label="Saring status kehadiran">
          <button
            v-for="f in FILTER"
            :key="f.nilai"
            type="button"
            class="min-h-[48px] px-5 rounded-2xl border-2 text-[16px] font-bold cursor-pointer transition"
            :class="filter === f.nilai
              ? 'bg-[#1B5FD9] border-[#1B5FD9] text-white'
              : 'bg-white border-[#D0D5DD] text-[#101828] hover:border-[#1B5FD9]'"
            :aria-pressed="filter === f.nilai"
            @click="filter = f.nilai"
          >
            {{ f.label }}
          </button>
        </div>
        <div class="flex flex-col sm:flex-row gap-3">
          <input
            v-model="cari"
            type="text"
            placeholder="Cari nama siswa…"
            aria-label="Cari nama siswa"
            class="flex-1 min-w-0 min-h-[48px] px-4 text-[16px] bg-[#F8FAFC] border-2 border-[#D0D5DD] rounded-2xl outline-none focus:bg-white focus:border-[#1B5FD9] text-[#101828] placeholder:text-[#667085]"
          >
          <select
            v-model="urut"
            aria-label="Urutan siswa"
            class="min-h-[48px] px-4 text-[16px] font-bold bg-[#F8FAFC] border-2 border-[#D0D5DD] rounded-2xl outline-none focus:border-[#1B5FD9] text-[#101828] cursor-pointer"
          >
            <option value="nama">
              Urut: Nama A–Z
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
        </div>
        <p class="text-[15px] font-semibold text-[#344054]">
          Menampilkan {{ daftar.length }} dari {{ siswa.length }} siswa.
        </p>
      </div>

      <p v-if="!daftar.length" class="bg-white border border-[#E7EBF2] rounded-3xl px-6 py-12 text-center text-[16px] font-semibold text-[#344054]">
        Tidak ada siswa yang cocok dengan saringan ini.
      </p>

      <!-- Satu siswa satu kartu besar -->
      <article
        v-for="s in daftar"
        :key="s.id"
        class="bg-white border border-[#E7EBF2] rounded-3xl p-4 sm:p-5 shadow-xs"
      >
        <div class="flex flex-col lg:flex-row lg:items-start gap-4">
          <div class="flex-1 min-w-0">
            <h3 class="text-[19px] font-extrabold break-words">
              <span v-if="s.peringkat" class="text-[#475467]">#{{ s.peringkat }} · </span>{{ s.name }}
            </h3>
            <p class="text-[15px] text-[#344054] mt-0.5">
              Kelas {{ s.className }}<template v-if="s.kehadiranKbm !== null"> · Kehadiran KBM {{ String(s.kehadiranKbm).replace('.', ',') }}%</template>
            </p>
          </div>
          <div v-if="s.rekap.bersih" class="shrink-0">
            <span class="inline-block px-4 py-2.5 rounded-2xl border bg-[#E7F6ED] text-[#05603A] border-[#A6E9C5] text-[16px] font-bold">
              Tidak pernah Sakit, Izin, atau Alpa
            </span>
          </div>
          <div v-else class="flex flex-wrap gap-2.5 shrink-0">
            <span class="px-4 py-2.5 rounded-2xl border text-[16px] font-bold" :class="WARNA.A">
              Alpa: {{ s.rekap.hari.alpa }} hari ({{ s.rekap.persen.alpa }}%)
            </span>
            <span class="px-4 py-2.5 rounded-2xl border text-[16px] font-bold" :class="WARNA.S">
              Sakit: {{ s.rekap.hari.sakit }} hari ({{ s.rekap.persen.sakit }}%)
            </span>
            <span class="px-4 py-2.5 rounded-2xl border text-[16px] font-bold" :class="WARNA.I">
              Izin: {{ s.rekap.hari.izin }} hari ({{ s.rekap.persen.izin }}%)
            </span>
          </div>
        </div>

        <template v-if="!s.rekap.bersih">
          <button
            type="button"
            class="mt-4 w-full sm:w-auto min-h-[48px] px-6 rounded-2xl border-2 border-[#1B5FD9] text-[#1849A9] bg-white text-[16px] font-bold cursor-pointer hover:bg-[#EFF4FF]"
            :aria-expanded="terbuka.has(s.id)"
            @click="alihBuka(s.id)"
          >
            {{ terbuka.has(s.id) ? 'Tutup rincian' : `Lihat rincian (${rincianTampil(s.rekap).length} hari)` }}
          </button>

          <div v-if="terbuka.has(s.id)" class="mt-4 space-y-3">
            <div
              v-for="(h, i) in rincianTampil(s.rekap)"
              :key="`${h.tanggal ?? 'tanpa-tanggal'}-${i}`"
              class="border-2 rounded-2xl p-4"
              :class="WARNA[h.status]"
            >
              <p class="text-[17px] font-extrabold">
                {{ LABEL[h.status] }}<template v-if="h.tanggal"> — {{ hariTanggalIndonesia(h.tanggal) }}</template><template v-else> — Tanggal belum diisi guru</template>
              </p>
              <ul class="mt-2 space-y-1.5 text-[15px] text-[#101828]">
                <li v-for="(t, j) in h.tanda" :key="j">
                  <b>{{ t.mapel }}</b><template v-if="t.guru"> · Guru: {{ t.guru }}</template> · Pertemuan ke-{{ t.pertemuanKe }}<template v-if="t.status !== h.status"> · ditandai <b>{{ LABEL_KECIL[t.status] }}</b> di mata pelajaran ini</template>
                </li>
              </ul>
              <p v-if="h.bentrok" class="mt-2 text-[15px] font-semibold text-[#101828]">
                Pada hari yang sama tanda guru berbeda-beda. Yang dihitung di rapor adalah {{ LABEL_KECIL[h.status] }}.
              </p>
              <p v-else-if="h.tanda.length > 1" class="mt-2 text-[15px] font-semibold text-[#101828]">
                {{ h.tanda.length }} mata pelajaran di hari yang sama, dihitung 1 hari {{ LABEL_KECIL[h.status].toLowerCase() }}.
              </p>
            </div>

            <div class="border border-[#E7EBF2] rounded-2xl p-4 bg-[#F8FAFC]">
              <p class="text-[16px] font-extrabold">
                Ringkasan per mata pelajaran
              </p>
              <ul class="mt-2 space-y-1.5 text-[15px]">
                <li v-for="m in s.rekap.perMapel" :key="m.mapel">
                  <b>{{ m.mapel }}:</b>
                  <template v-if="m.alpa"> Alpa {{ m.alpa }}×</template><template v-if="m.sakit">{{ m.alpa ? ' ·' : '' }} Sakit {{ m.sakit }}×</template><template v-if="m.izin">{{ m.alpa || m.sakit ? ' ·' : '' }} Izin {{ m.izin }}×</template>
                </li>
              </ul>
            </div>
          </div>
        </template>
      </article>
    </template>
  </section>
</template>
