<script setup lang="ts">
import type { SpmbJenjangKey } from '~/composables/useSpmbAdmin'
import { useSpmbAdmin } from '~/composables/useSpmbAdmin'
import type { SpmbFlow } from '~/composables/useSpmbFlow'

// Langkah 5 — Siswa Diterima: anak berkeputusan Lulus dimasukkan ke Database Siswa.
const props = defineProps<{ flow: SpmbFlow, jenjang: SpmbJenjangKey }>()

const admin = useSpmbAdmin()

// Composable memuat ulang data alur; daftar pendaftar (records) dimuat ulang di sini.
// muat() dijaga `termuat`, jadi penjaganya dibuka dulu.
async function masukkan() {
  const ada = props.flow.pilihTempat.size > 0
  await props.flow.prosesPenempatan()
  if (!ada) return
  admin.termuat.value = false
  admin.muat()
}
</script>

<template>
  <section class="rounded-2xl border border-slate-200 bg-white p-5">
    <h2 class="text-[17px] font-semibold">Langkah 5 — Siswa Diterima — Masuk Database Siswa</h2>
    <p class="mt-1 text-[13.5px] text-slate-500">Daftar ini hanya berisi anak yang keputusannya Lulus. Centang lalu klik tombolnya — anak langsung tercatat sebagai siswa di kelas khusus SPMB 2027/2028 (sesuai jenjangnya), lengkap dengan NIS urut dan data orang tuanya. Nanti saat tahun ajaran dimulai, petugas memindahkan mereka ke rombel aslinya lewat menu Manajemen Kelas atau tab Penempatan Kelas.</p>

    <div class="mt-4 overflow-x-auto rounded-xl border border-slate-200">
      <table class="tabel-kartu w-full min-w-[760px] text-left text-sm font-normal">
        <thead>
          <tr class="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <th class="w-10 px-4 py-2.5" />
            <th class="px-3 py-2.5 font-medium">Pendaftar</th>
            <th class="px-3 py-2.5 font-medium">Jenjang &amp; Jurusan</th>
            <th class="px-3 py-2.5 font-medium">Kelas Tujuan</th>
            <th class="px-3 py-2.5 font-medium">Status</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="b in flow.lulusList" :key="b.id" class="border-t border-slate-100 align-top">
            <td class="px-4 py-3">
              <input v-if="!b.studentId" type="checkbox" class="h-4 w-4 accent-[#123A7D]" :aria-label="`Pilih ${b.r.s_nama}`" :checked="flow.pilihTempat.has(b.id)" @change="flow.toggleTempat(b.id, ($event.target as HTMLInputElement).checked)">
            </td>
            <td data-label="Pendaftar" class="px-3 py-3">
              {{ b.r.s_nama }}
              <span class="block text-xs text-slate-400">{{ b.id }}</span>
            </td>
            <td data-label="Jenjang &amp; Jurusan" class="px-3 py-3">{{ jenjang }}{{ b.r.jurusan ? ` · ${b.r.jurusan}` : '' }}</td>
            <td data-label="Kelas Tujuan" class="whitespace-nowrap px-3 py-3">SPMB 2027/2028</td>
            <td data-label="Status" class="px-3 py-3">
              <span v-if="b.studentId" class="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">Sudah masuk database · Kelas SPMB 2027/2028 · NIS {{ b.nis || '—' }}</span>
              <span v-else class="whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">Belum masuk database</span>
            </td>
          </tr>
          <tr v-if="!flow.lulusList.length"><td colspan="5" class="px-4 py-8 text-center text-slate-400">Belum ada anak yang diputuskan Lulus di {{ jenjang }}.</td></tr>
        </tbody>
      </table>
    </div>

    <button type="button" :disabled="flow.menempatkan || !flow.pilihTempat.size" class="mt-3 rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4FD0] disabled:opacity-50" @click="masukkan()">
      {{ flow.menempatkan ? 'Memproses…' : `Masukkan ke Database Siswa (${flow.pilihTempat.size})` }}
    </button>

    <div class="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
      <p class="font-semibold">Kenapa masuk kelas khusus dulu?</p>
      <p class="mt-1">Kelas reguler tahun ajaran 2027/2028 belum dibuka. Kelas khusus ini tempat penampungan resmi supaya data anak yang diterima tidak tercecer — anak sudah punya NIS dan tinggal dipindah ke rombel aslinya nanti. Tidak ada input ulang.</p>
    </div>
  </section>
</template>
