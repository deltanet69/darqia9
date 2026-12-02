<script setup lang="ts">
import { reactive } from 'vue'
import { useSpmbForm, type SpmbRegistration } from '~/composables/useSpmbForm'
import type { SpmbJenjangKey } from '~/composables/useSpmbAdmin'

// Tambah pendaftaran manual = wizard 3 langkah yang sama dengan pendaftaran online (SpmbFormulir + useSpmbForm),
// jadi isian, aturan validasi, dan data yang tersimpan identik. Hanya via = 'Manual' dan status bayar dipilih petugas.
const props = defineProps<{ jenjang: SpmbJenjangKey }>()
const emit = defineEmits<{ selesai: [reg: SpmbRegistration], batal: [] }>()

const key = props.jenjang === 'SMP' ? 'smp' : 'smk'
const spmb = useSpmbForm(key, { manual: true, onSukses: reg => emit('selesai', reg) })
const wiz = reactive(spmb)
const { wizEl } = spmb
</script>

<template>
  <div>
    <button type="button" class="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-[#175CD3]" @click="emit('batal')">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
      Kembali ke daftar pendaftar
    </button>
    <h2 class="mt-2 text-xl font-semibold tracking-tight">Tambah Pendaftaran Manual</h2>
    <p class="mt-1 text-sm text-[#667085]">Untuk wali yang mendaftar langsung ke sekolah. Isiannya sama persis dengan pendaftaran online, dan masuk ke daftar &amp; kuota yang sama.</p>

    <div ref="wizEl" class="mx-auto mt-4 max-w-4xl rounded-2xl border border-[#E7EBF2] bg-white p-4 sm:p-8">
      <SpmbLangkah :step="wiz.step" :step-maks="wiz.stepMaks" :jenjang="key" @pilih="wiz.keStep" />
      <SpmbFormulir :key="wiz.pulih" :w="wiz" :jenjang="key" />
    </div>
  </div>
</template>
