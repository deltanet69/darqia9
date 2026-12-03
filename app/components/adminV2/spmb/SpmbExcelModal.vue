<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { jenjangKeyDari, recordKeRow, useSpmbAdmin, type SpmbAdminRecord, type SpmbJenjangKey } from '~/composables/useSpmbAdmin'
import type { BarisImpor } from '~/utils/keuanganExcel'
import { bacaExcelSpmb, unduhExcelSpmb, unduhZipSpmb, type BerkasSpmb } from '~/utils/spmbExcel'

// Impor & ekspor Excel pendaftar SPMB — pola sama dengan KeuanganImportModal.
const props = defineProps<{ open: boolean, jenjang: SpmbJenjangKey }>()
const emit = defineEmits<{ close: [], selesai: [pesan: string] }>()

const admin = useSpmbAdmin()
const fileInput = ref<HTMLInputElement | null>(null)
const fileName = ref('')
const hasil = ref<BarisImpor<SpmbAdminRecord>[] | null>(null)
const phase = ref<'pilih' | 'siap' | 'proses' | 'selesai'>('pilih')
const galat = ref('')

const aktif = computed(() => admin.records.value.filter(r => !r.deleted && jenjangKeyDari(r) === props.jenjang))
const siap = computed(() => (hasil.value || []).filter(r => r.status === 'siap'))
const baru = computed(() => siap.value.filter(r => r.baru).length)
const masalah = computed(() => (hasil.value || []).filter(r => r.status !== 'siap'))

// Ekspor lengkap: semua kolom + seluruh dokumen dalam satu ZIP.
const zip = ref<{ selesai: number, total: number } | null>(null)
const eksporLengkap = async () => {
  if (zip.value || !aktif.value.length) return
  galat.value = ''
  zip.value = { selesai: 0, total: 0 }
  try {
    const { berkas } = await $fetch<{ berkas: BerkasSpmb[] }>('/api/admin/spmb/berkas', { method: 'POST', body: { ids: aktif.value.map(r => r.id) } })
    zip.value.total = berkas.length
    const gagal = await unduhZipSpmb(props.jenjang, aktif.value, berkas, (n) => { if (zip.value) zip.value.selesai = n })
    if (gagal) galat.value = `${gagal} berkas tidak dapat diunduh dan tidak ikut di dalam ZIP. Coba ekspor ulang.`
  } catch (e: any) {
    galat.value = `Ekspor lengkap gagal: ${e?.data?.statusMessage || e?.message || 'gangguan koneksi'}.`
  } finally {
    zip.value = null
  }
}

const reset = () => {
  fileName.value = ''
  hasil.value = null
  phase.value = 'pilih'
  galat.value = ''
}
watch(() => props.open, (buka) => { if (buka) reset() })

const pilihFile = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  galat.value = ''
  try {
    hasil.value = await bacaExcelSpmb(file, { key: props.jenjang, records: admin.records.value })
    fileName.value = file.name
    phase.value = 'siap'
    if (!hasil.value.length) galat.value = 'Tidak ada baris data yang terbaca dari file ini.'
  } catch (e) {
    galat.value = e instanceof Error ? e.message : 'File tidak bisa dibaca. Pastikan formatnya .xlsx sesuai template.'
  }
}

const jalankan = async () => {
  if (!siap.value.length) return
  phase.value = 'proses'
  galat.value = ''
  try {
    const { error } = await useSupabaseClient().from('spmb_registrations').upsert(siap.value.map(r => recordKeRow(r.data!)) as never, { onConflict: 'id' })
    if (error) throw error
    await admin.muatDariDb()
    phase.value = 'selesai'
    emit('selesai', `Impor selesai: ${baru.value} pendaftar baru, ${siap.value.length - baru.value} diperbarui.`)
  } catch (e: any) {
    phase.value = 'siap'
    galat.value = `Impor gagal disimpan: ${e?.message || 'gangguan koneksi'}.`
  }
}
</script>

