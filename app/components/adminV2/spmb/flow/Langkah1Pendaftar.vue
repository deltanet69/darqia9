<script setup lang="ts">
import { computed, ref } from 'vue'
import type { SpmbJenjangKey } from '~/composables/useSpmbAdmin'
import type { SpmbFlow } from '~/composables/useSpmbFlow'
import { BERKAS_WAJIB, cocokPencarianSpmb } from '~/utils/spmbFlowCore'
import CariSpmb from '~/components/adminV2/spmb/flow/CariSpmb.vue'
import PaginationSpmb from '~/components/adminV2/spmb/flow/PaginationSpmb.vue'
import { usePaginasiSpmb } from '~/composables/usePaginasiSpmb'

// Langkah 1 — Data Pendaftar: strip ringkasan alur + tabel semua pendaftar jenjang ini.
const props = defineProps<{ flow: SpmbFlow, jenjang: SpmbJenjangKey }>()
const emit = defineEmits<{ detail: [id: string] }>()

const JUMLAH_BERKAS = BERKAS_WAJIB.length
const filter = ref<'semua' | 'menunggu'>('semua')

const strip = computed(() => {
  const r = props.flow.ringkas
  return [
    { l: 'Total Pendaftar', v: r.total },
    { l: 'Berkas Lengkap', v: r.berkasLengkap },
    { l: 'Sudah Tes', v: r.sudahTes },
    { l: 'Sudah Wawancara', v: r.sudahWawancara },
    { l: 'Lulus', v: r.lulus },
    { l: 'Belum Diputuskan', v: r.belumDiputuskan },
    { l: 'Sudah Ditempatkan', v: r.ditempatkan }
  ]
})

const cari = ref('')
const cocokCari = (b: SpmbFlow['baris'][number]) => cocokPencarianSpmb(cari.value, [b.id, b.r.s_nama, b.r.s_nisn, b.r.o_nama, b.r.o_hp, b.r.jurusan, b.nis])
const tampil = computed(() => props.flow.baris.filter(b =>
  (filter.value === 'semua' || String(b.r.status).trim().toLowerCase() === 'menunggu verifikasi') && cocokCari(b)
))
const pg = usePaginasiSpmb(() => tampil.value, () => [cari.value, filter.value, props.jenjang])

const kelasStatus = (status: string, bayar: boolean) =>
  bayar ? 'bg-emerald-50 text-emerald-700'
    : String(status).toLowerCase() === 'ditolak' ? 'bg-rose-50 text-rose-600'
      : 'bg-amber-50 text-amber-700'
</script>

<template>
  <section class="rounded-2xl border border-slate-200 bg-white p-5">
    <h2 class="text-[17px] font-semibold">Langkah 1 — Data Pendaftar</h2>
    <p class="mt-1 text-[13.5px] text-slate-500">Semua anak yang mendaftar lewat formulir SPMB online. Klik <b>Lihat Detail &amp; Dokumen</b> untuk melihat data lengkap anak, data orang tua, dan file berkas yang diunggah (KK, Akta, KTP, Ijazah, Pas Foto).</p>

    <div class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
      <div v-for="item in strip" :key="item.l" class="rounded-xl bg-slate-50 px-4 py-3">
        <p class="text-xl font-semibold text-[#123A7D]">{{ item.v }}</p>
        <p class="text-xs text-slate-500">{{ item.l }}</p>
      </div>
    </div>

    <CariSpmb v-model="cari" class="mt-4" :tampil="tampil.length" :total="flow.baris.length" />

    <div class="mt-3 flex flex-wrap gap-1.5">
      <button
        v-for="f in [{ k: 'semua', l: 'Semua' }, { k: 'menunggu', l: 'Menunggu Verifikasi' }]" :key="f.k" type="button"
        class="rounded-full px-3.5 py-1.5 text-xs font-medium transition"
        :class="filter === f.k ? 'bg-[#123A7D] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'"
        @click="filter = f.k as typeof filter"
      >{{ f.l }}</button>
    </div>

    <div class="mt-3 overflow-x-auto rounded-xl border border-slate-200">
      <table class="tabel-kartu w-full min-w-[820px] text-left text-sm font-normal">
        <thead>
          <tr class="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <th class="px-4 py-2.5 font-medium">Calon Siswa</th>
            <th class="px-3 py-2.5 font-medium">Orang Tua / Wali</th>
            <th class="px-3 py-2.5 font-medium">Berkas</th>
            <th class="px-3 py-2.5 font-medium">Status</th>
            <th class="px-3 py-2.5 font-medium">Waktu Daftar</th>
            <th class="px-4 py-2.5 font-medium" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="b in pg.barisHalaman" :key="b.id" class="border-t border-slate-100 align-top">
            <td data-label="Calon Siswa" class="px-4 py-3">
              {{ b.r.s_nama }}
              <span class="block text-xs text-slate-400">{{ b.id }} · NISN {{ b.r.s_nisn || '—' }}{{ b.r.jurusan ? ` · ${b.r.jurusan}` : '' }}</span>
            </td>
            <td data-label="Orang Tua / Wali" class="px-3 py-3">
              {{ b.r.o_nama }}
              <span class="block text-xs text-slate-400">{{ b.r.o_hp }}</span>
            </td>
            <td data-label="Berkas" class="px-3 py-3">
              <span class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="b.berkas >= JUMLAH_BERKAS ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'">
                {{ b.berkas >= JUMLAH_BERKAS ? `Lengkap (${b.berkas}/${JUMLAH_BERKAS})` : `${b.berkas} dari ${JUMLAH_BERKAS} berkas` }}
              </span>
            </td>
            <td data-label="Status" class="px-3 py-3">
              <span class="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" :class="kelasStatus(b.r.status, b.bayar)">{{ b.r.status }}</span>
            </td>
            <td data-label="Waktu Daftar" class="whitespace-nowrap px-3 py-3 text-slate-500">{{ flow.fmtWaktu(b.r.waktu) }}</td>
            <td class="px-4 py-3 text-right">
              <button type="button" class="whitespace-nowrap rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#1D4FD0]" @click="emit('detail', b.id)">Lihat Detail &amp; Dokumen</button>
            </td>
          </tr>
          <tr v-if="!pg.barisHalaman.length">
            <td colspan="6" class="px-4 py-8 text-center text-slate-400">{{ cari ? 'Tidak ada pendaftar yang cocok dengan pencarian ini.' : filter === 'menunggu' ? 'Tidak ada pendaftar yang menunggu verifikasi.' : `Belum ada pendaftar ${jenjang}.` }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <PaginationSpmb v-model:halaman="pg.halaman" v-model:per-halaman="pg.perHalaman" :total="tampil.length" satuan="pendaftar" />
  </section>
</template>
