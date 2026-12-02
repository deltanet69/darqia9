<script setup lang="ts">
import { computed } from 'vue'
import { barisEkskulRapor, deskripsiKemajuan, kalimatKeputusan, keteranganEkskul, kelompokRapor, persenHari, terbilangNilai, type RaportSiswa } from '~/composables/raportCore'

// Lembar raport A4 mengikuti "Format Rapor" sekolah (Buku Laporan Hasil Asesmen).
const props = defineProps<{
  student: RaportSiswa
  grade: 'SMP' | 'SMK'
  schoolName: string
  semester: 1 | 2
  academicYear: string
}>()

const judul = computed(() => props.semester === 1
  ? 'BUKU LAPORAN HASIL ASESMEN SUMATIF TENGAH SEMESTER (ASTS) GANJIL'
  : 'BUKU LAPORAN HASIL ASESMEN SUMATIF AKHIR TAHUN (ASAT) GENAP')

// Alamat dan kepala sekolah SMP IT BCA belum terverifikasi: dikosongkan, tidak dikarang.
const sekolah = computed(() => props.grade === 'SMK'
  ? { logo: '/asset/logo.png', alamat: 'UJUNGHARAPAN BAHAGIA BABELAN BEKASI', kepala: 'H. Abd. Muiz, M.Pd', nomor: 'NUKS. 19023L0550222241178547' }
  : { logo: '/asset/logosmp.webp', alamat: '', kepala: '', nomor: '' })

const kelompok = computed(() => kelompokRapor(props.student.mapel, props.grade))
const ekskul = computed(() => barisEkskulRapor(props.student.ekskul, props.grade))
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
</script>

<template>
  <article class="kertas">
    <header class="judul">
      <img :src="sekolah.logo" :alt="`Logo ${schoolName}`" class="logo">
      <div>
        <p>{{ judul }}</p>
        <p>{{ schoolName.toUpperCase() }}</p>
        <p v-if="sekolah.alamat">{{ sekolah.alamat }}</p>
      </div>
    </header>

    <div class="identitas">
      <dl>
        <div><dt>Nama Sekolah</dt><dd>: {{ schoolName }}</dd></div>
        <div><dt>Nama Peserta Didik</dt><dd>: <b>{{ student.name }}</b></dd></div>
        <div><dt>Nomor Induk Sekolah</dt><dd>: {{ student.nis || '-' }}</dd></div>
      </dl>
      <dl>
        <div><dt>Kelas</dt><dd>: {{ student.className }}</dd></div>
        <div><dt>Semester</dt><dd>: {{ semester === 1 ? 'Ganjil (I)' : 'Genap (II)' }}</dd></div>
        <div><dt>Tahun Pelajaran</dt><dd>: {{ academicYear }}</dd></div>
      </dl>
    </div>

    <table class="tabel nilai">
      <thead class="abu">
        <tr>
          <th rowspan="2" class="no">No.</th>
          <th rowspan="2">Mata Pelajaran</th>
          <th rowspan="2" class="kkm">Kriteria Ketuntasan Minimal (KKM*)</th>
          <th colspan="2">Nilai Hasil Belajar</th>
          <th rowspan="2">Deskripsi Kemajuan Belajar</th>
        </tr>
        <tr><th class="angka">Angka</th><th class="huruf">Huruf</th></tr>
      </thead>
      <tbody>
        <template v-for="g in kelompok" :key="g.judul">
          <tr class="kelompok"><td colspan="6">{{ g.judul }}</td></tr>
          <tr v-for="(b, i) in g.baris" :key="`${g.judul}${i}`">
            <td class="tengah">{{ b.no }}</td>
            <td>{{ b.nama }}</td>
            <template v-if="b.m">
              <td class="tengah">{{ b.m.kkm }}</td>
              <template v-if="b.m.nilai !== null">
                <td class="tengah">{{ Math.round(b.m.nilai) }}</td>
                <td>{{ terbilangNilai(b.m.nilai) }}</td>
                <td>{{ deskripsiKemajuan(b.m.nilai, b.m.kkm) }}</td>
              </template>
              <template v-else><td class="tengah">-</td><td class="tengah">-</td><td class="tengah">-</td></template>
            </template>
            <template v-else><td /><td /><td /><td /></template>
          </tr>
        </template>
        <tr v-if="!kelompok.length"><td colspan="6" class="tengah kosong">Belum ada mata pelajaran dengan buku Agenda Mengajar untuk rombel ini pada semester ini.</td></tr>
      </tbody>
    </table>

    <table class="tabel kecil">
      <thead><tr><th class="no">No</th><th>Kegiatan Pengembangan Diri</th><th class="angka">Nilai</th><th>Keterangan</th></tr></thead>
      <tbody>
        <tr v-for="(e, i) in ekskul" :key="i">
          <td class="tengah">{{ i + 1 }}</td>
          <template v-if="e"><td>{{ e.nama }}</td><td class="tengah">{{ e.nilai || '-' }}</td><td>{{ keteranganEkskul(e.nilai) }}</td></template>
          <template v-else><td class="tengah">-</td><td class="tengah">-</td><td class="tengah">-</td></template>
        </tr>
      </tbody>
    </table>

    <table class="tabel kecil">
      <thead><tr><th class="no">No</th><th>Ketidakhadiran</th><th class="angka">Persentase</th><th>Keputusan</th></tr></thead>
      <tbody>
        <tr v-for="(b, i) in ketidakhadiran" :key="b.label">
          <td class="tengah">{{ i + 1 }}</td><td>{{ b.label }}</td><td class="tengah">{{ b.persen }}</td>
          <td v-if="i === 0" rowspan="3" :class="keputusan === '-' ? 'tengah' : ''">{{ keputusan }}</td>
        </tr>
      </tbody>
    </table>

    <div class="ttd">
      <div>
        <p>Mengetahui,</p>
        <p>Orang Tua/Wali</p>
        <p class="nama">{{ student.orangTua || '' }}</p>
      </div>
      <div>
        <p>Diberikan di : Bekasi</p>
        <p>Tanggal : -</p>
        <p>Wali Kelas</p>
        <p class="nama">{{ student.waliKelas }}</p>
        <p v-if="student.waliNomor">{{ student.waliNomor }}</p>
      </div>
    </div>
    <div class="ttd kepala">
      <p>Mengetahui,</p>
      <p>Kepala {{ schoolName }}</p>
      <p class="nama">{{ sekolah.kepala }}</p>
      <p v-if="sekolah.nomor">{{ sekolah.nomor }}</p>
    </div>
  </article>
