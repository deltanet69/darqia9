<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import AdminIcon from '~/components/admin/AdminIcon.vue'
import type { RecommendedStudentClass } from '~/composables/useAdminStudents'
import { bacaFileSiswa, type BarisImporSiswa } from '~/utils/siswaExcel'

const props = defineProps<{
  isOpen: boolean
  grade: 'SMP' | 'SMK'
  availableClasses?: string[]
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'import', data: { students: BarisImporSiswa[]; mode: 'append' | 'replace' }): void
  (e: 'downloadTemplate'): void
}>()

const fileName = ref('')
const parsedRows = ref<BarisImporSiswa[]>([])
const validRows = ref<BarisImporSiswa[]>([])
const invalidCount = ref(0)
const invalidRows = ref<string[]>([])
const kolomTakDikenal = ref<string[]>([])
const peringatanRows = ref<string[]>([])
const errorMessage = ref('')
const importMode = ref<'append' | 'replace'>('append')

const missingClasses = computed<RecommendedStudentClass[]>(() => {
  const available = new Set((props.availableClasses ?? []).map(name => name.trim().toLocaleLowerCase('id-ID')))
  return Array.from(new Map(
    validRows.value
      .map(b => {
        const kelas = String(b.data?.className ?? '').trim()
        const jurusan = String(b.data?.major ?? '').trim()
        const nama = props.grade === 'SMK' && kelas && jurusan
          && !kelas.toLocaleLowerCase('id-ID').includes(jurusan.toLocaleLowerCase('id-ID'))
          ? kelas + ' ' + jurusan : kelas
        return { name: nama, major: jurusan || undefined }
      })
      .filter(item => item.name && !available.has(item.name.toLocaleLowerCase('id-ID')))
      .map(item => [item.name.toLocaleLowerCase('id-ID'), item])
  ).values())
})
const jumlahUbahStatus = computed(() => validRows.value
  .filter(b => b.hadir.includes('status') && b.data?.status && b.data.status !== 'Aktif').length)

watch(
  () => props.isOpen,
  (open) => {
    if (typeof document !== 'undefined') {
      document.body.style.overflow = open ? 'hidden' : ''
    }
    if (!open) resetState()
  }
)

onBeforeUnmount(() => {
  if (typeof document !== 'undefined') document.body.style.overflow = ''
})

const resetState = () => {
  fileName.value = ''
  parsedRows.value = []
  validRows.value = []
  invalidCount.value = 0
  invalidRows.value = []
  kolomTakDikenal.value = []
  peringatanRows.value = []
  errorMessage.value = ''
  importMode.value = 'append'
}

const handleDownloadTemplate = () => emit('downloadTemplate')

const handleFileChange = (e: Event) => {
  const target = e.target as HTMLInputElement
  void handleFile(target.files?.[0])
  target.value = ''
}

const handleDrop = (e: DragEvent) => void handleFile(e.dataTransfer?.files[0])

// Parser tunggal di utils/siswaExcel: .xlsx template baru (114 kolom) dan
// CSV lama sama-sama diterima; sel kosong tidak menghapus data lama.
const handleFile = async (file?: File) => {
  if (!file) return
  fileName.value = file.name
  errorMessage.value = ''
  validRows.value = []
  invalidRows.value = []
  invalidCount.value = 0
  kolomTakDikenal.value = []
  peringatanRows.value = []
  try {
    const hasil = await bacaFileSiswa(file, props.grade)
    parsedRows.value = hasil.baris
    kolomTakDikenal.value = hasil.kolomTakDikenal
    if (!hasil.baris.length) {
      errorMessage.value = 'File kosong atau tidak memiliki baris data.'
      return
    }
    validRows.value = hasil.baris.filter(b => b.status === 'siap')
    invalidRows.value = hasil.baris
      .filter(b => b.status === 'gagal')
      .map(b => 'Baris ' + b.baris + ' (' + b.label + '): ' + b.alasan)
    invalidCount.value = invalidRows.value.length
    peringatanRows.value = hasil.baris.flatMap(b => b.peringatan.map(x => 'Baris ' + b.baris + ' (' + b.label + '): ' + x))
  } catch (err: any) {
    errorMessage.value = err?.message || 'Format file tidak valid. Gunakan template Excel resmi.'
  }
}

