<script setup lang="ts">
import type { Baris, SpmbFlow } from '~/composables/useSpmbFlow'
import { labelLanjutan } from '~/utils/spmbFlowCore'

// Badge + konfirmasi lanjutan internal antar jenjang (0193), dipakai
// Langkah 4 (Keputusan) dan Langkah 5 (Siswa SPMB). Konfirmasi admin wajib:
// sistem tidak menautkan pendaftar ke record jenjang asal diam-diam.
const props = defineProps<{ flow: SpmbFlow, baris: Baris, jenjang: string }>()

const rupiah = (n: number) => 'Rp' + Math.round(n).toLocaleString('id-ID')
</script>

<template>
  <div v-if="baris.lanjutan" class="mt-1.5">
    <span
      class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium"
      :class="baris.lanjutan.keadaan === 'bukan' ? 'bg-slate-100 text-slate-500' : 'bg-emerald-50 text-emerald-700'"
    >{{ labelLanjutan(baris.lanjutan.asalGrade) }}</span>
    <span class="block text-xs text-slate-400">
      ex-{{ baris.lanjutan.asalGrade === 'SMP' ? 'SMP IT BCA' : 'SMK IT Attaqwa 9' }} · NIS {{ baris.lanjutan.asalNis }} · {{ baris.lanjutan.asalNama }}
    </span>
    <span v-if="baris.lanjutan.tunggakanAsal" class="block text-xs text-amber-700">
      Sisa tagihan {{ baris.lanjutan.asalGrade }} {{ rupiah(baris.lanjutan.tunggakanAsal) }} — tidak digabung ke tagihan {{ jenjang }}.
    </span>
    <template v-if="baris.lanjutan.keadaan === 'menunggu_konfirmasi'">
      <span class="block text-xs text-amber-700">
        {{ baris.lanjutan.lewat }} sama dengan siswa aktif {{ baris.lanjutan.asalGrade }}. Konfirmasi dulu sebelum diterima/dicatat.
      </span>
      <span class="mt-1 flex flex-wrap gap-1.5">
        <button
          type="button" :disabled="flow.sedangLanjutan"
          class="whitespace-nowrap rounded-lg bg-[#1B5FD9] px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#175CD3] disabled:opacity-50"
          @click="flow.konfirmasiLanjutan(baris, 'tertaut')"
        >Orang yang Sama — Tautkan</button>
        <button
          type="button" :disabled="flow.sedangLanjutan"
          class="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          @click="flow.konfirmasiLanjutan(baris, 'bukan')"
        >Bukan Orang yang Sama</button>
      </span>
    </template>
    <span v-else-if="baris.lanjutan.keadaan === 'bukan'" class="block text-xs text-slate-500">
      Ditandai bukan orang yang sama — NISN dobel antar jenjang, untuk dicek TU.
    </span>
    <span v-else-if="baris.lanjutan.keadaan === 'perlu_perbaikan'" class="block text-xs text-amber-700">
      Masih tertaut ke record {{ baris.lanjutan.asalGrade }}. Centang lalu Pasang Kode untuk membuat record {{ jenjang }} terpisah.
    </span>
  </div>
</template>
