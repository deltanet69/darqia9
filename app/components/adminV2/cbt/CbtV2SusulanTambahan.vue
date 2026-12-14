<script setup lang="ts">
import { computed, ref } from 'vue'
import AdminV2Icon from '../AdminV2Icon.vue'
import type { GradeType } from './cbtV2Data'
import { useAdminCbtData, type SesiSusulanTambahan } from '~/composables/useAdminCbtData'
import { validasiSlotSusulanTambahan, type SlotSusulanTambahan } from '~/utils/cbtSusulan'

// Ujian Susulan Tambahan (0157): Senin & Selasa Jam 1/2/3. Panitia menentukan
// mapel di tiap jam supaya rapih dan terstruktur; siswa tidak memilih mapel
// sendiri. Tanpa pilih ruang/kelas/siswa: yang masuk di jam itu otomatis siswa
// yang belum tuntas di mapel slot tersebut (klaim saat slot berlangsung).
const props = defineProps<{ grade: GradeType, sesiAwal?: SesiSusulanTambahan | null }>()
const emit = defineEmits<{ (e: 'close'): void, (e: 'toast', msg: string): void, (e: 'saved'): void }>()
const cbtData = useAdminCbtData('cbt')

interface SlotForm {
  id?: string
  jam: number
  mulai: string
  selesai: string
  supervisorId: string
  subjectIds: string[]
  tambahMapel: string
}
interface HariForm { tanggal: string, slots: SlotForm[] }

const tanggalLokal = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
const jamLokal = (iso: string) => {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
// Senin terdekat (hari ini bila Senin), Selasa = Senin + 1.
const seninTerdekat = () => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  const geser = (8 - d.getDay()) % 7
  d.setDate(d.getDate() + geser)
  return d
}
const slotBawaan = (): SlotForm[] => [
  { jam: 1, mulai: '07:30', selesai: '09:00', supervisorId: '', subjectIds: [], tambahMapel: '' },
  { jam: 2, mulai: '09:15', selesai: '10:45', supervisorId: '', subjectIds: [], tambahMapel: '' },
  { jam: 3, mulai: '11:00', selesai: '12:30', supervisorId: '', subjectIds: [], tambahMapel: '' }
]

const nama = ref(props.sesiAwal?.nama ?? 'Susulan Tambahan — Senin & Selasa')
const hariAktif = ref<0 | 1>(0)
const menyimpan = ref(false)
const galat = ref('')

const buatHariAwal = (): HariForm[] => {
  const senin = seninTerdekat()
  const selasa = new Date(senin); selasa.setDate(selasa.getDate() + 1)
  const hari: HariForm[] = [
    { tanggal: tanggalLokal(senin), slots: slotBawaan() },
    { tanggal: tanggalLokal(selasa), slots: slotBawaan() }
  ]
  if (props.sesiAwal?.slots.length) {
    const urut = [...props.sesiAwal.slots].sort((a, b) => Date.parse(a.mulai) - Date.parse(b.mulai))
    const tanggalUnik = [...new Set(urut.map(sl => tanggalLokal(new Date(sl.mulai))))]
    tanggalUnik.slice(0, 2).forEach((tgl, i) => { hari[i].tanggal = tgl })
    for (const sl of urut) {
      const idx = tanggalUnik.indexOf(tanggalLokal(new Date(sl.mulai)))
      if (idx < 0 || idx > 1) continue
      const target = hari[idx].slots.find(s => s.jam === sl.jam) ?? hari[idx].slots[0]
      target.id = sl.id
      target.mulai = jamLokal(sl.mulai)
      target.selesai = jamLokal(sl.selesai)
      target.supervisorId = sl.supervisorId ?? ''
      target.subjectIds = sl.subjects.map(s => s.id)
    }
  }
  return hari
}
const hari = ref<HariForm[]>(buatHariAwal())

const mapelOpsi = computed(() =>
  cbtData.subjects.value.filter(s => s.grade === props.grade)
    .sort((a, b) => a.name.localeCompare(b.name)))
const namaMapel = (id: string) => mapelOpsi.value.find(s => s.id === id)?.name
  ?? props.sesiAwal?.slots.flatMap(sl => sl.subjects).find(s => s.id === id)?.name ?? id
const pengawasOpsi = computed(() => {
  const cocok = cbtData.teachers.value.filter(t => t.grade === props.grade || t.grade === 'Yayasan')
  return (cocok.length > 1 ? cocok : cbtData.teachers.value)
    .slice().sort((a, b) => a.name.localeCompare(b.name))
})

