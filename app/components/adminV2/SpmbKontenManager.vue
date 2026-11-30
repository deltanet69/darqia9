<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import AdminIcon from '~/components/admin/AdminIcon.vue'
import { useAdminGrade } from '~/composables/useAdminGrade'
import { SYARAT_BAWAAN, type SyaratSpmb } from '~/utils/spmbSyaratBawaan'

const emit = defineEmits<{ notice: [text: string, kind: 'ok' | 'info'] }>()
const grade = useAdminGrade()
const MAKS = 10 * 1024 * 1024
const TIPE = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']

const brosur = ref<{ url: string; nama: string } | null>(null)
const syarat = ref<SyaratSpmb[]>([])
const memuat = ref(false)
const menyimpan = ref(false)
const mengunggah = ref(false)
const pesanGalat = (e: any) => e?.data?.statusMessage || e?.statusMessage || e?.message || 'Permintaan gagal diproses.'
const jenjang = () => grade.value.toLowerCase() as 'smp' | 'smk'

const muat = async () => {
  memuat.value = true
  try {
    const data = await $fetch<{ brosur: typeof brosur.value; persyaratan: SyaratSpmb[] | null }>('/api/konten/spmb', { query: { jenjang: jenjang(), t: Date.now() } })
    brosur.value = data.brosur
    syarat.value = (data.persyaratan ?? SYARAT_BAWAAN[jenjang()]).map(s => ({ ...s }))
  } catch (e: any) {
    emit('notice', pesanGalat(e), 'info')
  } finally {
    memuat.value = false
  }
}
onMounted(muat)
watch(grade, muat)

const simpan = async (ubahBrosur?: { path: string; nama: string } | null) => {
  menyimpan.value = true
  try {
    const body: Record<string, any> = { jenjang: grade.value, persyaratan: syarat.value }
    if (ubahBrosur !== undefined) body.brosur = ubahBrosur
    const data = await $fetch<{ brosur: typeof brosur.value; persyaratan: SyaratSpmb[] | null }>('/api/admin/konten/spmb', { method: 'PUT', body })
    brosur.value = data.brosur
    if (data.persyaratan) syarat.value = data.persyaratan
    emit('notice', ubahBrosur === undefined ? 'Persyaratan pendaftaran disimpan.' : ubahBrosur ? 'Brosur berhasil diunggah.' : 'Brosur dihapus.', 'ok')
  } catch (e: any) {
    emit('notice', pesanGalat(e), 'info')
  } finally {
    menyimpan.value = false
  }
}

const unggah = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!TIPE.includes(file.type)) return emit('notice', 'Brosur harus berupa PDF, JPG, PNG, atau WebP.', 'info')
  if (file.size > MAKS) return emit('notice', 'Ukuran brosur maksimal 10 MB.', 'info')
  mengunggah.value = true
  try {
    const tiket = await $fetch<{ bucket: string; path: string; token: string }>('/api/admin/konten/spmb-brosur', { method: 'POST', body: { jenjang: grade.value, nama: file.name, tipe: file.type, ukuran: file.size } })
    const { error } = await useSupabaseClient().storage.from(tiket.bucket).uploadToSignedUrl(tiket.path, tiket.token, file, { contentType: file.type })
    if (error) throw error
    await simpan({ path: tiket.path, nama: file.name })
  } catch (e: any) {
    emit('notice', pesanGalat(e), 'info')
  } finally {
    mengunggah.value = false
  }
}

const hapusBrosur = () => { if (confirm('Hapus brosur dari website?')) simpan(null) }
const tambahSyarat = () => syarat.value.push({ judul: '', keterangan: '' })
const geser = (i: number, arah: -1 | 1) => { const j = i + arah; if (j < 0 || j >= syarat.value.length) return; const [x] = syarat.value.splice(i, 1); syarat.value.splice(j, 0, x!) }
const pulihkanBawaan = () => { if (confirm('Ganti daftar dengan persyaratan bawaan? Perubahan baru tersimpan setelah klik Simpan.')) syarat.value = SYARAT_BAWAAN[jenjang()].map(s => ({ ...s })) }
</script>

