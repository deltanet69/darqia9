<script setup lang="ts">
import { onMounted, ref, toRef } from 'vue'
import type { SpmbJenjangKey } from '~/composables/useSpmbAdmin'
import { useSpmbFlow } from '~/composables/useSpmbFlow'
import Langkah1Pendaftar from '~/components/adminV2/spmb/flow/Langkah1Pendaftar.vue'
import Langkah2Notifikasi from '~/components/adminV2/spmb/flow/Langkah2Notifikasi.vue'
import Langkah3TesWawancara from '~/components/adminV2/spmb/flow/Langkah3TesWawancara.vue'
import Langkah4Keputusan from '~/components/adminV2/spmb/flow/Langkah4Keputusan.vue'
import Langkah5Diterima from '~/components/adminV2/spmb/flow/Langkah5Diterima.vue'

// Tab "Tes & Kelulusan": hero + 5 kartu navigasi; hanya SATU langkah tampil per waktu.
// Seluruh state & aksi ada di useSpmbFlow; tiap langkah ada di adminV2/spmb/flow/.
const props = defineProps<{ jenjang: SpmbJenjangKey }>()
const emit = defineEmits<{ toast: [pesan: string, tipe?: 'success' | 'failed'], detail: [id: string] }>()

const flow = useSpmbFlow(toRef(props, 'jenjang'), (m, t) => emit('toast', m, t))
onMounted(() => { void flow.mulai() })

const langkah = ref(1)
const LANGKAH = [
  { n: 1, judul: 'Data Pendaftar', desk: 'Semua anak yang sudah mendaftar, lengkap dengan berkasnya' },
  { n: 2, judul: 'Kirim Notifikasi WhatsApp', desk: 'Kirim pengingat / info / peringatan ke wali — satu orang atau banyak' },
  { n: 3, judul: 'Tes & Wawancara', desk: 'Atur jadwal tes, lihat nilai siswa, catat hasil wawancara orang tua' },
  { n: 4, judul: 'Hasil Tes & Keputusan', desk: 'Putuskan lulus / tidak, lalu kabari orang tuanya lewat WA' },
  { n: 5, judul: 'Siswa Diterima — Masuk Database Siswa', desk: 'Anak yang lulus dimasukkan ke Database Siswa sekolah' }
]
const CHIPS = [
  '5 langkah berurutan',
  'Template WA bebas dibuat admin',
  'Jeda WA acak 15–30 detik (anti-banned)',
  'Bank Soal SPMB tersendiri',
  'Hasil tes tampil untuk orang tua',
  'Yang lulus → Kelas SPMB 2027/2028'
]
</script>

<template>
  <div class="mt-4 space-y-4">
    <section class="rounded-2xl bg-gradient-to-br from-[#0B2A5B] to-[#14467F] p-6 text-white">
      <p class="text-[11px] font-semibold uppercase tracking-[0.18em] text-blue-200">Alur SPMB 2027/2028 · {{ jenjang === 'SMK' ? 'SMK IT Attaqwa 9' : 'SMP IT Bina Cendekia Assalam' }}</p>
      <h2 class="mt-2 text-2xl font-bold">Dari Anak Mendaftar, Sampai Resmi Jadi Siswa</h2>
      <p class="mt-2 max-w-3xl text-sm leading-relaxed text-blue-100">Lima langkah berurutan di dalam menu SPMB. Tinggal ikuti nomornya: lihat data pendaftar → kirim pesan WA → jalankan tes &amp; wawancara → putuskan lulus / tidak → yang lulus dimasukkan ke Database Siswa. Soal tes berasal dari Bank Soal SPMB (punya SPMB sendiri, terpisah dari Bank Soal LMS), dan orang tua melihat perkembangan pendaftaran anaknya di halaman hasil resmi.</p>
      <div class="mt-4 flex flex-wrap gap-2">
        <span v-for="c in CHIPS" :key="c" class="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs">{{ c }}</span>
      </div>
    </section>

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
