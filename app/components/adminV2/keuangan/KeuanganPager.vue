<script setup lang="ts">
import { computed } from 'vue'
import { nomorHalaman } from '~/composables/keuanganCore'

// Pager standar semua listing keuangan: info rentang + pilihan per halaman
// + nomor halaman. Satu pola, dipakai Riwayat, Cut-off, Detail, Overview.
const props = withDefaults(defineProps<{
  halaman: number
  totalHalaman: number
  total: number
  dari: number
  sampai: number
  perHalaman: number
  opsi?: number[]
}>(), { opsi: () => [25, 50, 100] })
const emit = defineEmits<{ 'ubah-halaman': [n: number], 'ubah-per-halaman': [n: number] }>()
const nomor = computed(() => nomorHalaman(props.halaman, props.totalHalaman))
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-[12.5px] text-slate-500">
    <span>Menampilkan <b class="text-slate-800">{{ dari }}–{{ sampai }}</b> dari <b class="text-slate-800">{{ total }}</b> data</span>
    <span class="flex flex-wrap items-center gap-2.5">
      <select
        :value="perHalaman"
        class="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-[12px] text-slate-700"
        @change="emit('ubah-per-halaman', Number(($event.target as HTMLSelectElement).value))"
      >
        <option v-for="o in opsi" :key="o" :value="o">{{ o }} / halaman</option>
      </select>
      <span class="flex items-center gap-1">
        <button type="button" :disabled="halaman <= 1" class="h-8 min-w-8 rounded-lg border border-slate-300 bg-white px-2 font-bold text-slate-700 disabled:opacity-40" @click="emit('ubah-halaman', halaman - 1)">‹</button>
        <button
          v-for="n in nomor" :key="n" type="button"
          class="h-8 min-w-8 rounded-lg border px-2 font-bold"
          :class="n === halaman ? 'border-[#1B5FD9] bg-[#1B5FD9] text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'"
          @click="emit('ubah-halaman', n)"
        >{{ n }}</button>
        <button type="button" :disabled="halaman >= totalHalaman" class="h-8 min-w-8 rounded-lg border border-slate-300 bg-white px-2 font-bold text-slate-700 disabled:opacity-40" @click="emit('ubah-halaman', halaman + 1)">›</button>
      </span>
    </span>
  </div>
</template>
