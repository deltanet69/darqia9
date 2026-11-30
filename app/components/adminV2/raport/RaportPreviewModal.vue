<script setup lang="ts">
import AdminV2Icon from '../AdminV2Icon.vue'
import type { RaportSiswa } from '~/composables/raportCore'

interface Props {
  student: RaportSiswa | null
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
</script>

<template>
  <Teleport to="body">
  <div
    v-if="student"
    class="rapor-cetak fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-xs"
    @click.self="emit('close')"
  >
    <div class="relative w-full bg-white rounded-3xl shadow-2xl border border-[#E7EBF2] max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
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

      <!-- Scrollable Report Body -->
      <div class="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
        <!-- School Letterhead & Student Hero -->
        <div class="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-slate-900 to-[#0A1F44] text-white shadow-md relative overflow-hidden">
          <div class="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div class="flex items-center gap-4">
              <span class="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 text-white font-extrabold text-2xl flex items-center justify-center shrink-0 shadow-inner">
                {{ student.name.charAt(0) }}
              </span>
              <div>
                <span class="text-xs font-bold text-blue-300 uppercase tracking-widest block mb-0.5">
                  {{ schoolName }}
                </span>
                <h4 class="text-xl sm:text-2xl font-extrabold text-white leading-tight">
                  {{ student.name }}
                </h4>
                <div class="flex items-center gap-2 text-xs text-slate-300 font-mono mt-1 flex-wrap">
                  <span>NISN: {{ student.nisn }}</span>
                  <template v-if="student.nis">
                    <span>&bull;</span>
                    <span>NIS: {{ student.nis }}</span>
                  </template>
                  <span>&bull;</span>
                  <span class="text-blue-300 font-bold font-sans">{{ student.className }}</span>
                </div>
              </div>
            </div>

            <div class="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto pt-3 sm:pt-0 border-t sm:border-t-0 border-white/15 gap-1.5">
              <span class="text-[11px] text-slate-300 uppercase tracking-wider font-semibold">Peringkat Kelas</span>
              <span class="px-3.5 py-1 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs font-mono shadow-xs">
                {{ student.peringkat ? `#${student.peringkat} dari ${student.jumlahDiperingkat}` : 'Belum ada' }}
              </span>
            </div>
          </div>
        </div>

