<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { RaportSiswa, RingkasanStatusSiswa } from '~/composables/raportCore'

interface Props {
  student: RaportSiswa | null
  ringkasan: RingkasanStatusSiswa | null
  grade: 'SMP' | 'SMK'
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const labelMulok = computed(() => props.grade === 'SMP' ? 'Muatan Lokal IV' : 'Muatan Lokal')

// Fokus awal ke panel popup; Esc menutup (klik latar & tombol X di template).
const panel = ref<HTMLElement | null>(null)
const onKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Escape') emit('close')
}
onMounted(() => {
  panel.value?.focus()
  window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport to="body">
    <div
      v-if="student && ringkasan"
      class="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-5 bg-slate-950/65 backdrop-blur-xs"
      @click.self="emit('close')"
    >
      <div
        ref="panel"
        tabindex="-1"
        role="dialog"
        aria-modal="true"
        :aria-label="`Detail status rapor ${student.name}`"
        class="relative w-full bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-[#E7EBF2] max-w-[560px] max-h-[92vh] flex flex-col overflow-hidden outline-none"
      >
        <!-- Header: nama siswa + kelas + peringkat + jumlah/rata-rata -->
        <header class="px-5 py-4 border-b border-[#F1F5F9] bg-[#F8FAFC] flex items-start justify-between gap-3 shrink-0">
          <div class="min-w-0">
            <h3 class="text-lg font-extrabold text-[#101828] leading-snug">{{ student.name }}</h3>
            <p class="text-sm text-[#475467] mt-1">
              Kelas {{ student.className }}
              <span v-if="student.peringkat"> · Peringkat #{{ student.peringkat }}</span>
              · Jumlah {{ student.jumlah ?? '—' }} · Rata-rata {{ student.rataRata ?? '—' }}
            </p>
            <p class="mt-2 flex flex-wrap gap-1.5">
              <span
                class="px-2.5 py-0.5 rounded-full text-xs font-bold border"
                :class="{
                  'bg-[#E7F6ED] text-[#166534] border-[#A6E9C5]': student.ketuntasan === 'Tuntas',
                  'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]': student.ketuntasan === 'Remedial',
                  'bg-[#EFF2F7] text-[#475467] border-[#E2E8F0]': student.ketuntasan === 'Belum Dinilai'
                }"
              >{{ student.ketuntasan }}</span>
              <span
                class="px-2.5 py-0.5 rounded-full text-xs font-bold border"
                :class="{
                  'bg-[#EFF4FF] text-[#1B5FD9] border-[#B2CCFF]': student.status === 'Siap Cetak',
                  'bg-[#FEF6EE] text-[#B93815] border-[#F9DBAF]': student.status === 'Belum Lengkap',
                  'bg-[#EFF2F7] text-[#475467] border-[#E2E8F0]': student.status === 'Belum Ada Nilai'
                }"
              >{{ student.status }}</span>
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup detail"
            class="w-11 h-11 shrink-0 rounded-full bg-white border border-[#E2E8F0] text-[#475467] hover:text-[#101828] flex items-center justify-center font-bold text-base cursor-pointer transition"
            @click="emit('close')"
          >
            ✕
          </button>
        </header>

        <div class="overflow-y-auto px-5 py-4 text-sm leading-relaxed text-[#344054]">
          <!-- Nilai Mapel -->
          <section>
            <h4 class="text-[15px] font-extrabold text-[#101828]">
              Nilai Mapel — {{ ringkasan.mapelLengkap }} dari {{ ringkasan.mapelTotal }} lengkap
            </h4>
            <p v-if="!ringkasan.belumAdaNilai.length && !ringkasan.komponenKurang.length" class="mt-1 text-[#166534] font-semibold">
              Semua mata pelajaran sudah lengkap.
            </p>
            <ul v-else class="mt-1.5 space-y-1">
              <li v-for="mapel in ringkasan.belumAdaNilai" :key="`kosong-${mapel}`" class="flex gap-2">
                <span class="text-[#B93815] font-bold shrink-0">•</span>
                <span><b class="text-[#101828]">{{ mapel }}</b> — belum ada nilai</span>
              </li>
              <li v-for="k in ringkasan.komponenKurang" :key="`kurang-${k.mapel}`" class="flex gap-2">
                <span class="text-[#B93815] font-bold shrink-0">•</span>
                <span><b class="text-[#101828]">{{ k.mapel }}</b> — komponen kosong: {{ k.komponen }}</span>
              </li>
            </ul>
          </section>

          <!-- Muatan Lokal IV / Mulok -->
          <section class="mt-5">
            <h4 class="text-[15px] font-extrabold text-[#101828]">
              {{ labelMulok }} — {{ ringkasan.mulokTerisi }} dari {{ ringkasan.mulokTotal }} terisi
            </h4>
            <p v-if="!ringkasan.mulokKosong.length" class="mt-1 text-[#166534] font-semibold">
              Semua {{ labelMulok }} sudah terisi.
            </p>
            <ul v-else class="mt-1.5 space-y-1">
              <li v-for="item in ringkasan.mulokKosong" :key="`mulok-${item}`" class="flex gap-2">
                <span class="text-[#B93815] font-bold shrink-0">•</span>
                <span><b class="text-[#101828]">{{ item }}</b> — belum diinput, isi di Leger Rombel</span>
              </li>
            </ul>
          </section>

          <!-- Remedial -->
          <section class="mt-5">
            <h4 class="text-[15px] font-extrabold text-[#101828]">
              Remedial<span v-if="ringkasan.remedial.length"> — {{ ringkasan.remedial.length }} mata pelajaran</span>
            </h4>
            <p v-if="!ringkasan.remedial.length" class="mt-1 text-[#166534] font-semibold">
              Tidak ada mata pelajaran remedial.
            </p>
            <ul v-else class="mt-1.5 space-y-1">
              <li v-for="r in ringkasan.remedial" :key="`remedial-${r.mapel}`" class="flex gap-2">
                <span class="text-[#B42318] font-bold shrink-0">•</span>
                <span><b class="text-[#101828]">{{ r.mapel }}</b> — nilai {{ r.nilai }} (KKM {{ r.kkm }})</span>
              </li>
            </ul>
          </section>

          <!-- Verifikasi -->
          <section class="mt-5">
            <h4 class="text-[15px] font-extrabold text-[#101828]">Verifikasi</h4>
            <ul class="mt-1.5 space-y-1">
              <li class="flex gap-2">
                <span class="font-bold shrink-0" :class="ringkasan.ekskulWajibTerisi ? 'text-[#166534]' : 'text-[#B93815]'">
                  {{ ringkasan.ekskulWajibTerisi ? '✓' : '•' }}
                </span>
                <span>Ekskul wajib {{ ringkasan.ekskulWajib }}: {{ ringkasan.ekskulWajibTerisi ? 'terisi' : 'belum terisi' }}</span>
              </li>
              <li class="flex gap-2">
                <span class="font-bold shrink-0" :class="ringkasan.ttdTerisi ? 'text-[#166534]' : 'text-[#B93815]'">
                  {{ ringkasan.ttdTerisi ? '✓' : '•' }}
                </span>
                <span>TTD orang tua: {{ ringkasan.ttdTerisi ? ringkasan.ttdLabel : 'belum terisi' }}</span>
              </li>
              <li class="flex gap-2">
                <span class="font-bold shrink-0 text-[#166534]">✓</span>
                <span>Kehadiran KBM: {{ ringkasan.kehadiranKbm ?? '—' }}%</span>
              </li>
            </ul>
          </section>

          <!-- Yang harus dikejar -->
          <p
            v-if="ringkasan.dikejar.length"
            class="mt-5 rounded-2xl border border-[#F9DBAF] bg-[#FEF6EE] px-4 py-3 font-semibold text-[#B93815]"
          >
            Yang harus dikejar: {{ ringkasan.dikejar.join('; ') }}
          </p>
          <p
            v-else-if="ringkasan.lengkap"
            class="mt-5 rounded-2xl border border-[#A6E9C5] bg-[#E7F6ED] px-4 py-3 font-semibold text-[#166534]"
          >
            Semua lengkap, rapor siap dicetak.
          </p>
        </div>
      </div>
    </div>
  </Teleport>
</template>
