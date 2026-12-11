<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useCbtSiswa } from '~/composables/useCbtSiswa'
import { hariPanjang, jamWib, type UjianSiswa } from '~/utils/cbtSiswaJadwal'
import { bisaKlaimSlotTambahan, keadaanSlotTambahan } from '~/utils/cbtSusulan'

// Ujian Susulan Tambahan sisi siswa (0157): slot Senin/Selasa Jam 1/2/3 dengan
// mapel yang ditentukan panitia. Siswa hanya masuk mapel jam itu bila belum
// tuntas; klaim saat slot berlangsung menetapkan jendela susulannya, lalu alur
// masuk ujian yang ada dipakai ulang. Satu request saat tab Jadwal dibuka,
// tanpa polling.
interface MapelSlot {
  subjectId: string
  mapel: string
  assignmentId: string
  examId: string
  namaUjian: string
  sudahKlaim: boolean
  stat: { eligible: boolean, kategori: string, label: string }
}
interface SlotSiswa {
  sesiId: string
  namaSesi: string
  slotId: string
  jam: number
  mulai: string
  selesai: string
  pengawas: string | null
  mapel: MapelSlot[]
}

const props = defineProps<{ ujian: UjianSiswa[], now: number }>()
const emit = defineEmits<{ (e: 'buka', u: UjianSiswa): void }>()
const siswa = useCbtSiswa()
const slots = ref<SlotSiswa[]>([])
const memuat = ref(false)
const mengklaim = ref('')
const galat = ref('')

onMounted(async () => {
  const sesi = siswa.state.value.sesi
  if (!sesi) return
  memuat.value = true
  try {
    const data = await $fetch<SlotSiswa[]>('/api/cbt/susulan-tambahan', {
      method: 'POST', body: { nis: sesi.nis, token: sesi.token, grade: sesi.grade }
    })
    slots.value = Array.isArray(data) ? data : []
  } catch { slots.value = [] } finally { memuat.value = false }
})

const keadaan = (slot: SlotSiswa) => keadaanSlotTambahan(slot.mulai, slot.selesai, props.now)
const labelKeadaan = (slot: SlotSiswa) =>
  keadaan(slot) === 'berlangsung' ? 'Sedang berlangsung' : keadaan(slot) === 'belum' ? 'Belum mulai' : 'Sudah lewat'
const bisaMasuk = (slot: SlotSiswa, m: MapelSlot) => bisaKlaimSlotTambahan({
  keadaan: keadaan(slot),
  eligible: m.stat.eligible,
  sudahKlaimIni: m.sudahKlaim,
  sudahKlaimLain: slot.mapel.some(x => x.sudahKlaim && x.assignmentId !== m.assignmentId)
})
const tampil = computed(() => slots.value.length > 0)

const masuk = async (slot: SlotSiswa, m: MapelSlot) => {
  const sesi = siswa.state.value.sesi
  if (!sesi || mengklaim.value) return
  galat.value = ''
  mengklaim.value = m.assignmentId
  try {
    if (!m.sudahKlaim) {
      await $fetch('/api/cbt/susulan-tambahan-klaim', {
        method: 'POST',
        body: { nis: sesi.nis, token: sesi.token, grade: sesi.grade, slotId: slot.slotId, assignmentId: m.assignmentId }
      })
      m.sudahKlaim = true
    }
    // Jadwal disegarkan agar jendela susulan + status terbuka terbaca, lalu
    // masuk lewat alur ujian yang sama seperti jadwal reguler.
    await siswa.muatJadwal(true)
    const ujian = siswa.state.value.ujian.find(u => u.id === m.examId)
      ?? props.ujian.find(u => u.id === m.examId)
    if (ujian) emit('buka', ujian)
    else galat.value = 'Ujian tidak ditemukan di jadwalmu. Muat ulang halaman, lalu coba lagi.'
  } catch (e: any) {
    galat.value = e?.data?.statusMessage || e?.statusMessage || 'Gagal masuk susulan tambahan. Coba lagi sebentar lagi.'
  } finally { mengklaim.value = '' }
}
</script>

<template>
  <section v-if="tampil" class="bg-white border border-blue-200/90 rounded-3xl overflow-hidden shadow-sm">
    <div class="px-5 py-3 bg-gradient-to-r from-blue-50 to-slate-50 border-b border-blue-100">
      <h3 class="text-sm sm:text-base font-black text-slate-900 tracking-tight">Ujian Susulan Tambahan</h3>
      <p class="text-[11px] sm:text-xs font-semibold text-slate-500 mt-0.5">
        Mapel tiap jam ditentukan panitia. Kamu hanya masuk jam yang mapelnya belum kamu tuntaskan; jawaban dilanjutkan.
      </p>
    </div>
    <div class="divide-y divide-slate-100">
      <div v-for="slot in slots" :key="slot.slotId" class="p-4 sm:p-5">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-mono font-bold text-xs">
            Jam {{ slot.jam }} · {{ hariPanjang(slot.mulai) }}, {{ jamWib(slot.mulai) }} – {{ jamWib(slot.selesai) }} WIB
          </span>
          <span
            class="shrink-0 text-[11px] font-extrabold px-3 py-1 rounded-full border"
            :class="keadaan(slot) === 'berlangsung'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-slate-50 border-slate-200 text-slate-500'"
          >{{ labelKeadaan(slot) }}</span>
        </div>
        <p v-if="slot.pengawas" class="text-[11px] font-semibold text-slate-500 mt-1.5">Pengawas standby: {{ slot.pengawas }}</p>

        <ul class="mt-2.5 space-y-2">
          <li
            v-for="m in slot.mapel" :key="m.assignmentId"
            class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/90 px-3.5 py-3"
            :class="!m.stat.eligible && !m.sudahKlaim ? 'opacity-65 bg-slate-50' : 'bg-white'"
          >
            <div class="min-w-0">
              <b class="block break-words text-sm font-black text-slate-900">{{ m.mapel }}</b>
              <span class="block break-words text-xs font-semibold" :class="m.stat.eligible || m.sudahKlaim ? 'text-[#B54708]' : 'text-emerald-700'">
                {{ m.sudahKlaim ? 'Sudah kamu ambil di jam ini' : m.stat.label }}
              </span>
            </div>
            <button
              v-if="m.stat.eligible || m.sudahKlaim"
              type="button"
              :disabled="!bisaMasuk(slot, m) || mengklaim === m.assignmentId"
              class="shrink-0 rounded-xl bg-merek-600 px-4 py-2 text-xs font-black text-white shadow-sm transition-all enabled:hover:bg-merek-700 enabled:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              @click="masuk(slot, m)"
            >
              {{ mengklaim === m.assignmentId ? 'Membuka…' : keadaan(slot) === 'berlangsung' ? 'Masuk Ujian' : 'Belum mulai' }}
            </button>
          </li>
        </ul>
      </div>
    </div>
    <p v-if="galat" class="mx-4 mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{{ galat }}</p>
    <p class="px-5 pb-4 text-[11px] font-medium text-slate-400">
      Tidak terikat ruang. Anti-cheat tetap berlaku; bila terkunci, minta kode buka ke pengawas standby jam ini.
    </p>
  </section>
</template>
