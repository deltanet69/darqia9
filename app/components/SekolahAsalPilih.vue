<template>
  <div>
    <template v-if="!nilai.manual">
      <div v-if="nilai.nama && !mengubah" class="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <b class="block text-sm font-bold text-slate-900">{{ nilai.nama }}</b>
            <span v-if="nilai.npsn" class="text-xs text-slate-500">NPSN {{ nilai.npsn }}</span>
            <p v-if="nilai.alamat" class="mt-1 text-xs leading-relaxed text-slate-600">{{ nilai.alamat }}</p>
          </div>
          <button type="button" class="min-h-9 shrink-0 rounded-lg px-2.5 text-xs font-bold text-blue-700 hover:bg-blue-50" @click="mengubah = true">
            Ganti
          </button>
        </div>
      </div>
      <div v-else class="relative">
        <input
          v-model="cariQ"
          type="search"
          autocomplete="off"
          :placeholder="jenjang === 'smp' ? 'Ketik nama/NPSN SD/MI asal, mis. SDN Babelan 01' : 'Ketik nama/NPSN SMP/MTs asal, mis. SMPN 1 Babelan'"
          :class="kelasInput"
          aria-autocomplete="list"
          aria-label="Cari sekolah asal"
        >
        <div v-if="cariQ.trim().length >= 3" class="absolute inset-x-0 top-full z-30 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
          <p v-if="mencari" class="px-3.5 py-3 text-xs text-slate-500">Mencari sekolah…</p>
          <p v-else-if="gagalCari" class="px-3.5 py-3 text-xs font-semibold text-rose-600">Pencarian gagal. Periksa koneksi lalu coba lagi.</p>
          <p v-else-if="!saran.length" class="px-3.5 py-3 text-xs text-slate-500">
            Sekolah tidak ditemukan. Coba kata kunci lain, atau centang <b>Data sekolah asal tidak ditemukan</b> di bawah.
          </p>
          <button
            v-for="(s, i) in saran"
            :key="i"
            type="button"
            class="block w-full px-3.5 py-2.5 text-left hover:bg-blue-50"
            @click="pilih(s)"
          >
            <b class="block text-[13px] font-bold text-slate-900">{{ s.nama }}</b>
            <span class="block text-xs text-slate-500">
              <template v-if="s.npsn">NPSN {{ s.npsn }} · </template>{{ s.jenjang }} {{ s.status }}
              <template v-if="alamatSaran(s)"> · {{ alamatSaran(s) }}</template>
            </span>
          </button>
        </div>
        <p v-else class="mt-1.5 text-xs text-slate-500">Ketik minimal 3 huruf, lalu pilih dari daftar resmi agar nama + NPSN terisi persis.</p>
      </div>
    </template>

    <label class="mt-3 flex min-h-9 cursor-pointer items-center gap-2.5">
      <input :checked="nilai.manual" type="checkbox" class="h-4 w-4 rounded" @change="toggleManual">
      <span class="text-[13px] font-semibold text-slate-700">Data sekolah asal tidak ditemukan</span>
    </label>

    <div v-if="nilai.manual" class="mt-2 space-y-3 rounded-xl border border-dashed border-amber-300 bg-amber-50/50 p-3.5">
      <p class="text-xs leading-relaxed text-amber-900">
        Isi manual sesuai ijazah/rapor. Data ini ditandai <b>isi manual, belum terverifikasi data resmi</b> agar Tata Usaha dapat memverifikasinya.
      </p>
      <div>
        <label class="mb-1 block text-xs font-semibold text-slate-700">Nama sekolah asal</label>
        <input :value="nilai.nama" type="text" :class="kelasInput" placeholder="Nama sekolah sesuai ijazah" @input="ubahManual('nama', $event)">
      </div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div>
          <label class="mb-1 block text-xs font-semibold text-slate-700">NPSN (bila tahu)</label>
          <input :value="nilai.npsn" type="text" inputmode="numeric" maxlength="8" :class="kelasInput" placeholder="8 digit" @input="ubahManual('npsn', $event)">
        </div>
        <div>
          <label class="mb-1 block text-xs font-semibold text-slate-700">Alamat sekolah</label>
          <input :value="nilai.alamat" type="text" :class="kelasInput" placeholder="Jalan, desa, kecamatan, kota" @input="ubahManual('alamat', $event)">
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// Pencarian sekolah asal memakai endpoint referensi SPMB yang sama (/api/spmb/sekolah).
// Dipakai form edit admin dan form lengkapi data master portal orang tua.
// Tanpa memilih dari suggestion, nama bebas hanya bisa disimpan lewat mode manual
// yang ditandai (manual=true) — tidak diam-diam dianggap data resmi.
export interface NilaiSekolahAsal { nama: string, npsn: string, alamat: string, manual: boolean }

const props = withDefaults(defineProps<{
  modelValue: NilaiSekolahAsal
  jenjang: 'smp' | 'smk'
  kelasInput?: string
}>(), {
  kelasInput: 'w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500'
})
const emit = defineEmits<{ 'update:modelValue': [NilaiSekolahAsal] }>()

const nilai = computed(() => props.modelValue)
const mengubah = ref(false)
const cariQ = ref('')
const saran = ref<Array<Record<string, string | null>>>([])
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

const alamatSaran = (s: Record<string, string | null>) => [
  s.alamat_jalan, s.desa_kelurahan, s.kecamatan && `Kec. ${s.kecamatan}`, s.kabupaten_kota, s.provinsi
].filter(Boolean).join(', ')

const pilih = (s: Record<string, string | null>) => {
  emit('update:modelValue', {
    nama: s.nama || '', npsn: s.npsn || '', alamat: alamatSaran(s), manual: false
  })
  cariQ.value = ''
  saran.value = []
  mengubah.value = false
}

const toggleManual = (e: Event) => {
  const manual = (e.target as HTMLInputElement).checked
  emit('update:modelValue', manual
    ? { nama: '', npsn: '', alamat: '', manual: true }
    : { nama: '', npsn: '', alamat: '', manual: false })
  mengubah.value = false
  cariQ.value = ''
}

const ubahManual = (kunci: 'nama' | 'npsn' | 'alamat', e: Event) => {
  let v = (e.target as HTMLInputElement).value
  if (kunci === 'npsn') v = v.replace(/\D/g, '').slice(0, 8)
  emit('update:modelValue', { ...nilai.value, [kunci]: v, manual: true })
}
</script>
