<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import type { SpmbJenjangKey } from '~/composables/useSpmbAdmin'
import { useSpmbAdmin } from '~/composables/useSpmbAdmin'
import type { Baris, SpmbFlow } from '~/composables/useSpmbFlow'
import { usePaginasiSpmb } from '~/composables/usePaginasiSpmb'
import { cocokPencarianSpmb } from '~/utils/spmbFlowCore'
import BadgeLanjutan from '~/components/adminV2/spmb/flow/BadgeLanjutan.vue'
import PaginationSpmb from '~/components/adminV2/spmb/flow/PaginationSpmb.vue'

// Langkah 5 — Siswa SPMB (simple): satu daftar anak berkeputusan Lulus,
// centang lalu pilih aksi di toolbar (pasang kode keuangan / kirim WA
// kelulusan / kirim akses portal). Jenjang sudah ter-scope dari parent.
const props = defineProps<{ flow: SpmbFlow, jenjang: SpmbJenjangKey }>()

const admin = useSpmbAdmin()

const cari = ref('')
const saringStatus = ref<'' | 'belum-kode' | 'belum-wa' | 'lunas' | 'perbaikan'>('')
const keu = (b: Baris) => props.flow.keuMap[b.id]
const calon = (b: Baris) => keu(b)?.status === 'Calon Siswa'
const perluPerbaikan = (b: Baris) => b.lanjutan?.keadaan === 'perlu_perbaikan'

const cocokCari = (b: Baris) => cocokPencarianSpmb(cari.value, [b.id, b.r.s_nama, b.r.s_nisn, b.r.o_nama, b.r.o_hp, b.r.jurusan, b.nis, b.lanjutan?.asalNis])
const tampil = computed(() => props.flow.lulusList.filter(b => cocokCari(b) && (
  !saringStatus.value
  || (saringStatus.value === 'belum-kode' && !keu(b)?.kode)
  || (saringStatus.value === 'belum-wa' && !b.dikabari)
  || (saringStatus.value === 'lunas' && keu(b)?.tahap1 === 'Lunas')
  || (saringStatus.value === 'perbaikan' && perluPerbaikan(b))
)))
const pg = usePaginasiSpmb(() => tampil.value, () => [cari.value, saringStatus.value, props.jenjang])

const ringkas = computed(() => ({
  total: props.flow.lulusList.length,
  belumKode: props.flow.lulusList.filter(b => !keu(b)?.kode).length,
  belumWa: props.flow.lulusList.filter(b => !b.dikabari).length,
  perbaikan: props.flow.lulusList.filter(perluPerbaikan).length
}))

const terpilih = computed(() => props.flow.lulusList.filter(b => props.flow.pilihTempat.has(b.id)))
const adaBelumDicatat = computed(() => terpilih.value.some(b => !b.studentId || perluPerbaikan(b)))
const labelKode = computed(() => adaBelumDicatat.value
  ? (props.flow.kodeTerima ? 'Catat + Pasang Kode' : 'Catat sebagai Siswa SPMB')
  : 'Pasang Kode')
const semuaTampilTerpilih = computed(() => tampil.value.length > 0 && tampil.value.every(b => props.flow.pilihTempat.has(b.id)))

const kotakHalaman = ref<HTMLInputElement | null>(null)
const halamanTerpilih = computed(() => pg.barisHalaman.value.filter(b => props.flow.pilihTempat.has(b.id)).length)
watchEffect(() => {
  if (kotakHalaman.value) kotakHalaman.value.indeterminate = halamanTerpilih.value > 0 && halamanTerpilih.value < pg.barisHalaman.value.length
})
const toggleHalaman = (on: boolean) => pg.barisHalaman.value.forEach(b => props.flow.toggleTempat(b.id, on))
const pilihSemuaTampil = () => tampil.value.forEach(b => props.flow.toggleTempat(b.id, true))
const kosongkanPilihan = () => [...props.flow.pilihTempat].forEach(id => props.flow.toggleTempat(id, false))

