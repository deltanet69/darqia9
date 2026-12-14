<script setup lang="ts">
import { ref, watch, type UnwrapNestedRefs } from 'vue'
import {
  SPMB_AGAMA, SPMB_UKURAN_BAJU, SPMB_STATUS_ANAK, SPMB_PENDIDIKAN, SPMB_PEKERJAAN, SPMB_PEKERJAAN_LAIN,
  SPMB_PENGHASILAN, SPMB_HUBUNGAN, SPMB_REKENING, gabungAlamat, type useSpmbForm, type SpmbPeran
} from '~/composables/useSpmbForm'
import { SPMB_BIAYA, SPMB_TAHUN_AJARAN, SPMB_JURUSAN_GRUP_SMK, SPMB_MINAT_SMP } from '~/composables/useSpmbAdmin'

// Isi wizard 3 langkah formulir SPMB (docs/SPMB/formspmb.md), dipakai halaman
// /spmb/smp dan /spmb/smk. `w` = reactive(useSpmbForm(...)) milik halaman.
const props = defineProps<{
  w: UnwrapNestedRefs<ReturnType<typeof useSpmbForm>>
  jenjang: 'smp' | 'smk'
}>()
const w = props.w

const smp = props.jenjang === 'smp'
const T = smp
  ? {
      fokus: 'focus:border-emerald-600 focus:ring-emerald-100', ikon: 'text-emerald-600',
      pilih: 'border-emerald-600 bg-emerald-50 text-emerald-700', kartu: 'border-emerald-600 bg-emerald-50/50 shadow-md ring-2 ring-emerald-100',
      tombol: 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/25', unggah: 'hover:border-emerald-500 hover:bg-emerald-50/30',
      total: 'from-[#0A4A30] to-[#059669]', totalTeks: 'text-emerald-200', cek: 'accent-emerald-600', saran: 'hover:bg-emerald-50',
      pratinjau: 'bg-emerald-50 border-emerald-200'
    }
  : {
      fokus: 'focus:border-blue-600 focus:ring-blue-100', ikon: 'text-blue-600',
      pilih: 'border-blue-600 bg-blue-50 text-blue-700', kartu: 'border-blue-600 bg-blue-50/50 shadow-md ring-2 ring-blue-100',
      tombol: 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/25', unggah: 'hover:border-blue-500 hover:bg-blue-50/30',
      total: 'from-[#0A2A5C] to-[#1D4ED8]', totalTeks: 'text-blue-200', cek: 'accent-blue-600', saran: 'hover:bg-blue-50',
      pratinjau: 'bg-blue-50 border-blue-200'
    }
const sekolahKami = smp ? 'SMP IT Bina Cendekia Assalam (BCA)' : 'SMK IT Attaqwa 9'
const asal = smp ? 'SD / MI' : 'SMP / MTs'

const lbl = 'block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5'
const galatK = 'block text-xs font-semibold text-red-600 mt-1'
const dasar = `w-full px-4 py-3 text-sm bg-slate-50 border-2 rounded-xl focus:bg-white focus:ring-4 outline-none transition-all disabled:opacity-60 ${T.fokus}`
const inp = (k: string) => [dasar, w.errs[k] ? 'border-red-500 bg-red-50/30' : 'border-slate-200']
const kelasWilayah = `${dasar} border-slate-200`

// Hapus galat field saat diisi: setiap input membawa data-k = kunci galatnya.
// Select/radio/checkbox: v-model-nya baru ter-update di `change`. Re-render di antara
// `input` → `change` mengembalikan pilihan ke nilai lama (dropdown harus dipilih 2x).
const hapusGalat = (e: Event) => {
  const el = e.target as HTMLInputElement
  if (e.type === 'input' && (el.tagName === 'SELECT' || el.type === 'radio' || el.type === 'checkbox')) return
  const k = el.dataset?.k
  if (k) w.clearErr(k)
}

// ---------- Sekolah asal: pencarian data referensi ----------
const cariQ = ref('')
const saran = ref<Record<string, string | null>[]>([])
const mencari = ref(false)
const gagalCari = ref(false)
let tunda: ReturnType<typeof setTimeout> | undefined
watch(cariQ, (q) => {
  clearTimeout(tunda)
  if (q.trim().length < 3) { saran.value = []; return }
  tunda = setTimeout(async () => {
    mencari.value = true
    try {
      saran.value = await $fetch('/api/spmb/sekolah', { query: { q, untuk: props.jenjang } })
      gagalCari.value = false
    } catch {
      gagalCari.value = true
    } finally {
      mencari.value = false
    }
  }, 300)
})
const pilihSekolah = (s: Record<string, string | null>) => {
  Object.assign(w.form.sekolah, {
    nama: s.nama, npsn: s.npsn || '', nsm: s.nsm || '', jenjang: s.jenjang, status: s.status,
    alamat_jalan: s.alamat_jalan || '', desa_kelurahan: s.desa_kelurahan || '', kecamatan: s.kecamatan,
    kabupaten_kota: s.kabupaten_kota, provinsi: s.provinsi, kode_pos: ''
  })
  cariQ.value = ''
  saran.value = []
  w.clearErr('sekolah.pilih')
}
const kosongkanSekolah = () => {
  Object.assign(w.form.sekolah, { nama: '', npsn: '', nsm: '', jenjang: '', status: '', alamat_jalan: '', desa_kelurahan: '', kecamatan: '', kabupaten_kota: '', provinsi: '', kode_pos: '' })
}
// Hasil cadangan dari jenjang lain (lihat cariSekolah): beri peringatan.
const jenjangAsal = smp ? ['SD', 'MI'] : ['SMP', 'MTs']
const saranLain = () => saran.value.length > 0 && !jenjangAsal.includes(saran.value[0]?.jenjang || '')
const alamatSaran = (s: Record<string, string | null>) => gabungAlamat({ alamat_jalan: s.alamat_jalan, desa_kelurahan: s.desa_kelurahan || '', kecamatan: s.kecamatan || '', kabupaten_kota: s.kabupaten_kota || '', provinsi: s.provinsi || '' })

