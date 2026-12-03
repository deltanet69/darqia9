<script setup lang="ts">
import { computed } from 'vue'
import { vMuatSelRaport } from '~/composables/muatSelRaport'
import { barisEkskulRapor, deskripsiKemajuan, kalimatKeputusan, keteranganEkskul, persenHari, terbilangNilai, type RaportSiswa } from '~/composables/raportCore'
import { KOKURIKULER_SMP, kelompokRaporSmp } from '~/composables/raportSmp'

// Lembar raport 21 x 32 cm SMP mengikuti tab Rapor file raport SMP IT BCA (Buku Laporan Hasil Asesmen).
const props = defineProps<{
  student: RaportSiswa
  schoolName: string
  semester: 1 | 2
  academicYear: string
}>()

const judul = computed(() => props.semester === 1
  ? 'BUKU LAPORAN HASIL ASESMEN SUMATIF TENGAH SEMESTER (ASTS) GANJIL'
  : 'BUKU LAPORAN HASIL ASESMEN SUMATIF AKHIR TAHUN (ASAT) GENAP')

// Alamat & kepala sekolah dari tab Data Guru file raport SMP.
const sekolah = { logo: '/asset/logosmp.webp', alamat: 'UJUNGHARAPAN BAHAGIA BABELAN BEKASI', kepala: 'Yulianti, S.Pd', nomor: 'NUPTK. 4059758659230200' }

const kelompok = computed(() => kelompokRaporSmp(props.student.mapel))
const ekskul = computed(() => barisEkskulRapor(props.student.ekskul, 'SMP'))
// Keputusan kenaikan/kelulusan hanya dicetak di raport semester genap.
const keputusan = computed(() => (props.semester === 2 && kalimatKeputusan(props.student.keputusan, props.student.className)) || '-')
const ketidakhadiran = computed(() => [
  { label: 'Sakit', hari: props.student.absen.sakit },
  { label: 'Izin', hari: props.student.absen.izin },
  { label: 'Alpa', hari: props.student.absen.alpa }
].map(b => {
  const p = persenHari(b.hari, props.student.hariEfektif)
  return { ...b, persen: p === null ? '-' : `${p}%` }
}))

// Kelas Tailwind sel tabel lembar raport (garis hitam 0,3 mm seperti format cetak sekolah).
const SEL = 'border-[0.3mm] border-solid border-black px-[1.6mm] py-[0.3mm] align-middle'
const TH = `${SEL} font-bold text-center`
const TENGAH = `${SEL} text-center`
const ABU = 'bg-[#bfbfbf]'
// Isi tabel satu baris seperti Excel (tinggi baris tetap); teks panjang mengecil lewat v-muat-sel-raport.
const SATU_BARIS = '[&_td]:whitespace-nowrap [&_td]:overflow-hidden'
</script>

