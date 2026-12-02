<script setup lang="ts">
import { computed, ref } from 'vue'
import type { SpmbJenjangKey } from '~/composables/useSpmbAdmin'
import type { Baris, SpmbFlow } from '~/composables/useSpmbFlow'
import { MIN_RATA_WAWANCARA, rataWawancara } from '~/utils/spmbFlowCore'

// Langkah 4 — Hasil Tes & Keputusan: saran sistem, keputusan petugas, WA hasil, tayang ke orang tua.
const props = defineProps<{ flow: SpmbFlow, jenjang: SpmbJenjangKey }>()

const pill = {
  ok: 'bg-emerald-50 text-emerald-700',
  warn: 'bg-amber-50 text-amber-700',
  bad: 'bg-rose-50 text-rose-600',
  mut: 'bg-slate-100 text-slate-500'
}

const domain = computed(() => props.jenjang === 'SMP' ? 'smpitbca' : 'smkitattaqwa9')
const KEPUTUSAN = ['Belum Diputuskan', 'Lulus', 'Tidak Lulus', 'Cadangan']

const saran = (b: Baris) => {
  const s = props.flow.rekomendasi(b)
  return s === 'Lulus' ? { teks: 'Lulus', kelas: pill.ok }
    : s === 'Tidak Lulus' ? { teks: 'Tidak Lulus', kelas: pill.bad }
      : { teks: 'Data belum lengkap', kelas: pill.mut }
}
const bisaDikabari = (b: Baris) => b.keputusan === 'Lulus' || b.keputusan === 'Tidak Lulus'
const saring = ref<'semua' | 'lulus' | 'bawah'>('semua')
const tampil = computed(() => saring.value === 'lulus' ? props.flow.lulusTes : saring.value === 'bawah' ? props.flow.bawahBatas : props.flow.selesaiTes)
const belumDiterima = computed(() => props.flow.lulusTes.filter(b => !b.studentId).length)
const sudahDikabari = computed(() => props.flow.yangDiputuskan.length - props.flow.belumDikabari.length)
</script>