// ---------- Rekening transfer ----------
// Tampil berkelompok format BRI (4794 01 018388 53 4); yang disalin tetap angka polos.
const nomorRekening = SPMB_REKENING.nomor.replace(/^(\d{4})(\d{2})(\d{6})(\d{2})(\d)$/, '$1 $2 $3 $4 $5')
const rekTersalin = ref(false)
const salinRekening = async () => {
  try {
    await navigator.clipboard.writeText(SPMB_REKENING.nomor)
    rekTersalin.value = true
    setTimeout(() => { rekTersalin.value = false }, 2000)
  } catch { /* clipboard diblokir: nomor tetap terlihat untuk disalin manual */ }
}

// ---------- Orang tua / wali ----------
const JUDUL: Record<SpmbPeran, string> = { ayah: 'Ayah', ibu: 'Ibu', wali: 'Wali' }
const PERAN: SpmbPeran[] = ['ayah', 'ibu', 'wali']
watch(() => w.form.wali_sumber, (v) => {
  if (v !== 'lain' && w.form.notif_ke === 'wali') w.form.notif_ke = ''
})
</script>

<template>
  <form novalidate class="min-w-0 break-words" @submit.prevent @input="hapusGalat" @change="hapusGalat">
    <!-- ================= STEP 1 ================= -->
    <fieldset v-show="w.step === 1" class="min-w-0 space-y-8">
      <div>
        <h2 class="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-tight flex items-start gap-2.5 mb-1.5">
          <svg class="w-6 h-6 shrink-0 mt-px sm:mt-0.5" :class="T.ikon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 5-6 8-6s6.5 2 8 6" /></svg>
          {{ smp ? 'Pilih Minat & Data Siswa' : 'Pilih Jurusan & Data Siswa' }}
        </h2>
        <p class="text-xs sm:text-sm text-slate-500">Isi sesuai dokumen resmi (akta kelahiran, KK, rapor). Tanda <span class="text-red-500">*</span> wajib diisi.</p>
      </div>

      <!-- Pilih minat (SMP) -->
      <div v-if="smp">
        <label :class="lbl">Pilih Minat <span class="text-red-500">*</span></label>
        <p class="text-xs text-slate-500 mb-3">Pilih salah satu program minat yang ingin diikuti.</p>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <label
            v-for="m in SPMB_MINAT_SMP"
            :key="m"
            class="relative flex items-center justify-center text-center p-4 rounded-2xl border-2 cursor-pointer transition-all duration-200"
            :class="w.form.jurusan === m ? T.kartu : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'"
          >
            <input v-model="w.form.jurusan" type="radio" :value="m" data-k="jurusan" class="sr-only">
            <b class="text-base font-extrabold text-slate-900 leading-tight">{{ m }}</b>
          </label>
        </div>
        <p v-if="w.errs.jurusan" data-galat="1" :class="galatK">Pilih salah satu minat.</p>
      </div>

      <!-- Pilih jurusan (SMK) -->
      <div v-else>
        <label :class="lbl">Pilih Jurusan <span class="text-red-500">*</span></label>
        <p class="text-xs text-slate-500 mb-3">Pilih salah satu jurusan yang ingin didaftarkan.</p>
        <div class="space-y-5">
          <div v-for="(g, gi) in SPMB_JURUSAN_GRUP_SMK" :key="g.grup">
            <p class="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400 mb-2">{{ gi + 1 }}. {{ g.grup }}</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label
                v-for="j in g.jurusan"
                :key="j.singkat"
                class="relative flex flex-col p-4 rounded-2xl border-2 cursor-pointer transition-all duration-200"
                :class="w.form.jurusan === j.nama ? T.kartu : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'"
              >
                <input v-model="w.form.jurusan" type="radio" :value="j.nama" data-k="jurusan" class="sr-only">
                <b class="text-base font-extrabold text-slate-900 leading-tight">{{ j.singkat }}</b>
                <small class="text-xs text-slate-500 mt-1">{{ j.nama }}</small>
              </label>
            </div>
          </div>
        </div>
        <p v-if="w.errs.jurusan" data-galat="1" :class="galatK">Pilih salah satu jurusan.</p>
      </div>

      <!-- Data siswa -->
      <div class="space-y-5">
        <h3 class="text-base font-extrabold text-slate-900 border-b border-slate-100 pb-2">Informasi Data Siswa</h3>
        <div>
          <label :class="lbl">Nama Lengkap Siswa <span class="text-red-500">*</span></label>
          <input v-model="w.form.s_nama" data-k="s_nama" type="text" autocomplete="name" placeholder="Sesuai akta kelahiran" :class="inp('s_nama')">
          <p v-if="w.errs.s_nama" data-galat="1" :class="galatK">Nama lengkap wajib diisi.</p>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label :class="lbl">NISN <span class="text-red-500">*</span></label>
            <input v-model="w.form.s_nisn" data-k="s_nisn" type="text" inputmode="numeric" maxlength="10" placeholder="10 digit NISN" :class="[inp('s_nisn'), 'font-mono']" @input="w.form.s_nisn = w.angka(w.form.s_nisn, 10)">
            <p v-if="w.errs.s_nisn" data-galat="1" :class="galatK">NISN harus 10 digit angka dan belum pernah terdaftar di jenjang ini.</p>
            <p class="text-[11px] text-slate-400 mt-1">Belum tahu NISN? <a href="https://nisn.data.kemendikdasmen.go.id/" target="_blank" rel="noopener" class="font-semibold underline" :class="T.ikon">Cek NISN di sini</a></p>
          </div>
          <div>
            <label :class="lbl">NIK Siswa</label>
            <input v-model="w.form.s_nik" data-k="s_nik" type="text" inputmode="numeric" maxlength="16" placeholder="16 digit NIK (lihat KK)" :class="[inp('s_nik'), 'font-mono']" @input="w.form.s_nik = w.angka(w.form.s_nik, 16)">
            <p v-if="w.errs.s_nik" data-galat="1" :class="galatK">NIK harus 16 digit angka bila diisi.</p>
            <p v-else class="text-[11px] text-slate-400 mt-1">Boleh dikosongkan bila belum ada.</p>
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label :class="lbl">Jenis Kelamin <span class="text-red-500">*</span></label>
            <select v-model="w.form.s_jk" data-k="s_jk" :class="inp('s_jk')">
              <option value="">— Pilih Jenis Kelamin —</option>
              <option>Laki-laki</option>
              <option>Perempuan</option>
            </select>
            <p v-if="w.errs.s_jk" data-galat="1" :class="galatK">Pilih jenis kelamin.</p>
          </div>
          <div>
            <label :class="lbl">Agama <span class="text-red-500">*</span></label>
            <select v-model="w.form.s_agama" data-k="s_agama" :class="inp('s_agama')">
              <option v-for="a in SPMB_AGAMA" :key="a">{{ a }}</option>
            </select>
            <p v-if="w.errs.s_agama" data-galat="1" :class="galatK">Pilih agama siswa.</p>
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label :class="lbl">Tempat Lahir <span class="text-red-500">*</span></label>
            <input v-model="w.form.s_tempat" data-k="s_tempat" type="text" placeholder="cth: Bekasi" :class="inp('s_tempat')">
            <p v-if="w.errs.s_tempat" data-galat="1" :class="galatK">Tempat lahir wajib diisi.</p>
          </div>
          <div>
            <label :class="lbl">Tanggal Lahir <span class="text-red-500">*</span></label>
            <input v-model="w.form.s_tgl" data-k="s_tgl" type="date" :class="inp('s_tgl')">
            <p v-if="w.errs.s_tgl" data-galat="1" :class="galatK">Tanggal lahir wajib diisi.</p>
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label :class="lbl">Status Anak <span class="text-red-500">*</span></label>
            <select v-model="w.form.s_status_anak" data-k="s_status_anak" :class="inp('s_status_anak')">
              <option value="">— Pilih Status Anak —</option>
              <option v-for="s in SPMB_STATUS_ANAK" :key="s">{{ s }}</option>
            </select>
            <p v-if="w.errs.s_status_anak" data-galat="1" :class="galatK">Pilih status anak.</p>
          </div>
          <div>
            <label :class="lbl">Anak Ke- <span class="text-red-500">*</span></label>
            <div class="flex items-center gap-2.5">
              <input v-model="w.form.s_anak_ke" data-k="s_anak_ke" type="text" inputmode="numeric" maxlength="2" placeholder="1" :class="[inp('s_anak_ke'), 'text-center min-w-0 flex-1']" @input="w.form.s_anak_ke = w.angka(w.form.s_anak_ke, 2)">
              <span class="text-xs sm:text-sm font-semibold text-slate-500 shrink-0">dari</span>
              <input v-model="w.form.s_jml_saudara" data-k="s_anak_ke" type="text" inputmode="numeric" maxlength="2" placeholder="3" :class="[inp('s_anak_ke'), 'text-center min-w-0 flex-1']" @input="w.form.s_jml_saudara = w.angka(w.form.s_jml_saudara, 2)">
              <span class="text-xs sm:text-sm font-semibold text-slate-500 shrink-0">bersaudara</span>
            </div>
            <p v-if="w.errs.s_anak_ke" data-galat="1" :class="galatK">Isi urutan anak dengan benar (anak ke- tidak lebih dari jumlah bersaudara).</p>
          </div>
        </div>
        <div>
          <label :class="lbl">Ukuran Baju Siswa/i <span class="text-red-500">*</span></label>
          <div class="grid grid-cols-3 sm:grid-cols-6 gap-2.5 max-w-lg">
            <label
              v-for="u in SPMB_UKURAN_BAJU"
              :key="u"
              class="flex items-center justify-center py-3 rounded-xl border-2 cursor-pointer font-bold text-sm transition-all"
              :class="w.form.s_ukuran_baju === u ? T.pilih : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'"
            >
              <input v-model="w.form.s_ukuran_baju" type="radio" :value="u" data-k="s_ukuran_baju" class="sr-only">{{ u }}
            </label>
          </div>
          <p v-if="w.errs.s_ukuran_baju" data-galat="1" :class="galatK">Pilih ukuran baju.</p>
        </div>
      </div>

      <!-- Sekolah asal -->
      <div class="space-y-4">
        <div class="border-b border-slate-100 pb-2">
          <h3 class="text-base font-extrabold text-slate-900">Informasi Sekolah Asal ({{ asal }})</h3>
          <p class="text-xs text-slate-500 mt-0.5">Ketik nama atau NPSN sekolah, lalu pilih dari daftar resmi — data sekolah terisi otomatis. Banyak sekolah bernama sama? Tambahkan nama kecamatan/kota, mis. "MIS Nurul Huda Setu".</p>
        </div>

        <template v-if="!w.form.sekolah.manual">
          <div v-if="w.form.sekolah.nama" class="rounded-2xl border-2 p-4" :class="T.kartu">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <b class="block text-sm font-extrabold text-slate-900">{{ w.form.sekolah.nama }}</b>
                <p class="text-xs font-mono text-slate-600 mt-0.5">
                  <template v-if="w.form.sekolah.npsn">NPSN {{ w.form.sekolah.npsn }}</template>
                  <template v-if="w.form.sekolah.npsn && w.form.sekolah.nsm"> · </template>
                  <template v-if="w.form.sekolah.nsm">NSM {{ w.form.sekolah.nsm }}</template>
                  · {{ w.form.sekolah.jenjang }} {{ w.form.sekolah.status }}
                </p>
                <p class="text-xs text-slate-600 mt-1.5">{{ gabungAlamat(w.form.sekolah) }}</p>
              </div>
              <button type="button" class="shrink-0 px-3 py-1.5 rounded-full border border-slate-300 bg-white text-xs font-bold text-slate-600 hover:border-slate-400" @click="kosongkanSekolah">Ganti</button>
            </div>
          </div>
          <div v-else class="relative">
            <label :class="lbl">Cari Nama / NPSN Sekolah Asal <span class="text-red-500">*</span></label>
            <input v-model="cariQ" type="search" autocomplete="off" :placeholder="smp ? 'cth: SDN Babelan 01 / MI Attaqwa' : 'cth: SMPN 1 Babelan / MTs Attaqwa'" :class="inp('sekolah.pilih')" aria-autocomplete="list" aria-controls="saranSekolah">
            <ul v-if="saran.length" id="saranSekolah" role="listbox" class="absolute z-20 mt-1.5 w-full max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl divide-y divide-slate-100">
              <li v-for="s in saran" :key="(s.npsn || '') + (s.nsm || '') + s.nama" role="option">
                <button type="button" class="w-full text-left px-4 py-3 transition-colors" :class="T.saran" @mousedown.prevent @click="pilihSekolah(s)">
                  <b class="block text-sm font-bold text-slate-900">{{ s.nama }}</b>
                  <span class="block text-[11px] font-mono text-slate-500">{{ s.npsn ? `NPSN ${s.npsn}` : `NSM ${s.nsm}` }} · {{ s.jenjang }} {{ s.status }}</span>
                  <span class="block text-xs text-slate-500 mt-0.5">{{ alamatSaran(s) }}</span>
                </button>
              </li>
            </ul>
            <p v-if="saranLain()" class="text-xs font-semibold text-amber-700 mt-1.5">Tidak ada {{ asal }} yang cocok — daftar berikut dari jenjang lain. Pendaftar {{ smp ? 'SMP berasal dari SD/MI' : 'SMK berasal dari SMP/MTs' }}; pastikan sekolah asal yang dipilih sudah benar.</p>
            <p v-if="mencari" class="text-xs text-slate-500 mt-1.5">Mencari…</p>
            <p v-else-if="gagalCari" class="text-xs font-semibold text-red-600 mt-1.5">Pencarian gagal. Periksa koneksi internet lalu ketik ulang.</p>
            <p v-else-if="cariQ.trim().length >= 3 && !saran.length" class="text-xs text-slate-500 mt-1.5">Sekolah tidak ditemukan. Coba kata kunci lain, atau centang <b>Data sekolah tidak ada</b> di bawah.</p>
            <p v-if="w.errs['sekolah.pilih']" data-galat="1" :class="galatK">Pilih sekolah asal dari daftar, atau centang "Data sekolah tidak ada".</p>
          </div>
        </template>

        <label class="inline-flex items-center gap-2.5 cursor-pointer select-none">
          <input v-model="w.form.sekolah.manual" type="checkbox" class="w-4 h-4 rounded" :class="T.cek" @change="kosongkanSekolah">
          <span class="text-sm font-semibold text-slate-700">Data sekolah tidak ada</span>
        </label>

        <div v-if="w.form.sekolah.manual" class="space-y-4 rounded-2xl border-2 border-dashed border-slate-200 p-4 sm:p-5">
          <p class="text-xs text-slate-500">Tulis data sekolah asal secara lengkap sesuai ijazah/rapor.</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label :class="lbl">Nama Sekolah Asal <span class="text-red-500">*</span></label>
              <input v-model="w.form.sekolah.nama" data-k="sekolah.nama" type="text" :placeholder="smp ? 'cth: SD Negeri Babelan Kota 01' : 'cth: SMP Negeri 1 Babelan'" :class="inp('sekolah.nama')">
              <p v-if="w.errs['sekolah.nama']" data-galat="1" :class="galatK">Nama sekolah asal wajib diisi.</p>
            </div>
            <div>
              <label :class="lbl">NPSN Sekolah</label>
              <input v-model="w.form.sekolah.npsn" data-k="sekolah.npsn" type="text" inputmode="numeric" maxlength="8" placeholder="8 digit (bila tahu)" :class="[inp('sekolah.npsn'), 'font-mono']" @input="w.form.sekolah.npsn = w.angka(w.form.sekolah.npsn, 8)">
              <p v-if="w.errs['sekolah.npsn']" data-galat="1" :class="galatK">NPSN harus 8 digit angka bila diisi.</p>
            </div>
          </div>
          <div>
            <label :class="lbl">Alamat Sekolah <span class="text-red-500">*</span></label>
            <input v-model="w.form.sekolah.alamat_jalan" data-k="sekolah.alamat_jalan" type="text" placeholder="Nama jalan, nomor, RT/RW" :class="inp('sekolah.alamat_jalan')">
            <p v-if="w.errs['sekolah.alamat_jalan']" data-galat="1" :class="galatK">Alamat sekolah wajib diisi.</p>
          </div>
          <SpmbWilayahPilih :alamat="w.form.sekolah" :kelas-input="kelasWilayah" :galat="w.errs['sekolah.wilayah']" @ubah="w.clearErr('sekolah.wilayah')" />
        </div>
      </div>
    </fieldset>

    <!-- ================= STEP 2 ================= -->
    <fieldset v-show="w.step === 2" class="min-w-0 space-y-8">
      <div>
        <h2 class="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-tight flex items-start gap-2.5 mb-1.5">
          <svg class="w-6 h-6 shrink-0 mt-px sm:mt-0.5" :class="T.ikon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c1.2-3.4 4-5 6.5-5s5.3 1.6 6.5 5" /><circle cx="17" cy="9" r="2.6" /><path d="M16 15.2c2.3.3 4.3 1.7 5.5 4.3" /></svg>
          Informasi Orang Tua
        </h2>
        <p class="text-xs sm:text-sm text-slate-500">Isi data Ayah dan Ibu sesuai KTP & Kartu Keluarga. Centang <b>satu</b> nomor WhatsApp yang akan menerima seluruh notifikasi perkembangan siswa.</p>
      </div>

      <template v-for="p in PERAN" :key="p">
      <!-- Wali: opsional, sebelum blok data wali -->
      <div v-if="p === 'wali'" class="rounded-2xl border-2 border-dashed border-slate-200 p-4 sm:p-5">
        <h3 class="text-sm font-extrabold text-slate-900">Data Wali</h3>
        <p class="text-xs text-slate-500 mt-1 mb-3">Bila wali siswa adalah ayah atau ibu, cukup centang salah satu. Bila wali orang lain, isi data wali secara lengkap.</p>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <label
            v-for="o in [{ v: 'ayah', t: 'Wali sama dengan Ayah' }, { v: 'ibu', t: 'Wali sama dengan Ibu' }, { v: 'lain', t: 'Wali orang lain' }]"
            :key="o.v"
            class="flex items-center justify-center text-center py-3 px-3 rounded-xl border-2 cursor-pointer font-bold text-xs sm:text-sm transition-all"
            :class="w.form.wali_sumber === o.v ? T.pilih : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'"
          >
            <input v-model="w.form.wali_sumber" type="radio" :value="o.v" class="sr-only">{{ o.t }}
          </label>
        </div>
      </div>

      <section v-if="p !== 'wali' || w.form.wali_sumber === 'lain'" class="space-y-5">
        <h3 class="text-base font-extrabold text-slate-900 border-b border-slate-100 pb-2">Data {{ JUDUL[p] }}</h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label :class="lbl">Nama Lengkap {{ JUDUL[p] }} <span class="text-red-500">*</span></label>
            <input v-model="w.form[p].nama" :data-k="`${p}.nama`" type="text" placeholder="Sesuai KTP" :class="inp(`${p}.nama`)">
            <p v-if="w.errs[`${p}.nama`]" data-galat="1" :class="galatK">Nama wajib diisi.</p>
          </div>
          <div>
            <label :class="lbl">Hubungan dengan Siswa <span class="text-red-500">*</span></label>
            <select v-model="w.form[p].hubungan" :data-k="`${p}.hubungan`" :class="inp(`${p}.hubungan`)">
              <option value="">— Pilih Hubungan —</option>
              <option v-for="h in SPMB_HUBUNGAN[p]" :key="h">{{ h }}</option>
            </select>
            <p v-if="w.errs[`${p}.hubungan`]" data-galat="1" :class="galatK">Pilih hubungan dengan siswa.</p>
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label :class="lbl">NIK (No. KTP) {{ JUDUL[p] }} <span class="text-red-500">*</span></label>
            <input v-model="w.form[p].nik" :data-k="`${p}.nik`" type="text" inputmode="numeric" maxlength="16" placeholder="16 digit NIK" :class="[inp(`${p}.nik`), 'font-mono']" @input="w.form[p].nik = w.angka(w.form[p].nik, 16)">
            <p v-if="w.errs[`${p}.nik`]" data-galat="1" :class="galatK">NIK harus 16 digit angka.</p>
          </div>
          <div>
            <label :class="lbl">No. Kartu Keluarga <span class="text-red-500">*</span></label>
            <input v-model="w.form[p].no_kk" :data-k="`${p}.no_kk`" type="text" inputmode="numeric" maxlength="16" placeholder="16 digit No. KK" :class="[inp(`${p}.no_kk`), 'font-mono']" @input="w.form[p].no_kk = w.angka(w.form[p].no_kk, 16)">
            <p v-if="w.errs[`${p}.no_kk`]" data-galat="1" :class="galatK">No. KK harus 16 digit angka.</p>
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label :class="lbl">Tempat Lahir {{ JUDUL[p] }} <span class="text-red-500">*</span></label>
            <input v-model="w.form[p].tempat_lahir" :data-k="`${p}.tempat_lahir`" type="text" placeholder="cth: Bekasi" :class="inp(`${p}.tempat_lahir`)">
            <p v-if="w.errs[`${p}.tempat_lahir`]" data-galat="1" :class="galatK">Tempat lahir wajib diisi.</p>
          </div>
          <div>
            <label :class="lbl">Tanggal Lahir {{ JUDUL[p] }} <span class="text-red-500">*</span></label>
            <input v-model="w.form[p].tgl_lahir" :data-k="`${p}.tgl_lahir`" type="date" :class="inp(`${p}.tgl_lahir`)">
            <p v-if="w.errs[`${p}.tgl_lahir`]" data-galat="1" :class="galatK">Tanggal lahir wajib diisi.</p>
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label :class="lbl">Email Aktif</label>
            <input v-model="w.form[p].email" :data-k="`${p}.email`" type="email" inputmode="email" placeholder="cth: nama@email.com" :class="inp(`${p}.email`)">
            <p v-if="w.errs[`${p}.email`]" data-galat="1" :class="galatK">Format email tidak valid.</p>
          </div>
          <div>
            <label :class="lbl">WhatsApp Aktif <span class="text-red-500">*</span></label>
            <input v-model="w.form[p].wa" :data-k="`${p}.wa`" type="tel" inputmode="tel" placeholder="cth: 0812xxxxxxx" :class="inp(`${p}.wa`)" @input="w.form[p].wa = w.hp(w.form[p].wa)">
            <p v-if="w.errs[`${p}.wa`]" data-galat="1" :class="galatK">Nomor WhatsApp wajib diisi dengan benar (awali 08).</p>
            <label
              class="mt-2 inline-flex items-center gap-2 select-none"
              :class="w.form.notif_ke && w.form.notif_ke !== p ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'"
            >
              <input
                type="checkbox"
                class="w-4 h-4 rounded"
                :class="T.cek"
                :checked="w.form.notif_ke === p"
                :disabled="!!w.form.notif_ke && w.form.notif_ke !== p"
                @change="w.toggleNotif(p)"
              >
              <span class="text-xs font-semibold text-slate-700">Jadikan nomor penerima notifikasi</span>
            </label>
          </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label :class="lbl">Pendidikan Terakhir <span class="text-red-500">*</span></label>
            <select v-model="w.form[p].pendidikan" :data-k="`${p}.pendidikan`" :class="inp(`${p}.pendidikan`)">
              <option value="">— Pilih —</option>
              <option v-for="x in SPMB_PENDIDIKAN" :key="x">{{ x }}</option>
            </select>
            <p v-if="w.errs[`${p}.pendidikan`]" data-galat="1" :class="galatK">Pilih pendidikan terakhir.</p>
          </div>
          <div>
            <label :class="lbl">Pekerjaan <span class="text-red-500">*</span></label>
            <select v-model="w.form[p].pekerjaan" :data-k="`${p}.pekerjaan`" :class="inp(`${p}.pekerjaan`)">
              <option value="">— Pilih —</option>
              <option v-for="x in SPMB_PEKERJAAN[p]" :key="x">{{ x }}</option>
            </select>
            <input v-if="w.form[p].pekerjaan === SPMB_PEKERJAAN_LAIN" v-model="w.form[p].pekerjaan_lain" :data-k="`${p}.pekerjaan`" type="text" placeholder="Tulis pekerjaan" :class="[inp(`${p}.pekerjaan`), 'mt-2']">
            <p v-if="w.errs[`${p}.pekerjaan`]" data-galat="1" :class="galatK">Pilih pekerjaan (tulis bila "Pekerja Lainnya").</p>
          </div>
          <div>
            <label :class="lbl">Penghasilan <span class="text-red-500">*</span></label>
            <select v-model="w.form[p].penghasilan" :data-k="`${p}.penghasilan`" :class="inp(`${p}.penghasilan`)">
              <option value="">— Pilih —</option>
              <option v-for="x in SPMB_PENGHASILAN" :key="x">{{ x }}</option>
            </select>
            <p v-if="w.errs[`${p}.penghasilan`]" data-galat="1" :class="galatK">Pilih penghasilan.</p>
          </div>
        </div>
        <div>
          <label :class="lbl">Alamat Tempat Tinggal <span class="text-red-500">*</span></label>
          <input v-model="w.form[p].alamat" :data-k="`${p}.alamat`" type="text" placeholder="Nama jalan, nomor rumah, RT/RW" :class="inp(`${p}.alamat`)">
          <p v-if="w.errs[`${p}.alamat`]" data-galat="1" :class="galatK">Alamat wajib diisi.</p>
        </div>
        <SpmbWilayahPilih :alamat="w.form[p]" :kelas-input="kelasWilayah" :galat="w.errs[`${p}.wilayah`]" @ubah="w.clearErr(`${p}.wilayah`)" />
      </section>
      </template>

      <p v-if="w.errs.notif_ke" data-galat="1" class="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm font-semibold text-red-700">
        Centang satu nomor WhatsApp sebagai penerima notifikasi (Ayah, Ibu{{ w.form.wali_sumber === 'lain' ? ', atau Wali' : '' }}).
      </p>

      <!-- Dokumen pendukung -->
      <div class="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-4 sm:p-5">
        <h3 class="text-sm font-extrabold text-slate-900">Data Pendukung</h3>
        <p class="text-xs text-slate-500 mt-1 mb-4">Unggah foto/pindai dokumen yang jelas dan terbaca. Format gambar atau PDF, maks 5 MB per berkas — gambar otomatis dikompres tanpa mengurangi kejelasan.</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div v-for="d in w.dokumenAktif()" :key="d.kunci" class="rounded-xl border bg-white p-3.5" :class="w.errs[`dok.${d.kunci}`] ? 'border-red-400' : 'border-slate-200'">
            <div class="flex items-start justify-between gap-2">
              <b class="min-w-0 text-[13px] font-bold text-slate-800">{{ d.label }}</b>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0" :class="d.wajib ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500'">{{ d.wajib ? 'WAJIB' : 'OPSIONAL' }}</span>
            </div>
            <p v-if="'catatan' in d" class="mt-1 text-[11px] font-semibold text-amber-700">Catatan: {{ d.catatan }}</p>
            <label class="mt-2.5 flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-600 cursor-pointer transition-all" :class="T.unggah">
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></svg>
              {{ w.dokumenNama[d.kunci] ? 'Ganti berkas' : 'Pilih berkas' }}
              <input type="file" accept="image/*,.pdf" class="sr-only" @change="w.onDokumenChange(d.kunci, $event)">
            </label>
            <p v-if="w.dokumenNama[d.kunci]" class="mt-1.5 text-[11px] text-emerald-600 font-medium truncate">{{ w.dokumenNama[d.kunci] }}</p>
            <p v-else-if="w.dokumenAda.includes(d.kunci)" class="mt-1.5 text-[11px] text-emerald-600 font-medium">Sudah diunggah. Pilih berkas hanya bila ingin mengganti.</p>
            <p v-if="w.errs[`dok.${d.kunci}`]" data-galat="1" class="mt-1.5 text-[11px] text-red-600 font-semibold">Berkas ini wajib diunggah (gambar/PDF, maks 5 MB).</p>
          </div>
        </div>
      </div>
    </fieldset>

    <!-- ================= STEP 3 ================= -->
    <fieldset v-show="w.step === 3" class="min-w-0 space-y-6">
      <div>
        <h2 class="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-tight flex items-start gap-2.5 mb-1.5">
          <svg class="w-6 h-6 shrink-0 mt-px sm:mt-0.5" :class="T.ikon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="19" height="12" rx="2.5" /><circle cx="12" cy="12" r="2.6" /><path d="M6 9.5h.01M18 14.5h.01" /></svg>
          Pembayaran Pendaftaran {{ smp ? 'SMP' : 'SMK' }}
        </h2>
        <p class="text-xs sm:text-sm text-slate-500">Pilih salah satu cara pembayaran biaya formulir SPMB {{ sekolahKami }}. Keduanya sama dan sah.</p>
      </div>

      <div class="bg-gradient-to-r rounded-2xl p-4 sm:p-5 text-white shadow-lg flex flex-wrap items-center justify-between gap-x-4 gap-y-3" :class="T.total">
        <div class="min-w-0">
          <small class="text-[11px] sm:text-xs uppercase tracking-wider font-semibold block mb-0.5" :class="T.totalTeks">Total Biaya Pendaftaran</small>
          <div class="text-2xl sm:text-3xl font-black tracking-tight font-mono">{{ SPMB_BIAYA }}<span class="text-lg font-normal" :class="T.totalTeks">,-</span></div>
        </div>
        <span class="max-w-full px-3 py-1 rounded-full text-xs font-bold bg-white/20 text-white backdrop-blur-sm">{{ sekolahKami }}</span>
      </div>

      <div>
        <label :class="lbl">Cara Pembayaran <span class="text-red-500">*</span></label>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label class="block min-w-0 p-4 rounded-2xl border-2 cursor-pointer transition-all" :class="w.form.metode === 'transfer' ? T.kartu : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100/70'">
            <input v-model="w.form.metode" type="radio" value="transfer" data-k="metode" class="sr-only">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-white text-slate-700 border border-slate-200 flex items-center justify-center shrink-0">
                <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9.5L12 4l9 5.5" /><path d="M4.5 9.5V18M9.5 9.5V18M14.5 9.5V18M19.5 9.5V18M2.5 20.5h19" /></svg>
              </div>
              <b class="flex-1 min-w-0 text-base font-extrabold leading-snug text-slate-900">Transfer Bank BRI</b>
              <span class="w-5 h-5 shrink-0 rounded-full border-2 flex items-center justify-center transition-colors" :class="w.form.metode === 'transfer' ? 'border-current ' + T.ikon : 'border-slate-300 bg-white'" aria-hidden="true">
                <span v-if="w.form.metode === 'transfer'" class="w-2.5 h-2.5 rounded-full bg-current" />
              </span>
            </div>
            <div class="mt-3">
              <p class="text-sm text-slate-600 leading-relaxed">Transfer ke rekening resmi TU sekolah, lalu unggah bukti transfer.</p>
              <div class="mt-3 rounded-xl border border-slate-200 bg-white p-3">
                <span class="block text-[11px] font-bold uppercase tracking-wider text-slate-500">No. Rekening {{ SPMB_REKENING.bank }}</span>
                <b class="block mt-1 font-mono text-base sm:text-lg font-bold tracking-wide text-slate-900">{{ nomorRekening }}</b>
                <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span class="text-sm text-slate-600 min-w-0">a.n. <b class="text-slate-800">{{ SPMB_REKENING.atasNama }}</b></span>
                  <button
                    type="button"
                    class="shrink-0 inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border text-xs font-bold transition-colors"
                    :class="rekTersalin ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'"
                    :aria-label="`Salin nomor rekening ${SPMB_REKENING.nomor}`"
                    @click="salinRekening"
                  >
                    <svg v-if="rekTersalin" class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12.5l5 5L19.5 7" /></svg>
                    <svg v-else class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>
                    {{ rekTersalin ? 'Tersalin' : 'Salin' }}
                  </button>
                </div>
                <span class="sr-only" aria-live="polite">{{ rekTersalin ? 'Nomor rekening tersalin' : '' }}</span>
              </div>
            </div>
          </label>
          <label class="block min-w-0 p-4 rounded-2xl border-2 cursor-pointer transition-all" :class="w.form.metode === 'tu' ? T.kartu : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100/70'">
            <input v-model="w.form.metode" type="radio" value="tu" data-k="metode" class="sr-only">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-white text-slate-700 border border-slate-200 flex items-center justify-center shrink-0">
                <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /></svg>
              </div>
              <b class="flex-1 min-w-0 text-base font-extrabold leading-snug text-slate-900">Bayar Langsung ke Staf TU</b>
              <span class="w-5 h-5 shrink-0 rounded-full border-2 flex items-center justify-center transition-colors" :class="w.form.metode === 'tu' ? 'border-current ' + T.ikon : 'border-slate-300 bg-white'" aria-hidden="true">
                <span v-if="w.form.metode === 'tu'" class="w-2.5 h-2.5 rounded-full bg-current" />
              </span>
            </div>
            <div class="mt-3">
              <p class="text-sm text-slate-600 leading-relaxed">Bayar tunai di Tata Usaha sekolah. Setelah bayar, foto kwitansi dari Staf TU lalu unggah fotonya sebagai bukti pembayaran di bawah ini.</p>
            </div>
          </label>
        </div>
        <p v-if="w.errs.metode" data-galat="1" :class="galatK">Pilih cara pembayaran.</p>
      </div>

      <div v-if="w.form.metode">
        <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">{{ w.form.metode === 'tu' ? 'Upload Foto Kwitansi TU' : 'Upload Bukti Transfer' }} <span class="text-red-500">*</span></label>
        <label
          class="flex flex-col items-center justify-center p-5 sm:p-6 border-2 border-dashed rounded-2xl cursor-pointer transition-all duration-200 text-center"
          :class="w.errs.bukti ? 'border-red-500 bg-red-50/30' : ['border-slate-300 bg-slate-50', T.unggah]"
        >
          <input type="file" accept="image/*,.pdf" class="sr-only" @change="w.onFileChange">
          <svg class="w-8 h-8 mb-2" :class="T.ikon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V5M7 10l5-5 5 5" /><path d="M4 20h16" /></svg>
          <b class="text-sm font-bold text-slate-800">Ketuk untuk memilih file bukti pembayaran</b>
          <small class="text-xs text-slate-500 mt-1">Foto kwitansi TU / struk transfer (JPG, PNG, atau PDF) — maks. 5 MB</small>
        </label>
        <div v-if="w.filePreview" class="mt-3.5 p-3.5 rounded-xl border flex items-center gap-3" :class="T.pratinjau">
          <img v-if="w.fileIsImg" :src="w.filePreview" alt="Pratinjau bukti" class="w-12 h-12 object-cover rounded-lg border border-slate-200">
          <div class="flex-1 min-w-0">
            <div class="text-xs font-bold text-slate-900 truncate">{{ w.fileName }}</div>
            <div class="text-xs text-emerald-600 font-semibold mt-0.5">&#10003; File siap diunggah</div>
          </div>
        </div>
        <p v-if="w.errs.bukti" data-galat="1" :class="galatK">Bukti pembayaran wajib diunggah untuk semua cara pembayaran (gambar/PDF, maks. 5 MB).</p>
      </div>
      <div v-else-if="w.form.metode === 'tu'" class="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm leading-relaxed">
        Bayar ke Staf TU di sekolah pada jam kerja, terima kwitansinya, lalu <b>foto kwitansi tersebut dan unggah fotonya</b> pada kolom bukti pembayaran di bawah ini sebelum mengirim formulir.
      </div>

      <div v-if="w.manual">
        <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5" for="manual-bayar">Status pembayaran formulir</label>
        <select id="manual-bayar" v-model="w.form.bayar" :class="kelasWilayah">
          <option value="sudah">Sudah dibayar (langsung terverifikasi)</option>
          <option value="belum">Belum dibayar (menunggu verifikasi)</option>
        </select>
      </div>

      <label class="flex items-start gap-3 p-4 rounded-2xl border-2 cursor-pointer transition-all" :class="w.errs.agree ? 'border-red-500 bg-red-50/30' : 'border-slate-200 bg-slate-50 hover:bg-slate-100/70'">
        <input v-model="w.form.agree" type="checkbox" data-k="agree" class="mt-1 w-4 h-4 rounded" :class="T.cek">
        <span class="text-xs sm:text-sm text-slate-700 leading-relaxed">
          Saya menyatakan bahwa seluruh data yang diisi adalah benar dan bersedia mengikuti seluruh tahapan SPMB {{ sekolahKami }} T.A {{ SPMB_TAHUN_AJARAN }}. <b class="text-red-500">*</b>
        </span>
      </label>
    </fieldset>

    <p v-if="w.galatKirim" role="alert" class="mt-6 text-sm font-medium text-rose-600">{{ w.galatKirim }}</p>
    <p v-if="w.mengirim && w.statusKirim" role="status" class="mt-6 text-sm font-medium text-slate-600">{{ w.statusKirim }} Jangan tutup halaman ini.</p>
    <!-- Navigasi -->
    <div class="mt-8 pt-6 border-t border-slate-100 flex items-center gap-3">
      <button
        type="button"
        v-show="w.step > 1"
        class="shrink-0 min-h-[48px] px-4 sm:px-5 rounded-xl font-bold text-sm text-slate-700 bg-slate-100 hover:bg-slate-200 transition-all duration-200"
        @click="w.prevStep"
      >
        Kembali
      </button>
      <button
        type="button"
        class="ml-auto flex-1 sm:flex-none min-h-[48px] px-5 sm:px-7 rounded-xl font-bold text-sm text-white shadow-lg transition-all duration-200 disabled:opacity-60"
        :class="T.tombol"
        :disabled="w.mengirim"
        @click="w.nextStep"
      >
        {{ w.step < w.langkahAkhir ? 'Lanjut' : w.langkahAkhir === 2 ? (w.mengirim ? 'Menyimpan…' : 'Simpan Data') : w.mengirim ? 'Mengirim…' : `Kirim Pendaftaran ${smp ? 'SMP' : 'SMK'}` }}
      </button>
    </div>
  </form>
</template>
