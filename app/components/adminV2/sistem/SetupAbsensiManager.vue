<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import AdminV2Icon from '../AdminV2Icon.vue'
import {
  useAbsensiSettings, TINGKAT_PER_JENJANG, LABEL_TINGKAT,
  tingkatDariNamaKelasAbsensi, bagiHalamanAbsensi,
  type AbsensiSettingsConfig, type JenjangAbsensi
} from '~/composables/useAbsensiSettings'
import { useAbsensiPengaturan } from '~/composables/useAbsensiPengaturan'

// Setup Absensi — sesimple dua angka per tingkat:
// Halaman A untuk berapa kelas, Halaman B untuk berapa kelas.
// Nilai disimpan di absensi_settings (migrasi 0098) dan dibaca langsung
// oleh halaman Absensi Siswa (Rekap per Kelas) lewat composable yang sama.
// Data kelas di halaman ini dibaca dari tabel classes (satu query ringan:
// id, name, grade) — sumber data induk yang sama dengan halaman absensi.

const client = useSupabaseClient()
const grade = useAdminGrade()
const jenjang = computed<JenjangAbsensi>(() => grade.value)
const setup = useAbsensiSettings()

const draf = ref<AbsensiSettingsConfig>({})
const namaKelas = ref<string[]>([])
const memuatKelas = ref(false)
const kelasGalat = ref(false)
const menyimpan = ref(false)
const pesan = ref<{ jenis: 'ok' | 'galat'; teks: string } | null>(null)

const tingkatList = computed(() => TINGKAT_PER_JENJANG[jenjang.value])
const belumMigrasi = computed(() => !setup.dariDb.value[jenjang.value])

const kelasPerTingkat = computed<Record<string, string[]>>(() => {
  const peta: Record<string, string[]> = {}
  for (const t of tingkatList.value) peta[t] = []
  for (const nama of namaKelas.value) {
    const t = tingkatDariNamaKelasAbsensi(nama)
    if (peta[t]) peta[t].push(nama)
  }
  return peta
})

// Kelas aktif yang namanya tidak terpetakan ke tingkat mana pun (mis. kelas uji
// "DEV TESTING"). Kelas ini TETAP terhitung sebagai rombel di Manajemen Kelas,
// jadi ditampilkan terbuka di sini — tidak dibuang diam-diam agar jumlah
// rombel halaman ini selalu sama dengan Manajemen Kelas.
const kelasTakTerpetakan = computed(() =>
  namaKelas.value.filter(n => !tingkatList.value.includes(tingkatDariNamaKelasAbsensi(n))))

const bagiPerTingkat = computed(() => {
  const hasil: Record<string, ReturnType<typeof bagiHalamanAbsensi<string>>> = {}
  for (const t of tingkatList.value) {
    const cfg = draf.value[t] || { a: 3, b: 3 }
    hasil[t] = bagiHalamanAbsensi(kelasPerTingkat.value[t] || [], cfg)
  }
  return hasil
})

// Tautan langsung ke halaman yang sudah di-set: membuka Absensi Siswa
// (Rekap per Kelas) yang sudah tersaring ke tingkat + halaman ini.
const tautanHalaman = (tingkat: string, halaman: 'A' | 'B') =>
  `/adminV2/absensi?tab=rombel&tingkat=${tingkat}&halaman=${halaman}&jenjang=${jenjang.value.toLowerCase()}`

// Tautan TV Display (halaman absensi siswa yang tampil di TV per lantai):
// kode rute tetap pola angka+huruf, daftar kelas ASLI halaman ini dikirim
// lewat ?kelas= agar nama kelas di TV persis nama di Manajemen Kelas.
// Slug TV simpel: /absensi/<tingkat-angka><a|b> — 10a = Kelas 10 Halaman A,
// 12b = Kelas 12 Halaman B. Isi kelasnya di-resolve server dari setting ini.
const tautanTv = (tingkat: string, halaman: 'A' | 'B') => {
  const angka: Record<string, string> = { VII: '7', VIII: '8', IX: '9', X: '10', XI: '11', XII: '12' }
  return `/absensi/${angka[tingkat] || '10'}${halaman.toLowerCase()}`
}

