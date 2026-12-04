<script setup lang="ts">
// Indikator 3 langkah wizard SPMB. Langkah yang sudah dicapai bisa diketuk untuk
// mengecek ulang isian; data tetap tersimpan (lihat keStep di useSpmbForm).
const props = defineProps<{
  step: number
  stepMaks: number
  jenjang: 'smp' | 'smk'
  jumlah?: number
}>()
const emit = defineEmits<{ pilih: [n: number] }>()

// `jumlah` 2 = Lengkapi Data di Portal Orang Tua (tanpa langkah Pembayaran).
const LANGKAH = ['Data Siswa', 'Data Orang Tua', 'Pembayaran'].slice(0, props.jumlah ?? 3)
const aktif = props.jenjang === 'smp'
  ? { bulat: 'bg-emerald-600 text-white ring-4 ring-emerald-100 shadow-md shadow-emerald-500/30', teks: 'text-emerald-700' }
  : { bulat: 'bg-blue-600 text-white ring-4 ring-blue-100 shadow-md shadow-blue-500/30', teks: 'text-blue-700' }
</script>

<template>
  <nav aria-label="Langkah pendaftaran" class="mb-6 sm:mb-8 pb-6 sm:pb-8 border-b border-slate-100">
    <ol class="flex items-start">
      <li v-for="(nama, i) in LANGKAH" :key="nama" class="relative flex-1 min-w-0">
        <!-- garis penghubung ke langkah berikutnya -->
        <span
          v-if="i < LANGKAH.length - 1"
          aria-hidden="true"
          class="absolute top-4 sm:top-[18px] left-[calc(50%+24px)] right-[calc(-50%+24px)] h-0.5 rounded-full transition-colors"
          :class="step > i + 1 ? 'bg-emerald-400' : 'bg-slate-200'"
        />
        <button
          type="button"
          class="group relative mx-auto flex w-full flex-col items-center gap-2 rounded-xl px-1 pb-1 outline-none focus-visible:ring-2 focus-visible:ring-slate-400 disabled:cursor-default"
          :disabled="i + 1 === step || i + 1 > stepMaks"
          :aria-current="i + 1 === step ? 'step' : undefined"
          :aria-label="`Langkah ${i + 1}: ${nama}${i + 1 < step ? ' (selesai, ketuk untuk mengecek)' : ''}`"
          @click="emit('pilih', i + 1)"
        >
          <span
            class="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full text-xs sm:text-sm font-bold transition-all"
            :class="i + 1 === step ? aktif.bulat
              : i + 1 < step ? 'bg-emerald-500 text-white group-hover:bg-emerald-600'
                : i + 1 <= stepMaks ? 'bg-white text-slate-600 border-2 border-slate-300 group-hover:border-slate-400'
                  : 'bg-slate-100 text-slate-400'"
          >
            <svg v-if="i + 1 < step" class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12.5l5 5L19.5 7" /></svg>
            <template v-else>{{ i + 1 }}</template>
          </span>
          <span
            class="text-center text-[11px] sm:text-sm font-bold leading-tight text-balance"
            :class="i + 1 === step ? aktif.teks : i + 1 < step ? 'text-emerald-700 group-hover:underline' : 'text-slate-400'"
          >{{ nama }}</span>
        </button>
      </li>
    </ol>
    <p class="mt-4 text-center text-[11px] sm:text-xs text-slate-500">
      Langkah <b class="text-slate-700">{{ step }}</b> dari {{ LANGKAH.length }}<template v-if="step > 1"> · Ketuk langkah sebelumnya untuk mengecek ulang — isian tetap tersimpan.</template>
    </p>
  </nav>
</template>