</template>

<style scoped>
/* Lembar putih ukuran A4; teks hitam di atas putih agar sama dengan hasil cetak. */
.kertas { width: 210mm; box-sizing: border-box; padding: 12mm 14mm; background: #fff; color: #000; font-size: 9.5pt; line-height: 1.35; }
.judul { display: flex; align-items: center; margin-bottom: 4mm; font-weight: 700; text-align: center; }
.judul > div { flex: 1; }
.judul p { margin: 0; }
.logo { width: 20mm; height: 24mm; object-fit: contain; flex: none; margin-right: -20mm; }
.identitas { display: grid; grid-template-columns: 1.4fr 1fr; gap: 2mm 6mm; margin-bottom: 3mm; }
.identitas dl { margin: 0; }
.identitas dl > div { display: flex; }
.identitas dt { width: 38mm; flex: none; }
.identitas dl:last-child dt { width: 30mm; }
.tabel { width: 100%; border-collapse: collapse; margin-bottom: 3mm; }
.tabel th, .tabel td { border: 0.3mm solid #000; padding: 0.8mm 1.6mm; vertical-align: middle; }
.tabel th { font-weight: 700; text-align: center; }
.tabel .no { width: 9mm; }
.tabel .kkm { width: 26mm; }
.tabel .angka { width: 17mm; }
.tabel .huruf { width: 44mm; }
.tabel .tengah { text-align: center; }
.tabel .kosong { padding: 4mm; }
.abu th, .nilai .kelompok td { background: #bfbfbf; }
.nilai .kelompok td { font-weight: 700; text-align: center; }
.ttd { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; margin-top: 4mm; }
.ttd p { margin: 0; }
.ttd > div:last-child { text-align: left; padding-left: 20mm; }
.ttd .nama { margin-top: 14mm; font-weight: 700; text-decoration: underline; }
.ttd.kepala { grid-template-columns: 1fr; text-align: center; margin-top: 2mm; }
tr { break-inside: avoid; }
</style>
