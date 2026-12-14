<template>
  <div class="min-h-dvh bg-slate-50 px-3 py-6 min-[380px]:px-4 sm:py-10">
    <div class="mx-auto max-w-3xl">
      <div class="flex items-center justify-between gap-3">
        <div class="flex min-w-0 items-center gap-2.5">
          <img :src="tema.logo" alt="" width="36" height="36" class="h-9 w-9 shrink-0 object-contain">
          <span class="truncate text-sm font-bold" :style="`color:${tema.p0}`">{{ tema.nama }}</span>
        </div>
        <button type="button" class="min-h-11 shrink-0 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100" @click="keluar">Keluar</button>
      </div>

      <div class="mt-5 rounded-2xl border p-4 sm:p-5" :style="`background:${tema.soft};border-color:${tema.soft}`">
        <h1 class="text-xl font-bold tracking-tight sm:text-2xl" :style="`color:${tema.p0}`">Lengkapi Data Siswa</h1>
        <p class="mt-1.5 text-sm leading-relaxed text-slate-700">
          Data <b>{{ data?.siswa.nama || sesi?.nama }}</b><template v-if="data?.siswa.kelas"> ({{ data.siswa.kelas }})</template>
          harus dilengkapi seluruhnya sebelum portal dapat digunakan. Kolom yang sudah terisi tinggal diperiksa,
          ubah bila keliru. Sekali lengkap, formulir ini tidak muncul lagi.
        </p>
        <div class="mt-3 flex items-center justify-between text-xs font-medium text-slate-600">
          <span>Kelengkapan data wajib</span>
          <span><b :style="`color:${tema.p0}`">{{ persen }}%</b> · {{ kurang.length }} field belum terisi</span>
        </div>
        <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-white/70">
          <div class="h-full rounded-full transition-all" :style="`width:${persen}%;background:${tema.p1}`" />
        </div>
      </div>

      <div v-if="galatMuat" role="alert" class="mt-5 rounded-2xl bg-rose-50 p-4 text-sm font-medium text-rose-700">
        {{ galatMuat }}
        <button type="button" class="mt-1 block min-h-11 font-semibold underline" @click="muatUlang">Coba lagi</button>
      </div>

      <div v-else-if="sukses" class="mt-5 rounded-2xl border border-slate-200/90 bg-white p-8 text-center shadow-xl shadow-slate-200/50">
        <h2 class="text-lg font-bold" :style="`color:${tema.p0}`">Data lengkap, terima kasih</h2>
        <p class="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
          Data master siswa sudah terisi penuh. Portal Orang Tua sekarang terbuka — nilai, presensi, dan tagihan dapat dilihat dari menu utama.
        </p>
        <button type="button" class="mt-5 min-h-11 rounded-xl px-6 text-sm font-bold text-white" :style="`background:${tema.p1}`" @click="keBeranda">
          Buka Portal Orang Tua
        </button>
      </div>

      <form v-else class="mt-5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xl shadow-slate-200/50 min-[380px]:p-5 sm:rounded-3xl sm:p-8" novalidate @submit.prevent="lanjut">
        <ol class="mb-6 flex" aria-label="Langkah pengisian">
          <li v-for="(nama, i) in LANGKAH" :key="nama" class="relative flex-1 pt-5 text-center text-[11px] font-semibold" :class="i === langkah ? 'text-blue-700' : i < langkah ? 'text-emerald-600' : 'text-slate-400'">
            <span class="absolute left-0 right-0 top-[7px] h-0.5 bg-slate-200" />
            <span class="absolute left-1/2 top-0 z-10 h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 bg-white" :class="i === langkah ? 'border-blue-600 bg-blue-600' : i < langkah ? 'border-emerald-500 bg-emerald-500' : 'border-slate-300'" />
            {{ nama }}
          </li>
        </ol>

        <div v-if="data?.konflik.length && langkah === 0" class="mb-5 rounded-xl bg-amber-50 p-3.5 text-[13px] leading-relaxed text-amber-900">
          <b>Perlu diperiksa:</b>
          <span v-for="k in data.konflik" :key="k.field" class="block">
            {{ k.label }} di data sekolah “{{ k.master }}” berbeda dengan formulir SPMB “{{ k.spmb }}”.
            Yang tampil di formulir adalah data sekolah — betulkan bila keliru, atau hubungi Tata Usaha.
          </span>
        </div>

        <template v-if="langkah < 4">
          <h2 class="text-base font-bold" :style="`color:${tema.p0}`">{{ JUDUL[langkah] }}</h2>
          <p class="mb-4 mt-1 text-[13px] leading-relaxed text-slate-500">{{ CATATAN[langkah] }}</p>
          <div class="grid gap-4 sm:grid-cols-2">
            <OrtuMasterField
              v-for="f in fieldLangkah"
              :key="f.kunci"
              :id="`master-${f.kunci}`"
              v-model="form[f.kunci]"
              :label="f.label"
              :sumber="data?.sumber[f.kunci]"
              :wajib="f.wajib !== false"
              :full="f.full"
              :type="f.type"
              :inputmode="f.inputmode"
              :maxlength="f.maxlength"
              :placeholder="f.placeholder"
              :hint="f.hint"
              :opsi="f.opsi"
              :galat="galatField(f)"
            />
          </div>
          <div v-if="langkah === 0" class="mt-5">
            <span class="mb-1.5 flex flex-wrap items-center gap-1.5 text-[13px] font-semibold text-slate-800">
              Sekolah asal
              <span v-if="data?.sumber.previous_school === 'spmb'" class="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">dari SPMB</span>
              <span v-else-if="data?.sumber.previous_school === 'sekolah'" class="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">dari data sekolah</span>
              <span v-else class="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-600">wajib dilengkapi</span>
            </span>
            <SekolahAsalPilih v-model="sekolahAsal" :jenjang="sesi?.jenjang === 'SMP' ? 'smp' : 'smk'" />
            <div class="mt-4 grid gap-4 sm:grid-cols-2">
              <OrtuMasterField v-for="f in SEKOLAH_ASAL_FIELDS" :key="f.kunci" :id="`master-${f.kunci}`" v-model="form[f.kunci]" :label="f.label" :sumber="data?.sumber[f.kunci]" :wajib="false" :inputmode="f.inputmode" :maxlength="f.maxlength" />
            </div>
          </div>
          <div v-if="langkah === 1" class="mt-5">
            <SpmbWilayahPilih :alamat="alamatWilayah" kelas-input="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" kode-pos-edit />
          </div>
          <div v-if="langkah === 3" class="mt-5 rounded-xl bg-blue-50 p-3.5 text-[13px] leading-relaxed text-blue-900">
            Data wali dipakai sekolah untuk notifikasi.
            {{ waliWajib ? 'Karena siswa tidak tinggal dengan orang tua, nama, hubungan, NIK, dan No. HP/WA wali wajib diisi.' : 'Selama siswa tinggal dengan orang tua, data wali tidak wajib diubah.' }}
          </div>
        </template>

        <template v-else>
          <h2 class="text-base font-bold" :style="`color:${tema.p0}`">Periksa &amp; Kirim</h2>
          <p class="mb-3 mt-1 text-[13px] leading-relaxed text-slate-500">
            Ringkasan data wajib. Setelah terkirim, data masuk ke data master siswa dan portal terbuka penuh.
          </p>
          <dl>
            <div v-for="r in ringkasan" :key="r.label" class="flex justify-between gap-4 border-b border-dashed border-slate-200 py-2 text-[13px]">
              <dt class="text-slate-500">{{ r.label }}</dt>
              <dd class="text-right font-semibold" :class="r.nilai ? 'text-slate-800' : 'text-rose-600'">{{ r.nilai || 'belum diisi' }}</dd>
            </div>
          </dl>
          <label class="mt-4 flex items-start gap-2.5 text-[13px] leading-relaxed text-slate-600">
            <input v-model="setuju" type="checkbox" class="mt-0.5 h-4 w-4 shrink-0">
            <span>Saya menyatakan data di atas benar sesuai dokumen resmi (KK/KTP). Perubahan data pokok setelah ini melalui Tata Usaha.</span>
          </label>
        </template>

        <p v-if="pesan" role="alert" class="mt-4 rounded-xl bg-rose-50 p-3 text-[13px] font-medium text-rose-700">{{ pesan }}</p>
        <p v-if="pesanDraft" class="mt-4 rounded-xl bg-emerald-50 p-3 text-[13px] font-medium text-emerald-700">{{ pesanDraft }}</p>

        <div class="mt-6 flex flex-wrap gap-2.5">
          <button type="button" class="min-h-11 rounded-xl px-4 text-sm font-semibold text-slate-500 hover:bg-slate-100 disabled:opacity-40" :disabled="langkah === 0 || sibuk" @click="langkah--">Kembali</button>
          <button type="button" class="min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40" :disabled="sibuk" @click="simpanDraft">Simpan draft</button>
          <button type="submit" class="ml-auto min-h-11 rounded-xl px-6 text-sm font-bold text-white disabled:opacity-50" :style="`background:${tema.p1}`" :disabled="sibuk">
            {{ langkah === 4 ? 'Kirim & buka portal' : 'Lanjut' }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import SekolahAsalPilih from '~/components/SekolahAsalPilih.vue'
import type { MasterDataOrtu } from '~/types/ortu'
import { FIELD_WAJIB_MASTER, KOLOM_BARU_0164, kekuranganMaster, tinggalDenganOrtu } from '~/utils/dataMasterSiswa'

// Gerbang lengkapi data master: siswa existing (akun dibagikan awal semester 2) dan
// siswa SPMB yang sudah di-assign ke kelas tahun ajaran baru wajib mengisi lengkap
// di sini sebelum menu portal lain terbuka (lihat ortuSesi + middleware ortu-sesi).
definePageMeta({ layout: false, middleware: 'ortu-sesi' })
useHead({ title: 'Lengkapi Data Siswa · Portal Orang Tua', meta: [{ name: 'robots', content: 'noindex, nofollow' }] })

const { sesi, tema, api, pesanGalat, keluar } = useOrtu()

let data: MasterDataOrtu | null = null
let galatMuat = ''
try {
  data = await api<MasterDataOrtu>('/api/ortu/master-data')
} catch (e) {
  galatMuat = pesanGalat(e)
}
const muatUlang = () => window.location.reload()

const form = reactive<Record<string, any>>({ ...(data?.form || {}) })
const langkah = ref(0)
const sibuk = ref(false)
const sukses = ref(false)
const setuju = ref(false)
const pesan = ref('')
const pesanDraft = ref('')
const dicoba = ref(false)

const LANGKAH = ['Data Siswa', 'Alamat', 'Ayah', 'Ibu & Wali', 'Periksa']
const JUDUL = ['Data Siswa', 'Alamat & Tempat Tinggal', 'Data Ayah', 'Data Ibu & Wali']
const CATATAN = [
  'Kolom bertanda dari SPMB / dari data sekolah sudah terisi — periksa saja, ubah bila keliru. Yang kosong wajib dilengkapi.',
  'Alamat lengkap siswa dilengkapi di sini, termasuk RT/RW dan kode pos.',
  'Data ayah kandung dilengkapi terpisah dari data wali.',
  'Data ibu dilengkapi terpisah; data wali terisi dari SPMB sebagai kontak utama sekolah.'
]

const AGAMA = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Khonghucu'].map(n => ({ nilai: n, label: n }))
// Opsi sama persis dengan formulir SPMB agar nilai hasil mapping tampil benar.
const PENDIDIKAN = ['SD', 'SMP', 'SMA/SMK', 'D3', 'S1', 'S2', 'S3'].map(n => ({ nilai: n, label: n }))
const PENGHASILAN = ['Tidak berpenghasilan — < Rp2.000.000', 'Rp2.000.000 — Rp5.000.000', 'Rp5.000.000 — Rp10.000.000', 'Rp10.000.000 — Rp20.000.000', 'Di atas Rp20.000.000'].map(n => ({ nilai: n, label: n }))

interface FieldForm {
  kunci: string, label: string, wajib?: boolean, full?: boolean, type?: string
  inputmode?: string, maxlength?: number, placeholder?: string, hint?: string
  opsi?: Array<{ nilai: string, label: string }>
}
const HUBUNGAN: Record<string, string[]> = {
  father: ['Ayah Kandung', 'Ayah Tiri'], mother: ['Ibu Kandung', 'Ibu Tiri'],
  guardian: ['Kakek', 'Nenek', 'Paman', 'Bibi', 'Kakak', 'Saudara Lainnya', 'Lainnya']
}
// Blok ayah/ibu/wali lengkap (0164). Alamat+wilayah ortu/wali opsional di
// gerbang (alamat rumah siswa sudah wajib) tapi tampil & tersimpan.
const ortuField = (awal: 'father' | 'mother' | 'guardian', sebutan: string, wajib = true): FieldForm[] => [
  { kunci: `${awal}_name`, label: `Nama lengkap ${sebutan}`, full: true, wajib },
  { kunci: `${awal}_relation`, label: `Hubungan ${sebutan} dengan siswa`, wajib, opsi: HUBUNGAN[awal].map(n => ({ nilai: n, label: n })) },
  { kunci: `${awal}_nik`, label: `NIK ${sebutan}`, wajib, inputmode: 'numeric', maxlength: 16, placeholder: '16 digit' },
  { kunci: `${awal}_family_card_number`, label: `No. KK ${sebutan}`, wajib, inputmode: 'numeric', maxlength: 16, placeholder: '16 digit' },
  { kunci: `${awal}_birth_place`, label: `Tempat lahir ${sebutan}`, wajib },
  { kunci: `${awal}_birth_date`, label: `Tanggal lahir ${sebutan}`, wajib, type: 'date' },
  ...(awal === 'guardian' ? [] : [{ kunci: `${awal}_birth_year`, label: `Tahun lahir ${sebutan}`, inputmode: 'numeric', maxlength: 4, placeholder: 'mis. 1985' } as FieldForm]),
  { kunci: `${awal}_education`, label: 'Pendidikan terakhir', wajib, opsi: PENDIDIKAN },
  { kunci: `${awal}_job`, label: 'Pekerjaan', wajib, placeholder: sebutan === 'ayah' ? 'mis. Karyawan swasta' : sebutan === 'ibu' ? 'mis. Ibu rumah tangga' : 'mis. Wirausaha' },
  { kunci: `${awal}_income`, label: 'Penghasilan per bulan', wajib, opsi: PENGHASILAN },
  { kunci: `${awal}_phone`, label: `No. HP/WA ${sebutan}`, wajib, inputmode: 'tel', placeholder: '08xxxxxxxxxx' },
  { kunci: `${awal}_email`, label: `Email ${sebutan}`, wajib: false, type: 'email' },
  { kunci: `${awal}_address`, label: `Alamat ${sebutan} (jalan, nomor rumah)`, wajib: false, full: true, hint: 'Boleh dikosongkan bila sama dengan alamat siswa.' },
  { kunci: `${awal}_village`, label: 'Desa/Kelurahan', wajib: false },
  { kunci: `${awal}_district`, label: 'Kecamatan', wajib: false },
  { kunci: `${awal}_city`, label: 'Kabupaten/Kota', wajib: false },
  { kunci: `${awal}_province`, label: 'Provinsi', wajib: false },
  { kunci: `${awal}_postal_code`, label: 'Kode pos', wajib: false, inputmode: 'numeric', maxlength: 5 }
]

// Wilayah/identitas sekolah asal dari SPMB: tampil dari prefill, bisa dibetulkan, opsional di gerbang.
const SEKOLAH_ASAL_FIELDS: FieldForm[] = [
  { kunci: 'previous_school_nsm', label: 'NSM sekolah asal', wajib: false },
  { kunci: 'previous_school_level', label: 'Jenjang sekolah asal', wajib: false },
  { kunci: 'previous_school_status', label: 'Status sekolah asal (Negeri/Swasta)', wajib: false },
  { kunci: 'previous_school_village', label: 'Desa/Kelurahan sekolah asal', wajib: false },
  { kunci: 'previous_school_district', label: 'Kecamatan sekolah asal', wajib: false },
  { kunci: 'previous_school_city', label: 'Kabupaten/Kota sekolah asal', wajib: false },
  { kunci: 'previous_school_province', label: 'Provinsi sekolah asal', wajib: false },
  { kunci: 'previous_school_postal_code', label: 'Kode pos sekolah asal', wajib: false, inputmode: 'numeric', maxlength: 5 }
]
const FIELDS: FieldForm[][] = [
  [
    { kunci: 'name', label: 'Nama lengkap', full: true },
    { kunci: 'nisn', label: 'NISN', inputmode: 'numeric', maxlength: 10, placeholder: '10 digit' },
    { kunci: 'gender', label: 'Jenis kelamin', opsi: [{ nilai: 'L', label: 'Laki-laki' }, { nilai: 'P', label: 'Perempuan' }] },
    { kunci: 'birth_place', label: 'Tempat lahir' },
    { kunci: 'birth_date', label: 'Tanggal lahir', type: 'date' },
    { kunci: 'nik', label: 'NIK siswa', inputmode: 'numeric', maxlength: 16, placeholder: '16 digit sesuai KK' },
    { kunci: 'family_card_number', label: 'No. Kartu Keluarga', inputmode: 'numeric', maxlength: 16, placeholder: '16 digit' },
    { kunci: 'religion', label: 'Agama', opsi: AGAMA },
    { kunci: 'child_status', label: 'Status anak', opsi: ['Anak Kandung', 'Anak Tiri'].map(n => ({ nilai: n, label: n })) },
    { kunci: 'shirt_size', label: 'Ukuran baju', opsi: ['S', 'M', 'L', 'XL', '2XL', '3XL'].map(n => ({ nilai: n, label: n })) },
    { kunci: 'birth_order', label: 'Anak ke-', inputmode: 'numeric', placeholder: 'mis. 2' },
    { kunci: 'siblings_count', label: 'dari berapa bersaudara', inputmode: 'numeric', placeholder: 'mis. 3' },
    { kunci: 'phone', label: 'No. HP/WA siswa', wajib: false, inputmode: 'tel' },
    { kunci: 'email', label: 'Email siswa', wajib: false, type: 'email' }
  ],
  [
    { kunci: 'address', label: 'Alamat rumah (jalan, nomor rumah)', full: true, placeholder: 'mis. Jl. Contoh Raya No. 1' },
    { kunci: 'rt', label: 'RT', inputmode: 'numeric', placeholder: '003' },
    { kunci: 'rw', label: 'RW', inputmode: 'numeric', placeholder: '005' },
    {
      kunci: 'living_type', label: 'Tinggal dengan',
      opsi: ['Bersama orang tua', 'Wali', 'Asrama / pondok', 'Lainnya'].map(n => ({ nilai: n, label: n })),
      hint: 'Kalau bukan dengan orang tua, data wali di langkah 4 jadi wajib.'
    },
    {
      kunci: 'transportation', label: 'Transportasi ke sekolah', wajib: false,
      opsi: ['Jalan kaki', 'Sepeda', 'Sepeda motor', 'Angkutan umum', 'Antar jemput'].map(n => ({ nilai: n, label: n }))
    },
    { kunci: 'distance_km', label: 'Jarak rumah–sekolah (km)', wajib: false, inputmode: 'decimal', placeholder: 'mis. 2,5' }
  ],
  ortuField('father', 'ayah'),
  [
    ...ortuField('mother', 'ibu'),
    // Wali lengkap tersimpan awet ke guardian_* (bukan lagi wali_* yang hilang).
    ...ortuField('guardian', 'wali', false)
  ]
]
const fieldLangkah = computed(() => FIELDS[langkah.value] || [])

// Wilayah berjenjang memakai komponen + endpoint SPMB yang sama; nilai lama
// yang tidak cocok opsi tetap tampil (lihat SpmbWilayahPilih).
const alamatWilayah = reactive({
  alamat: '', provinsi: form.province || '', kabupaten_kota: form.city || '',
  kecamatan: form.district || '', desa_kelurahan: form.village || '', kode_pos: form.postal_code || ''
})
watch(alamatWilayah, (a) => {
  form.province = a.provinsi
  form.city = a.kabupaten_kota
  form.district = a.kecamatan
  form.village = a.desa_kelurahan
  form.postal_code = a.kode_pos
})
const sekolahAsal = computed({
  get: () => ({
    nama: form.previous_school || '', npsn: form.previous_school_npsn || '',
    alamat: form.previous_school_address || '', manual: !!form.previous_school_manual
  }),
  set: (v) => {
    form.previous_school = v.nama
    form.previous_school_npsn = v.npsn
    form.previous_school_address = v.alamat
    form.previous_school_manual = v.manual
  }
})

const waliWajib = computed(() => !!form.living_type && !tinggalDenganOrtu(form.living_type))
const kolomAda = computed(() => {
  if (data?.kolomBaruAda && data?.kolom0164Ada) return undefined
  return FIELD_WAJIB_MASTER.map(([k]) => k).filter(k =>
    (data?.kolomBaruAda || (k !== 'province' && k !== 'postal_code'))
    && (data?.kolom0164Ada || !KOLOM_BARU_0164.includes(k)))
})
const kurang = computed(() => {
  const hasil = kekuranganMaster(form, {
    kolomAda: kolomAda.value,
    wali: waliWajib.value ? { name: form.guardian_name, hubungan: form.guardian_relation, nik: form.guardian_nik, phone: form.guardian_phone } : undefined
  })
  if (form.previous_school_manual && !String(form.previous_school_address || '').trim()) hasil.push('Alamat sekolah asal (isi manual)')
  if (form.previous_school_npsn && !/^\d{8}$/.test(String(form.previous_school_npsn))) hasil.push('NPSN sekolah asal')
  return hasil
})
const totalWajib = computed(() => FIELD_WAJIB_MASTER.filter(([k]) =>
  (data?.kolomBaruAda || (k !== 'province' && k !== 'postal_code'))
  && (data?.kolom0164Ada || !KOLOM_BARU_0164.includes(k))).length + (waliWajib.value ? 4 : 0))
const persen = computed(() => Math.max(0, Math.min(100, Math.round((totalWajib.value - kurang.value.length) / totalWajib.value * 100))))

const labelDari = new Map(FIELD_WAJIB_MASTER)
const galatField = (f: FieldForm) => {
  if (!dicoba.value) return ''
  const label = labelDari.get(f.kunci)
  if (label && kurang.value.includes(label)) return `${f.label} wajib diisi dengan benar.`
  if (waliWajib.value && f.kunci === 'guardian_name' && kurang.value.includes('Nama wali')) return 'Nama wali wajib diisi.'
  if (waliWajib.value && f.kunci === 'guardian_relation' && kurang.value.includes('Hubungan wali dengan siswa')) return 'Hubungan wali wajib dipilih.'
  if (waliWajib.value && f.kunci === 'guardian_nik' && kurang.value.includes('NIK wali')) return 'NIK wali harus 16 digit.'
  if (waliWajib.value && f.kunci === 'guardian_phone' && kurang.value.includes('No. HP/WA wali')) return 'No. HP/WA wali wajib diisi dengan benar.'
  return ''
}

const ringkasan = computed(() => {
  const tampil = (k: string) => {
    const v = form[k]
    if (v === null || v === undefined || String(v).trim() === '') return ''
    if (k === 'gender') return v === 'L' ? 'Laki-laki' : 'Perempuan'
    return String(v)
  }
  const baris: Array<[string, string]> = [
    ['Nama siswa', 'name'], ['NISN', 'nisn'], ['NIK siswa', 'nik'], ['No. KK', 'family_card_number'],
    ['Agama', 'religion'], ['Alamat', 'address'], ['Desa/Kelurahan', 'village'], ['Kecamatan', 'district'],
    ['Kota/Kabupaten', 'city'], ['Tinggal dengan', 'living_type'],
    ['Status anak', 'child_status'], ['Ukuran baju', 'shirt_size'], ['Sekolah asal', 'previous_school'],
    ['Nama ayah', 'father_name'], ['NIK ayah', 'father_nik'], ['Nama ibu', 'mother_name'], ['NIK ibu', 'mother_nik'],
    ['Nama wali', 'guardian_name'], ['Hubungan wali', 'guardian_relation'], ['HP wali (notifikasi)', 'guardian_phone']
  ]
  return baris.map(([label, k]) => ({ label, nilai: tampil(k) }))
})

const simpanDraft = async () => {
  sibuk.value = true
  pesan.value = ''
  pesanDraft.value = ''
  try {
    const hasil = await api<{ kurang: string[] }>('/api/ortu/master-data', { method: 'POST', body: { ...form, draft: true } })
    pesanDraft.value = `Draft tersimpan di data sekolah. Masih ${hasil.kurang.length} field wajib belum terisi — Bapak/Ibu dapat keluar dan melanjutkan lagi nanti.`
  } catch (e) {
    pesan.value = pesanGalat(e)
  } finally {
    sibuk.value = false
  }
}

const lanjut = async () => {
  pesan.value = ''
  pesanDraft.value = ''
  if (langkah.value < 4) {
    dicoba.value = true
    const kunciLangkah = new Set(fieldLangkah.value.map(f => f.kunci))
    const labelLangkah = new Set(FIELD_WAJIB_MASTER.filter(([k]) => kunciLangkah.has(k)).map(([, l]) => l))
    if (langkah.value === 3 && waliWajib.value) ['Nama wali', 'Hubungan wali dengan siswa', 'NIK wali', 'No. HP/WA wali'].forEach(l => labelLangkah.add(l))
    if (langkah.value === 0) ['Sekolah asal', 'Alamat sekolah asal (isi manual)', 'NPSN sekolah asal'].forEach(l => labelLangkah.add(l))
    if (langkah.value === 1) ['Desa/Kelurahan', 'Kecamatan', 'Kota/Kabupaten', 'Provinsi', 'Kode pos'].forEach(l => labelLangkah.add(l))
    const belum = kurang.value.filter(l => labelLangkah.has(l))
    if (belum.length) {
      pesan.value = `Masih ada ${belum.length} field wajib di langkah ini yang belum benar: ${belum.join(', ')}.`
      return
    }
    dicoba.value = false
    langkah.value++
    window.scrollTo({ top: 0, behavior: 'smooth' })
    return
  }
  if (kurang.value.length) {
    pesan.value = `Masih ada ${kurang.value.length} field wajib belum terisi: ${kurang.value.join(', ')}. Kembali ke langkah sebelumnya untuk melengkapi.`
    return
  }
  if (!setuju.value) {
    pesan.value = 'Centang pernyataan kebenaran data dulu sebelum mengirim.'
    return
  }
  sibuk.value = true
  try {
    await api('/api/ortu/master-data', { method: 'POST', body: { ...form } })
    if (sesi.value) sesi.value.wajibLengkapiMaster = false
    sukses.value = true
    window.scrollTo({ top: 0, behavior: 'smooth' })
  } catch (e: any) {
    pesan.value = pesanGalat(e)
  } finally {
    sibuk.value = false
  }
}

const keBeranda = () => navigateTo('/ortu', { replace: true })
</script>
