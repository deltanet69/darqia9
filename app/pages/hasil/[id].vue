<script setup lang="ts">
// Halaman Hasil SPMB untuk orang tua.
// Alamat: https://spmb.<domain-sekolah>/hasil/<no-pendaftaran>
// Verifikasi memakai NISN anak. Skor & keputusan hanya tampil setelah
// panitia menayangkan hasil gelombang (diatur di panel admin Langkah 4).
definePageMeta({ layout: false })
useHead({
  title: 'Hasil SPMB — Darqia Attaqwa',
  meta: [{ name: 'color-scheme', content: 'light' }]
})

import { cetakKartuSpmb } from '~/utils/spmbKartuCetak'

const route = useRoute()
const id = computed(() => String(route.params.id || ''))
const nisn = ref('')
const memuat = ref(false)
const galat = ref('')
const hasil = ref<any>(null)

async function cek() {
  galat.value = ''
  if (!/^\d{10}$/.test(nisn.value.trim())) {
    galat.value = 'NISN harus tepat 10 digit angka.'
    return
  }
  memuat.value = true
  try {
    hasil.value = await $fetch('/api/spmb/hasil', { method: 'POST', body: { id: id.value, nisn: nisn.value.trim() } })
    // Link kartu dari WA (?lihat=kartu) langsung menggulir ke kartu tes.
    if (route.query.lihat === 'kartu') { await nextTick(); document.getElementById('kartu')?.scrollIntoView({ behavior: 'smooth' }) }
  } catch (e: any) {
    galat.value = e?.data?.statusMessage || 'Data tidak ditemukan. Periksa kembali nomor pendaftaran dan NISN anak.'
  } finally {
    memuat.value = false
  }
}

const langkah = computed(() => {
  const h = hasil.value
  if (!h) return []
  return [
    {
      judul: '1. Pendaftaran & Pembayaran',
      isi: h.sudahBayar
        ? 'Selesai — pembayaran sudah terverifikasi panitia.'
        : `Status saat ini: ${h.status}.`,
      selesai: h.sudahBayar
    },
    {
      judul: '2. Tes Masuk',
      isi: !h.tes.sudah
        ? `Belum dikerjakan. Jadwal: ${h.jadwalTes}. Link tes dikirim lewat WhatsApp.`
        : h.tes.skor !== null && h.tes.skor !== undefined
          ? `Sudah dikerjakan — skor ananda: ${h.tes.skor}.`
          : 'Sudah dikerjakan. Nilai diumumkan bersama hasil akhir.',
      selesai: h.tes.sudah
    },
    {
      judul: '3. Wawancara Orang Tua',
      isi: h.wawancara.status === 'Selesai'
        ? 'Sudah dilaksanakan.' + (h.wawancara.skor !== null && h.wawancara.skor !== undefined ? ` Skor wawancara: ${h.wawancara.skor}.` : '')
        : h.wawancara.tanggal
          ? `Terjadwal — tanggal wawancara gelombang ini: ${h.wawancara.tanggal}.`
          : 'Jadwal menyusul dari panitia.',
      selesai: h.wawancara.status === 'Selesai'
    },
    {
      judul: '4. Hasil Akhir',
      isi: !h.publikasi
        ? 'Masih diproses panitia. Hasil resmi akan muncul di sini dan dikabari lewat WhatsApp.'
        : h.keputusan === 'Lulus'
          ? 'LULUS 🎉 Selamat! Ananda diterima di Darqia Attaqwa Tahun Ajaran 2027/2028.' + (h.penempatan ? ` Ananda sudah tercatat sebagai calon siswa (${h.penempatan.kelas})${h.penempatan.nis ? ` dengan NIS sementara ${h.penempatan.nis}` : ''}.` : ' Petugas akan memasukkan ananda ke data siswa; informasi daftar ulang menyusul lewat WhatsApp.')
          : h.keputusan === 'Tidak Lulus'
            ? 'Belum lulus pada gelombang ini. Terima kasih atas kepercayaan Bapak/Ibu; semoga ananda sukses di sekolah pilihannya.'
            : h.keputusan === 'Cadangan'
              ? 'Ananda masuk daftar cadangan. Panitia akan menghubungi bila ada kursi yang kosong.'
              : 'Keputusan masih diproses panitia.',
      selesai: h.publikasi && (h.keputusan === 'Lulus' || h.keputusan === 'Tidak Lulus')
    }
  ]
})

const galatKartu = ref('')
async function unduhKartu() {
  galatKartu.value = ''
  const k = hasil.value?.kartu
  if (k) galatKartu.value = await cetakKartuSpmb([k])
}
const berkasAda = computed(() => (hasil.value?.berkas || []).filter((b: any) => b.ada).length)
</script>