const handleApplyImport = () => {
  if (validRows.value.length === 0) return
  emit('import', { students: parsedRows.value, mode: importMode.value })
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="isOpen"
      class="fixed inset-0 z-[100] flex items-center justify-center p-3.5 sm:p-5 md:p-6 overflow-y-auto"
    >
      <!-- Backdrop Gelap dengan Blur Halus -->
      <Transition
        enter-active-class="transition-opacity duration-200 ease-out"
        enter-from-class="opacity-0"
        enter-to-class="opacity-100"
        leave-active-class="transition-opacity duration-150 ease-in"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0"
      >
        <div
          class="fixed inset-0 bg-slate-950/65 backdrop-blur-sm cursor-pointer"
          aria-hidden="true"
          @click="$emit('close')"
        />
      </Transition>

      <!-- Centered Modal Card (Keren, Modern, Mobile-First) -->
      <Transition
        enter-active-class="transition duration-200 ease-out transform"
        enter-from-class="opacity-0 scale-95 translate-y-2"
        enter-to-class="opacity-100 scale-100 translate-y-0"
        leave-active-class="transition duration-150 ease-in transform"
        leave-from-class="opacity-100 scale-100 translate-y-0"
        leave-to-class="opacity-0 scale-95 translate-y-2"
      >
        <div
          class="relative w-full max-w-2xl sm:max-w-3xl bg-white rounded-2xl sm:rounded-3xl shadow-2xl shadow-slate-950/30 border border-slate-200/90 z-10 max-h-[92vh] sm:max-h-[88vh] flex flex-col overflow-hidden my-auto font-admin"
          role="dialog"
          aria-modal="true"
        >
          <!-- HEADER STICKY -->
          <div class="px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white/95 backdrop-blur-xs sticky top-0 z-10">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/80 shadow-xs">
                <AdminIcon name="dl" size="20" />
              </div>
              <div>
                <h3 class="text-lg sm:text-xl font-bold text-slate-900 tracking-tight leading-snug">
                  Import Data Siswa (Excel)
                </h3>
                <p class="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
                  Unggah file Excel data induk siswa untuk jenjang <b>{{ grade === 'SMP' ? 'SMP IT Bina Cendekia Assalam' : 'SMK IT Attaqwa 9' }}</b>.
                </p>
              </div>
            </div>
            <button
              class="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer touch-manipulation shrink-0"
              type="button"
              aria-label="Tutup dialog"
              @click="$emit('close')"
            >
              <AdminIcon name="x" size="18" />
            </button>
          </div>

          <!-- BODY -->
          <div class="p-5 sm:p-6 overflow-y-auto flex-1 min-h-0 space-y-4 text-slate-800 text-sm">
          <!-- STEP 1: UPLOAD & TEMPLATE -->
          <div
            class="bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl p-6 text-center"
            @dragover.prevent
            @drop.prevent="handleDrop"
          >
            <div class="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-3">
              <AdminIcon name="dl" size="22" />
            </div>
            <h4 class="text-sm font-bold text-slate-900 mb-1">Tarik atau pilih file Excel data siswa</h4>
            <p class="text-xs text-slate-400 max-w-md mx-auto mb-4">
              Gunakan template Excel resmi (.xlsx, 114 kolom data master terbaru). File CSV lama tetap bisa diimpor. Sel kosong tidak menghapus data lama.
            </p>
            <div class="flex items-center justify-center gap-2.5 flex-wrap">
              <label class="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-sm transition cursor-pointer">
                <AdminIcon name="plus" size="14" /> Pilih File Excel
                <input type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" class="hidden" @change="handleFileChange" />
              </label>
              <button class="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl transition" type="button" @click="handleDownloadTemplate">
                <AdminIcon name="dl" size="14" /> Unduh Template Excel
              </button>
            </div>
          </div>

          <!-- FILE INFO & PREVIEW -->
          <div v-if="fileName" class="bg-white border border-slate-200/80 rounded-2xl p-4 space-y-3">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">File Terpilih</span>
                <b class="text-xs sm:text-sm font-bold text-slate-900">{{ fileName }}</b>
              </div>
              <div class="text-xs text-slate-400">
                Total: <b class="text-slate-800">{{ parsedRows.length }}</b> baris data
              </div>
            </div>

            <!-- SUMMARY STATS -->
            <div class="grid grid-cols-3 gap-2">
              <div class="bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-center">
                <span class="block text-[11px] text-slate-400 mb-0.5">Total Terbaca</span>
                <b class="text-base font-bold text-blue-600">{{ parsedRows.length }}</b>
              </div>
              <div class="bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-center">
                <span class="block text-[11px] text-slate-400 mb-0.5">Data Valid</span>
                <b class="text-base font-bold text-emerald-600">{{ validRows.length }}</b>
              </div>
              <div class="bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-center">
                <span class="block text-[11px] text-slate-400 mb-0.5">Data Kurang Lengkap</span>
                <b class="text-base font-bold" :class="invalidCount > 0 ? 'text-rose-600' : 'text-slate-400'">{{ invalidCount }}</b>
              </div>
            </div>

            <!-- MODE IMPORT OPTION -->
            <div class="pt-3 border-t border-slate-100">
              <label class="block text-xs font-bold text-slate-900 mb-2">Metode Pemasukan Data:</label>
              <div class="flex flex-wrap gap-4 text-xs">
                <label class="flex items-center gap-2 cursor-pointer">
                  <input v-model="importMode" type="radio" value="append" class="text-blue-600" />
                  <span class="text-slate-700"><b class="font-bold text-slate-900">Tambah Baru (Append)</b> &mdash; Hanya siswa baru, NIS/NISN yang sudah ada ditolak</span>
                </label>
                <label class="flex items-center gap-2 cursor-pointer">
                  <input v-model="importMode" type="radio" value="replace" class="text-rose-600" />
                  <span class="text-rose-600"><b class="font-bold">Perbarui (Replace)</b> &mdash; Perbarui siswa yang sama (patokan NIS dulu, baru NISN; NISN berubah memperbarui siswa yang sama), sel kosong tidak menghapus; siswa lama yang tidak ada di file dinonaktifkan (arsip Pindah/Lulus aman)</span>
                </label>
              </div>
            </div>

            <!-- MINI PREVIEW TABLE -->
            <div v-if="validRows.length > 0" class="pt-2">
              <div class="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                Pratinjau Data (5 Siswa Pertama):
              </div>
              <div class="overflow-x-auto max-h-40 border border-slate-200 rounded-xl">
                <table class="w-full text-left text-xs text-slate-700">
                  <thead class="bg-slate-50/90 text-[11px] font-semibold text-slate-500 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th class="px-3 py-2">No</th>
                      <th class="px-3 py-2">NISN</th>
                      <th class="px-3 py-2">Nama Lengkap</th>
                      <th class="px-3 py-2">Kelas</th>
                      <th class="px-3 py-2">L/P</th>
                      <th class="px-3 py-2">Orang Tua</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100">
                    <tr v-for="(r, i) in validRows.slice(0, 5)" :key="i" class="hover:bg-slate-50">
                      <td class="px-3 py-2 text-slate-400">{{ i + 1 }}</td>
                      <td class="px-3 py-2 font-mono font-semibold">{{ r.data?.nisn }}</td>
                      <td class="px-3 py-2 font-semibold text-slate-900">{{ r.data?.name }}</td>
                      <td class="px-3 py-2">{{ r.data?.className }}</td>
                      <td class="px-3 py-2">{{ r.data?.gender }}</td>
                      <td class="px-3 py-2 text-slate-600">{{ r.data?.fatherName || r.data?.motherName || '-' }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <!-- ERROR NOTICE -->
          <div v-if="errorMessage" class="bg-rose-50 border border-rose-200 rounded-xl p-3 flex items-center gap-2 text-rose-700 text-xs">
            <AdminIcon name="x" size="16" />
            <span>{{ errorMessage }}</span>
          </div>
          <div v-if="invalidRows.length" class="bg-rose-50 border border-rose-200 rounded-xl p-3 text-rose-700 text-xs">
            <b class="block mb-1">Baris yang ditolak:</b>
            <ul class="list-disc pl-4 space-y-0.5">
              <li v-for="item in invalidRows" :key="item">{{ item }}</li>
            </ul>
          </div>
          <div v-if="kolomTakDikenal.length" class="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-800 text-xs">
            <b class="block mb-1">Kolom tidak dikenal (tidak ikut diimpor):</b>
            {{ kolomTakDikenal.join(', ') }}
          </div>
          <div v-if="peringatanRows.length" class="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-800 text-xs">
            <b class="block mb-1">Peringatan:</b>
            <ul class="list-disc pl-4 space-y-0.5">
              <li v-for="item in peringatanRows" :key="item">{{ item }}</li>
            </ul>
          </div>
          <div v-if="jumlahUbahStatus" class="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-800 text-xs">
            {{ jumlahUbahStatus }} baris berstatus non-Aktif. Untuk siswa lama, perubahan status hanya diterapkan bila Anda Superadmin/Admin TU dan TanggalStatus + AlasanStatus terisi; riwayatnya dicatat di arsip. Siswa baru langsung tercatat dengan status dari file.
          </div>
          <div
            v-if="missingClasses.length"
            class="bg-blue-50 border border-blue-200 rounded-xl p-3.5 text-blue-900 text-xs"
            role="status"
            aria-live="polite"
          >
            <b class="block text-sm mb-1">{{ missingClasses.length }} kelas baru akan dibuat otomatis</b>
            <p class="leading-relaxed">Rombel dibentuk dari kolom Kelas dan Jurusan pada file, lalu siswa dihubungkan ke rombel tersebut.</p>
            <p class="mt-2 font-semibold leading-relaxed break-words">{{ missingClasses.map(item => item.name).join(', ') }}</p>
            <p class="mt-2 leading-relaxed">Kelas dibuat untuk Tahun Ajaran 2026/2027 tanpa wali kelas. Wali kelas dapat ditetapkan kemudian melalui Manajemen Kelas.</p>
          </div>
        </div>

        <!-- FOOTER STICKY (TOUCH FRIENDLY) -->
        <div class="px-5 py-3.5 sm:px-6 sm:py-4 border-t border-slate-100 flex items-center justify-end gap-3 shrink-0 bg-slate-50/90 backdrop-blur-xs">
          <button
            class="px-5 py-2.5 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-200 transition min-h-[44px] cursor-pointer"
            type="button"
            @click="$emit('close')"
          >
            Batal
          </button>
          <button
            class="inline-flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl shadow-sm transition disabled:opacity-50 disabled:cursor-not-allowed min-h-[44px] cursor-pointer"
            type="button"
            :disabled="validRows.length === 0"
            @click="handleApplyImport"
          >
            <AdminIcon name="plus" size="16" />
            <span>Import {{ validRows.length }} Data Siswa</span>
          </button>
        </div>
      </div>
    </Transition>
  </div>
</Teleport>
</template>