<template>
  <div v-if="open" class="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs" @click.self="emit('close')">
    <div class="max-h-[92vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-3xl border border-[#E7EBF2] bg-white p-6 shadow-2xl">
      <div class="flex items-center justify-between gap-3 border-b border-[#F1F5F9] pb-3.5">
        <div>
          <h3 class="text-base font-extrabold text-[#101828]">Impor &amp; Ekspor Excel SPMB ({{ jenjang }})</h3>
          <p class="mt-0.5 text-xs text-[#667085]">Untuk memindahkan data pendaftar yang dicatat manual sebelum SPMB online.</p>
        </div>
        <button type="button" class="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F8FAFC] text-sm font-bold text-[#667085] transition hover:text-[#101828]" aria-label="Tutup" @click="emit('close')">&#10005;</button>
      </div>

      <input ref="fileInput" type="file" accept=".xlsx" class="hidden" @change="pilihFile">

      <template v-if="phase === 'pilih' || (phase === 'siap' && !hasil?.length)">
        <div class="rounded-2xl border border-[#E7EBF2] bg-[#F8FAFC] px-4 py-3.5">
          <p class="text-xs font-extrabold text-[#344054]">1. Unduh template atau data saat ini</p>
          <p class="mt-1 text-[11.5px] leading-relaxed text-[#667085]">Template kosong untuk data lama. Ekspor berisi {{ aktif.length }} pendaftar {{ jenjang }} yang bisa diubah lalu diunggah lagi.</p>
          <div class="mt-2.5 flex flex-wrap gap-2">
            <button type="button" class="cursor-pointer rounded-xl border border-[#B2CCFF] bg-white px-4 py-2 text-xs font-bold text-[#1B5FD9] transition hover:bg-[#F5F9FF]" @click="unduhExcelSpmb(jenjang, [])">Unduh Template Kosong</button>
            <button type="button" class="cursor-pointer rounded-xl border border-[#B2CCFF] bg-white px-4 py-2 text-xs font-bold text-[#1B5FD9] transition hover:bg-[#F5F9FF] disabled:opacity-50" :disabled="!aktif.length" @click="unduhExcelSpmb(jenjang, aktif)">Ekspor Data Pendaftar</button>
          </div>
        </div>
        <div class="rounded-2xl border border-[#E7EBF2] bg-[#F8FAFC] px-4 py-3.5">
          <p class="text-xs font-extrabold text-[#344054]">Ekspor lengkap + dokumen</p>
          <p class="mt-1 text-[11.5px] leading-relaxed text-[#667085]">Satu file ZIP: Excel berisi seluruh data {{ aktif.length }} pendaftar {{ jenjang }} (termasuk data ayah, ibu, wali) dan folder dokumen tiap pendaftar. File ini untuk arsip, bukan untuk diimpor.</p>
          <button type="button" class="mt-2.5 cursor-pointer rounded-xl border border-[#B2CCFF] bg-white px-4 py-2 text-xs font-bold text-[#1B5FD9] transition hover:bg-[#F5F9FF] disabled:cursor-wait disabled:opacity-60" :disabled="!aktif.length || !!zip" @click="eksporLengkap">
            {{ !zip ? 'Unduh ZIP Lengkap' : zip.total ? `Mengunduh dokumen ${zip.selesai}/${zip.total}…` : 'Menyiapkan daftar dokumen…' }}
          </button>
        </div>
        <div class="rounded-2xl border-[1.5px] border-dashed border-[#B2CCFF] bg-[#F5F9FF] px-5 py-5 text-center">
          <p class="text-xs font-extrabold text-[#344054]">2. Unggah file yang sudah diisi</p>
          <button type="button" class="mt-3 cursor-pointer rounded-xl bg-[#1B5FD9] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#154EBC]" @click="fileInput?.click()">Pilih File .xlsx</button>
        </div>
        <div class="rounded-xl bg-[#E8F0FE] px-3.5 py-3 text-xs font-semibold leading-relaxed text-[#0A2A5C]">
          Kolom ID SPMB kosong = pendaftar baru (ID dibuat otomatis). ID terisi = data pendaftar itu diperbarui; sel kosong tidak menghapus data lama. Wajib: Nama Siswa, NISN 10 digit, Jenis Kelamin{{ jenjang === 'SMK' ? ', Jurusan' : '' }}. Impor tidak mengirim WhatsApp ke wali.
        </div>
        <p v-if="galat" class="text-xs font-bold text-[#B42318]">{{ galat }}</p>
      </template>

      <template v-else-if="phase === 'siap' || phase === 'proses'">
        <div class="rounded-xl border border-[#B2CCFF] bg-[#F5F9FF] px-3.5 py-3 text-xs font-semibold text-[#0A2A5C]">
          File terpilih: <b class="break-all">{{ fileName }}</b>
        </div>
        <p class="text-xs font-extrabold text-[#067647]">
          {{ siap.length }} pendaftar siap disimpan ({{ baru }} baru, {{ siap.length - baru }} diperbarui)<template v-if="masalah.length"> &middot; <span class="text-[#B42318]">{{ masalah.length }} baris tidak diimpor</span></template>
        </p>
        <div v-if="masalah.length" class="max-h-44 overflow-y-auto pr-1 text-xs leading-relaxed text-[#344054]">
          <p v-for="m in masalah" :key="m.baris" class="py-0.5">
            <b>Baris {{ m.baris }}:</b> {{ m.label }} &mdash; {{ m.alasan }}
            <span class="font-bold" :class="m.status === 'dilewati' ? 'text-[#B54708]' : 'text-[#B42318]'">({{ m.status }})</span>
          </p>
        </div>
        <p v-if="galat" class="text-xs font-bold text-[#B42318]">{{ galat }}</p>
        <div class="flex items-center justify-end gap-2.5 border-t border-[#F1F5F9] pt-3">
          <button type="button" class="cursor-pointer rounded-xl px-4 py-2 text-xs font-bold text-[#667085] transition hover:bg-[#F8FAFC]" @click="reset">Pilih File Lain</button>
          <button type="button" class="cursor-pointer rounded-xl bg-[#1B5FD9] px-5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#154EBC] disabled:opacity-50" :disabled="!siap.length || phase === 'proses'" @click="jalankan">
            {{ phase === 'proses' ? 'Menyimpan...' : 'Simpan Impor' }}
          </button>
        </div>
      </template>

      <template v-else>
        <div class="rounded-xl bg-[#E7F8F0] px-3.5 py-3.5 text-xs font-bold leading-relaxed text-[#067647]">
          Impor selesai: {{ baru }} pendaftar baru dan {{ siap.length - baru }} data diperbarui. Baris yang tidak diimpor bisa diperbaiki lalu diunggah ulang.
        </div>
        <div class="flex justify-end">
          <button type="button" class="cursor-pointer rounded-xl bg-[#1B5FD9] px-5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#154EBC]" @click="emit('close')">Selesai</button>
        </div>
      </template>
    </div>
  </div>
</template>
