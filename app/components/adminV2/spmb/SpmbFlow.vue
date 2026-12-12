<script setup lang="ts">
import { computed, onMounted, toRef, watch } from 'vue'
import { useQueryRef } from '~/composables/useQueryRef'
import type { SpmbJenjangKey } from '~/composables/useSpmbAdmin'
import { useSpmbFlow } from '~/composables/useSpmbFlow'
import Langkah2Notifikasi from '~/components/adminV2/spmb/flow/Langkah2Notifikasi.vue'
import Langkah3TesWawancara from '~/components/adminV2/spmb/flow/Langkah3TesWawancara.vue'
import Langkah4Keputusan from '~/components/adminV2/spmb/flow/Langkah4Keputusan.vue'
import Langkah5Diterima from '~/components/adminV2/spmb/flow/Langkah5Diterima.vue'
import SpmbPlacement from '~/components/adminV2/spmb/SpmbPlacement.vue'

// Isi langkah 2-5; navigasinya stepper tunggal di SpmbManager (langkah 1 = daftar pendaftar).
// Seluruh state & aksi ada di useSpmbFlow; tiap langkah ada di adminV2/spmb/flow/.
const props = defineProps<{ jenjang: SpmbJenjangKey }>()
const emit = defineEmits<{ toast: [pesan: string, tipe?: 'success' | 'failed'], detail: [id: string] }>()

const flow = useSpmbFlow(toRef(props, 'jenjang'), (m, t) => emit('toast', m, t))
onMounted(() => { void flow.mulai() })

const langkahQ = useQueryRef('langkah', '1', ['1', '2', '3', '4', '5'])
const langkah = computed({ get: () => Number(langkahQ.value), set: (n: number) => { langkahQ.value = String(n) as typeof langkahQ.value } })
// Nilai tes & wawancara bisa berubah dari luar (siswa selesai tes): segarkan tiap pindah langkah.
watch(langkah, () => { if (flow.siap) void flow.muat() })
// Langkah 5 punya dua bagian: pencatatan Siswa SPMB lalu Penempatan Kelas.
const bagian5 = useQueryRef('bagian', 'siswa', ['siswa', 'penempatan'] as const)
</script>

<template>
  <div>

    <div v-if="flow.siap === null" class="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
      Memuat alur SPMB…
    </div>

    <div v-else-if="flow.siap === false" class="rounded-2xl border border-amber-200 bg-amber-50 p-5">
      <h3 class="font-semibold text-amber-800">Alur SPMB belum siap</h3>
      <p class="mt-1 text-sm text-amber-700">{{ flow.pesanSiap }}</p>
      <button type="button" :disabled="flow.memuat" class="mt-3 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-amber-700 disabled:opacity-60" @click="flow.muat()">{{ flow.memuat ? 'Memeriksa…' : 'Periksa Lagi' }}</button>
    </div>

    <template v-else>
      <Langkah2Notifikasi v-if="langkah === 2" :flow="flow" :jenjang="jenjang" />
      <Langkah3TesWawancara v-else-if="langkah === 3" :flow="flow" :jenjang="jenjang" />
      <Langkah4Keputusan v-else-if="langkah === 4" :flow="flow" :jenjang="jenjang" />
      <template v-else-if="langkah === 5">
        <div class="mb-3 flex gap-1 border-b border-slate-200">
          <button type="button" class="-mb-px border-b-2 px-3.5 py-2 text-[13.5px] transition" :class="bagian5 === 'siswa' ? 'border-[#1B5FD9] font-semibold text-[#1B5FD9]' : 'border-transparent font-medium text-slate-500 hover:text-slate-800'" @click="bagian5 = 'siswa'">Siswa SPMB</button>
          <button type="button" class="-mb-px border-b-2 px-3.5 py-2 text-[13.5px] transition" :class="bagian5 === 'penempatan' ? 'border-[#1B5FD9] font-semibold text-[#1B5FD9]' : 'border-transparent font-medium text-slate-500 hover:text-slate-800'" @click="bagian5 = 'penempatan'">Penempatan Kelas</button>
        </div>
        <Langkah5Diterima v-if="bagian5 === 'siswa'" :flow="flow" :jenjang="jenjang" />
        <SpmbPlacement v-else :jenjang="jenjang" @toast="(m, t) => emit('toast', m, t)" />
      </template>
    </template>
  </div>
</template>
