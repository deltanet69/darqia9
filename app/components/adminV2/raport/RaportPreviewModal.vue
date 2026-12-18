<script setup lang="ts">
import AdminV2Icon from '../AdminV2Icon.vue'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import RaportKertasSmp from './smp/RaportKertasSmp.vue'
import RaportKertasSmk from './smk/RaportKertasSmk.vue'
import type { RaportSiswa } from '~/composables/raportCore'

interface Props {
  student: RaportSiswa | null
  grade: 'SMP' | 'SMK'
  schoolName: string
  semester: 1 | 2
  academicYear: string
  /** Tanggal terbit rapor ISO (raport_pengaturan 0176); kosong = "-". */
  tanggalTerbit?: string | null
}

defineProps<Props>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const handlePrint = () => {
  window.print()
}

// Lebar kertas 21 cm = 794px; di layar sempit diperkecil agar tidak perlu geser samping.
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
    class="rapor-cetak fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-xs print:static print:block print:p-0 print:bg-transparent print:backdrop-blur-none"
    @click.self="emit('close')"
  >
    <div class="relative w-full bg-white rounded-3xl shadow-2xl border border-[#E7EBF2] max-w-[860px] max-h-[92vh] flex flex-col overflow-hidden print:block print:max-w-none print:max-h-none print:overflow-visible print:border-0 print:shadow-none print:rounded-none">
      <!-- Modal Header -->
      <header class="px-5 py-4 border-b border-[#F1F5F9] bg-[#F8FAFC] flex items-center justify-between gap-3 shrink-0 print:hidden">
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

      <!-- Lembar raport 21 x 32 cm (diskalakan agar muat di layar kecil) -->
      <div class="flex min-h-0 flex-1 flex-col bg-[#E4E7EC] print:block print:bg-transparent">
        <div class="flex flex-wrap items-center gap-2 px-3 pt-3 sm:px-5 sm:pt-5 print:hidden">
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
        <div class="min-h-0 flex-1 overflow-auto p-3 sm:p-5 print:overflow-visible print:p-0">
          <div class="mx-auto print:!w-auto" :style="{ width: `${210 * 3.7795 * skala}px` }">
            <div class="print:![zoom:1]" :style="{ zoom: skala }">
              <RaportKertasSmp v-if="grade === 'SMP'" :student="student" :school-name="schoolName" :semester="semester" :academic-year="academicYear" :tanggal-terbit="tanggalTerbit" />
              <RaportKertasSmk v-else :student="student" :school-name="schoolName" :semester="semester" :academic-year="academicYear" :tanggal-terbit="tanggalTerbit" />
            </div>
          </div>
        </div>
      </div>

      <!-- Footer Buttons -->
      <footer class="px-5 py-3.5 border-t border-[#F1F5F9] bg-[#F8FAFC] flex items-center justify-end gap-2.5 shrink-0 print:hidden">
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
/* Hanya yang tidak bisa ditulis dengan Tailwind: ukuran kertas cetak dan menyembunyikan halaman di belakang modal (anak body lain). */
@media print {
  @page { size: 210mm 320mm; margin: 0; }
  body:has(> .rapor-cetak) > :not(.rapor-cetak) { display: none !important; }
}
</style>
