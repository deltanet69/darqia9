<script setup lang="ts">
// Kotak pencarian daftar SPMB, dipakai Langkah 1/3/4/5 supaya seragam.
defineProps<{ tampil: number, total: number }>()
const kata = defineModel<string>({ default: '' })
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <div class="relative min-w-0 flex-1 basis-64">
      <svg class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input
        v-model="kata" type="search" aria-label="Cari data SPMB"
        placeholder="Cari nama anak, NISN, no. pendaftaran, nama/HP orang tua…"
        class="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-10 pr-9 text-sm outline-none transition focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50"
      >
      <button v-if="kata" type="button" aria-label="Hapus pencarian" class="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" @click="kata = ''">
        <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
    <span v-if="kata" class="text-xs text-slate-500">Menampilkan {{ tampil }} dari {{ total }}</span>
  </div>
</template>
