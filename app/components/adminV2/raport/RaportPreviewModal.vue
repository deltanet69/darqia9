<script setup lang="ts">
import AdminV2Icon from '../AdminV2Icon.vue'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import RaportKertas from './RaportKertas.vue'
import type { RaportSiswa } from '~/composables/raportCore'

interface Props {
  student: RaportSiswa | null
  grade: 'SMP' | 'SMK'
  schoolName: string
  semester: 1 | 2
  academicYear: string
}

defineProps<Props>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const handlePrint = () => {
  window.print()
}

// Lembar A4 = 794px; di layar sempit diperkecil agar tidak perlu geser samping.
const dasar = ref(1)
const zoom = ref(1)
const skala = computed(() => dasar.value * zoom.value)
const ubahZoom = (langkah: number) => { zoom.value = Math.min(3, Math.max(0.5, zoom.value + langkah)) }
const hitungSkala = () => { dasar.value = Math.min(1, (window.innerWidth - 56) / 794) }
onMounted(() => { hitungSkala(); window.addEventListener('resize', hitungSkala) })
onBeforeUnmount(() => window.removeEventListener('resize', hitungSkala))
</script>

<template>
  <Teleport to="body">
  <div
    v-if="student"
    class="rapor-cetak fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-xs"
    @click.self="emit('close')"
  >
    <div class="relative w-full bg-white rounded-3xl shadow-2xl border border-[#E7EBF2] max-w-[860px] max-h-[92vh] flex flex-col overflow-hidden">
      <!-- Modal Header -->
      <header class="px-5 py-4 border-b border-[#F1F5F9] bg-[#F8FAFC] flex items-center justify-between gap-3 shrink-0">
        <div class="flex items-center gap-2.5">
          <div class="w-8 h-8 rounded-xl bg-[#EFF4FF] text-[#1B5FD9] flex items-center justify-center shrink-0">
            <AdminV2Icon name="printer" :size="16" />
          </div>
          <div>
            <h3 class="text-base font-extrabold text-[#101828]">Pratinjau Rapor Digital</h3>
            <p class="text-xs text-[#667085] mt-0.5">
              {{ student.name }} &bull; {{ student.className }} &bull; NISN: {{ student.nisn }}
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Tutup"
          class="w-8 h-8 rounded-full bg-white border border-[#E2E8F0] text-[#667085] hover:text-[#101828] flex items-center justify-center font-bold text-sm cursor-pointer transition"
          @click="emit('close')"
        >
          ✕
        </button>
      </header>

      <!-- Lembar raport A4 (diskalakan agar muat di layar kecil) -->
      <div class="flex min-h-0 flex-1 flex-col bg-[#E4E7EC]">
        <div class="no-print flex flex-wrap items-center gap-2 px-3 pt-3 sm:px-5 sm:pt-5">
          <p
            class="min-w-0 basis-full rounded-xl border px-3.5 py-2 text-xs font-semibold sm:flex-1 sm:basis-0"
            :class="student.status === 'Siap Cetak' ? 'border-[#A6E9C5] bg-[#E7F6ED] text-[#166534]' : 'border-[#F9DBAF] bg-[#FEF6EE] text-[#B93815]'"
          >
            {{ student.status === 'Siap Cetak' ? 'Nilai semua mata pelajaran sudah final (PAS lengkap).' : `${student.status}: nilai yang tampil masih sementara atau kosong.` }}
          </p>
          <div class="flex shrink-0 items-center gap-1 rounded-xl border border-[#D0D5DD] bg-white p-1 text-xs font-bold text-[#344054]">
            <button type="button" class="rounded-lg px-2.5 py-1.5 hover:bg-[#F2F4F7]" aria-label="Perkecil" @click="ubahZoom(-0.25)">Perkecil</button>
            <button type="button" class="rounded-lg px-2.5 py-1.5 hover:bg-[#F2F4F7]" aria-label="Pas layar" @click="zoom = 1">{{ Math.round(zoom * 100) }}%</button>
            <button type="button" class="rounded-lg px-2.5 py-1.5 hover:bg-[#F2F4F7]" aria-label="Perbesar" @click="ubahZoom(0.25)">Perbesar</button>
          </div>
        </div>
        <div class="min-h-0 flex-1 overflow-auto p-3 sm:p-5">
          <div class="mx-auto" :style="{ width: `${210 * 3.7795 * skala}px` }">
            <div class="kertas-skala" :style="{ zoom: skala }">
              <RaportKertas :student="student" :grade="grade" :school-name="schoolName" :semester="semester" :academic-year="academicYear" />
            </div>
          </div>
        </div>
      </div>

      <!-- Footer Buttons -->
      <footer class="px-5 py-3.5 border-t border-[#F1F5F9] bg-[#F8FAFC] flex items-center justify-end gap-2.5 shrink-0">
        <button
          type="button"
          class="px-4 py-2 rounded-xl text-xs font-bold text-[#667085] hover:bg-[#E2E8F0] transition cursor-pointer"
          @click="emit('close')"
        >
          Tutup
        </button>
        <button
          type="button"
          class="px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#1B5FD9] hover:bg-[#154EBC] transition shadow-xs cursor-pointer flex items-center gap-1.5"
          @click="handlePrint"
        >
          <AdminV2Icon name="printer" :size="14" />
          <span>Cetak / Simpan PDF</span>
        </button>
      </footer>
    </div>
  </div>
  </Teleport>
</template>

<style>
/* Cetak hanya lembar raport (A4): halaman di belakang modal, header, footer, dan catatan status tidak ikut. */
@media print {
  @page { size: A4 portrait; margin: 0; }
  body:has(> .rapor-cetak) > :not(.rapor-cetak) { display: none !important; }
  .rapor-cetak { position: static !important; padding: 0 !important; background: none !important; backdrop-filter: none !important; }
  .rapor-cetak > div { max-width: none !important; max-height: none !important; overflow: visible !important; border: 0 !important; box-shadow: none !important; border-radius: 0 !important; }
  .rapor-cetak header, .rapor-cetak footer, .rapor-cetak .no-print { display: none !important; }
  .rapor-cetak .overflow-auto { overflow: visible !important; padding: 0 !important; }
  .rapor-cetak .flex-col { background: none !important; display: block !important; }
  .rapor-cetak .overflow-auto > div { width: auto !important; }
  .rapor-cetak .kertas-skala { zoom: 1 !important; }
  .rapor-cetak * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
</style>
