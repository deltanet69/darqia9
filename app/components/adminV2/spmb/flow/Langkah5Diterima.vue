<script setup lang="ts">
import { computed, ref } from 'vue'
import type { SpmbJenjangKey } from '~/composables/useSpmbAdmin'
import { useSpmbAdmin } from '~/composables/useSpmbAdmin'
import type { Baris, SpmbFlow } from '~/composables/useSpmbFlow'
import { cocokPencarianSpmb } from '~/utils/spmbFlowCore'
import CariSpmb from '~/components/adminV2/spmb/flow/CariSpmb.vue'
import BadgeLanjutan from '~/components/adminV2/spmb/flow/BadgeLanjutan.vue'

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

const cari = ref('')
const cocokCari = (b: Baris) => cocokPencarianSpmb(cari.value, [b.id, b.r.s_nama, b.r.s_nisn, b.r.o_nama, b.r.o_hp, b.r.jurusan, b.nis, b.lanjutan?.asalNis])
const tampil = computed(() => props.flow.lulusList.filter(cocokCari))
const belumDikabariLulus = computed(() => props.flow.lulusList.filter(b => !b.dikabari))

const PILL_TAHAP1: Record<string, string> = {
  Lunas: 'bg-emerald-50 text-emerald-700',
  Kurang: 'bg-amber-50 text-amber-700',
  'Belum Bayar': 'bg-rose-50 text-rose-600'
}
const keu = (b: Baris) => props.flow.keuMap[b.id]
const calon = (b: Baris) => keu(b)?.status === 'Calon Siswa'
// Siswa SPMB yang sudah tercatat tapi belum punya kode tetap bisa dicentang untuk dipasangi kode.
const perluPerbaikan = (b: Baris) => b.lanjutan?.keadaan === 'perlu_perbaikan'
const bisaDipilih = (b: Baris) => !b.studentId || perluPerbaikan(b) || (calon(b) && !keu(b)?.kode)
const hanyaKode = computed(() => props.flow.pilihTempat.size > 0 && props.flow.lulusList.filter(b => props.flow.pilihTempat.has(b.id)).every(b => b.studentId && !perluPerbaikan(b)))
const adaPerbaikanDipilih = computed(() => props.flow.lulusList.some(b => props.flow.pilihTempat.has(b.id) && perluPerbaikan(b)))

// Satu baris saja yang sedang diisi NIS resminya.
const nisEdit = ref<string | null>(null)
const nisBaru = ref('')
const bukaNis = (b: Baris) => { nisEdit.value = b.id; nisBaru.value = '' }
async function simpanNis(b: Baris) {
  if (await props.flow.resmikanNis(b, nisBaru.value)) nisEdit.value = null
}
</script>

