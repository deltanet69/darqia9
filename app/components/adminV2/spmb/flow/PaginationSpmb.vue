<script setup lang="ts">
import { computed } from 'vue'
import { daftarHalaman, jepitHalaman, jumlahHalaman } from '~/composables/paginasiCore'

// Kaki pagination bersama semua listing siswa SPMB: info rentang,
// pilihan per halaman 10/20/50, prev/next + nomor halaman (ellipsis).
// State halaman/per halaman dipegang pemanggil lewat usePaginasiSpmb.
const props = withDefaults(defineProps<{ total: number, satuan?: string }>(), { satuan: 'siswa' })
const halaman = defineModel<number>('halaman', { default: 1 })
const perHalaman = defineModel<number>('perHalaman', { default: 20 })

const totalHalaman = computed(() => jumlahHalaman(props.total, perHalaman.value))
const halamanAman = computed(() => jepitHalaman(halaman.value, props.total, perHalaman.value))
const awal = computed(() => (halamanAman.value - 1) * perHalaman.value + 1)
const akhir = computed(() => Math.min(halamanAman.value * perHalaman.value, props.total))

const kelasPg = (aktif: boolean) =>
  `min-w-9 rounded-lg border px-2.5 py-1.5 text-[13px] transition ${aktif ? 'border-[#1B5FD9] bg-[#1B5FD9] font-semibold text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'} disabled:opacity-40`
</script>

<template>
  <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-slate-500">
    <span>{{ total ? `Menampilkan ${awal}–${akhir} dari ${total} ${satuan}` : 'Tidak ada data' }}<slot /></span>
    <label class="flex items-center gap-2">Per halaman
      <select v-model.number="perHalaman" aria-label="Baris per halaman" class="rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
        <option :value="10">10</option><option :value="20">20</option><option :value="50">50</option>
      </select>
    </label>
    <span class="flex-1" />
    <div class="flex flex-wrap items-center gap-1.5">
      <button type="button" :class="kelasPg(false)" :disabled="halamanAman <= 1" aria-label="Halaman sebelumnya" @click="halaman = halamanAman - 1">‹</button>
      <template v-for="(n, i) in daftarHalaman(halamanAman, totalHalaman)" :key="i">
        <span v-if="n === '…'" class="px-1">…</span>
        <button v-else type="button" :class="kelasPg(n === halamanAman)" :aria-current="n === halamanAman ? 'page' : undefined" @click="halaman = n">{{ n }}</button>
      </template>
      <button type="button" :class="kelasPg(false)" :disabled="halamanAman >= totalHalaman" aria-label="Halaman berikutnya" @click="halaman = halamanAman + 1">›</button>
    </div>
  </div>
</template>
