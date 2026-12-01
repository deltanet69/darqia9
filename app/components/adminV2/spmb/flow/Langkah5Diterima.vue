<script setup lang="ts">
import type { SpmbJenjangKey } from '~/composables/useSpmbAdmin'
import { useSpmbAdmin } from '~/composables/useSpmbAdmin'
import type { SpmbFlow } from '~/composables/useSpmbFlow'

// Langkah 5 — Siswa SPMB: anak berkeputusan Lulus dicatat sebagai calon siswa (tanpa rombel).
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
    <h2 class="text-[17px] font-semibold">Langkah 5 — Siswa SPMB</h2>
    <p class="mt-1 text-[13.5px] text-slate-500">Daftar ini hanya berisi anak yang keputusannya Lulus. Centang lalu klik tombolnya — anak langsung tercatat sebagai Siswa SPMB dengan NIS sementara, lengkap dengan data orang tuanya. NIS sementara dipakai kasir untuk mencatat pembayaran administrasi. Siswa SPMB tidak masuk rombel Manajemen Kelas; NIS resmi dan rombel ditetapkan saat tahun ajaran dimulai.</p>

    <div class="mt-4 overflow-x-auto rounded-xl border border-slate-200">
      <table class="tabel-kartu w-full min-w-[980px] text-left text-sm font-normal">
        <thead>
          <tr class="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <th class="w-10 px-4 py-2.5" />
            <th class="px-3 py-2.5 font-medium">Pendaftar</th>
            <th class="px-3 py-2.5 font-medium">Jenjang &amp; Jurusan</th>
            <th class="px-3 py-2.5 font-medium">NIS Sementara</th>
            <th class="px-3 py-2.5 font-medium">Status</th>
            <th class="px-3 py-2.5 font-medium">Akses Portal Orang Tua</th>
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
            <td data-label="NIS Sementara" class="whitespace-nowrap px-3 py-3 font-mono text-[13px]">{{ b.studentId ? (b.nis || '—') : '—' }}</td>
            <td data-label="Status" class="px-3 py-3">
              <span v-if="b.studentId" class="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">Sudah tercatat sebagai Siswa SPMB</span>
              <span v-else class="whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">Belum dicatat</span>
            </td>
            <td data-label="Akses Portal Orang Tua" class="px-3 py-3">
              <template v-if="b.studentId">
                <span class="mr-2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="flow.aksesTerkirim(b) ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'">{{ flow.aksesTerkirim(b) ? 'Sudah dikirim' : 'Belum dikirim' }}</span>
                <button type="button" :disabled="flow.sedangAkses" class="whitespace-nowrap rounded-lg bg-[#128C4B] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#0F7A41] disabled:opacity-50" @click="flow.kirimAkses([b.id])">{{ flow.aksesTerkirim(b) ? 'Kirim Ulang' : 'Kirim Akses via WA' }}</button>
              </template>
              <span v-else class="text-xs text-slate-400">Catat dulu sebagai Siswa SPMB</span>
            </td>
          </tr>
          <tr v-if="!flow.lulusList.length"><td colspan="6" class="px-4 py-8 text-center text-slate-400">Belum ada anak yang diputuskan Lulus di {{ jenjang }}.</td></tr>
        </tbody>
      </table>
    </div>

    <button type="button" :disabled="flow.menempatkan || !flow.pilihTempat.size" class="mt-3 rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4FD0] disabled:opacity-50" @click="masukkan()">
      {{ flow.menempatkan ? 'Memproses…' : `Catat sebagai Siswa SPMB (${flow.pilihTempat.size})` }}
    </button>

    <div class="mt-4 flex flex-wrap items-center gap-3">
      <button type="button" :disabled="flow.sedangAkses || !flow.belumDikirimAkses.length" class="rounded-lg bg-[#128C4B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0F7A41] disabled:opacity-50" @click="flow.kirimAkses(flow.belumDikirimAkses.map(b => b.id))">
        {{ flow.sedangAkses ? 'Mengirim…' : `Kirim Akses via WA ke Semua yang Belum (${flow.belumDikirimAkses.length})` }}
      </button>
      <p class="text-xs text-slate-500">Orang tua masuk ke Portal Orang Tua dengan NISN anak dan kata sandi acak yang dikirim lewat WA. Kata sandi wajib diganti saat pertama masuk. Orang tua yang sudah mengganti kata sandi tidak direset.</p>
    </div>

    <div class="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
      <p class="font-semibold">Kenapa tidak langsung masuk rombel?</p>
      <p class="mt-1">Kelas reguler tahun ajaran 2027/2028 belum dibuka, dan jurusan pilihan anak tetap tersimpan di data pendaftaran. Anak sudah punya data siswa untuk keperluan keuangan dan portal orang tua, tanpa mengganggu rombel yang sudah berjalan. Tidak ada input ulang.</p>
    </div>
  </section>
</template>