const muatSemua = async () => {
  const cfg = await setup.muat(jenjang.value)
  draf.value = JSON.parse(JSON.stringify(cfg))
  memuatKelas.value = true
  kelasGalat.value = false
  try {
    const { data, error } = await client
      .from('classes')
      .select('id, name, grade')
      .eq('active', true)
      .eq('grade', jenjang.value)
      .order('name')
    if (error) throw error
    namaKelas.value = (data || []).map((r: any) => String(r.name))
  } catch {
    namaKelas.value = []
    kelasGalat.value = true
  } finally {
    memuatKelas.value = false
  }
}

onMounted(muatSemua)
watch(jenjang, muatSemua)

// ===== Pengaturan global: on/off fitur + NFC guru + geolokasi =====
const tabAtur = useQueryRef('tab', 'umum', ['umum', 'siswa', 'guru'] as const)
const aturStore = useAbsensiPengaturan()
const atur = aturStore.pengaturan
const menyimpanAtur = ref(false)
const pesanAtur = ref<{ jenis: 'ok' | 'galat'; teks: string } | null>(null)
onMounted(() => { void aturStore.muat() })

const simpanPengaturan = async () => {
  menyimpanAtur.value = true
  pesanAtur.value = null
  const ok = await aturStore.simpan()
  pesanAtur.value = ok
    ? { jenis: 'ok', teks: 'Pengaturan absensi tersimpan — berlaku untuk gerbang RFID, TV, dan NFC guru.' }
    : { jenis: 'galat', teks: aturStore.galat.value || 'Gagal menyimpan pengaturan.' }
  menyimpanAtur.value = false
}

const pakaiLokasiSaya = () => {
  if (!('geolocation' in navigator)) return
  navigator.geolocation.getCurrentPosition((pos) => {
    atur.value.lokasiLat = Math.round(pos.coords.latitude * 1e6) / 1e6
    atur.value.lokasiLng = Math.round(pos.coords.longitude * 1e6) / 1e6
    pesanAtur.value = { jenis: 'ok', teks: 'Titik lokasi terisi dari posisi perangkat ini — periksa lagi, lalu Simpan Pengaturan.' }
  }, () => {
    pesanAtur.value = { jenis: 'galat', teks: 'Izin lokasi ditolak browser — isi latitude/longitude manual dari Google Maps.' }
  }, { enableHighAccuracy: true, timeout: 10000 })
}

const ubah = (tingkat: string, kunci: 'a' | 'b', delta: number) => {
  const cur = draf.value[tingkat] || { a: 3, b: 3 }
  const baru = Math.min(8, Math.max(1, cur[kunci] + delta))
  draf.value = { ...draf.value, [tingkat]: { ...cur, [kunci]: baru } }
  pesan.value = null
}

const simpan = async () => {
  menyimpan.value = true
  pesan.value = null
  try {
    await setup.simpan(jenjang.value, draf.value)
    pesan.value = { jenis: 'ok', teks: `Setup Absensi ${jenjang.value} tersimpan. Halaman Absensi Siswa langsung memakai pembagian ini.` }
  } catch (e: any) {
    pesan.value = { jenis: 'galat', teks: e?.message || 'Gagal menyimpan pengaturan.' }
  } finally {
    menyimpan.value = false
  }
}
</script>

