<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AdminV2Icon from '~/components/adminV2/AdminV2Icon.vue'
import type { AgendaBook, AgendaScore, AgendaStudent } from '~/composables/useAgendaMengajar'
import { bacaExcelNilai, type HasilImporNilai, type PerubahanNilai } from '~/utils/agendaNilaiExcel'

const props = defineProps<{
  open: boolean
  book: AgendaBook | null
  students: AgendaStudent[]
  scores: AgendaScore[]
  menyimpan: boolean
  galatSimpan: string
  progres?: { tersimpan: number, total: number } | null
}>()

const emit = defineEmits<{
  close: []
  simpan: [perubahan: PerubahanNilai[]]
}>()

const fileInput = ref<HTMLInputElement | null>(null)
const namaFile = ref('')
const membaca = ref(false)
const galatBaca = ref('')
const hasil = ref<HasilImporNilai | null>(null)

const reset = () => {
  namaFile.value = ''
  membaca.value = false
  galatBaca.value = ''
  hasil.value = null
  if (fileInput.value) fileInput.value.value = ''
}
watch(() => props.open, (open) => { if (open) reset() })

const tutup = () => { if (!props.menyimpan) emit('close') }
const persenProgres = computed(() =>
  props.progres?.total ? Math.round((props.progres.tersimpan / props.progres.total) * 100) : 0)

const perubahanTampil = computed(() => (hasil.value?.perubahan || []).slice(0, 100))
const galatTampil = computed(() => (hasil.value?.galat || []).slice(0, 50))

const pilihFile = async (event: Event) => {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file || !props.book) return
  namaFile.value = file.name
  membaca.value = true
  galatBaca.value = ''
  hasil.value = null
  try {
    hasil.value = await bacaExcelNilai(file, props.book, props.students, props.scores)
  } catch (error: any) {
    galatBaca.value = error?.message || 'File tidak bisa dibaca. Pastikan formatnya .xlsx sesuai template.'
  } finally {
    membaca.value = false
  }
}