<template>
  <!-- Lembar putih 21 x 32 cm, margin 7 mm seperti raport fisik sekolah (tinggi penuh hanya di layar, saat cetak ukuran dari @page); teks hitam di atas putih agar sama dengan hasil cetak. -->
  <article class="box-border w-[210mm] min-h-[320mm] print:min-h-0 bg-white p-[7mm] text-[9.5pt] leading-[1.2] text-black [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
    <header class="mb-[3mm] flex items-center text-left font-bold">
      <img :src="sekolah.logo" :alt="`Logo ${schoolName}`" class="mr-[4mm] h-[19mm] w-[18mm] flex-none object-contain">
      <div class="flex-1 leading-[1.4]">
        <p>{{ judul }}</p>
        <p>{{ schoolName.toUpperCase() }}</p>
        <p v-if="sekolah.alamat">{{ sekolah.alamat }}</p>
      </div>
    </header>

    <div class="mb-[3mm] grid grid-cols-[1.4fr_1fr] gap-x-[6mm] gap-y-[2mm]">
      <dl>
        <div class="flex"><dt class="w-[38mm] flex-none">Nama Sekolah</dt><dd>: {{ schoolName }}</dd></div>
        <div class="flex"><dt class="w-[38mm] flex-none">Nama Peserta Didik</dt><dd>: <b>{{ student.name }}</b></dd></div>
        <div class="flex"><dt class="w-[38mm] flex-none">Nomor Induk Sekolah</dt><dd>: {{ student.nis || '-' }}</dd></div>
      </dl>
      <dl>
        <div class="flex"><dt class="w-[30mm] flex-none">Kelas</dt><dd>: {{ student.className }}</dd></div>
        <div class="flex"><dt class="w-[30mm] flex-none">Semester</dt><dd>: {{ semester === 1 ? 'Ganjil (I)' : 'Genap (II)' }}</dd></div>
        <div class="flex"><dt class="w-[30mm] flex-none">Tahun Pelajaran</dt><dd>: {{ academicYear }}</dd></div>
      </dl>
    </div>

    <table class="mb-[2mm] w-full table-fixed border-collapse">
      <colgroup><col class="w-[7mm]"><col class="w-[60mm]"><col class="w-[30mm]"><col class="w-[30mm]"><col class="w-[35mm]"><col></colgroup>
      <thead>
        <tr class="[break-inside:avoid]">
          <th rowspan="2" :class="[TH, ABU, '!px-0']">No.</th>
          <th rowspan="2" :class="[TH, ABU]">Mata Pelajaran</th>
          <th rowspan="2" :class="[TH, ABU]">Kriteria Ketuntasan Minimal (KKM*)</th>
          <th colspan="2" :class="[TH, ABU]">Nilai Hasil Belajar</th>
          <th rowspan="2" :class="[TH, ABU]">Deskripsi Kemajuan Belajar</th>
        </tr>
        <tr class="[break-inside:avoid]"><th :class="[TH, ABU]">Angka</th><th :class="[TH, ABU]">Huruf</th></tr>
      </thead>
      <tbody v-muat-sel-raport :class="SATU_BARIS">
        <template v-for="g in kelompok" :key="g.judul">
          <tr class="[break-inside:avoid]"><td colspan="6" :class="[TH, ABU]">{{ g.judul }}</td></tr>
          <tr v-for="(b, i) in g.baris" :key="`${g.judul}${i}`" class="[break-inside:avoid]">
            <td :class="TENGAH">{{ b.no }}</td>
            <td :class="SEL">{{ b.nama }}</td>
            <template v-if="b.m">
              <td :class="TENGAH">{{ b.m.kkm }}</td>
              <template v-if="b.m.nilai !== null">
                <td :class="TENGAH">{{ Math.round(b.m.nilai) }}</td>
                <td :class="SEL">{{ terbilangNilai(b.m.nilai) }}</td>
                <td :class="SEL">{{ deskripsiKemajuan(b.m.nilai, b.m.kkm) }}</td>
              </template>
              <template v-else><td :class="TENGAH">-</td><td :class="TENGAH">-</td><td :class="TENGAH">-</td></template>
            </template>
            <template v-else><td :class="SEL" /><td :class="SEL" /><td :class="SEL" /><td :class="SEL" /></template>
          </tr>
        </template>
        <tr v-if="!kelompok.length"><td colspan="6" :class="[TENGAH, '!p-[4mm]']">Belum ada mata pelajaran dengan buku Agenda Mengajar untuk rombel ini pada semester ini.</td></tr>
      </tbody>
    </table>

    <!-- Kelompok Kokurikuler: deskripsi kualitatif tanpa angka, diisi wali kelas di Leger (0129). -->
    <table class="mb-[2mm] w-full border-collapse">
      <thead><tr><th :class="[TH, 'w-[9mm]']">No</th><th :class="[TH, 'w-[44mm]']">Kelompok Kokurikuler</th><th :class="TH">Deskripsi</th></tr></thead>
      <tbody>
        <tr v-for="(k, i) in KOKURIKULER_SMP" :key="k" class="[break-inside:avoid]">
          <td :class="TENGAH">{{ i + 1 }}</td>
          <td :class="SEL">{{ k }}</td>
          <td :class="student.kokurikuler[k] ? SEL : TENGAH">{{ student.kokurikuler[k] || '-' }}</td>
        </tr>
      </tbody>
    </table>

    <table class="mb-[2mm] w-full table-fixed border-collapse">
      <colgroup><col class="w-[7mm]"><col class="w-[60mm]"><col class="w-[30mm]"><col></colgroup>
      <thead><tr><th :class="TH">No</th><th :class="TH">Kegiatan Pengembangan Diri</th><th :class="TH">Nilai</th><th :class="TH">Keterangan</th></tr></thead>
      <tbody v-muat-sel-raport :class="SATU_BARIS">
        <tr v-for="(e, i) in ekskul" :key="i" class="[break-inside:avoid]">
          <td :class="TENGAH">{{ i + 1 }}</td>
          <template v-if="e"><td :class="SEL">{{ e.nama }}</td><td :class="TENGAH">{{ e.nilai || '-' }}</td><td :class="SEL">{{ keteranganEkskul(e.nilai) }}</td></template>
          <template v-else><td :class="TENGAH">-</td><td :class="TENGAH">-</td><td :class="TENGAH">-</td></template>
        </tr>
      </tbody>
    </table>

    <table class="mb-[2mm] w-full table-fixed border-collapse">
      <colgroup><col class="w-[7mm]"><col class="w-[60mm]"><col class="w-[30mm]"><col></colgroup>
      <thead><tr><th :class="TH">No</th><th :class="TH">Ketidakhadiran</th><th :class="TH">Persentase</th><th :class="TH">Keputusan</th></tr></thead>
      <tbody v-muat-sel-raport :class="SATU_BARIS">
        <tr v-for="(b, i) in ketidakhadiran" :key="b.label" class="[break-inside:avoid]">
          <td :class="TENGAH">{{ i + 1 }}</td><td :class="SEL">{{ b.label }}</td><td :class="TENGAH">{{ b.persen }}</td>
          <td v-if="i === 0" rowspan="3" :class="[keputusan === '-' ? TENGAH : SEL, '!whitespace-normal']">{{ keputusan }}</td>
        </tr>
      </tbody>
    </table>

    <!-- Baris 1 judul (rata bawah), baris 2 nama: nama Orang Tua/Wali sejajar dengan nama Wali Kelas. -->
    <div class="mt-[3mm] grid grid-cols-2 gap-x-[6mm]">
      <div class="self-end">
        <p>Mengetahui,</p>
        <p>Orang Tua/Wali</p>
      </div>
      <div class="pl-[20mm] text-left">
        <p>Diberikan di : Bekasi</p>
        <p>Tanggal : -</p>
        <p>Wali Kelas</p>
      </div>
      <p class="mt-[11mm] font-bold underline">{{ student.orangTua || '' }}</p>
      <div class="mt-[11mm] pl-[20mm] text-left">
        <p class="font-bold underline">{{ student.waliKelas }}</p>
        <p v-if="student.waliNomor">{{ student.waliNomor }}</p>
      </div>
    </div>
    <div class="mt-[2mm] text-center">
      <p>Mengetahui,</p>
      <p>Kepala {{ schoolName }}</p>
      <p class="mt-[11mm] font-bold underline">{{ sekolah.kepala }}</p>
      <p v-if="sekolah.nomor">{{ sekolah.nomor }}</p>
    </div>
  </article>
</template>
