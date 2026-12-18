<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AdminV2Icon from '~/components/adminV2/AdminV2Icon.vue'
import type { StudentItem } from '~/composables/useAdminStudents'
import { STATUS_SISWA, badgeStatusSiswa, labelStatusSiswa, validasiUbahStatus, type StatusSiswa, type UbahStatusInput } from '~/utils/statusSiswa'

// Modal Ubah Status Siswa (arsip): status baru + tanggal efektif wajib,
// alasan bebas, sekolah tujuan + nomor surat khusus Pindah (opsional).
// Siswa arsip bisa dikembalikan ke Aktif dari modal yang sama.
const props = defineProps<{ student: StudentItem | null, menyimpan?: boolean }>()
const emit = defineEmits<{ close: [], save: [input: UbahStatusInput] }>()

const statusBaru = ref<StatusSiswa>('Nonaktif')
const tanggalEfektif = ref('')
const alasan = ref('')
const sekolahTujuan = ref('')
const nomorSurat = ref('')
const galat = ref('')

watch(() => props.student, (s) => {
  if (!s) return
  // Usulan awal: arsip -> kembali Aktif; aktif -> Nonaktif.
  statusBaru.value = s.status === 'Aktif' ? 'Nonaktif' : 'Aktif'
  tanggalEfektif.value = new Date().toISOString().slice(0, 10)
  alasan.value = ''
  sekolahTujuan.value = s.transferSchool ?? ''
  nomorSurat.value = s.transferLetterNo ?? ''
  galat.value = ''
})

const keteranganModul = computed(() => statusBaru.value === 'Aktif'
  ? 'Siswa kembali tampil di operasional: CBT, agenda, rapor/leger, tagihan aktif, dan portal orang tua.'
  : 'Siswa hilang dari operasional (CBT, agenda, rapor/leger, tagihan aktif, portal orang tua). Data, riwayat nilai, absensi, dan tagihan tetap tersimpan sebagai arsip.')

const simpan = () => {
  if (!props.student) return
  const input: UbahStatusInput = {
    statusBaru: statusBaru.value, tanggalEfektif: tanggalEfektif.value,
    alasan: alasan.value, sekolahTujuan: sekolahTujuan.value, nomorSurat: nomorSurat.value
  }
  const tidakValid = validasiUbahStatus(props.student.status, input)
  if (tidakValid) { galat.value = tidakValid; return }
  galat.value = ''
  emit('save', input)
}
</script>

<template>
  <Teleport to="body">
    <div v-if="student" class="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm" @click="emit('close')" />
      <div class="relative z-10 max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-2xl">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h3 class="text-base font-bold text-slate-900">Ubah Status Siswa</h3>
            <p class="mt-1 text-sm text-slate-600">
              <b class="text-slate-900">{{ student.name }}</b>
              <span v-if="student.className"> · {{ student.className }}</span>
            </p>
          </div>
          <button type="button" class="p-1 text-slate-400 transition hover:text-slate-600" aria-label="Tutup" @click="emit('close')">
            <AdminV2Icon name="x" :size="18" />
          </button>
        </div>

        <div class="mt-4 flex items-center gap-2 text-xs font-semibold text-slate-500">
          Status saat ini:
          <span class="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold" :class="badgeStatusSiswa(student.status)">
            {{ labelStatusSiswa(student.status) }}
          </span>
        </div>

        <div class="mt-4 space-y-4 text-sm">
          <div>
            <label class="mb-1 block font-semibold text-slate-700" for="status-baru">Status baru</label>
            <select
              id="status-baru" v-model="statusBaru"
              class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 focus:border-blue-500 focus:outline-none"
            >
              <option v-for="s in STATUS_SISWA" :key="s.nilai" :value="s.nilai">{{ s.label }}</option>
            </select>
          </div>
          <div>
            <label class="mb-1 block font-semibold text-slate-700" for="tanggal-efektif">Tanggal efektif</label>
            <input
              id="tanggal-efektif" v-model="tanggalEfektif" type="date"
              class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 focus:border-blue-500 focus:outline-none"
            >
          </div>
          <template v-if="statusBaru === 'Pindah'">
            <div>
              <label class="mb-1 block font-semibold text-slate-700" for="sekolah-tujuan">Sekolah tujuan <span class="font-medium text-slate-400">(opsional)</span></label>
              <input
                id="sekolah-tujuan" v-model="sekolahTujuan" type="text" placeholder="Nama sekolah tujuan"
                class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 focus:border-blue-500 focus:outline-none"
              >
            </div>
            <div>
              <label class="mb-1 block font-semibold text-slate-700" for="nomor-surat">Nomor surat pindah <span class="font-medium text-slate-400">(opsional)</span></label>
              <input
                id="nomor-surat" v-model="nomorSurat" type="text" placeholder="cth: 421/012/SMP/2026"
                class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 focus:border-blue-500 focus:outline-none"
              >
            </div>
          </template>
          <div>
            <label class="mb-1 block font-semibold text-slate-700" for="alasan-status">Alasan / keterangan</label>
            <textarea
              id="alasan-status" v-model="alasan" rows="3" placeholder="cth: Ikut orang tua pindah domisili"
              class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <p class="rounded-xl bg-[#F8FAFC] px-3 py-2 text-xs leading-5 text-slate-600">{{ keteranganModul }}</p>
          <p v-if="galat" class="rounded-xl bg-[#FFF1F2] px-3 py-2 text-xs font-semibold text-[#BE123C]" role="alert">{{ galat }}</p>
        </div>

        <div class="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button type="button" class="px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:text-slate-800" @click="emit('close')">Batal</button>
          <button
            type="button" :disabled="menyimpan"
            class="rounded-xl bg-[#1B5FD9] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#154db0] disabled:cursor-wait disabled:opacity-60"
            @click="simpan"
          >
            {{ menyimpan ? 'Menyimpan…' : 'Simpan Status' }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
