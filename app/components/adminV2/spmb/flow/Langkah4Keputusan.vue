<script setup lang="ts">
import { computed, ref } from 'vue'
import type { SpmbJenjangKey } from '~/composables/useSpmbAdmin'
import type { Baris, SpmbFlow } from '~/composables/useSpmbFlow'
import { MIN_RATA_WAWANCARA, cocokPencarianSpmb, rataWawancara } from '~/utils/spmbFlowCore'
import CariSpmb from '~/components/adminV2/spmb/flow/CariSpmb.vue'
import BadgeLanjutan from '~/components/adminV2/spmb/flow/BadgeLanjutan.vue'
import PaginationSpmb from '~/components/adminV2/spmb/flow/PaginationSpmb.vue'
import { usePaginasiSpmb } from '~/composables/usePaginasiSpmb'

// Langkah 4 — Hasil Tes & Keputusan: saran sistem, keputusan petugas, WA hasil, tayang ke orang tua.
const props = defineProps<{ flow: SpmbFlow, jenjang: SpmbJenjangKey }>()

const pill = {
  ok: 'bg-emerald-50 text-emerald-700',
  warn: 'bg-amber-50 text-amber-700',
  bad: 'bg-rose-50 text-rose-600',
  mut: 'bg-slate-100 text-slate-500'
}

const domain = computed(() => props.jenjang === 'SMP' ? 'smpitbca' : 'smkitattaqwa9')
const pillKeputusan = (b: Baris) => b.keputusan === 'Lulus' ? pill.ok
  : b.keputusan === 'Tidak Lulus' ? pill.bad
    : b.keputusan === 'Cadangan' ? pill.warn : pill.mut

const saran = (b: Baris) => {
  const s = props.flow.rekomendasi(b)
  return s === 'Lulus' ? { teks: 'Lulus', kelas: pill.ok }
    : s === 'Tidak Lulus' ? { teks: 'Tidak Lulus', kelas: pill.bad }
      : { teks: 'Data belum lengkap', kelas: pill.mut }
}
const bisaDikabari = (b: Baris) => b.keputusan === 'Lulus' || b.keputusan === 'Tidak Lulus'
const saring = ref<'semua' | 'lulus' | 'bawah'>('semua')
const cari = ref('')
const cocokCari = (b: SpmbFlow['baris'][number]) => cocokPencarianSpmb(cari.value, [b.id, b.r.s_nama, b.r.s_nisn, b.r.o_nama, b.r.o_hp, b.r.jurusan, b.nis])
const dasar = computed(() => saring.value === 'lulus' ? props.flow.lulusTes : saring.value === 'bawah' ? props.flow.bawahBatas : props.flow.selesaiTes)
const tampil = computed(() => dasar.value.filter(cocokCari))
const pg = usePaginasiSpmb(() => tampil.value, () => [cari.value, saring.value, props.jenjang])
const belumDiterima = computed(() => props.flow.lulusTes.filter(b => !b.studentId).length)
const sudahDikabari = computed(() => props.flow.yangDiputuskan.length - props.flow.belumDikabari.length)
</script>