<template>
  <div class="space-y-5">
    <article class="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div class="border-b border-slate-100 p-4">
        <h2 class="font-bold text-slate-900">Brosur SPMB</h2>
        <p class="mt-1 text-sm text-slate-500">Tampil sebagai tombol unduh di halaman SPMB website {{ grade }}. PDF, JPG, PNG, atau WebP · maksimal 10 MB.</p>
      </div>
      <div class="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
        <div class="min-w-0 flex-1">
          <template v-if="brosur">
            <a :href="brosur.url" target="_blank" rel="noopener" class="block truncate text-sm font-bold text-blue-700 hover:underline">{{ brosur.nama }}</a>
            <p class="mt-0.5 text-xs text-slate-500">Brosur aktif di website.</p>
          </template>
          <p v-else class="text-sm text-slate-500">{{ memuat ? 'Memuat…' : 'Belum ada brosur. Tombol unduh disembunyikan dari website.' }}</p>
        </div>
        <div class="flex gap-2">
          <label class="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 focus-within:ring-4 focus-within:ring-blue-200" :class="{ 'pointer-events-none opacity-60': mengunggah || menyimpan }">
            <AdminIcon name="upload" size="17"/>{{ mengunggah ? 'Mengunggah…' : brosur ? 'Ganti Brosur' : 'Unggah Brosur' }}
            <input type="file" class="sr-only" accept="application/pdf,image/jpeg,image/png,image/webp" :disabled="mengunggah || menyimpan" @change="unggah">
          </label>
          <button v-if="brosur" type="button" class="min-h-11 rounded-xl px-3 text-sm font-semibold text-rose-600 hover:bg-rose-50" :disabled="menyimpan" @click="hapusBrosur">Hapus</button>
        </div>
      </div>
    </article>

    <article class="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div class="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 class="font-bold text-slate-900">Persyaratan Pendaftaran</h2>
          <p class="mt-1 text-sm text-slate-500">Urutan di sini sama dengan urutan di website.</p>
        </div>
        <button type="button" class="min-h-10 rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100" @click="pulihkanBawaan">Pulihkan bawaan</button>
      </div>
      <div class="divide-y divide-slate-100">
        <div v-for="(item, i) in syarat" :key="i" class="flex flex-col gap-2 p-4 sm:flex-row sm:items-start">
          <span class="flex h-10 w-8 shrink-0 items-center text-sm font-bold text-slate-400">{{ i + 1 }}.</span>
          <div class="grid min-w-0 flex-1 gap-2 md:grid-cols-2">
            <input v-model="item.judul" maxlength="150" class="min-h-10 rounded-lg border border-slate-200 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200" placeholder="Judul, mis. Fotokopi Kartu Keluarga" :aria-label="`Judul persyaratan ${i + 1}`">
            <input v-model="item.keterangan" maxlength="300" class="min-h-10 rounded-lg border border-slate-200 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200" placeholder="Keterangan (opsional)" :aria-label="`Keterangan persyaratan ${i + 1}`">
          </div>
          <div class="flex gap-1 self-end sm:self-auto">
            <button type="button" class="min-h-10 min-w-10 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30" :disabled="i === 0" :aria-label="`Naikkan persyaratan ${i + 1}`" @click="geser(i, -1)">↑</button>
            <button type="button" class="min-h-10 min-w-10 rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30" :disabled="i === syarat.length - 1" :aria-label="`Turunkan persyaratan ${i + 1}`" @click="geser(i, 1)">↓</button>
            <button type="button" class="min-h-10 min-w-10 rounded-lg text-rose-600 hover:bg-rose-50" :aria-label="`Hapus persyaratan ${i + 1}`" @click="syarat.splice(i, 1)"><AdminIcon name="trash" size="16"/></button>
          </div>
        </div>
        <p v-if="!syarat.length && !memuat" class="p-6 text-center text-sm text-slate-500">Belum ada persyaratan.</p>
      </div>
      <div class="flex flex-col gap-2 border-t border-slate-100 bg-slate-50 p-4 sm:flex-row sm:justify-between">
        <button type="button" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100" @click="tambahSyarat"><AdminIcon name="plus" size="16"/>Tambah Persyaratan</button>
        <button type="button" class="min-h-11 rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60" :disabled="menyimpan || memuat" @click="simpan()">{{ menyimpan ? 'Menyimpan…' : 'Simpan Persyaratan' }}</button>
      </div>
    </article>
  </div>
</template>
