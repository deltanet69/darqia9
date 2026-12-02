<script setup lang="ts">
import { computed, onMounted, toRef, watch } from 'vue'
import { useQueryRef } from '~/composables/useQueryRef'
import type { SpmbJenjangKey } from '~/composables/useSpmbAdmin'
import { useSpmbFlow } from '~/composables/useSpmbFlow'
import Langkah1Pendaftar from '~/components/adminV2/spmb/flow/Langkah1Pendaftar.vue'
import Langkah2Notifikasi from '~/components/adminV2/spmb/flow/Langkah2Notifikasi.vue'
import Langkah3TesWawancara from '~/components/adminV2/spmb/flow/Langkah3TesWawancara.vue'
import Langkah4Keputusan from '~/components/adminV2/spmb/flow/Langkah4Keputusan.vue'
import Langkah5Diterima from '~/components/adminV2/spmb/flow/Langkah5Diterima.vue'

// Tab "Tes & Kelulusan": 5 kartu navigasi; hanya SATU langkah tampil per waktu.
// Seluruh state & aksi ada di useSpmbFlow; tiap langkah ada di adminV2/spmb/flow/.
const props = defineProps<{ jenjang: SpmbJenjangKey }>()
const emit = defineEmits<{ toast: [pesan: string, tipe?: 'success' | 'failed'], detail: [id: string] }>()

const flow = useSpmbFlow(toRef(props, 'jenjang'), (m, t) => emit('toast', m, t))
onMounted(() => { void flow.mulai() })

const langkahQ = useQueryRef('langkah', '1', ['1', '2', '3', '4', '5'])
const langkah = computed({ get: () => Number(langkahQ.value), set: (n: number) => { langkahQ.value = String(n) as typeof langkahQ.value } })
// Nilai tes & wawancara bisa berubah dari luar (siswa selesai tes): segarkan tiap pindah langkah.
watch(langkah, () => { if (flow.siap) void flow.muat() })
const LANGKAH = [
  { n: 1, judul: 'Data Pendaftar', desk: 'Semua anak yang sudah mendaftar, lengkap dengan berkasnya' },
  { n: 2, judul: 'Kirim Notifikasi WhatsApp', desk: 'Kirim pengingat / info / peringatan ke wali — satu orang atau banyak' },
  { n: 3, judul: 'Tes & Wawancara', desk: 'Atur jadwal tes, lihat nilai siswa, catat hasil wawancara orang tua' },
  { n: 4, judul: 'Hasil Tes & Keputusan', desk: 'Putuskan lulus / tidak, lalu kabari orang tuanya lewat WA' },
  { n: 5, judul: 'Siswa SPMB', desk: 'Anak yang lulus dicatat sebagai Siswa SPMB dengan NIS sementara' }
]
</script>

<template>
  <div class="mt-4 space-y-4">
    <div class="grid grid-cols-1 gap-3 xl:grid-cols-5">
      <button
        v-for="s in LANGKAH" :key="s.n" type="button"
        class="flex items-start gap-3 rounded-xl border p-4 text-left transition"
        :class="langkah === s.n ? 'border-[#2563EB] bg-blue-50' : 'border-slate-200 bg-white hover:border-slate-300'"
        :aria-current="langkah === s.n ? 'step' : undefined"
        @click="langkah = s.n"
      >
        <span class="flex h-8 w-8 flex-none items-center justify-center rounded-full text-sm font-bold" :class="langkah === s.n ? 'bg-[#2563EB] text-white' : 'bg-blue-100 text-[#123A7D]'">{{ s.n }}</span>
        <span class="min-w-0">
          <span class="block text-sm font-semibold text-slate-800">{{ s.judul }}</span>
          <span class="mt-1 hidden text-xs leading-relaxed text-slate-500 sm:block">{{ s.desk }}</span>
        </span>
      </button>
    </div>

    <div v-if="flow.siap === null" class="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
      Memuat alur SPMB…
    </div>

    <div v-else-if="flow.siap === false" class="rounded-2xl border border-amber-200 bg-amber-50 p-5">
      <h3 class="font-semibold text-amber-800">Alur SPMB belum siap</h3>
      <p class="mt-1 text-sm text-amber-700">{{ flow.pesanSiap }}</p>
      <button type="button" :disabled="flow.memuat" class="mt-3 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-amber-700 disabled:opacity-60" @click="flow.muat()">{{ flow.memuat ? 'Memeriksa…' : 'Periksa Lagi' }}</button>
    </div>

    <template v-else>
      <Langkah1Pendaftar v-if="langkah === 1" :flow="flow" :jenjang="jenjang" @detail="id => emit('detail', id)" />
      <Langkah2Notifikasi v-else-if="langkah === 2" :flow="flow" :jenjang="jenjang" />
      <Langkah3TesWawancara v-else-if="langkah === 3" :flow="flow" :jenjang="jenjang" />
      <Langkah4Keputusan v-else-if="langkah === 4" :flow="flow" :jenjang="jenjang" />
      <Langkah5Diterima v-else :flow="flow" :jenjang="jenjang" />
    </template>
  </div>
</template>