<template>
  <section class="rounded-2xl border border-slate-200 bg-white p-5">
    <h2 class="text-[17px] font-semibold">Keputusan</h2>
    <p class="mt-1 text-[13.5px] text-slate-500">Nilai tes + wawancara digabung jadi saran sistem (tes mencapai KKM gelombang dan rata-rata skor wawancara minimal 60), keputusan akhir tetap petugas. Semua siswa tombolnya sama: Diterima / Tidak Diterima, termasuk yang di bawah KKM setelah digabung nilai wawancara. Tombol keputusan tidak mengirim WA — notifikasi WA hasil selalu tombol terpisah di kolom WA Hasil.</p>

    <div class="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
      <p class="font-semibold">Orang tua melihat hasil di mana?</p>
      <p class="mt-1">Di halaman hasil resmi sekolah, dengan memasukkan NISN anak — tapi hanya setelah petugas menayangkannya di bawah ini, supaya tidak ada hasil yang bocor sebelum semua keputusan selesai. WA hasil tetap dikirim sebagai kabar pertama.</p>
      <p class="mt-2">Alamat: <span class="font-mono text-[13px]">spmb.{{ domain }}.sch.id/hasil/&lt;no-pendaftaran&gt;</span></p>
      <div v-for="g in flow.gelombangList" :key="g.gelombang" class="mt-2 flex flex-wrap items-center gap-2">
        <span class="font-semibold">{{ g.label }}</span>
        <span class="text-xs text-slate-500">(berlaku untuk SMP &amp; SMK)</span>
        <span class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="g.publikasi ? pill.ok : pill.warn">{{ g.publikasi ? 'Sudah Ditayangkan' : 'Belum Ditayangkan' }}</span>
        <button
          type="button"
          class="rounded-lg px-3 py-1.5 text-xs font-medium transition"
          :class="g.publikasi ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50' : 'bg-[#2563EB] text-white hover:bg-[#1D4FD0]'"
          @click="flow.tayangkanGelombang(g)"
        >{{ g.publikasi ? 'Tarik Lagi' : `Tayangkan Hasil ${g.label}` }}</button>
      </div>
    </div>

    <CariSpmb v-model="cari" class="mt-4" :tampil="tampil.length" :total="dasar.length" />

    <div class="mt-3 flex flex-wrap gap-1.5">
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
            <th class="px-3 py-2.5 font-medium">Gelombang</th>
            <th class="px-3 py-2.5 font-medium">Nilai Tes</th>
            <th class="px-3 py-2.5 font-medium">Nilai Wawancara</th>
            <th class="px-3 py-2.5 font-medium">Saran Sistem</th>
            <th class="px-3 py-2.5 font-medium">Keputusan</th>
            <th class="px-3 py-2.5 font-medium">WA Hasil</th>
            <th class="px-4 py-2.5 font-medium" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="b in pg.barisHalaman" :key="b.id" class="border-t border-slate-100 align-top">
            <td data-label="Pendaftar" class="px-4 py-3">
              {{ b.r.s_nama }}
              <span class="block text-xs text-slate-400">{{ b.id }}</span>
              <BadgeLanjutan :flow="flow" :baris="b" :jenjang="jenjang" />
            </td>
            <td data-label="Gelombang" class="whitespace-nowrap px-3 py-3 text-slate-600">Gelombang {{ b.gel }}</td>
            <td data-label="Nilai Tes" class="px-3 py-3">
              <span v-if="b.tes" class="text-[15px] font-semibold" :class="b.tes.skor >= flow.batasTes(b.gel) ? 'text-emerald-600' : 'text-rose-600'">{{ b.tes.skor }}</span>
              <span v-else>—</span>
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
            <td data-label="Keputusan" class="whitespace-nowrap px-3 py-3">
              <span class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pillKeputusan(b)">{{ b.keputusan || 'Belum Diputuskan' }}</span>
            </td>
            <td data-label="WA Hasil" class="whitespace-nowrap px-3 py-3">
              <span v-if="b.dikabari" class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="pill.ok">Sudah Dikirim</span>
              <button v-else-if="bisaDikabari(b)" type="button" class="whitespace-nowrap rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-medium text-emerald-700 transition hover:bg-emerald-50" @click="flow.kirimWaHasil([b.id])">Kirim WA Hasil</button>
              <span v-else class="whitespace-nowrap text-xs text-slate-400">Putuskan dulu</span>
            </td>
            <td class="w-[196px] px-4 py-3">
              <!-- Satu kolom aksi lebar tetap: tombol seragam bertumpuk, tidak wrap acak. -->
              <div class="ml-auto flex w-[164px] flex-col gap-1.5">
                <span v-if="b.studentId" class="w-full whitespace-nowrap rounded-lg px-3 py-2 text-center text-xs font-medium" :class="pill.ok">Sudah jadi siswa</span>
                <template v-else>
                  <button type="button" :disabled="flow.sedangTerima || b.lanjutan?.keadaan === 'menunggu_konfirmasi'" :title="b.lanjutan?.keadaan === 'menunggu_konfirmasi' ? 'Konfirmasi lanjutan internal dulu' : ''" class="w-full whitespace-nowrap rounded-lg bg-[#1B5FD9] px-3 py-2 text-center text-xs font-medium text-white transition hover:bg-[#175CD3] disabled:opacity-50" @click="flow.terimaSiswa([b.id])">Diterima</button>
                  <button type="button" :disabled="b.keputusan === 'Tidak Lulus'" class="w-full whitespace-nowrap rounded-lg border border-rose-200 bg-white px-3 py-2 text-center text-xs font-medium text-rose-600 transition hover:bg-rose-50 disabled:opacity-50" @click="flow.putuskanTidakDiterima([b.id])">Tidak Diterima</button>
                </template>
              </div>
            </td>
          </tr>
          <tr v-if="!pg.barisHalaman.length"><td colspan="8" class="px-4 py-8 text-center text-slate-400">{{ cari ? 'Tidak ada siswa yang cocok dengan pencarian ini.' : `Belum ada siswa ${jenjang} yang selesai tes.` }}</td></tr>
        </tbody>
      </table>
    </div>

    <PaginationSpmb v-model:halaman="pg.halaman" v-model:per-halaman="pg.perHalaman" :total="tampil.length" />

    <div class="mt-3 flex flex-wrap items-center gap-3">
      <button v-if="belumDiterima" type="button" :disabled="flow.sedangTerima" class="rounded-lg bg-[#1B5FD9] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#175CD3] disabled:opacity-50" @click="flow.terimaSemua()">
        {{ flow.sedangTerima ? 'Memproses…' : `Terima Semua yang Lulus Tes (${belumDiterima})` }}
      </button>
      <button type="button" :disabled="!flow.belumDikabari.length" class="rounded-lg bg-[#128C4B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0F7A41] disabled:opacity-50" @click="flow.kirimWaHasilSemua()">
        Kirim WA Hasil ke Semua yang Belum Dikabari ({{ flow.belumDikabari.length }})
      </button>
      <p class="text-xs text-slate-500">{{ flow.yangDiputuskan.length }} sudah diputuskan Lulus / Tidak Lulus · {{ sudahDikabari }} sudah dikabari · {{ flow.belumDikabari.length }} belum dikabari.</p>
    </div>
  </section>
</template>