<template>
  <section class="rounded-2xl border border-slate-200 bg-white p-5">
    <h2 class="text-[17px] font-semibold">Siswa SPMB</h2>
    <p class="mt-1 text-[13.5px] text-slate-500">Hanya anak berkeputusan Lulus. Notifikasi WA kelulusan dikirim dari daftar ini, terpisah dari tombol keputusan. Centang lalu catat — anak jadi Siswa SPMB dengan NIS sementara untuk pembayaran administrasi. NIS resmi dan rombel diatur saat tahun ajaran dimulai.</p>

    <CariSpmb v-model="cari" class="mt-4" :tampil="tampil.length" :total="flow.lulusList.length" />

    <div class="mt-3 flex flex-wrap items-center gap-3">
      <button type="button" :disabled="!belumDikabariLulus.length" class="rounded-lg bg-[#128C4B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0F7A41] disabled:opacity-50" @click="flow.kirimWaHasil(belumDikabariLulus.map(b => b.id))">
        Kirim WA Kelulusan ke Semua yang Belum Dikabari ({{ belumDikabariLulus.length }})
      </button>
      <p class="text-xs text-slate-500">{{ flow.lulusList.length - belumDikabariLulus.length }} sudah dikabari · {{ belumDikabariLulus.length }} belum dikabari.</p>
    </div>

    <div class="mt-3 overflow-x-auto rounded-xl border border-slate-200">
      <table class="tabel-kartu w-full min-w-[1120px] text-left text-sm font-normal">
        <thead>
          <tr class="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <th class="w-10 px-4 py-2.5" />
            <th class="px-3 py-2.5 font-medium">Pendaftar</th>
            <th class="px-3 py-2.5 font-medium">Jenjang &amp; Jurusan</th>
            <th class="px-3 py-2.5 font-medium">NIS</th>
            <th class="px-3 py-2.5 font-medium">Status</th>
            <th class="px-3 py-2.5 font-medium">Kode Keuangan</th>
            <th class="px-3 py-2.5 font-medium">Tahap 1</th>
            <th class="px-3 py-2.5 font-medium">WA Kelulusan</th>
            <th class="px-3 py-2.5 font-medium">Akses Portal Orang Tua</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="b in tampil" :key="b.id" class="border-t border-slate-100 align-top">
            <td class="px-4 py-3">
              <input v-if="bisaDipilih(b)" type="checkbox" class="h-5 w-5 accent-[#123A7D]" :aria-label="`Pilih ${b.r.s_nama}`" :checked="flow.pilihTempat.has(b.id)" @change="flow.toggleTempat(b.id, ($event.target as HTMLInputElement).checked)">
            </td>
            <td data-label="Pendaftar" class="px-3 py-3">
              {{ b.r.s_nama }}
              <span class="block text-xs text-slate-400">{{ b.id }}</span>
              <BadgeLanjutan :flow="flow" :baris="b" :jenjang="jenjang" />
            </td>
            <td data-label="Jenjang &amp; Jurusan" class="px-3 py-3">{{ jenjang }}{{ b.r.jurusan ? ` · ${b.r.jurusan}` : '' }}</td>
            <td data-label="NIS" class="px-3 py-3">
              <template v-if="b.studentId">
                <span class="whitespace-nowrap font-mono text-[13px]">{{ keu(b)?.nis || b.nis || '—' }}</span>
                <span class="block text-xs text-slate-400">{{ calon(b) ? 'Sementara' : 'Resmi' }}</span>
                <span v-if="b.lanjutan?.keadaan === 'tertaut'" class="block text-xs text-slate-400">ex-{{ b.lanjutan.asalGrade === 'SMP' ? 'SMP IT BCA' : 'SMK IT Attaqwa 9' }} · {{ b.lanjutan.asalNis }}</span>
                <template v-if="calon(b)">
                  <form v-if="nisEdit === b.id" class="mt-2 flex flex-wrap gap-1.5" @submit.prevent="simpanNis(b)">
                    <input v-model="nisBaru" inputmode="numeric" maxlength="20" :aria-label="`NIS resmi ${b.r.s_nama}`" placeholder="NIS resmi" class="w-32 rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
                    <button type="submit" :disabled="flow.sedangResmikan || !nisBaru.trim()" class="rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#1D4FD0] disabled:opacity-50">{{ flow.sedangResmikan ? 'Menyimpan…' : 'Simpan' }}</button>
                    <button type="button" class="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50" @click="nisEdit = null">Batal</button>
                  </form>
                  <button v-else type="button" class="mt-2 whitespace-nowrap rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50" @click="bukaNis(b)">Tetapkan NIS Resmi</button>
                </template>
              </template>
              <span v-else class="text-slate-400">—</span>
            </td>
            <td data-label="Status" class="px-3 py-3">
              <span v-if="perluPerbaikan(b)" class="whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">Perlu perbaikan tautan</span>
              <span v-else-if="b.lanjutan?.keadaan === 'tertaut' && b.studentId" class="whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">Calon {{ jenjang }} · Lanjutan {{ b.lanjutan.asalGrade === 'SMP' ? 'SMP BCA' : 'SMK Attaqwa 9' }}</span>
              <span v-else-if="b.studentId && keu(b) && !calon(b)" class="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">Siswa aktif (NIS resmi)</span>
              <span v-else-if="b.studentId" class="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">Sudah tercatat sebagai Siswa SPMB</span>
              <span v-else class="whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">Belum dicatat</span>
            </td>
            <td data-label="Kode Keuangan" class="whitespace-nowrap px-3 py-3">
              <span v-if="keu(b)?.kode" class="font-mono text-[13px]">{{ keu(b)!.kode }}</span>
              <span v-else-if="b.studentId" class="text-xs text-slate-400">Belum dipasang</span>
              <span v-else class="text-slate-400">—</span>
            </td>
            <td data-label="Tahap 1" class="px-3 py-3">
              <span v-if="keu(b)?.tahap1" class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="PILL_TAHAP1[keu(b)!.tahap1]">{{ keu(b)!.tahap1 }}</span>
              <span v-else class="text-slate-400">—</span>
            </td>
            <td data-label="WA Kelulusan" class="whitespace-nowrap px-3 py-3">
              <span v-if="b.dikabari" class="whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">Sudah Dikirim</span>
              <button v-else type="button" class="whitespace-nowrap rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-medium text-emerald-700 transition hover:bg-emerald-50" @click="flow.kirimWaHasil([b.id])">Kirim WA Kelulusan</button>
            </td>
            <td data-label="Akses Portal Orang Tua" class="px-3 py-3">
              <div v-if="b.studentId" class="flex flex-wrap items-center gap-2">
                <span class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="flow.aksesTerkirim(b) ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'">{{ flow.aksesTerkirim(b) ? 'Sudah dikirim' : keu(b)?.tahap1 === 'Lunas' ? 'Lunas, belum dikirim' : 'Menunggu lunas Tahap Awal' }}</span>
                <button type="button" :disabled="flow.sedangAkses || keu(b)?.tahap1 !== 'Lunas'" :title="keu(b)?.tahap1 === 'Lunas' ? '' : 'Akses portal baru dikirim setelah Pembayaran Tahap Awal lunas'" class="whitespace-nowrap rounded-lg bg-[#128C4B] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#0F7A41] disabled:opacity-50" @click="flow.kirimAkses([b.id])">{{ b.lanjutan?.keadaan === 'tertaut' ? (flow.aksesTerkirim(b) ? 'Kirim Ulang Info NIS &amp; Tagihan' : 'Kirim Info NIS &amp; Tagihan via WA') : (flow.aksesTerkirim(b) ? 'Kirim Ulang' : 'Kirim Akses via WA') }}</button>
              </div>
              <span v-else class="text-xs text-slate-400">Catat dulu sebagai Siswa SPMB</span>
            </td>
          </tr>
          <tr v-if="!tampil.length"><td colspan="9" class="px-4 py-8 text-center text-slate-400">{{ cari ? 'Tidak ada siswa yang cocok dengan pencarian ini.' : `Belum ada anak yang diputuskan Lulus di ${jenjang}.` }}</td></tr>
        </tbody>
      </table>
    </div>

    <div class="mt-4 grid gap-4 lg:grid-cols-2">
      <div class="rounded-xl border border-slate-200 p-4">
        <h3 class="text-sm font-semibold">1. Catat sebagai Siswa SPMB</h3>
        <label for="kode-terima-5" class="mt-3 block text-sm font-medium text-slate-700">Kode Keuangan</label>
        <select id="kode-terima-5" v-model="flow.kodeTerima" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm">
          <option value="">Pasang belakangan di menu Keuangan</option>
          <option v-for="p in flow.paketJenjang" :key="p.kode" :value="p.kode">{{ p.kode }} — {{ p.nama }}</option>
        </select>
        <p class="mt-1.5 text-xs text-slate-500">Dipasang ke siswa yang dicentang, termasuk Siswa SPMB yang belum punya kode, lalu tagihan Tingkat 1 (administrasi Tahap 1) dirilis.</p>
        <button type="button" :disabled="flow.menempatkan || !flow.pilihTempat.size || (hanyaKode && !flow.kodeTerima)" class="mt-3 min-h-[44px] w-full rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4FD0] disabled:opacity-50 sm:w-auto" @click="masukkan()">
          {{ flow.menempatkan ? 'Memproses…' : `${adaPerbaikanDipilih ? 'Catat Ulang (Perbaikan Lanjutan)' : hanyaKode ? 'Pasang Kode Keuangan' : 'Catat sebagai Siswa SPMB'} (${flow.pilihTempat.size})` }}
        </button>
      </div>

      <div class="rounded-xl border border-slate-200 p-4">
        <h3 class="text-sm font-semibold">2. Kirim Akses Portal Orang Tua</h3>
        <p class="mt-3 text-xs text-slate-500">Akses hanya dikirim setelah Pembayaran Tahap Awal <b>lunas</b> (gerbang keseriusan) — pesan memakai template Lunas Tahap Awal. Orang tua masuk dengan NISN anak (atau NIS bila NISN belum ada) dan kata sandi acak lewat WA, wajib diganti saat pertama masuk. Orang tua yang sudah mengganti kata sandi tidak direset.</p>
        <button type="button" :disabled="flow.sedangAkses || !flow.belumDikirimAkses.length" class="mt-3 min-h-[44px] w-full rounded-lg bg-[#128C4B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0F7A41] disabled:opacity-50 sm:w-auto" @click="flow.kirimAkses(flow.belumDikirimAkses.map(b => b.id))">
          {{ flow.sedangAkses ? 'Mengirim…' : `Kirim Akses via WA ke Semua yang Belum (${flow.belumDikirimAkses.length})` }}
        </button>
      </div>
    </div>

    <div class="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
      <p class="font-semibold">Kenapa tidak langsung masuk rombel?</p>
      <p class="mt-1">Kelas reguler tahun ajaran 2027/2028 belum dibuka, dan jurusan pilihan anak tetap tersimpan di data pendaftaran. Anak sudah punya data siswa untuk keperluan keuangan dan portal orang tua, tanpa mengganggu rombel yang sudah berjalan. Tidak ada input ulang.</p>
    </div>
  </section>
</template>