<template>
  <div class="min-h-screen bg-[#F6F8FC] px-4 py-8 text-slate-800" style="color-scheme: light">
    <div class="mx-auto w-full max-w-2xl">
      <div class="rounded-3xl bg-[#0B2A5B] px-6 py-6 text-white shadow-lg">
        <p class="text-xs font-semibold uppercase tracking-widest text-sky-300">SPMB Darqia Attaqwa · 2027/2028</p>
        <h1 class="mt-1 text-2xl font-bold">Hasil & Perkembangan Pendaftaran</h1>
        <p class="mt-1 text-sm text-sky-100">No. Pendaftaran: {{ id }}</p>
      </div>

      <div v-if="!hasil" class="mt-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 class="font-bold">Verifikasi Orang Tua</h2>
        <p class="mt-1 text-sm text-slate-500">Masukkan NISN ananda untuk melihat perkembangan pendaftarannya.</p>
        <label class="mt-4 block text-sm font-medium text-slate-600">NISN Anak</label>
        <input
          v-model="nisn" inputmode="numeric" maxlength="10" placeholder="Contoh: 0098765432"
          class="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 text-base outline-none focus:border-[#1B5FD9]"
          @keyup.enter="cek"
        >
        <p v-if="galat" class="mt-3 rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{{ galat }}</p>
        <button
          type="button" :disabled="memuat"
          class="mt-4 w-full rounded-2xl bg-[#1B5FD9] px-5 py-3 font-semibold text-white disabled:opacity-60"
          @click="cek"
        >
          {{ memuat ? 'Memeriksa…' : 'Lihat Hasil' }}
        </button>
      </div>

      <div v-else class="mt-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 class="text-lg font-bold">Halo, keluarga {{ hasil.nama }}</h2>
        <p class="mt-0.5 text-sm text-slate-500">{{ hasil.jenjang }}{{ hasil.jurusan ? ` — ${hasil.jurusan}` : '' }} · {{ hasil.gelombangLabel }}</p>
        <ol class="mt-5 space-y-4">
          <li v-for="(l, i) in langkah" :key="i" class="flex gap-3">
            <span
              class="flex h-8 w-8 flex-none items-center justify-center rounded-full text-sm font-bold"
              :class="l.selesai ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'"
            >{{ l.selesai ? '✓' : i + 1 }}</span>
            <span>
              <span class="block font-semibold">{{ l.judul }}</span>
              <span class="block text-sm text-slate-500">{{ l.isi }}</span>
            </span>
          </li>
        </ol>

        <div v-if="hasil.tes.sudah" class="mt-6 rounded-2xl border p-4" :class="hasil.tes.lulus ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'">
          <h3 class="font-semibold">Hasil Tes Masuk</h3>
          <p class="mt-2 text-4xl font-extrabold" :class="hasil.tes.lulus ? 'text-emerald-700' : 'text-amber-700'">{{ hasil.tes.skor }}<span class="text-base font-semibold text-slate-500"> / 100</span></p>
          <p class="mt-1 text-sm" :class="hasil.tes.lulus ? 'text-emerald-800' : 'text-amber-800'">{{ hasil.tes.lulus ? `Mencapai nilai minimal tes (${hasil.batasTes}).` : `Belum mencapai nilai minimal tes (${hasil.batasTes}).` }}</p>
          <p v-if="hasil.publikasi && hasil.keputusan && hasil.keputusan !== 'Belum Diputuskan'" class="mt-2 text-sm font-bold text-slate-800">Keputusan panitia: {{ hasil.keputusan }}</p>
        </div>

        <div id="kartu" class="mt-4 rounded-2xl border border-slate-200 p-4">
          <h3 class="font-semibold">Jadwal &amp; Kartu Tes</h3>
          <template v-if="hasil.kartu">
            <p class="mt-2 text-base font-bold text-[#123A7D]">{{ hasil.kartu.jadwal.hari }}, {{ hasil.kartu.jadwal.tanggal }}</p>
            <p class="text-sm text-slate-600">Pukul {{ hasil.kartu.jadwal.jam }} · {{ hasil.kartu.jadwal.durasi }} menit · Ruang: {{ hasil.kartu.ruang || 'menyusul' }}</p>
            <p class="mt-1 text-xs text-slate-500">Link tes di kartu terbuka 10 menit sebelum jadwal.</p>
            <button type="button" class="mt-3 w-full rounded-2xl bg-[#1B5FD9] px-5 py-3 font-semibold text-white" @click="unduhKartu">Unduh / Cetak Kartu Tes</button>
            <p v-if="galatKartu" class="mt-2 rounded-xl bg-rose-50 px-4 py-2 text-sm text-rose-700">{{ galatKartu }}</p>
          </template>
          <p v-else class="mt-2 text-sm text-slate-500">Jadwal tes belum ditetapkan panitia. Kartu tes akan tersedia di sini setelah jadwal ditetapkan.</p>
        </div>

        <div class="mt-4 rounded-2xl border border-slate-200 p-4">
          <h3 class="font-semibold">Kelengkapan Berkas</h3>
          <p class="mt-0.5 text-sm text-slate-500">{{ berkasAda }} dari {{ hasil.berkas.length }} berkas lengkap</p>
          <ul class="mt-3 space-y-2">
            <li v-for="b in hasil.berkas" :key="b.kunci" class="flex items-center justify-between gap-3 text-sm">
              <span>{{ b.label }}</span>
              <span
                class="rounded-full px-3 py-1 text-xs font-semibold"
                :class="b.ada ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'"
              >{{ b.ada ? 'Sudah Ada' : 'Belum Ada' }}</span>
            </li>
          </ul>
          <p v-if="berkasAda < hasil.berkas.length" class="mt-3 rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
            Mohon lengkapi berkas yang belum ada dengan menghubungi panitia SPMB.
          </p>
        </div>
        <button type="button" class="mt-6 text-sm font-medium text-[#1B5FD9]" @click="hasil = null; nisn = ''">← Periksa pendaftaran lain</button>
      </div>

      <p class="mt-6 text-center text-xs text-slate-400">Darqia Attaqwa · SMP IT Bina Cendekia Assalam & SMK IT Attaqwa 9</p>
    </div>
  </div>
</template>