// Composable memuat ulang data alur; daftar pendaftar (records) dimuat ulang di sini.
async function pasangKode() {
  const ada = props.flow.pilihTempat.size > 0
  await props.flow.prosesPenempatan()
  if (!ada) return
  admin.termuat.value = false
  admin.muat()
}
// WA kelulusan hanya ke yang belum dikabari; sisanya disebut di toast endpoint.
async function kirimWaTerpilih() {
  await props.flow.kirimWaHasil(terpilih.value.filter(b => !b.dikabari).map(b => b.id))
  kosongkanPilihan()
}
// Akses portal: server yang menjaga gerbang lunas Tahap Awal dan menyebut
// jumlah yang dilewati (belum lunas / belum dicatat / sudah aktif) di toast.
async function kirimAksesTerpilih() {
  await props.flow.kirimAkses(terpilih.value.map(b => b.id))
  kosongkanPilihan()
}

const PILL_TAHAP1: Record<string, string> = {
  Lunas: 'bg-emerald-50 text-emerald-700',
  Kurang: 'bg-amber-50 text-amber-700',
  'Belum Bayar': 'bg-rose-50 text-rose-600'
}

// Satu baris saja yang sedang diisi NIS resminya. Jalur ini satu-satunya
// untuk menetapkan NIS resmi, jadi dipertahankan sebagai tautan teks kecil.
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
    <p class="mt-1 text-[13.5px] text-slate-500">Hanya anak berkeputusan Lulus. Centang anaknya, lalu pilih aksi di toolbar: pasang kode keuangan, kirim WA kelulusan, atau kirim akses portal orang tua.</p>

    <div class="mt-3 flex flex-wrap gap-2 text-[12.5px]">
      <span class="rounded-full bg-slate-100 px-3 py-1 text-slate-600"><b class="font-semibold text-slate-800">{{ ringkas.total }}</b> siswa lulus</span>
      <span class="rounded-full bg-slate-100 px-3 py-1 text-slate-600"><b class="font-semibold text-slate-800">{{ ringkas.belumKode }}</b> belum ada kode</span>
      <span class="rounded-full bg-slate-100 px-3 py-1 text-slate-600"><b class="font-semibold text-slate-800">{{ ringkas.belumWa }}</b> belum dikabari WA</span>
      <span v-if="ringkas.perbaikan" class="rounded-full bg-amber-50 px-3 py-1 text-amber-700"><b class="font-semibold">{{ ringkas.perbaikan }}</b> perlu perbaikan lanjutan</span>
    </div>

    <div class="mt-4 flex flex-wrap items-center gap-2">
      <div class="relative min-w-0 flex-1 basis-64">
        <svg class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input v-model="cari" type="search" aria-label="Cari siswa SPMB" placeholder="Cari nama anak, NISN, no. pendaftaran, nama/HP orang tua…" class="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-10 pr-3 text-sm outline-none transition focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50">
      </div>
      <select v-model="saringStatus" aria-label="Saring status" class="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-400">
        <option value="">Semua status</option>
        <option value="belum-kode">Belum ada kode</option>
        <option value="belum-wa">Belum dikabari WA</option>
        <option value="lunas">Sudah lunas Tahap Awal</option>
        <option value="perbaikan">Perlu perbaikan lanjutan</option>
      </select>
      <button v-if="tampil.length && !semuaTampilTerpilih" type="button" class="min-h-11 rounded-xl px-3 text-[13px] font-medium text-[#1B5FD9] transition hover:bg-blue-50" @click="pilihSemuaTampil">
        Pilih semua yang tampil ({{ tampil.length }})
      </button>
    </div>

    <div v-if="flow.pilihTempat.size" class="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-3">
      <span class="text-sm font-semibold text-[#144AAB]">{{ flow.pilihTempat.size }} dipilih</span>
      <select v-model="flow.kodeTerima" aria-label="Kode keuangan" class="min-h-10 min-w-0 flex-1 basis-56 rounded-lg border border-slate-300 bg-white px-2.5 text-sm sm:flex-none">
        <option value="">Pilih kode keuangan…</option>
        <option v-for="p in flow.paketJenjang" :key="p.kode" :value="p.kode">{{ p.kode }} — {{ p.nama }}</option>
      </select>
      <button type="button" :disabled="flow.menempatkan || (!adaBelumDicatat && !flow.kodeTerima)" :title="!adaBelumDicatat && !flow.kodeTerima ? 'Pilih kode keuangannya dulu' : ''" class="min-h-10 rounded-lg bg-[#1B5FD9] px-4 text-sm font-semibold text-white transition hover:bg-[#144AAB] disabled:opacity-50" @click="pasangKode">
        {{ flow.menempatkan ? 'Memproses…' : labelKode }}
      </button>
      <button type="button" class="min-h-10 rounded-lg bg-[#128C4B] px-4 text-sm font-semibold text-white transition hover:bg-[#0F7A41]" @click="kirimWaTerpilih">
        Kirim WA Kelulusan
      </button>
      <button type="button" :disabled="flow.sedangAkses" class="min-h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50" @click="kirimAksesTerpilih">
        {{ flow.sedangAkses ? 'Mengirim…' : 'Kirim Akses Portal' }}
      </button>
      <span class="flex-1" />
      <button type="button" class="min-h-10 rounded-lg px-3 text-sm font-medium text-slate-600 transition hover:bg-white" @click="kosongkanPilihan">
        Batal pilih
      </button>
    </div>

    <div class="mt-3 overflow-x-auto rounded-xl border border-slate-200">
      <table class="tabel-kartu w-full min-w-[980px] text-left text-sm font-normal">
        <thead>
          <tr class="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <th class="w-10 px-4 py-2.5">
              <input ref="kotakHalaman" type="checkbox" class="h-5 w-5 accent-[#1B5FD9]" aria-label="Pilih semua di halaman ini" :checked="pg.barisHalaman.length > 0 && halamanTerpilih === pg.barisHalaman.length" @change="toggleHalaman(($event.target as HTMLInputElement).checked)">
            </th>
            <th class="px-3 py-2.5 font-medium">Pendaftar</th>
            <th class="px-3 py-2.5 font-medium">Jenjang &amp; Jurusan</th>
            <th class="px-3 py-2.5 font-medium">NIS</th>
            <th class="px-3 py-2.5 font-medium">Status</th>
            <th class="px-3 py-2.5 font-medium">Kode</th>
            <th class="px-3 py-2.5 font-medium">Tahap Awal</th>
            <th class="px-3 py-2.5 font-medium">WA Kelulusan</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="b in pg.barisHalaman" :key="b.id" class="border-t border-slate-100 align-top" :class="flow.pilihTempat.has(b.id) ? 'bg-blue-50/50' : ''">
            <td class="px-4 py-3">
              <input type="checkbox" class="h-5 w-5 accent-[#1B5FD9]" :aria-label="`Pilih ${b.r.s_nama}`" :checked="flow.pilihTempat.has(b.id)" @change="flow.toggleTempat(b.id, ($event.target as HTMLInputElement).checked)">
            </td>
            <td data-label="Pendaftar" class="px-3 py-3">
              <span class="font-medium">{{ b.r.s_nama }}</span>
              <span class="block text-xs text-slate-400">{{ b.id }}</span>
              <BadgeLanjutan :flow="flow" :baris="b" :jenjang="jenjang" />
            </td>
            <td data-label="Jenjang &amp; Jurusan" class="px-3 py-3">{{ jenjang }}<span v-if="b.r.jurusan" class="block text-xs text-slate-400">{{ b.r.jurusan }}</span></td>
            <td data-label="NIS" class="px-3 py-3">
              <template v-if="b.studentId">
                <span class="whitespace-nowrap font-mono text-[13px]">{{ keu(b)?.nis || b.nis || '—' }}</span>
                <span class="block text-xs text-slate-400">{{ calon(b) ? 'Sementara' : 'Resmi' }}</span>
                <span v-if="b.lanjutan?.keadaan === 'tertaut'" class="block text-xs text-slate-400">ex-{{ b.lanjutan.asalGrade === 'SMP' ? 'SMP IT BCA' : 'SMK IT Attaqwa 9' }} · {{ b.lanjutan.asalNis }}</span>
                <template v-if="calon(b)">
                  <form v-if="nisEdit === b.id" class="mt-1.5 flex flex-wrap gap-1.5" @submit.prevent="simpanNis(b)">
                    <input v-model="nisBaru" inputmode="numeric" maxlength="20" :aria-label="`NIS resmi ${b.r.s_nama}`" placeholder="NIS resmi" class="w-32 rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
                    <button type="submit" :disabled="flow.sedangResmikan || !nisBaru.trim()" class="rounded-lg bg-[#1B5FD9] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#144AAB] disabled:opacity-50">{{ flow.sedangResmikan ? 'Menyimpan…' : 'Simpan' }}</button>
                    <button type="button" class="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50" @click="nisEdit = null">Batal</button>
                  </form>
                  <button v-else type="button" class="mt-0.5 text-xs font-medium text-[#1B5FD9] hover:underline" @click="bukaNis(b)">Tetapkan NIS Resmi</button>
                </template>
              </template>
              <span v-else class="text-slate-400">—</span>
            </td>
            <td data-label="Status" class="px-3 py-3">
              <span v-if="perluPerbaikan(b)" class="whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">Perlu perbaikan lanjutan</span>
              <span v-else-if="b.lanjutan?.keadaan === 'tertaut' && b.studentId" class="whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">Calon {{ jenjang }} · Lanjutan {{ b.lanjutan.asalGrade === 'SMP' ? 'SMP BCA' : 'SMK Attaqwa 9' }}</span>
              <span v-else-if="b.studentId && keu(b) && !calon(b)" class="whitespace-nowrap rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">Siswa aktif (NIS resmi)</span>
              <span v-else-if="b.studentId && !keu(b)?.kode" class="whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">Tercatat, belum ada kode</span>
              <span v-else-if="b.studentId" class="whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">Sudah tercatat</span>
              <span v-else class="whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">Belum dicatat</span>
              <span v-if="perluPerbaikan(b)" class="block text-xs text-amber-700">Masih tertaut record {{ b.lanjutan?.asalGrade }}</span>
            </td>
            <td data-label="Kode" class="whitespace-nowrap px-3 py-3">
              <span v-if="keu(b)?.kode" class="font-mono text-[13px]">{{ keu(b)!.kode }}</span>
              <span v-else class="text-xs text-slate-400">Belum dipasang</span>
            </td>
            <td data-label="Tahap Awal" class="px-3 py-3">
              <span v-if="keu(b)?.tahap1" class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="PILL_TAHAP1[keu(b)!.tahap1]">{{ keu(b)!.tahap1 === 'Belum Bayar' ? 'Belum bayar' : keu(b)!.tahap1 }}</span>
              <span v-else class="text-slate-400">—</span>
              <span v-if="b.studentId && keu(b)?.tahap1 === 'Lunas'" class="block text-xs text-slate-400">{{ flow.aksesTerkirim(b) ? 'Akses portal sudah dikirim' : 'Akses portal belum dikirim' }}</span>
            </td>
            <td data-label="WA Kelulusan" class="whitespace-nowrap px-3 py-3">
              <span v-if="b.dikabari" class="whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">Sudah dikabari</span>
              <span v-else class="whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">Belum dikabari</span>
            </td>
          </tr>
          <tr v-if="!pg.barisHalaman.length"><td colspan="8" class="px-4 py-8 text-center text-slate-400">{{ cari || saringStatus ? 'Tidak ada siswa yang cocok dengan pencarian/saringan ini.' : `Belum ada anak yang diputuskan Lulus di ${jenjang}.` }}</td></tr>
        </tbody>
      </table>
    </div>

    <PaginationSpmb v-model:halaman="pg.halaman" v-model:per-halaman="pg.perHalaman" :total="tampil.length" />
  </section>
</template>