        <!-- 4 Highlights Grid -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div class="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <span class="text-[10.5px] font-extrabold text-[#667085] uppercase tracking-wider block">Rata-rata Nilai</span>
            <b class="text-2xl font-extrabold text-[#1B5FD9] font-mono block mt-1">{{ student.rataRata ?? '—' }}</b>
            <span class="text-[11px] text-[#667085] block mt-0.5">{{ student.mapel.filter(m => m.nilai !== null).length }} dari {{ student.mapel.length }} mapel</span>
          </div>

          <div class="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <span class="text-[10.5px] font-extrabold text-[#667085] uppercase tracking-wider block">Status KKM</span>
            <b
              class="text-lg font-extrabold block mt-1"
              :class="student.ketuntasan === 'Tuntas' ? 'text-[#059669]' : student.ketuntasan === 'Remedial' ? 'text-[#DC2626]' : 'text-[#667085]'"
            >
              {{ student.ketuntasan }}
            </b>
            <span class="text-[11px] text-[#667085] block mt-0.5">{{ student.mapel.filter(m => m.nilai !== null && m.nilai < m.kkm).length }} mapel di bawah KKM</span>
          </div>

          <div class="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <span class="text-[10.5px] font-extrabold text-[#667085] uppercase tracking-wider block">Kehadiran KBM</span>
            <b class="text-2xl font-extrabold text-[#101828] font-mono block mt-1">{{ student.kehadiranKbm === null ? '—' : student.kehadiranKbm + '%' }}</b>
            <span class="text-[11px] text-[#667085] block mt-0.5">{{ student.mapel.reduce((n, m) => n + m.hadir, 0) }} / {{ student.mapel.reduce((n, m) => n + m.pertemuan, 0) }} pertemuan</span>
          </div>

          <div class="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <span class="text-[10.5px] font-extrabold text-[#667085] uppercase tracking-wider block">Presensi Harian</span>
            <b class="text-lg font-extrabold text-[#101828] font-mono block mt-1">S {{ student.absen.sakit }} &bull; I {{ student.absen.izin }} &bull; A {{ student.absen.alpa }}</b>
            <span class="text-[11px] text-[#667085] block mt-0.5">Hari sakit / izin / alpa</span>
          </div>
        </div>

        <!-- Tabel Capaian Kompetensi Mapel -->
        <div class="space-y-2.5">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <span class="text-[#101828] font-extrabold text-xs uppercase tracking-wider">Capaian per Mata Pelajaran</span>
            <span class="text-[11px] text-[#667085] font-mono">Semester {{ semester === 1 ? 'Ganjil' : 'Genap' }} &bull; T.A {{ academicYear }}</span>
          </div>

          <div class="border border-[#E7EBF2] rounded-2xl overflow-x-auto shadow-2xs">
            <table class="w-full text-left text-xs min-w-[640px]">
              <thead class="bg-[#F8FAFC] text-[#475467] font-bold uppercase tracking-wider text-[10.5px] border-b border-[#E7EBF2]">
                <tr>
                  <th class="py-2.5 px-3.5">Mata Pelajaran</th>
                  <th class="py-2.5 px-2 text-center">KKM</th>
                  <th class="py-2.5 px-2 text-center">Hadir</th>
                  <th class="py-2.5 px-2 text-center">Tugas / UH</th>
                  <th class="py-2.5 px-2 text-center">PTS</th>
                  <th class="py-2.5 px-2 text-center">PAS</th>
                  <th class="py-2.5 px-2 text-center">Nilai</th>
                  <th class="py-2.5 px-2 text-center">Predikat</th>
                  <th class="py-2.5 px-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#F1F5F9] font-medium text-[#344054]">
                <tr v-for="m in student.mapel" :key="m.bukuId" class="hover:bg-[#F8FAFC] transition-colors">
                  <td class="py-2.5 px-3.5">
                    <b class="font-bold text-[#101828] block">{{ m.mapel }}</b>
                    <span v-if="m.guru" class="text-[10.5px] text-[#98A2B3]">{{ m.guru }}</span>
                  </td>
                  <td class="py-2.5 px-2 text-center font-mono text-[#667085]">{{ m.kkm }}</td>
                  <td class="py-2.5 px-2 text-center font-mono">{{ m.pertemuan ? `${m.kehadiran}%` : '—' }}</td>
                  <td class="py-2.5 px-2 text-center font-mono">
                    {{ m.tugas ?? '—' }}
                    <span v-if="m.jumlahTugas" class="block text-[10px] text-[#98A2B3]">{{ m.jumlahTugas }} nilai</span>
                  </td>
                  <td class="py-2.5 px-2 text-center font-mono">{{ m.pts ?? '—' }}</td>
                  <td class="py-2.5 px-2 text-center font-mono">{{ m.pas ?? '—' }}</td>
                  <td class="py-2.5 px-2 text-center font-mono font-bold text-[#1B5FD9]">
                    {{ m.nilai ?? '—' }}
                    <span v-if="m.nilai !== null && m.mode === 'sementara'" class="block text-[10px] font-sans font-semibold text-[#B93815]">sementara</span>
                  </td>
                  <td class="py-2.5 px-2 text-center font-bold text-[#344054]">{{ m.predikat || '—' }}</td>
                  <td class="py-2.5 px-2 text-center">
                    <span v-if="m.nilai === null" class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EFF2F7] text-[#475467] whitespace-nowrap">Menunggu {{ m.kurang }}</span>
                    <span v-else-if="m.nilai >= m.kkm" class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#E7F6ED] text-[#166534]">Tuntas</span>
                    <span v-else class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF3F2] text-[#B42318]">Remedial</span>
                  </td>
                </tr>
                <tr v-if="!student.mapel.length">
                  <td colspan="9" class="py-8 text-center text-[#98A2B3]">Belum ada buku Agenda Mengajar untuk rombel ini pada semester ini.</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="text-[11px] text-[#667085]">
            Rumus Agenda Mengajar: sementara = Kehadiran 30% + Tugas 20% + PTS 50%; akhir = Kehadiran 30% + Tugas 20% + PTS 10% + PAS 40%.
          </p>
        </div>

        <div class="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-3 text-xs">
          <span class="text-[#667085]">Wali Kelas: <b class="text-[#101828]">{{ student.waliKelas || 'Belum ditetapkan' }}</b></span>
          <span
            class="px-3 py-1 rounded-full text-[10.5px] font-bold shrink-0 border"
            :class="student.status === 'Siap Cetak' ? 'bg-[#E7F6ED] text-[#166534] border-[#A6E9C5]' : 'bg-[#FEF6EE] text-[#B93815] border-[#F9DBAF]'"
          >
            {{ student.status }}
          </span>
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
          <span>Cetak PDF Rapor</span>
        </button>
      </footer>
    </div>
  </div>
  </Teleport>
</template>

<style>
/* Cetak hanya isi rapor: halaman di belakang modal, header modal, dan tombol tidak ikut; scroll modal dibuka. */
@media print {
  body:has(> .rapor-cetak) > :not(.rapor-cetak) { display: none !important; }
  .rapor-cetak { position: static !important; padding: 0 !important; background: none !important; backdrop-filter: none !important; }
  .rapor-cetak > div { max-width: none !important; max-height: none !important; overflow: visible !important; border: 0 !important; box-shadow: none !important; border-radius: 0 !important; }
  .rapor-cetak header, .rapor-cetak footer { display: none !important; }
  .rapor-cetak .overflow-y-auto, .rapor-cetak .overflow-x-auto { overflow: visible !important; }
  .rapor-cetak table { min-width: 0 !important; }
  .rapor-cetak tr { break-inside: avoid; }
  .rapor-cetak * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
</style>