const labelLama = (p: PerubahanNilai) => {
  if (!p.lama) return 'kosong'
  if ((p.jenis === 'pts' || p.jenis === 'pas') && p.nilai_awal && p.lama === p.nilai_awal) return `${p.lama} (awal CBT)`
  return p.lama
}
const labelBaru = (p: PerubahanNilai) =>
  (p.jenis === 'pts' || p.jenis === 'pas') && p.nilai_awal ? `${p.baru} (penyesuaian guru)` : p.baru
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="excel-overlay" role="dialog" aria-modal="true" aria-labelledby="excel-title" @keydown.esc="tutup">
      <button type="button" class="excel-scrim" aria-label="Tutup impor nilai" @click="tutup" />
      <section class="excel-panel">
        <header>
          <div>
            <h2 id="excel-title">Impor Nilai Excel</h2>
            <p>{{ book?.kelas_nama }} · {{ book?.mapel_nama }} · Semester {{ book?.semester }}</p>
          </div>
          <button type="button" aria-label="Tutup" :disabled="menyimpan" @click="tutup"><AdminV2Icon name="x" :size="18" /></button>
        </header>

        <div class="excel-body">
          <p class="excel-lead">
            Pilih file template yang sudah diisi. Nilai diperiksa dulu di sini dan belum tersimpan
            sampai tombol Simpan ditekan. Sel kosong tidak mengubah nilai di aplikasi.
          </p>
          <input ref="fileInput" type="file" accept=".xlsx" class="excel-file-hidden" aria-label="Pilih file Excel nilai" @change="pilihFile">
          <button type="button" class="excel-pilih" :disabled="membaca || menyimpan" @click="fileInput?.click()">
            {{ membaca ? 'Membaca file...' : namaFile ? `Ganti file (${namaFile})` : 'Pilih File .xlsx' }}
          </button>

          <div v-if="menyimpan && progres" class="excel-progres" role="status">
            <div class="excel-progres-bar"><span :style="{ width: persenProgres + '%' }" /></div>
            <p>Menyimpan {{ progres.tersimpan }} dari {{ progres.total }} nilai... jangan tutup halaman ini.</p>
          </div>

          <p v-if="galatBaca" class="excel-galat" role="alert">{{ galatBaca }}</p>
          <p v-if="galatSimpan" class="excel-galat" role="alert">{{ galatSimpan }}</p>

          <template v-if="hasil && book">
            <p class="excel-cocok">
              File cocok: {{ book.kelas_nama }} · {{ book.mapel_nama }} · Semester {{ book.semester }}
              — {{ hasil.siswaTerbaca }} siswa terbaca.
            </p>
            <div class="excel-ringkas">
              <div class="ok"><b>{{ hasil.perubahan.length }}</b><span>nilai baru / berubah, siap disimpan</span></div>
              <div><b>{{ hasil.sama }}</b><span>sama seperti di aplikasi, dilewati</span></div>
              <div class="warn"><b>{{ hasil.kosong }}</b><span>sel kosong, tidak diubah</span></div>
              <div :class="{ err: hasil.galat.length }"><b>{{ hasil.galat.length }}</b><span>error, tidak ikut disimpan</span></div>
            </div>

            <div v-if="hasil.galat.length" class="excel-galat-list">
              <p v-for="(g, i) in galatTampil" :key="i">Baris {{ g.baris }}: {{ g.pesan }}</p>
              <p v-if="hasil.galat.length > galatTampil.length">dan {{ hasil.galat.length - galatTampil.length }} error lain.</p>
            </div>

            <div v-if="hasil.perubahan.length" class="excel-diff">
              <div v-for="(p, i) in perubahanTampil" :key="i" class="excel-diff-row">
                <span class="who"><b>{{ p.nama }}</b></span>
                <span class="tag">{{ p.label }}</span>
                <span class="old">{{ labelLama(p) }}</span>
                <span class="arrow">›</span>
                <span class="new">{{ labelBaru(p) }}</span>
              </div>
              <p v-if="hasil.perubahan.length > perubahanTampil.length" class="excel-note">
                dan {{ hasil.perubahan.length - perubahanTampil.length }} perubahan lain ikut disimpan.
              </p>
            </div>
            <p v-else class="excel-note">Tidak ada nilai yang berubah dari file ini.</p>
          </template>
        </div>

        <footer>
          <button type="button" class="secondary-button" :disabled="menyimpan" @click="tutup">Batal</button>
          <button
            type="button"
            class="primary-button"
            :disabled="!hasil?.perubahan.length || menyimpan"
            @click="hasil && emit('simpan', hasil.perubahan)"
          >
            <AdminV2Icon name="check" :size="15" />
            {{ menyimpan ? (progres ? `Menyimpan ${progres.tersimpan}/${progres.total}...` : 'Menyimpan...') : `Simpan ${hasil?.perubahan.length || 0} Nilai` }}
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.excel-overlay{position:fixed;inset:0;z-index:120;display:flex;align-items:center;justify-content:center;padding:14px}
.excel-scrim{position:absolute;inset:0;width:100%;background:rgba(16,24,40,.48)}
.excel-panel{position:relative;display:flex;width:min(100%,760px);max-height:calc(100dvh - 28px);min-width:0;flex-direction:column;border-radius:18px;background:#fff;box-shadow:0 24px 48px -20px rgba(16,24,40,.35)}
.excel-panel header{display:flex;align-items:flex-start;gap:12px;border-bottom:1px solid #E4E7EC;padding:18px 20px}
.excel-panel header>div{flex:1;min-width:0}
.excel-panel h2{color:#101828;font-size:16px;font-weight:750}
.excel-panel header p{margin-top:2px;color:#667085;font-size:12px;font-weight:600}
.excel-panel header>button{display:flex;height:36px;width:36px;flex-shrink:0;align-items:center;justify-content:center;border-radius:10px;color:#667085}
.excel-body{overflow-y:auto;padding:18px 20px}
.excel-lead{color:#475467;font-size:12.5px;line-height:1.65}
.excel-file-hidden{display:none}
.excel-pilih{margin-top:12px;width:100%;border:1.5px dashed #B2CCFF;border-radius:13px;background:#EFF6FF;padding:16px;color:#1D4ED8;font-size:13px;font-weight:750;overflow-wrap:anywhere}
.excel-pilih:hover{background:#E3EEFF}
.excel-pilih:disabled{cursor:wait;opacity:.6}
.excel-progres{margin-top:12px}
.excel-progres-bar{height:8px;border-radius:999px;background:#E4E7EC;overflow:hidden}
.excel-progres-bar span{display:block;height:100%;border-radius:999px;background:#2563EB;transition:width .25s ease}
.excel-progres p{margin-top:7px;color:#475467;font-size:12px;font-weight:650}
.excel-galat{margin-top:12px;border:1px solid #F5C6C0;border-radius:12px;background:#FFF8F7;padding:11px 13px;color:#B42318;font-size:12.5px;font-weight:650;line-height:1.6}
.excel-cocok{margin-top:14px;border:1px solid #A6E3C5;border-radius:12px;background:#E7F6EF;padding:11px 13px;color:#05603A;font-size:12.5px;font-weight:700;line-height:1.6}
.excel-ringkas{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:12px}
.excel-ringkas>div{border:1px solid #E4E7EC;border-radius:12px;padding:12px}
.excel-ringkas b{display:block;font-size:22px;color:#101828}
.excel-ringkas span{color:#667085;font-size:11.5px;font-weight:650;line-height:1.45}
.excel-ringkas .ok b{color:#027A48}
.excel-ringkas .warn b{color:#B54708}
.excel-ringkas .err b{color:#B42318}
.excel-galat-list{margin-top:12px;border:1px solid #F2D492;border-radius:12px;background:#FFFBEB;padding:11px 13px;color:#92600A;font-size:12px;font-weight:600;line-height:1.65}
.excel-diff{margin-top:8px}
.excel-diff-row{display:flex;align-items:center;gap:9px;flex-wrap:wrap;border-top:1px solid #E4E7EC;padding:9px 2px;font-size:12.5px}
.excel-diff-row .who{flex:1;min-width:160px;color:#101828}
.excel-diff-row .tag{border-radius:999px;background:#EFF4FF;padding:3px 8px;color:#1D4ED8;font-size:10.5px;font-weight:750}
.excel-diff-row .old{color:#667085;text-decoration:line-through}
.excel-diff-row .arrow{color:#98A2B3}
.excel-diff-row .new{color:#027A48;font-weight:800}
.excel-note{margin-top:10px;color:#667085;font-size:12px;font-weight:600}
.excel-panel footer{display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;border-top:1px solid #E4E7EC;padding:14px 20px}
.primary-button,.secondary-button{display:inline-flex;min-height:40px;align-items:center;justify-content:center;gap:7px;border-radius:11px;padding:9px 14px;font-size:12px;font-weight:750}
.primary-button{background:#2563EB;color:#fff}
.primary-button:hover{background:#1D4ED8}
.primary-button:disabled{cursor:not-allowed;opacity:.55}
.secondary-button{border:1px solid #E4E7EC;background:#fff;color:#344054}
.secondary-button:disabled{cursor:not-allowed;opacity:.55}
@media(max-width:520px){.excel-overlay{padding:0}.excel-panel{max-height:100dvh;height:100dvh;border-radius:0}.excel-panel footer .primary-button,.excel-panel footer .secondary-button{flex:1}}
</style>