<template>
  <section class="rounded-2xl border border-slate-200 bg-white p-5">
    <h2 class="text-[17px] font-semibold">Langkah 4 — Hasil Tes &amp; Keputusan</h2>
    <p class="mt-1 text-[13.5px] text-slate-500">Di sini nilai tes dan nilai wawancara digabung. Sistem memberi saran otomatis (Lulus bila nilai tes mencapai KKM dan rata-rata skor baca Qur'an, wawancara siswa, dan wawancara orang tua minimal 60), tapi keputusan akhir tetap petugas. Daftar ini berisi semua anak yang sudah tes. Skor 75 ke atas: klik Terima untuk langsung mencatatnya sebagai Siswa SPMB. Skor di bawah 75: klik Tidak Lulus &amp; Kabari. Lalu Kirim WA Hasil untuk mengabari orang tuanya — semua tercatat rapi di rekap.</p>

    <div class="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
      <p class="font-semibold">Orang tua melihat hasil di mana?</p>
      <p class="mt-1">Di halaman hasil resmi sekolah, dengan memasukkan NISN anak — tapi hanya setelah petugas menayangkannya di bawah ini, supaya tidak ada hasil yang bocor sebelum semua keputusan selesai. WA hasil tetap dikirim sebagai kabar pertama.</p>
      <p class="mt-2">Alamat: <span class="font-mono text-[13px]">spmb.{{ domain }}.sch.id/hasil/&lt;no-pendaftaran&gt;</span></p>
      <div v-for="g in flow.gelombangList" :key="g.gelombang" class="mt-2 flex flex-wrap items-center gap-2">
        <span class="font-semibold">{{ g.label }}</span>
        <span class="text-xs text-blue-800">(berlaku untuk SMP &amp; SMK)</span>
        <span class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="g.publikasi ? pill.ok : pill.warn">{{ g.publikasi ? 'Sudah Ditayangkan' : 'Belum Ditayangkan' }}</span>
        <button
          type="button"
          class="rounded-lg px-3 py-1.5 text-xs font-medium transition"
          :class="g.publikasi ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50' : 'bg-[#2563EB] text-white hover:bg-[#1D4FD0]'"
          @click="flow.tayangkanGelombang(g)"
        >{{ g.publikasi ? 'Tarik Lagi' : `Tayangkan Hasil ${g.label}` }}</button>
      </div>
    </div>

    <div class="mt-4 flex flex-wrap gap-1.5">
      <button
        v-for="f in [{ k: 'semua', l: `Semua (${flow.selesaiTes.length})` }, { k: 'lulus', l: `Lulus Tes (${flow.lulusTes.length})` }, { k: 'bawah', l: `Di Bawah Minimal (${flow.bawahBatas.length})` }]" :key="f.k" type="button"
        class="rounded-full px-3.5 py-1.5 text-xs font-medium transition"
        :class="saring === f.k ? 'bg-[#123A7D] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'"
        @click="saring = f.k as typeof saring"
      >{{ f.l }}</button>
    </div>
    <div class="mt-3 flex flex-wrap items-center gap-2 text-sm">
      <label for="kode-terima-4" class="font-medium text-slate-700">Kode Keuangan untuk siswa yang diterima</label>
      <select id="kode-terima-4" v-model="flow.kodeTerima" class="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm sm:w-auto">
        <option value="">Pasang belakangan di menu Keuangan</option>
        <option v-for="p in flow.paketJenjang" :key="p.kode" :value="p.kode">{{ p.kode }} — {{ p.nama }}</option>
      </select>
      <span class="text-xs text-slate-500">Tagihan Tingkat 1 (administrasi Tahap 1) langsung dirilis ke Portal Orang Tua.</span>
    </div>
    <div class="mt-3 overflow-x-auto rounded-xl border border-slate-200">
      <table class="tabel-kartu w-full min-w-[1020px] text-left text-sm font-normal">
        <thead>
          <tr class="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <th class="px-4 py-2.5 font-medium">Pendaftar</th>
            <th class="px-3 py-2.5 font-medium">Gel.</th>
            <th class="px-3 py-2.5 font-medium">Nilai Tes</th>
            <th class="px-3 py-2.5 font-medium">Nilai Wawancara</th>
            <th class="px-3 py-2.5 font-medium">Saran Sistem</th>
            <th class="px-3 py-2.5 font-medium">Keputusan</th>
            <th class="px-3 py-2.5 font-medium">WA Hasil</th>
            <th class="px-4 py-2.5 font-medium" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="b in tampil" :key="b.id" class="border-t border-slate-100 align-top">
            <td data-label="Pendaftar" class="px-4 py-3">
              {{ b.r.s_nama }}
              <span class="block text-xs text-slate-400">{{ b.id }}</span>
            </td>
            <td data-label="Gel." class="px-3 py-3">
              <select v-model.number="flow.kepForm[b.id]!.gel" :aria-label="`Gelombang ${b.r.s_nama}`" class="rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
                <option v-for="g in flow.gelombangList" :key="g.gelombang" :value="g.gelombang">{{ g.gelombang }}</option>
              </select>
            </td>
            <td data-label="Nilai Tes" class="px-3 py-3">
              {{ b.tes ? b.tes.skor : '—' }}
              <span class="block text-xs text-slate-400">min. {{ flow.batasTes(b.gel) }}</span>
            </td>
            <td data-label="Nilai Wawancara" class="whitespace-nowrap px-3 py-3 text-[13px]">
              <span class="block">Qur'an <b>{{ b.waw?.skor_quran ?? '—' }}</b></span>
              <span class="block">Siswa <b>{{ b.waw?.skor_siswa ?? '—' }}</b></span>
              <span class="block">Orang tua <b>{{ b.waw?.skor ?? '—' }}</b></span>
              <span class="mt-0.5 block text-xs text-slate-400">Rata-rata {{ rataWawancara(b.waw) ?? '—' }} · min. {{ MIN_RATA_WAWANCARA }}</span>
            </td>
            <td data-label="Saran Sistem" class="px-3 py-3">
              <span class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="saran(b).kelas">{{ saran(b).teks }}</span>
            </td>
            <td data-label="Keputusan" class="px-3 py-3">
              <select v-model="flow.kepForm[b.id]!.keputusan" :aria-label="`Keputusan ${b.r.s_nama}`" class="rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
                <option v-for="k in KEPUTUSAN" :key="k">{{ k }}</option>
              </select>
            </td>
            <td data-label="WA Hasil" class="px-3 py-3">
              <span v-if="b.dikabari" class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pill.ok">Sudah Dikirim</span>
              <button v-else-if="bisaDikabari(b)" type="button" class="whitespace-nowrap rounded-lg bg-[#128C4B] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#0F7A41]" @click="flow.kirimWaHasil([b.id])">Kirim WA Hasil</button>
              <span v-else class="text-xs text-slate-400">Putuskan dulu</span>
            </td>
            <td class="px-4 py-3 text-right">
              <div class="flex flex-wrap justify-end gap-2">
                <span v-if="b.studentId" class="whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium" :class="pill.ok">Sudah jadi siswa</span>
                <button v-else-if="b.tes!.skor < flow.batasTes(b.gel)" type="button" :disabled="b.dikabari" class="whitespace-nowrap rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-rose-700 disabled:opacity-50" @click="flow.tidakLulusKabari([b.id])">Tidak Lulus &amp; Kabari</button>
                <button v-else type="button" :disabled="flow.sedangTerima" class="whitespace-nowrap rounded-lg bg-[#123A7D] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#0B2A5B] disabled:opacity-50" @click="flow.terimaSiswa([b.id])">Terima</button>
                <button type="button" class="rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#1D4FD0]" @click="flow.simpanKeputusan(b.id)">Simpan</button>
              </div>
            </td>
          </tr>
          <tr v-if="!flow.baris.length"><td colspan="8" class="px-4 py-8 text-center text-slate-400">Belum ada siswa {{ jenjang }} yang selesai tes.</td></tr>
        </tbody>
      </table>
    </div>

    <div class="mt-3 flex flex-wrap items-center gap-3">
      <button v-if="belumDiterima" type="button" :disabled="flow.sedangTerima" class="rounded-lg bg-[#123A7D] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0B2A5B] disabled:opacity-50" @click="flow.terimaSemua()">
        {{ flow.sedangTerima ? 'Memproses…' : `Terima Semua yang Lulus Tes (${belumDiterima})` }}
      </button>
      <button v-if="flow.bawahBatas.some(b => !b.dikabari)" type="button" class="rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700" @click="flow.tidakLulusKabariSemua()">
        Tidak Lulus &amp; Kabari Semua di Bawah Minimal ({{ flow.bawahBatas.filter(b => !b.dikabari).length }})
      </button>
      <button type="button" :disabled="!flow.belumDikabari.length" class="rounded-lg bg-[#128C4B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0F7A41] disabled:opacity-50" @click="flow.kirimWaHasilSemua()">
        Kirim WA Hasil ke Semua yang Belum Dikabari ({{ flow.belumDikabari.length }})
      </button>
      <p class="text-xs text-slate-500">{{ flow.yangDiputuskan.length }} sudah diputuskan Lulus / Tidak Lulus · {{ sudahDikabari }} sudah dikabari · {{ flow.belumDikabari.length }} belum dikabari.</p>
    </div>
  </section>
</template>
