<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQueryRef } from '~/composables/useQueryRef'
import type { SpmbJenjangKey } from '~/composables/useSpmbAdmin'
import type { SpmbFlow } from '~/composables/useSpmbFlow'
import { SPMB_MAPEL, cocokPencarianSpmb } from '~/utils/spmbFlowCore'
import CariSpmb from '~/components/adminV2/spmb/flow/CariSpmb.vue'
import PengujianBankSoalAdmin from '~/components/adminV2/spmb/flow/PengujianBankSoalAdmin.vue'
import PaginationSpmb from '~/components/adminV2/spmb/flow/PaginationSpmb.vue'
import { usePaginasiSpmb } from '~/composables/usePaginasiSpmb'

// Langkah 3 — Tes & Wawancara: jadwal tes, Bank Soal SPMB, hasil tes, wawancara orang tua.
const props = defineProps<{ flow: SpmbFlow, jenjang: SpmbJenjangKey }>()

type Sub = 'jadwal' | 'banksoal' | 'pengujian' | 'hasiltes' | 'wawancara'
const SUB_LIST: Array<{ k: Sub, l: string }> = [
  { k: 'jadwal', l: 'Jadwal Tes' },
  { k: 'banksoal', l: 'Bank Soal SPMB' },
  { k: 'pengujian', l: 'Pengujian Guru' },
  { k: 'hasiltes', l: 'Hasil Tes' },
  { k: 'wawancara', l: 'Wawancara' }
]
const sub = useQueryRef<Sub>('sub', 'jadwal', SUB_LIST.map(t => t.k))

const HURUF = ['A', 'B', 'C', 'D']
const pill = {
  ok: 'bg-emerald-50 text-emerald-700',
  warn: 'bg-amber-50 text-amber-700',
  bad: 'bg-rose-50 text-rose-600',
  mut: 'bg-slate-100 text-slate-500',
  blue: 'bg-blue-50 text-blue-700'
}
const input = 'mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50'

const onImpor = async (e: Event) => {
  const el = e.target as HTMLInputElement
  await props.flow.imporSoal(el.files?.[0])
  el.value = ''
}

const statusTes = (b: SpmbFlow['baris'][number]) => {
  if (!b.tes) return { teks: 'Belum Tes', kelas: pill.mut }
  const batas = props.flow.batasTes(b.gel)
  return b.tes.skor >= batas
    ? { teks: `Lulus tes · min. ${batas}`, kelas: pill.ok }
    : { teks: `Di bawah ${batas}`, kelas: pill.bad }
}
// Keputusan Diterima / Tidak Diterima hanya di Langkah 4 (data tes + wawancara
// ada di sana); tabel ini murni hasil tes + rincian jawaban.

const cari = ref('')
const cocokCari = (b: SpmbFlow['baris'][number]) => cocokPencarianSpmb(cari.value, [b.id, b.r.s_nama, b.r.s_nisn, b.r.o_nama, b.r.o_hp, b.r.jurusan, b.nis])
const barisHasilTes = computed(() => props.flow.baris.filter(cocokCari))
const filterW = ref<'semua' | 'Perencanaan' | 'Terjadwal' | 'Selesai'>('semua')
const dasarWawancara = computed(() => props.flow.baris.filter(b =>
  filterW.value === 'semua' || props.flow.statusWawancara(b) === filterW.value
))
const barisWawancara = computed(() => dasarWawancara.value.filter(cocokCari))
const pgTes = usePaginasiSpmb(() => barisHasilTes.value, () => [cari.value, props.jenjang])
const pgWaw = usePaginasiSpmb(() => barisWawancara.value, () => [cari.value, filterW.value, props.jenjang])
// Gelombang ditampilkan sebagai baris ringkasan; form hanya terbuka satu.
const gelTerbuka = ref<number | null>(null)
// Gelombang yang baru ditambah langsung terbuka formnya.
watch(() => props.flow.gelombangList.length, (baru, lama) => {
  if (baru > lama) gelTerbuka.value = props.flow.gelombangList[baru - 1]?.gelombang ?? null
})
const metaGel = (g: { gelombang: number, label: string }) => {
  const f = props.flow.formGel[g.gelombang]
  if (!f) return g.label
  const tgl = f.tes_local ? new Date(f.tes_local).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'jadwal belum diatur'
  return `${tgl} · ${f.durasi} menit · KKM ${f.kkm} · ${f.jumlah_soal} soal`
}
const statusGel = (g: { gelombang: number }) => {
  const f = props.flow.formGel[g.gelombang]
  if (!f?.tes_local) return { teks: 'Belum diatur', kelas: pill.warn }
  const mulai = new Date(f.tes_local).getTime()
  const kini = Date.now()
  if (kini < mulai) return { teks: 'Belum mulai', kelas: pill.warn }
  if (kini <= mulai + (f.durasi || 0) * 60000) return { teks: 'Berlangsung', kelas: pill.ok }
  return { teks: 'Selesai', kelas: pill.mut }
}
const ringkasWawancara = computed(() => ({
  Perencanaan: props.flow.baris.filter(b => props.flow.statusWawancara(b) === 'Perencanaan').length,
  Terjadwal: props.flow.baris.filter(b => props.flow.statusWawancara(b) === 'Terjadwal').length,
  Selesai: props.flow.baris.filter(b => props.flow.statusWawancara(b) === 'Selesai').length
}))
</script>

