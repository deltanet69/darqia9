<script lang="ts">
// Cache tingkat modul: alamat ayah, ibu, wali & sekolah memakai daftar yang sama.
const cache = new Map<string, Promise<unknown>>()
</script>

<script setup lang="ts">
import { ref, watch, onMounted } from 'vue'
import type { SpmbAlamat } from '~/composables/useSpmbForm'

// PENTING: bungkus field di template memakai <div>, bukan <label> — <select> di
// dalam <label> memakan klik pertama (dropdown harus dipilih 2x baru ter-apply).
// Dropdown berjenjang provinsi → kab/kota → kecamatan → desa/kelurahan, kode pos
// terisi otomatis dari desa. Mengubah field objek `alamat` secara langsung.
const props = withDefaults(defineProps<{ alamat: SpmbAlamat, galat?: boolean, kelasInput: string, kodePosEdit?: boolean }>(), { kodePosEdit: false })
const emit = defineEmits<{ ubah: [] }>()

type Desa = { nama: string, kode_pos: string | null }
const muat = <T,>(query: Record<string, string>) => {
  const k = JSON.stringify(query)
  if (!cache.has(k)) cache.set(k, $fetch('/api/spmb/wilayah', { query }).catch((e) => { cache.delete(k); throw e }))
  return cache.get(k) as Promise<T>
}

const daftarProv = ref<string[]>([])
const daftarKab = ref<string[]>([])
const daftarKec = ref<string[]>([])
const daftarDesa = ref<Desa[]>([])
const gagal = ref(false)

const jalan = async (fn: () => Promise<void>) => {
  try { gagal.value = false; await fn() } catch { gagal.value = true }
}

onMounted(() => jalan(async () => {
  daftarProv.value = await muat<string[]>({})
  // Nilai yang sudah terisi (kembali dari langkah lain) memuat ulang daftarnya.
  const a = props.alamat
  if (a.provinsi) daftarKab.value = await muat<string[]>({ provinsi: a.provinsi })
  if (a.kabupaten_kota) daftarKec.value = await muat<string[]>({ provinsi: a.provinsi, kabupaten_kota: a.kabupaten_kota })
  if (a.kecamatan) daftarDesa.value = await muat<Desa[]>({ provinsi: a.provinsi, kabupaten_kota: a.kabupaten_kota, kecamatan: a.kecamatan })
}))

const pilihProv = () => jalan(async () => {
  const a = props.alamat
  a.kabupaten_kota = a.kecamatan = a.desa_kelurahan = a.kode_pos = ''
  daftarKab.value = daftarKec.value = []
  daftarDesa.value = []
  emit('ubah')
  if (a.provinsi) daftarKab.value = await muat<string[]>({ provinsi: a.provinsi })
})
const pilihKab = () => jalan(async () => {
  const a = props.alamat
  a.kecamatan = a.desa_kelurahan = a.kode_pos = ''
  daftarKec.value = []
  daftarDesa.value = []
  emit('ubah')
  if (a.kabupaten_kota) daftarKec.value = await muat<string[]>({ provinsi: a.provinsi, kabupaten_kota: a.kabupaten_kota })
})
const pilihKec = () => jalan(async () => {
  const a = props.alamat
  a.desa_kelurahan = a.kode_pos = ''
  daftarDesa.value = []
  emit('ubah')
  if (a.kecamatan) daftarDesa.value = await muat<Desa[]>({ provinsi: a.provinsi, kabupaten_kota: a.kabupaten_kota, kecamatan: a.kecamatan })
})
watch(() => props.alamat.desa_kelurahan, (v) => {
  // Daftar desa belum termuat (mis. draf baru dipulihkan): kode pos tersimpan dibiarkan.
  if (!daftarDesa.value.length) return
  props.alamat.kode_pos = daftarDesa.value.find(d => d.nama === v)?.kode_pos || ''
  emit('ubah')
})
</script>

<template>
  <div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div class="block">
        <span class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Provinsi <span class="text-red-500">*</span></span>
        <select v-model="alamat.provinsi" :class="kelasInput" @change="pilihProv">
          <option value="">— Pilih Provinsi —</option>
          <option v-if="alamat.provinsi && !daftarProv.includes(alamat.provinsi)" :value="alamat.provinsi">{{ alamat.provinsi }}</option>
          <option v-for="p in daftarProv" :key="p">{{ p }}</option>
        </select>
      </div>
      <div class="block">
        <span class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Kabupaten / Kota <span class="text-red-500">*</span></span>
        <select v-model="alamat.kabupaten_kota" :class="kelasInput" :disabled="!daftarKab.length && !alamat.kabupaten_kota" @change="pilihKab">
          <option value="">— Pilih Kabupaten/Kota —</option>
          <option v-if="alamat.kabupaten_kota && !daftarKab.includes(alamat.kabupaten_kota)" :value="alamat.kabupaten_kota">{{ alamat.kabupaten_kota }}</option>
          <option v-for="k in daftarKab" :key="k">{{ k }}</option>
        </select>
      </div>
      <div class="block">
        <span class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Kecamatan <span class="text-red-500">*</span></span>
        <select v-model="alamat.kecamatan" :class="kelasInput" :disabled="!daftarKec.length && !alamat.kecamatan" @change="pilihKec">
          <option value="">— Pilih Kecamatan —</option>
          <option v-if="alamat.kecamatan && !daftarKec.includes(alamat.kecamatan)" :value="alamat.kecamatan">{{ alamat.kecamatan }}</option>
          <option v-for="k in daftarKec" :key="k">{{ k }}</option>
        </select>
      </div>
      <div class="block">
        <span class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Desa / Kelurahan <span class="text-red-500">*</span></span>
        <select v-model="alamat.desa_kelurahan" :class="kelasInput" :disabled="!daftarDesa.length && !alamat.desa_kelurahan">
          <option value="">— Pilih Desa/Kelurahan —</option>
          <option v-if="alamat.desa_kelurahan && !daftarDesa.some(d => d.nama === alamat.desa_kelurahan)" :value="alamat.desa_kelurahan">{{ alamat.desa_kelurahan }}</option>
          <option v-for="(d, i) in daftarDesa" :key="i" :value="d.nama">{{ d.nama }}</option>
        </select>
      </div>
      <div class="block">
        <span class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Kode Pos</span>
        <input v-if="kodePosEdit" v-model="alamat.kode_pos" type="text" inputmode="numeric" maxlength="5" placeholder="5 digit" :class="kelasInput" @input="emit('ubah')">
        <input v-else :value="alamat.kode_pos || '—'" type="text" readonly tabindex="-1" class="w-full px-4 py-3 text-sm font-mono bg-slate-100 border-2 border-slate-200 rounded-xl text-slate-600 outline-none">
      </div>
    </div>
    <span v-if="gagal" class="block text-xs font-semibold text-red-600 mt-1.5">Daftar wilayah gagal dimuat. Periksa koneksi internet lalu pilih ulang.</span>
    <span v-else-if="galat" data-galat="1" class="block text-xs font-semibold text-red-600 mt-1.5">Lengkapi provinsi, kabupaten/kota, kecamatan, dan desa/kelurahan.</span>
  </div>
</template>