<template>
  <div class="space-y-4">
    <div class="bg-white border border-[#E7EBF2] rounded-[18px] p-5 shadow-xs">
      <h2 class="text-[16px] font-bold text-[#101828]">Setup Absensi — {{ jenjang }}</h2>
      <p class="text-[12.5px] text-[#667085] mt-1 font-medium leading-relaxed">
        Sesimple dua angka per tingkat: <b class="text-[#101828]">Halaman A untuk berapa kelas</b> dan
        <b class="text-[#101828]">Halaman B untuk berapa kelas</b>.
        Pengaturan ini dipakai langsung oleh halaman Absensi Siswa (Rekap per Kelas) —
        satu sumber, tanpa query tambahan selain satu kali baca pengaturan per jenjang.
      </p>
      <div v-if="belumMigrasi" class="mt-3 rounded-xl bg-[#FFFAEB] border border-[#FDE68A] px-3.5 py-2.5 text-[12px] font-medium text-[#92400E]">
        Tabel pengaturan belum ada di database — jalankan migrasi <b>0098_absensi_settings.sql</b> di Supabase agar setup ini tersimpan permanen. Sementara, nilai bawaan yang dipakai halaman absensi.
      </div>
      <p class="mt-2 text-[12.5px] font-semibold text-[#344054]">
        Total rombel aktif {{ jenjang }}: {{ namaKelas.length }} rombel — sama dengan jumlah di Manajemen Kelas.
      </p>
      <div v-if="kelasTakTerpetakan.length" class="mt-3 rounded-xl bg-[#FFFAEB] border border-[#FDE68A] px-3.5 py-2.5 text-[12px] font-medium text-[#92400E]">
        {{ kelasTakTerpetakan.length }} kelas aktif belum terpetakan ke tingkat: <b>{{ kelasTakTerpetakan.join(', ') }}</b>.
        Kelas ini terhitung sebagai rombel di Manajemen Kelas tapi tidak masuk Halaman A/B tingkat mana pun.
        Ganti namanya di Manajemen Kelas agar diawali tingkat (mis. "X ...", "XII ...", "8.1"), atau nonaktifkan bila kelas uji.
      </div>
      <div v-if="kelasGalat" class="mt-3 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] px-3.5 py-2.5 text-[12px] font-medium text-[#B42318]">
        Data kelas {{ jenjang }} belum terbaca dari tabel classes — angka tetap bisa diatur, nama kelas per halaman belum bisa ditampilkan.
      </div>
    </div>

    <!-- Pengaturan global: fitur on/off, NFC guru, geolokasi -->
    <div class="bg-white border border-[#E7EBF2] rounded-[18px] p-5 shadow-xs">
      <h3 class="text-[15px] font-bold text-[#101828]">Pengaturan Absensi &amp; NFC Guru</h3>
      <p class="text-[12px] text-[#667085] font-medium mt-0.5">Berlaku global untuk SMP &amp; SMK: gerbang RFID, TV Absensi, dan absensi NFC smartphone guru.</p>
      <div v-if="aturStore.galat.value" class="mt-3 rounded-xl bg-[#FFFAEB] border border-[#FDE68A] px-3.5 py-2.5 text-[12px] font-medium text-[#92400E]">{{ aturStore.galat.value }}</div>

      <div class="mt-4 inline-flex items-center gap-1 bg-[#EFF2F7] border border-[#E7EBF2] p-1 rounded-xl">
        <button v-for="t in (['umum', 'siswa', 'guru'] as const)" :key="t" type="button" class="px-3.5 py-1.5 rounded-lg text-xs cursor-pointer" :class="tabAtur === t ? 'bg-white text-[#101828] font-bold shadow-[0_1px_3px_rgba(16,24,40,0.1)]' : 'text-[#667085] font-semibold hover:text-[#101828]'" @click="tabAtur = t">{{ t === 'umum' ? 'Umum' : t === 'siswa' ? 'Absensi Siswa' : 'Absensi Guru' }}</button>
      </div>

      <div v-show="tabAtur === 'umum'">
      <div class="mt-4 space-y-3">
        <div class="flex items-center justify-between gap-3 rounded-xl bg-[#F8FAFD] border border-[#EEF2F7] px-3.5 py-3">
          <div>
            <div class="text-[13px] font-bold text-[#101828]">Fitur Absensi</div>
            <div class="text-[11.5px] text-[#667085] font-medium">Nonaktif = semua tap (gerbang &amp; NFC) ditolak sistem.</div>
          </div>
          <button type="button" role="switch" :aria-checked="atur.fiturAktif" class="w-12 h-7 rounded-full p-1 transition shrink-0 cursor-pointer" :class="atur.fiturAktif ? 'bg-[#12B76A]' : 'bg-[#D0D5DD]'" @click="atur.fiturAktif = !atur.fiturAktif">
            <span class="block w-5 h-5 rounded-full bg-white shadow transition-transform" :class="atur.fiturAktif ? 'translate-x-5' : 'translate-x-0'" />
          </button>
        </div>

        <div class="flex items-center justify-between gap-3 rounded-xl bg-[#F8FAFD] border border-[#EEF2F7] px-3.5 py-3">
          <div>
            <div class="text-[13px] font-bold text-[#101828]">Absensi NFC Siswa</div>
            <div class="text-[11.5px] text-[#667085] font-medium">Switch ini HANYA untuk siswa. Untuk guru, NFC otomatis aktif — digerbang geofence Gedung BLK (radius 5–10 meter di bawah).</div>
          </div>
          <button type="button" role="switch" :aria-checked="atur.nfcSiswaAktif" class="w-12 h-7 rounded-full p-1 transition shrink-0 cursor-pointer" :class="atur.nfcSiswaAktif ? 'bg-[#12B76A]' : 'bg-[#D0D5DD]'" @click="atur.nfcSiswaAktif = !atur.nfcSiswaAktif">
            <span class="block w-5 h-5 rounded-full bg-white shadow transition-transform" :class="atur.nfcSiswaAktif ? 'translate-x-5' : 'translate-x-0'" />
          </button>
        </div>
      </div>

      <div class="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label class="block">
          <span class="text-[11.5px] font-semibold text-[#475467]">Nama Lokasi</span>
          <input v-model="atur.lokasiLabel" type="text" class="mt-1 w-full rounded-xl border border-[#E7EBF2] bg-white px-3 py-2 text-[13px] font-medium text-[#101828]" placeholder="Gedung BLK" />
        </label>
        <label class="block">
          <span class="text-[11.5px] font-semibold text-[#475467]">Latitude</span>
          <input v-model.number="atur.lokasiLat" type="number" step="any" class="mt-1 w-full rounded-xl border border-[#E7EBF2] bg-white px-3 py-2 text-[13px] font-medium text-[#101828]" placeholder="-6.xxxxx" />
        </label>
        <label class="block">
          <span class="text-[11.5px] font-semibold text-[#475467]">Longitude</span>
          <input v-model.number="atur.lokasiLng" type="number" step="any" class="mt-1 w-full rounded-xl border border-[#E7EBF2] bg-white px-3 py-2 text-[13px] font-medium text-[#101828]" placeholder="106.xxxxx" />
        </label>
        <label class="block">
          <span class="text-[11.5px] font-semibold text-[#475467]">Radius NFC Guru — Gedung BLK (meter)</span>
          <input v-model.number="atur.radiusM" type="number" min="5" max="10" class="mt-1 w-full rounded-xl border border-[#E7EBF2] bg-white px-3 py-2 text-[13px] font-medium text-[#101828]" />
        </label>
      </div>
      <p class="mt-2 text-[11.5px] text-[#667085] font-medium">Radius NFC guru spesifik 5–10 meter dari titik Gedung BLK. Catatan: akurasi GPS HP umumnya 5–20 m, jadi pakai 10 m agar tap guru yang sah tidak tertolak. Koordinat bisa disalin dari Google Maps (tekan lama titik lokasi), atau tekan tombol lokasi saat berdiri di titiknya.</p>
      </div>

      <div v-show="tabAtur === 'siswa'" class="mt-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label class="block">
            <span class="text-[11.5px] font-semibold text-[#475467]">Hadir Tepat Waktu — sampai jam</span>
            <input v-model="atur.siswaTepatMax" type="time" class="mt-1 w-full rounded-xl border border-[#E7EBF2] bg-white px-3 py-2 text-[13px] font-medium text-[#101828]" />
          </label>
          <label class="block">
            <span class="text-[11.5px] font-semibold text-[#475467]">Terlambat — sampai jam</span>
            <input v-model="atur.siswaToleransiMax" type="time" class="mt-1 w-full rounded-xl border border-[#E7EBF2] bg-white px-3 py-2 text-[13px] font-medium text-[#101828]" />
          </label>
        </div>
        <p class="mt-2 text-[11.5px] text-[#667085] font-medium">Siswa tap s/d <b>{{ atur.siswaTepatMax }}</b> = Tepat Waktu · lewat itu s/d <b>{{ atur.siswaToleransiMax }}</b> = Terlambat · lewat <b>{{ atur.siswaToleransiMax }}</b> = Alpa. Berlaku global (SMP &amp; SMK) di gerbang RFID, NFC, TV Absensi, dan grafik Admin Portal.</p>
      </div>

      <div v-show="tabAtur === 'guru'" class="mt-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label class="block">
            <span class="text-[11.5px] font-semibold text-[#475467]">Hadir Tepat Waktu — sampai jam</span>
            <input v-model="atur.guruTepatMax" type="time" class="mt-1 w-full rounded-xl border border-[#E7EBF2] bg-white px-3 py-2 text-[13px] font-medium text-[#101828]" />
          </label>
          <label class="block">
            <span class="text-[11.5px] font-semibold text-[#475467]">Terlambat — sampai jam</span>
            <input v-model="atur.guruToleransiMax" type="time" class="mt-1 w-full rounded-xl border border-[#E7EBF2] bg-white px-3 py-2 text-[13px] font-medium text-[#101828]" />
          </label>
        </div>
        <p class="mt-2 text-[11.5px] text-[#667085] font-medium">Guru tap s/d <b>{{ atur.guruTepatMax }}</b> = Tepat Waktu · lewat itu s/d <b>{{ atur.guruToleransiMax }}</b> = Terlambat · lewat <b>{{ atur.guruToleransiMax }}</b> = Alpa. Berlaku global di gerbang RFID, NFC guru, dan TV Absensi Guru.</p>
      </div>

      <div class="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" :disabled="menyimpanAtur" class="inline-flex items-center gap-2 px-4 py-2 rounded-full text-[12.5px] font-bold text-white bg-[#1B5FD9] hover:bg-[#12459B] transition cursor-pointer disabled:opacity-60" @click="simpanPengaturan">
          <AdminV2Icon name="check" :size="14" />
          <span>{{ menyimpanAtur ? 'Menyimpan...' : 'Simpan Pengaturan' }}</span>
        </button>
        <button type="button" class="inline-flex items-center gap-2 px-4 py-2 rounded-full text-[12.5px] font-bold text-[#12459B] bg-[#E8F0FE] hover:bg-[#D6E4F5] transition cursor-pointer" @click="pakaiLokasiSaya">
          <AdminV2Icon name="pin" :size="14" />
          <span>Pakai Lokasi Saya Sekarang</span>
        </button>
        <NuxtLink to="/absensi-nfc" target="_blank" class="text-[12.5px] font-bold text-[#027A48] hover:text-[#05603A]">Buka Halaman Absensi NFC Guru →</NuxtLink>
        <NuxtLink to="/guru" target="_blank" class="text-[12.5px] font-bold text-[#027A48] hover:text-[#05603A]">Buka TV Absensi Guru →</NuxtLink>
        <NuxtLink to="/adminV2/absensi/kartu" class="text-[12.5px] font-bold text-[#027A48] hover:text-[#05603A]">Registrasi Kartu RFID / NFC →</NuxtLink>
        <NuxtLink to="/absensi/tap" target="_blank" class="text-[12.5px] font-bold text-[#027A48] hover:text-[#05603A]">Buka Halaman Tap Gerbang (Reader USB) →</NuxtLink>
        <p v-if="pesanAtur" class="text-[12.5px] font-semibold" :class="pesanAtur.jenis === 'ok' ? 'text-[#067647]' : 'text-[#B42318]'">{{ pesanAtur.teks }}</p>
      </div>
    </div>

    <div
      v-for="t in tingkatList"
      :key="t"
      class="bg-white border border-[#E7EBF2] rounded-[18px] p-5 shadow-xs"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 class="text-[15px] font-bold text-[#101828]">{{ LABEL_TINGKAT[t] }} <span class="text-[#667085] font-semibold">({{ t }})</span></h3>
          <p class="text-[12px] text-[#667085] font-medium mt-0.5">
            {{ (kelasPerTingkat[t] || []).length }} kelas terdaftar di tingkat ini
          </p>
        </div>
        <div class="flex items-center gap-5">
          <div class="flex items-center gap-2">
            <span class="text-[12px] font-semibold text-[#475467]">Halaman A</span>
            <button type="button" class="w-8 h-8 rounded-lg border border-[#E7EBF2] bg-white text-[15px] font-bold text-[#344054] hover:bg-[#F8FAFD] cursor-pointer" @click="ubah(t, 'a', -1)">−</button>
            <span class="w-6 text-center text-[15px] font-bold text-[#101828] tabular-nums">{{ draf[t]?.a ?? 3 }}</span>
            <button type="button" class="w-8 h-8 rounded-lg border border-[#E7EBF2] bg-white text-[15px] font-bold text-[#344054] hover:bg-[#F8FAFD] cursor-pointer" @click="ubah(t, 'a', 1)">+</button>
            <span class="text-[12px] font-medium text-[#667085]">kelas</span>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-[12px] font-semibold text-[#475467]">Halaman B</span>
            <button type="button" class="w-8 h-8 rounded-lg border border-[#E7EBF2] bg-white text-[15px] font-bold text-[#344054] hover:bg-[#F8FAFD] cursor-pointer" @click="ubah(t, 'b', -1)">−</button>
            <span class="w-6 text-center text-[15px] font-bold text-[#101828] tabular-nums">{{ draf[t]?.b ?? 3 }}</span>
            <button type="button" class="w-8 h-8 rounded-lg border border-[#E7EBF2] bg-white text-[15px] font-bold text-[#344054] hover:bg-[#F8FAFD] cursor-pointer" @click="ubah(t, 'b', 1)">+</button>
            <span class="text-[12px] font-medium text-[#667085]">kelas</span>
          </div>
        </div>
      </div>

      <div class="mt-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[12px] font-medium">
        <div class="rounded-xl bg-[#F8FAFD] border border-[#EEF2F7] px-3.5 py-2.5">
          <span class="font-bold text-[#12459B]">Halaman A:</span>
          <span class="text-[#344054]"> {{ bagiPerTingkat[t]?.halamanA.length ? bagiPerTingkat[t].halamanA.join(', ') : '—' }}</span>
          <NuxtLink v-if="bagiPerTingkat[t]?.halamanA.length" :to="tautanHalaman(t, 'A')" class="block mt-1.5 font-bold text-[#1B5FD9] hover:text-[#12459B]">Buka {{ LABEL_TINGKAT[t] }} — Halaman A →</NuxtLink>
          <NuxtLink v-if="bagiPerTingkat[t]?.halamanA.length" :to="tautanTv(t, 'A')" target="_blank" class="block mt-0.5 font-bold text-[#027A48] hover:text-[#05603A]">Buka TV Display {{ tautanTv(t, 'A') }} →</NuxtLink>
        </div>
        <div class="rounded-xl bg-[#F8FAFD] border border-[#EEF2F7] px-3.5 py-2.5">
          <span class="font-bold text-[#12459B]">Halaman B:</span>
          <span class="text-[#344054]"> {{ bagiPerTingkat[t]?.halamanB.length ? bagiPerTingkat[t].halamanB.join(', ') : '—' }}</span>
          <NuxtLink v-if="bagiPerTingkat[t]?.halamanB.length" :to="tautanHalaman(t, 'B')" class="block mt-1.5 font-bold text-[#1B5FD9] hover:text-[#12459B]">Buka {{ LABEL_TINGKAT[t] }} — Halaman B →</NuxtLink>
          <NuxtLink v-if="bagiPerTingkat[t]?.halamanB.length" :to="tautanTv(t, 'B')" target="_blank" class="block mt-0.5 font-bold text-[#027A48] hover:text-[#05603A]">Buka TV Display {{ tautanTv(t, 'B') }} →</NuxtLink>
        </div>
      </div>
      <p v-if="bagiPerTingkat[t]?.sisa.length" class="mt-2.5 text-[12px] font-semibold text-[#B54708]">
        {{ bagiPerTingkat[t].sisa.length }} kelas belum masuk halaman ({{ bagiPerTingkat[t].sisa.join(', ') }}) — naikkan Halaman A / B agar semua kelas tampil.
      </p>
    </div>

    <div class="flex flex-col sm:flex-row sm:items-center gap-3">
      <button
        type="button"
        :disabled="menyimpan"
        class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-[13px] font-bold text-white bg-[#1B5FD9] hover:bg-[#12459B] transition cursor-pointer disabled:opacity-60"
        @click="simpan"
      >
        <AdminV2Icon name="check" :size="15" />
        <span>{{ menyimpan ? 'Menyimpan...' : 'Simpan Setup Absensi' }}</span>
      </button>
      <p v-if="pesan" class="text-[12.5px] font-semibold" :class="pesan.jenis === 'ok' ? 'text-[#067647]' : 'text-[#B42318]'">
        {{ pesan.teks }}
      </p>
      <NuxtLink to="/adminV2/absensi" class="text-[12.5px] font-bold text-[#1B5FD9] hover:text-[#12459B]">
        Buka Halaman Absensi Siswa →
      </NuxtLink>
    </div>
  </div>
</template>