const tambahMapel = (slot: SlotForm) => {
  if (slot.tambahMapel && !slot.subjectIds.includes(slot.tambahMapel)) slot.subjectIds.push(slot.tambahMapel)
  slot.tambahMapel = ''
}
const hapusMapel = (slot: SlotForm, id: string) => {
  slot.subjectIds = slot.subjectIds.filter(x => x !== id)
}
const salinSeninKeSelasa = () => {
  hari.value[1].slots = hari.value[0].slots.map(s => ({
    jam: s.jam, mulai: s.mulai, selesai: s.selesai,
    supervisorId: s.supervisorId, subjectIds: [...s.subjectIds], tambahMapel: ''
  }))
  hariAktif.value = 1
}

const payloadSlots = (): SlotSusulanTambahan[] => hari.value.flatMap(h =>
  h.slots.map(s => ({
    id: s.id,
    jam: s.jam,
    mulai: new Date(`${h.tanggal}T${s.mulai}:00`).toISOString(),
    selesai: new Date(`${h.tanggal}T${s.selesai}:00`).toISOString(),
    supervisorId: s.supervisorId,
    subjectIds: [...s.subjectIds]
  })))

const simpan = async () => {
  galat.value = ''
  if (!nama.value.trim()) { galat.value = 'Nama sesi wajib diisi.'; return }
  if (hari.value.some(h => !h.tanggal)) { galat.value = 'Tanggal Senin dan Selasa wajib diisi.'; return }
  const slots = payloadSlots()
  const salah = validasiSlotSusulanTambahan(slots)
  if (salah) { galat.value = salah; return }
  menyimpan.value = true
  try {
    await cbtData.simpanSusulanTambahan({
      id: props.sesiAwal?.id ?? null, nama: nama.value.trim(), grade: props.grade, slots
    })
    emit('toast', props.sesiAwal
      ? 'Ujian Susulan Tambahan diperbarui.'
      : 'Ujian Susulan Tambahan tersimpan. Siswa yang belum tuntas di mapel tiap jam bisa masuk saat jam itu berlangsung.')
    emit('saved')
    emit('close')
  } catch (e) {
    galat.value = e instanceof Error ? e.message : 'Gagal menyimpan susulan tambahan.'
  } finally { menyimpan.value = false }
}
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-[110] flex items-start justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-xs"
      role="dialog" aria-modal="true" aria-label="Ujian Susulan Tambahan"
      @click.self="emit('close')" @keydown.esc="emit('close')"
    >
      <div class="my-6 w-full max-w-2xl rounded-3xl bg-white p-5 shadow-2xl sm:p-6">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h3 class="text-base font-bold text-slate-900">{{ sesiAwal ? 'Ubah' : 'Buat' }} Ujian Susulan Tambahan</h3>
            <p class="mt-1 text-xs leading-relaxed text-slate-500">
              Panitia menentukan <b>mapel di tiap jam</b> supaya rapih dan terstruktur — siswa tidak memilih mapel sendiri.
              <b>Tanpa pilih ruang, tanpa pilih kelas/siswa:</b> yang masuk di jam itu otomatis siswa yang belum tuntas di mapel tersebut.
            </p>
          </div>
          <button type="button" class="shrink-0 rounded-lg px-2 py-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Tutup" @click="emit('close')">
            <AdminV2Icon name="x" :size="16" />
          </button>
        </div>

        <label class="mt-4 block text-xs font-semibold text-slate-600">Nama sesi</label>
        <input v-model="nama" type="text" class="mt-1 min-h-11 w-full rounded-xl border border-[#E7EBF2] px-3 text-sm outline-none focus:border-[#1B5FD9]">

        <div class="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div class="flex rounded-full bg-slate-100 p-1" role="tablist" aria-label="Hari pelaksanaan">
            <button
              v-for="(label, i) in ['Senin', 'Selasa']" :key="label" type="button" role="tab"
              :aria-selected="hariAktif === i"
              class="rounded-full px-5 py-1.5 text-xs font-bold transition-colors cursor-pointer"
              :class="hariAktif === i ? 'bg-[#101828] text-white' : 'text-slate-500 hover:text-slate-800'"
              @click="hariAktif = i as 0 | 1"
            >{{ label }}</button>
          </div>
          <button
            v-if="hariAktif === 1" type="button"
            class="rounded-xl border border-[#E7EBF2] px-3 py-2 text-xs font-semibold text-[#1B5FD9] hover:bg-[#F3F5F9] cursor-pointer"
            @click="salinSeninKeSelasa"
          >Salin jadwal Senin ke Selasa</button>
        </div>

        <div v-for="(h, hi) in hari" v-show="hariAktif === hi" :key="hi" class="mt-3">
          <label class="block text-xs font-semibold text-slate-600">Tanggal {{ hi === 0 ? 'Senin' : 'Selasa' }}</label>
          <input v-model="h.tanggal" type="date" class="mt-1 min-h-11 w-full rounded-xl border border-[#E7EBF2] px-3 text-sm outline-none focus:border-[#1B5FD9] sm:w-56">

          <div v-for="slot in h.slots" :key="slot.jam" class="mt-3 rounded-2xl border border-[#E7EBF2] p-3.5">
            <div class="flex flex-wrap items-center gap-2">
              <b class="text-sm font-bold text-[#0A2A5C]">Jam {{ slot.jam }}</b>
              <span class="inline-flex items-center gap-1.5">
                <input v-model="slot.mulai" type="time" class="min-h-10 rounded-lg border border-[#E7EBF2] px-2 text-xs outline-none focus:border-[#1B5FD9]" :aria-label="`Jam mulai Jam ${slot.jam}`">
                <span class="text-xs text-slate-400">–</span>
                <input v-model="slot.selesai" type="time" class="min-h-10 rounded-lg border border-[#E7EBF2] px-2 text-xs outline-none focus:border-[#1B5FD9]" :aria-label="`Jam selesai Jam ${slot.jam}`">
              </span>
            </div>

            <label class="mt-3 block text-xs font-semibold text-slate-600">Mapel di jam ini (ditentukan panitia)</label>
            <div v-if="slot.subjectIds.length" class="mt-1.5 flex flex-wrap gap-1.5">
              <span
                v-for="id in slot.subjectIds" :key="id"
                class="inline-flex max-w-full items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 py-1 pl-3 pr-1.5 text-xs font-semibold text-[#12459B]"
              >
                <span class="break-words">{{ namaMapel(id) }}</span>
                <button type="button" class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-slate-400 hover:text-rose-600" :aria-label="`Hapus mapel ${namaMapel(id)}`" @click="hapusMapel(slot, id)">×</button>
              </span>
            </div>
            <div class="mt-1.5 flex gap-2">
              <select v-model="slot.tambahMapel" class="min-h-11 min-w-0 flex-1 rounded-xl border border-[#E7EBF2] px-3 text-xs outline-none focus:border-[#1B5FD9]" :aria-label="`Pilih mapel Jam ${slot.jam}`">
                <option value="">Pilih mapel…</option>
                <option v-for="s in mapelOpsi" :key="s.id" :value="s.id" :disabled="slot.subjectIds.includes(s.id)">{{ s.name }}</option>
              </select>
              <button type="button" class="shrink-0 rounded-xl border border-[#E7EBF2] px-3 text-xs font-semibold text-[#1B5FD9] hover:bg-[#F3F5F9] disabled:opacity-40 cursor-pointer" :disabled="!slot.tambahMapel" @click="tambahMapel(slot)">+ Tambah mapel</button>
            </div>

            <label class="mt-3 block text-xs font-semibold text-slate-600">Pengawas standby</label>
            <select v-model="slot.supervisorId" class="mt-1 min-h-11 w-full rounded-xl border border-[#E7EBF2] px-3 text-xs outline-none focus:border-[#1B5FD9]" :aria-label="`Pengawas standby Jam ${slot.jam}`">
              <option value="">Pilih pengawas standby…</option>
              <option v-for="t in pengawasOpsi" :key="t.id" :value="t.id">{{ t.name }}</option>
            </select>
          </div>
        </div>

        <p class="mt-3 text-[11px] leading-relaxed text-slate-400">
          Siswa masuk dari jadwal ujiannya saat jam berlangsung; jawaban dilanjutkan, anti-cheat tetap berlaku,
          dan pengawas standby bisa melihat kode buka kunci siswa di jamnya.
        </p>
        <p v-if="galat" class="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{{ galat }}</p>

        <div class="mt-4 flex justify-end gap-2">
          <button type="button" class="rounded-xl border border-[#E7EBF2] px-4 py-2 text-xs font-semibold text-[#344054] hover:bg-[#F3F5F9]" @click="emit('close')">Batal</button>
          <button
            type="button" :disabled="menyimpan"
            class="rounded-xl bg-[#101828] px-5 py-2 text-xs font-bold text-white hover:bg-black disabled:opacity-50"
            @click="simpan"
          >{{ menyimpan ? 'Menyimpan…' : 'Simpan Susulan Tambahan' }}</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