<template>
  <section class="rounded-2xl border border-slate-200 bg-white p-5">
    <h2 class="text-[17px] font-semibold">Tes &amp; Wawancara</h2>
    <p class="mt-1 text-[13.5px] text-slate-500">Siswa masuk dengan nomor pendaftaran dan token di kartu tes. Login dibuka 10 menit sebelum jam tes, soal tampil saat jam tes dimulai.</p>

    <div class="mt-3 flex flex-wrap items-center gap-1 border-b border-slate-200">
      <button
        v-for="t in SUB_LIST" :key="t.k" type="button"
        class="-mb-px border-b-2 px-3.5 py-2 text-[13.5px] transition"
        :class="sub === t.k ? 'border-[#1B5FD9] font-semibold text-[#1B5FD9]' : 'border-transparent font-medium text-slate-500 hover:text-slate-800'"
        @click="sub = t.k"
      >{{ t.l }}</button>
      <button v-if="sub === 'jadwal'" type="button" class="ml-auto mb-1.5 rounded-lg bg-[#1B5FD9] px-3.5 py-2 text-[13px] font-semibold text-white transition hover:bg-[#175CD3]" @click="flow.tambahGelombang()">+ Gelombang</button>
    </div>

    <!-- Jadwal Tes -->
    <div v-if="sub === 'jadwal'" class="mt-1">
      <div v-for="g in flow.gelombangList" :key="g.gelombang" class="border-b border-slate-100">
        <button type="button" class="flex w-full min-w-0 items-center gap-3 py-3.5 text-left" :aria-expanded="gelTerbuka === g.gelombang" @click="gelTerbuka = gelTerbuka === g.gelombang ? null : g.gelombang">
          <span class="whitespace-nowrap text-[14.5px] font-semibold text-slate-800">{{ g.label }}</span>
          <span class="min-w-0 truncate text-[13px] text-slate-500">{{ metaGel(g) }}</span>
          <span class="ml-auto flex-none whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="statusGel(g).kelas">{{ statusGel(g).teks }}</span>
          <span class="flex-none text-slate-400 transition" :class="gelTerbuka === g.gelombang ? 'rotate-180' : ''">▾</span>
        </button>
        <div v-if="gelTerbuka === g.gelombang && flow.formGel[g.gelombang]" class="pb-5">
            <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <div>
                <label class="text-[13px] text-slate-500" :for="`gel-nama-${g.gelombang}`">Nama Gelombang</label>
                <input :id="`gel-nama-${g.gelombang}`" v-model="flow.formGel[g.gelombang]!.label" :class="input">
              </div>
              <div>
                <label class="text-[13px] text-slate-500" :for="`gel-tes-${g.gelombang}`">Tanggal &amp; Jam Tes</label>
                <input :id="`gel-tes-${g.gelombang}`" v-model="flow.formGel[g.gelombang]!.tes_local" type="datetime-local" :class="input">
              </div>
              <div>
                <label class="text-[13px] text-slate-500" :for="`gel-durasi-${g.gelombang}`">Durasi Tes (menit)</label>
                <input :id="`gel-durasi-${g.gelombang}`" v-model.number="flow.formGel[g.gelombang]!.durasi" type="number" min="5" max="600" :class="input">
              </div>
              <div>
                <label class="text-[13px] text-slate-500" :for="`gel-kkm-${g.gelombang}`">Nilai Minimal Lulus (KKM)</label>
                <input :id="`gel-kkm-${g.gelombang}`" v-model.number="flow.formGel[g.gelombang]!.kkm" type="number" min="0" max="100" :class="input">
              </div>
              <div>
                <label class="text-[13px] text-slate-500" :for="`gel-jml-${g.gelombang}`">Jumlah Soal Tampil per Siswa</label>
                <input :id="`gel-jml-${g.gelombang}`" v-model.number="flow.formGel[g.gelombang]!.jumlah_soal" type="number" min="1" max="100" :class="input">
              </div>
              <label class="flex items-center gap-2 pt-6 text-sm">
                <input v-model="flow.formGel[g.gelombang]!.acak_soal" type="checkbox" class="h-4 w-4">
                Acak soal tiap siswa (set soal berbeda)
              </label>
              <div>
                <label class="text-[13px] text-slate-500" :for="`gel-waw-${g.gelombang}`">Tanggal Wawancara Orang Tua</label>
                <input :id="`gel-waw-${g.gelombang}`" v-model="flow.formGel[g.gelombang]!.wawancara_tgl" type="date" :class="input">
              </div>
            </div>
            <div class="mt-4 flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs text-slate-400">Login dibuka 10 menit sebelum jam tes; soal tertutup saat durasi habis.</p>
              <div class="flex gap-2">
                <button type="button" class="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50" @click="gelTerbuka = null">Tutup</button>
                <button type="button" class="rounded-lg bg-[#1B5FD9] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#175CD3]" @click="flow.simpanGelombang(g)">Simpan jadwal</button>
              </div>
            </div>
        </div>
      </div>
      <p v-if="!flow.gelombangList.length" class="px-4 py-8 text-center text-sm text-slate-400">Belum ada gelombang. Klik + Gelombang untuk menambahkan.</p>
    </div>

    <!-- Bank Soal SPMB -->
    <div v-else-if="sub === 'banksoal'" class="mt-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 class="text-sm font-semibold">Bank Soal {{ jenjang }} <span class="ml-1 rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pill.blue">{{ flow.soalBank.length }} soal</span></h3>
          <p class="mt-1 text-xs text-slate-500">Satu bank untuk semua gelombang. Soal dikelompokkan per mata pelajaran; jumlah soal tampil dibagi rata ke tiap mapel, dan urutan soal &amp; pilihan diacak di dalam mapelnya saja.</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <select v-model="flow.imporMapel" aria-label="Mata pelajaran soal yang diimpor" class="rounded-lg border border-slate-300 px-2.5 py-2 text-xs">
            <option value="">Mapel impor (ikuti berkas)</option>
            <option v-for="m in SPMB_MAPEL" :key="m" :value="m">{{ m }}</option>
          </select>
          <label class="cursor-pointer rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#1D4FD0]">
            Impor Word
            <input type="file" accept=".docx" class="sr-only" aria-label="Impor soal dari Word" @change="onImpor">
          </label>
          <button type="button" class="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50" @click="flow.eksporSoal()">Ekspor Word</button>
          <button type="button" class="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50" @click="flow.unduhTemplateSoal()">Template</button>
          <button v-if="flow.soalBank.length" type="button" class="rounded-lg border border-rose-200 px-3.5 py-2 text-xs font-medium text-rose-600 transition hover:bg-rose-50" @click="flow.hapusSemuaSoal()">Hapus Semua Soal</button>
        </div>
      </div>
      <p class="mt-2 text-xs text-slate-400">Impor langsung masuk begitu berkas dipilih (maks. 300 soal per berkas, pilihan ganda A–D; bila ada satu soal bermasalah, tidak ada yang masuk). Mapel diambil dari baris MATA_PELAJARAN tiap soal di berkas; soal tanpanya masuk ke mapel yang dipilih.</p>

      <details class="mt-4 rounded-xl border border-slate-200 p-4">
        <summary class="cursor-pointer text-sm font-semibold">Tambah satu soal</summary>
        <label class="mt-3 block text-sm" for="soal-mapel">Mata Pelajaran</label>
        <select id="soal-mapel" v-model="flow.formSoal.mapel" :class="input">
          <option value="">Pilih mata pelajaran</option>
          <option v-for="m in SPMB_MAPEL" :key="m" :value="m">{{ m }}</option>
        </select>
        <label class="mt-3 block text-sm" for="soal-tanya">Pertanyaan</label>
        <textarea id="soal-tanya" v-model="flow.formSoal.pertanyaan" rows="2" :class="input" />
        <div class="mt-3 grid gap-2 sm:grid-cols-2">
          <div v-for="(k, i) in (['a', 'b', 'c', 'd'] as const)" :key="k">
            <label class="text-sm" :for="`soal-${k}`">Pilihan {{ HURUF[i] }}</label>
            <input :id="`soal-${k}`" v-model="flow.formSoal[k]" :class="input">
          </div>
        </div>
        <label class="mt-3 block text-sm" for="soal-kunci">Kunci Jawaban</label>
        <select id="soal-kunci" v-model.number="flow.formSoal.kunci" :class="input">
          <option v-for="(h, i) in HURUF" :key="h" :value="i">{{ h }}</option>
        </select>
        <button type="button" class="mt-3 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1D4FD0]" @click="flow.tambahSoal()">Simpan Soal</button>
      </details>

      <div v-for="[mapel, daftar] in flow.soalPerMapel" :key="mapel" class="mt-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h4 class="text-sm font-semibold">{{ mapel }} <span class="ml-1 rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pill.blue">{{ daftar.length }} soal</span></h4>
          <button type="button" class="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-600 transition hover:bg-rose-50" @click="flow.hapusSemuaSoal(mapel)">Hapus Soal {{ mapel }}</button>
        </div>
        <ol class="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200 px-4">
          <li v-for="(q, qi) in daftar" :key="q.id" class="py-2.5 text-sm">
            <div class="flex items-start justify-between gap-2">
              <p><span class="text-slate-400">{{ qi + 1 }}.</span> {{ q.pertanyaan }}</p>
              <button type="button" class="flex-none rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-600 transition hover:bg-rose-50" :aria-label="`Hapus soal ${mapel} nomor ${qi + 1}`" @click="flow.hapusSoal(q)">Hapus</button>
            </div>
            <ul class="mt-1.5 grid gap-1 sm:grid-cols-2">
              <li
                v-for="(o, oi) in q.opsi" :key="oi"
                class="rounded-lg px-2.5 py-1 text-[13px]"
                :class="oi === q.kunci ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-50 text-slate-600'"
              >{{ HURUF[oi] }}. {{ o }}<span v-if="oi === q.kunci" class="ml-1 font-medium">✓</span></li>
            </ul>
          </li>
        </ol>
      </div>
      <p v-if="!flow.soalBank.length" class="mt-4 rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-400">Bank soal masih kosong. Impor file Word atau tambah soal.</p>
    </div>

    <!-- Pengujian Bank Soal oleh Guru (Superadmin) -->
    <PengujianBankSoalAdmin v-else-if="sub === 'pengujian'" :jenjang="jenjang" @toast="(m, t) => flow.toast(m, t !== 'failed')" />

    <!-- Hasil Tes -->
    <div v-else-if="sub === 'hasiltes'" class="mt-4">
      <div class="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
        <p class="font-semibold">Hasil Tes</p>
        <p class="mt-1">Nilai muncul otomatis begitu anak selesai tes dari link uniknya — petugas tidak perlu input nilai. Tabel ini hanya hasil tes: keputusan Diterima / Tidak Diterima hanya ada di Langkah 4 Keputusan, karena di sana nilai tes dan wawancara tampil bersama. Yang di bawah KKM tidak otomatis gugur, tetap bisa diterima manual oleh petugas setelah digabung nilai wawancara. Tombol Kirim Link Tes memasukkan pesan berisi link tes dan kartu tes anak ke antrean WA; token tes ada di kartu tes.</p>
      </div>
      <CariSpmb v-model="cari" class="mt-3" :tampil="barisHasilTes.length" :total="flow.baris.length" />
      <div class="mt-3 overflow-x-auto rounded-xl border border-slate-200">
        <table class="tabel-kartu w-full min-w-[840px] text-left text-sm font-normal">
          <thead>
            <tr class="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <th class="px-4 py-2.5 font-medium">No. Pendaftaran</th>
              <th class="px-3 py-2.5 font-medium">Nama</th>
              <th class="px-3 py-2.5 font-medium">Gel.</th>
              <th class="px-3 py-2.5 font-medium">Benar</th>
              <th class="px-3 py-2.5 font-medium">Skor</th>
              <th class="px-3 py-2.5 font-medium">Status</th>
              <th class="px-4 py-2.5 font-medium" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="b in pgTes.barisHalaman" :key="b.id" class="border-t border-slate-100 align-top">
              <td data-label="No. Pendaftaran" class="whitespace-nowrap px-4 py-3 text-slate-500">{{ b.id }}</td>
              <td data-label="Nama" class="px-3 py-3">{{ b.r.s_nama }}</td>
              <td data-label="Gel." class="px-3 py-3">{{ b.gel }}</td>
              <td data-label="Benar" class="whitespace-nowrap px-3 py-3">{{ b.tes ? `${b.tes.benar}/${b.tes.total}` : '—' }}</td>
              <td data-label="Skor" class="px-3 py-3">{{ b.tes ? b.tes.skor : '—' }}</td>
              <td data-label="Status" class="px-3 py-3">
                <span class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="statusTes(b).kelas">{{ statusTes(b).teks }}</span>
              </td>
              <td class="w-[196px] px-4 py-3">
                <!-- Satu kolom aksi lebar tetap: tombol seragam bertumpuk, tidak wrap acak. -->
                <div class="ml-auto flex w-[164px] flex-col gap-1.5">
                  <button v-if="!b.tes" type="button" :disabled="flow.linkSedangKirim.has(b.id)" class="w-full whitespace-nowrap rounded-lg bg-[#128C4B] px-3 py-2 text-center text-xs font-medium text-white transition hover:bg-[#0F7A41] disabled:opacity-50" @click="flow.kirimLinkTes(b.id)">{{ flow.linkSedangKirim.has(b.id) ? 'Mengirim…' : 'Kirim Link Tes via WA' }}</button>
                  <template v-else>
                    <span v-if="b.studentId" class="w-full whitespace-nowrap rounded-lg px-3 py-2 text-center text-xs font-medium" :class="pill.ok">Sudah jadi siswa</span>
                    <span v-else-if="b.keputusan === 'Lulus'" class="w-full whitespace-nowrap rounded-lg px-3 py-2 text-center text-xs font-medium" :class="pill.ok">Keputusan: Lulus</span>
                    <span v-else-if="b.keputusan === 'Tidak Lulus'" class="w-full whitespace-nowrap rounded-lg px-3 py-2 text-center text-xs font-medium" :class="pill.bad">Keputusan: Tidak Lulus</span>
                    <span v-if="b.dikabari" class="w-full whitespace-nowrap rounded-lg px-3 py-2 text-center text-xs font-medium" :class="pill.ok">WA hasil terkirim</span>
                    <button type="button" class="w-full whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-center text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900" @click="flow.bukaRincian(b.id, b.r.s_nama)">Lihat Jawaban</button>
                  </template>
                </div>
              </td>
            </tr>
            <tr v-if="!pgTes.barisHalaman.length"><td colspan="7" class="px-4 py-8 text-center text-slate-400">{{ cari ? 'Tidak ada pendaftar yang cocok dengan pencarian ini.' : `Belum ada pendaftar ${jenjang}.` }}</td></tr>
          </tbody>
        </table>
      </div>
      <PaginationSpmb v-model:halaman="pgTes.halaman" v-model:per-halaman="pgTes.perHalaman" :total="barisHasilTes.length" satuan="pendaftar" />
    </div>

    <!-- Wawancara -->
    <div v-else class="mt-4">
      <div class="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
        <p class="font-semibold">Tes Baca Qur'an &amp; Wawancara</p>
        <p class="mt-1">Alurnya tiga tahap: <b>1 Perencanaan</b> (tanggal wawancara gelombang belum diatur di Jadwal Tes) → <b>2 Terjadwal</b> (tanggal sudah diatur) → <b>3 Selesai</b> (tiga skor terisi, status naik sendiri). Semua perubahan tersimpan otomatis, tidak perlu tombol Simpan. Skor hanya terlihat oleh manajemen sekolah, tidak tampil di halaman orang tua.</p>
      </div>
      <CariSpmb v-model="cari" class="mt-3" :tampil="barisWawancara.length" :total="dasarWawancara.length" />
      <div class="mt-3 grid grid-cols-3 gap-2 text-center">
        <button type="button" class="rounded-xl border px-3 py-2.5 transition" :class="filterW === 'Perencanaan' ? 'border-amber-400 bg-amber-50' : 'border-slate-200 bg-white hover:border-slate-300'" @click="filterW = filterW === 'Perencanaan' ? 'semua' : 'Perencanaan'">
          <span class="block text-lg font-bold text-amber-700">{{ ringkasWawancara.Perencanaan }}</span>
          <span class="text-xs font-medium text-slate-500">1 · Perencanaan</span>
        </button>
        <button type="button" class="rounded-xl border px-3 py-2.5 transition" :class="filterW === 'Terjadwal' ? 'border-blue-400 bg-blue-50' : 'border-slate-200 bg-white hover:border-slate-300'" @click="filterW = filterW === 'Terjadwal' ? 'semua' : 'Terjadwal'">
          <span class="block text-lg font-bold text-blue-700">{{ ringkasWawancara.Terjadwal }}</span>
          <span class="text-xs font-medium text-slate-500">2 · Terjadwal</span>
        </button>
        <button type="button" class="rounded-xl border px-3 py-2.5 transition" :class="filterW === 'Selesai' ? 'border-emerald-400 bg-emerald-50' : 'border-slate-200 bg-white hover:border-slate-300'" @click="filterW = filterW === 'Selesai' ? 'semua' : 'Selesai'">
          <span class="block text-lg font-bold text-emerald-700">{{ ringkasWawancara.Selesai }}</span>
          <span class="text-xs font-medium text-slate-500">3 · Sudah Wawancara</span>
        </button>
      </div>
      <div class="mt-3 overflow-x-auto rounded-xl border border-slate-200">
        <table class="tabel-kartu w-full min-w-[1100px] text-left text-sm font-normal">
          <thead>
            <tr class="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <th class="px-4 py-2.5 font-medium">Pendaftar</th>
              <th class="px-3 py-2.5 font-medium">Wali</th>
              <th class="px-3 py-2.5 font-medium">Tanggal</th>
              <th class="px-3 py-2.5 font-medium">Status</th>
              <th class="px-3 py-2.5 font-medium">Baca Qur'an</th>
              <th class="px-3 py-2.5 font-medium">Wawancara Siswa</th>
              <th class="px-3 py-2.5 font-medium">Wawancara Orang Tua</th>
              <th class="px-3 py-2.5 font-medium">Catatan</th>
              <th class="px-4 py-2.5 font-medium">Tersimpan</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="b in pgWaw.barisHalaman" :key="b.id" class="border-t border-slate-100 align-top">
              <td data-label="Pendaftar" class="px-4 py-3">
                {{ b.r.s_nama }}
                <span class="block text-xs text-slate-400">{{ b.id }}</span>
              </td>
              <td data-label="Wali" class="px-3 py-3">{{ b.r.o_nama }}</td>
              <td data-label="Tanggal" class="whitespace-nowrap px-3 py-3 text-slate-500">{{ flow.gelDari(b.gel)?.wawancara_tgl || '—' }}</td>
              <td data-label="Status" class="px-3 py-3">
                <select v-model="flow.wawForm[b.id]!.status" :aria-label="`Status wawancara ${b.r.s_nama}`" class="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" @change="flow.simpanWawancara(b.id)">
                  <option value="Belum Dijadwalkan">1 · Perencanaan</option>
                  <option value="Terjadwal">2 · Terjadwal</option>
                  <option value="Selesai">3 · Selesai</option>
                </select>
                <span class="mt-1 block text-[11px] font-medium" :class="flow.statusWawancara(b) === 'Selesai' ? 'text-emerald-600' : flow.statusWawancara(b) === 'Terjadwal' ? 'text-blue-600' : 'text-amber-600'">{{ flow.statusWawancara(b) }}</span>
              </td>
              <td data-label="Baca Qur'an" class="px-3 py-3">
                <input v-model="flow.wawForm[b.id]!.skorQuran" type="number" min="0" max="100" placeholder="0–100" :aria-label="`Skor baca Qur'an ${b.r.s_nama}`" class="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" @change="flow.simpanWawancara(b.id)">
              </td>
              <td data-label="Wawancara Siswa" class="px-3 py-3">
                <input v-model="flow.wawForm[b.id]!.skorSiswa" type="number" min="0" max="100" placeholder="0–100" :aria-label="`Skor wawancara siswa ${b.r.s_nama}`" class="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" @change="flow.simpanWawancara(b.id)">
              </td>
              <td data-label="Wawancara Orang Tua" class="px-3 py-3">
                <input v-model="flow.wawForm[b.id]!.skor" type="number" min="0" max="100" placeholder="0–100" :aria-label="`Skor wawancara orang tua ${b.r.s_nama}`" class="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" @change="flow.simpanWawancara(b.id)">
              </td>
              <td data-label="Catatan" class="px-3 py-3">
                <input v-model="flow.wawForm[b.id]!.catatan" placeholder="Catatan singkat" :aria-label="`Catatan wawancara ${b.r.s_nama}`" class="w-48 rounded-lg border border-slate-300 px-2 py-1.5 text-sm" @change="flow.simpanWawancara(b.id)">
              </td>
              <td class="whitespace-nowrap px-4 py-3 text-xs font-medium">
                <span v-if="flow.wawSimpan[b.id] === 'menyimpan'" class="text-slate-400">Menyimpan…</span>
                <span v-else-if="flow.wawSimpan[b.id] === 'tersimpan'" class="text-emerald-600">Tersimpan ✓</span>
                <span v-else-if="flow.wawSimpan[b.id] === 'galat'" class="text-rose-600">Gagal simpan</span>
                <span v-else class="text-slate-300">Otomatis</span>
              </td>
            </tr>
            <tr v-if="!pgWaw.barisHalaman.length"><td colspan="9" class="px-4 py-8 text-center text-slate-400">{{ cari ? 'Tidak ada pendaftar yang cocok dengan pencarian ini.' : 'Tidak ada data pada saringan ini.' }}</td></tr>
          </tbody>
        </table>
      </div>
      <PaginationSpmb v-model:halaman="pgWaw.halaman" v-model:per-halaman="pgWaw.perHalaman" :total="barisWawancara.length" satuan="pendaftar" />
    </div>

    <!-- Rincian jawaban satu calon siswa -->
    <div v-if="flow.rincian" class="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" @click.self="flow.rincian = null">
      <div class="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl" role="dialog" aria-modal="true" :aria-label="`Rincian jawaban ${flow.rincian.nama}`">
        <div class="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h3 class="text-sm font-semibold">Jawaban {{ flow.rincian.nama }}</h3>
            <p class="text-xs text-slate-500">{{ flow.rincian.id }}<template v-if="flow.rincian.data"> · Skor {{ flow.rincian.data.skor }} · Benar {{ flow.rincian.data.benar }}/{{ flow.rincian.data.total }}</template></p>
          </div>
          <button type="button" class="min-h-[44px] min-w-[44px] rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Tutup" @click="flow.rincian = null">✕</button>
        </div>
        <div class="overflow-y-auto px-5 py-3">
          <p v-if="!flow.rincian.data" class="py-6 text-center text-sm text-slate-400">Memuat…</p>
          <p v-else-if="!flow.rincian.data.butir.length" class="py-6 text-center text-sm text-slate-400">Rincian soal tidak tersedia untuk tes ini.</p>
          <ol v-else class="divide-y divide-slate-100">
            <li v-for="q in flow.rincian.data.butir" :key="q.no" class="py-3 text-sm">
              <p><span class="text-slate-400">{{ q.no }}.</span> {{ q.pertanyaan }}</p>
              <ul class="mt-1.5 grid gap-1">
                <li
                  v-for="(o, oi) in q.opsi" :key="oi" class="rounded-lg px-2.5 py-1 text-[13px]"
                  :class="oi === q.kunci ? 'bg-emerald-50 text-emerald-700' : oi === q.jawab ? 'bg-rose-50 text-rose-600' : 'bg-slate-50 text-slate-600'"
                >{{ HURUF[oi] }}. {{ o }}
                  <span v-if="oi === q.kunci" class="ml-1 font-medium">✓ kunci</span>
                  <span v-if="oi === q.jawab" class="ml-1 font-medium">· jawaban anak</span>
                </li>
              </ul>
              <p v-if="q.jawab === null" class="mt-1 text-xs font-medium text-amber-700">Tidak dijawab</p>
            </li>
          </ol>
        </div>
      </div>
    </div>
  </section>
</template>
