<template>
  <div class="fixed inset-0 z-[120] flex items-end justify-center bg-merek-d1/70 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="judul-atur-uji" @click.self="emit('tutup')" @keydown.esc="emit('tutup')">
    <form ref="bentuk" tabindex="-1" class="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl" @submit.prevent="mulai">
      <h2 id="judul-atur-uji" class="text-lg font-black tracking-tight text-slate-900">Atur Pengujian</h2>
      <p class="mt-1 text-sm font-bold text-slate-800 break-words">{{ u.nama || 'Bank soal' }}</p>
      <p class="text-xs font-medium text-slate-500 break-words">{{ u.mapel || '-' }} &bull; {{ u.kelas || 'Tanpa kelas' }}</p>

      <label class="mt-4 flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4">
        <span class="text-sm font-bold text-slate-800">Acak soal</span>
        <input v-model="acak" type="checkbox" class="h-5 w-5 accent-merek-600">
      </label>

      <div class="mt-4 grid grid-cols-2 gap-3">
        <div v-for="b in baris" :key="b.kunci">
          <label :for="'uji-' + b.kunci" class="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700">{{ b.label }}</label>
          <input
            :id="'uji-' + b.kunci"
            v-model.number="jumlah[b.kunci]"
            type="number"
            inputmode="numeric"
            min="0"
            :max="tersedia[b.kunci]"
            class="w-full rounded-2xl border-2 border-slate-200/90 bg-slate-50 px-4 py-3 font-mono text-sm font-bold text-slate-900 outline-none focus:border-merek-600 focus:bg-white focus:ring-4 focus:ring-merek-100"
          >
          <p class="mt-1 text-[11px] font-medium text-slate-500">dari {{ tersedia[b.kunci] }} soal</p>
        </div>
      </div>

      <div class="mt-5 grid grid-cols-2 gap-3">
        <button type="button" class="min-h-12 cursor-pointer rounded-2xl border-2 border-slate-200 bg-white text-sm font-black text-slate-700 active:scale-95" @click="emit('tutup')">Batal</button>
        <button type="submit" :disabled="memuat || total === 0" class="min-h-12 cursor-pointer rounded-2xl bg-merek-600 text-sm font-black text-white shadow-lg shadow-merek-500/25 active:scale-95 disabled:opacity-60">
          {{ memuat ? 'Menyiapkan…' : 'Mulai Uji' }}
        </button>
      </div>
    </form>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import type { UjianSiswa } from '~/utils/cbtSiswaJadwal'
import { JUMLAH_BAWAAN, type OpsiUji } from '~/utils/cbtUji'

type Kunci = 'pg' | 'isian' | 'esai' | 'interaktif'
type Item = UjianSiswa & { kelas?: string | null, jumlahTersedia?: Partial<Record<Kunci, number>> }

const props = defineProps<{ u: Item, memuat?: boolean }>()
const emit = defineEmits<{ (e: 'mulai', opsi: OpsiUji): void, (e: 'tutup'): void }>()

const baris: Array<{ kunci: Kunci, label: string }> = [
  { kunci: 'pg', label: 'Pilihan Ganda' },
  { kunci: 'isian', label: 'Jawaban Singkat' },
  { kunci: 'esai', label: 'Esai' },
  { kunci: 'interaktif', label: 'Interaktif' }
]

const tersedia = reactive<Record<Kunci, number>>({
  pg: props.u.jumlahTersedia?.pg ?? 0,
  isian: props.u.jumlahTersedia?.isian ?? 0,
  esai: props.u.jumlahTersedia?.esai ?? 0,
  interaktif: props.u.jumlahTersedia?.interaktif ?? 0
})
// Jumlah bawaan dipotong ke soal yang ada supaya tidak meminta lebih dari isi bank.
const jumlah = reactive<Record<Kunci, number>>({
  pg: Math.min(JUMLAH_BAWAAN.pg, tersedia.pg),
  isian: Math.min(JUMLAH_BAWAAN.isian, tersedia.isian),
  esai: Math.min(JUMLAH_BAWAAN.esai, tersedia.esai),
  interaktif: Math.min(JUMLAH_BAWAAN.interaktif, tersedia.interaktif)
})
const acak = ref(true)
const total = computed(() => baris.reduce((t, b) => t + (Math.trunc(Number(jumlah[b.kunci])) || 0), 0))

// Fokus masuk ke dialog agar pembaca layar dan papan ketik langsung berada di dalamnya.
const bentuk = ref<HTMLFormElement | null>(null)
onMounted(() => bentuk.value?.focus())

const mulai = () => {
  const n = (k: Kunci) => Math.min(tersedia[k], Math.max(0, Math.trunc(Number(jumlah[k])) || 0))
  emit('mulai', { acak: acak.value, pg: n('pg'), isian: n('isian'), esai: n('esai'), interaktif: n('interaktif') })
}
</script>
