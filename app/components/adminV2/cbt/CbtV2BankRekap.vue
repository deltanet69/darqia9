<script setup lang="ts">
// Rekap untuk Superadmin: berapa bank soal per guru & per mapel (hanya mapel yang berjadwal di kelas jenjang ini),
// plus tombol alert ke guru yang belum menyusun. Alert tampil di dashboard guru & halaman Bank Soal (CbtV2BankAlertGuru).
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { GradeType, BankPackage } from './cbtV2Data'
import type { AssessmentSource, CbtTeacher, CbtSubject } from '~/composables/useAdminCbtData'
import { MUHADOROH } from '~/composables/raportSmk'

const props = defineProps<{
  grade: GradeType
  source: AssessmentSource
  packages: BankPackage[]
  classes: { id: string, name: string, grade: string }[]
  subjects: CbtSubject[]
  teachers: CbtTeacher[]
  classSubjects: { class_id: string, subject_id: string, teacher_id?: string | null }[]
}>()
const emit = defineEmits<{ (e: 'toast', msg: string): void }>()

const client = useSupabaseClient()
const label = computed(() => props.source === 'ujian_harian' ? 'LMS' : 'CBT')
const tab = useQueryRef('rekapTab', 'guru', ['guru', 'mapel'] as const)
const hanyaKosong = ref(false)
const urut = ref<'sedikit' | 'banyak'>('sedikit')
const mengirim = ref(false)
const buka = ref(false)
const akar = ref<HTMLElement | null>(null)
const tutupLuar = (e: Event) => { if (buka.value && !akar.value?.contains(e.target as Node)) buka.value = false }
const tutupEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') buka.value = false }
onMounted(() => { document.addEventListener('pointerdown', tutupLuar); document.addEventListener('keydown', tutupEsc) })
onBeforeUnmount(() => { document.removeEventListener('pointerdown', tutupLuar); document.removeEventListener('keydown', tutupEsc) })

const jadwal = computed(() => {
  const kelas = new Set(props.classes.filter(c => c.grade === props.grade).map(c => c.id))
  // Muhadoroh tidak punya ujian, jadi tidak perlu bank soal.
  return props.classSubjects.filter(j => kelas.has(j.class_id) && namaMapel(j.subject_id).trim().toLowerCase() !== MUHADOROH.toLowerCase())
})
const namaMapel = (id: string) => props.subjects.find(s => s.id === id)?.name ?? '-'
const namaKelas = (id: string) => props.classes.find(c => c.id === id)?.name ?? '-'
const urutkan = <T extends { jumlah: number, nama: string, kosong: boolean }>(rows: T[]) => rows
  .filter(r => !hanyaKosong.value || r.kosong)
  .sort((a, b) => (urut.value === 'sedikit' ? a.jumlah - b.jumlah : b.jumlah - a.jumlah) || a.nama.localeCompare(b.nama, 'id', { numeric: true }))

// Rekap per mapel per kelas: kelas 7.4 tetap terdeteksi kosong walau 7.1–7.3 sudah punya bank soal mapel yang sama.
const semuaMapel = computed(() => {
  const guruPerPasangan = new Map<string, { subjectId: string, classId: string, guru: Set<string> }>()
  for (const j of jadwal.value) {
    const key = `${j.subject_id}|${j.class_id}`
    const row = guruPerPasangan.get(key) ?? { subjectId: j.subject_id, classId: j.class_id, guru: new Set<string>() }
    if (j.teacher_id) row.guru.add(j.teacher_id)
    guruPerPasangan.set(key, row)
  }
  return [...guruPerPasangan].map(([id, r]) => {
    const jumlah = props.packages.filter(p => p.subjectId === r.subjectId && p.classId === r.classId).length
    return {
      id,
      nama: `${namaMapel(r.subjectId)} · ${namaKelas(r.classId)}`,
      guruIds: [...r.guru],
      guru: [...r.guru].map(g => props.teachers.find(t => t.id === g)?.name).filter(Boolean) as string[],
      jumlah,
      kosong: jumlah === 0
    }
  })
})
const barisMapel = computed(() => urutkan([...semuaMapel.value]))

const semuaGuru = computed(() => {
  const mapelPerGuru = new Map<string, Set<string>>()
  for (const j of jadwal.value) {
    if (!j.teacher_id) continue
    mapelPerGuru.set(j.teacher_id, (mapelPerGuru.get(j.teacher_id) ?? new Set()).add(j.subject_id))
  }
  return props.teachers.filter(t => mapelPerGuru.has(t.id)).map((t) => {
    const kurang = semuaMapel.value.filter(m => m.kosong && m.guruIds.includes(t.id)).map(m => m.nama)
    return {
      id: t.id,
      nama: t.name,
      mapel: [...mapelPerGuru.get(t.id)!].map(namaMapel).sort(),
      kurang,
      // Bank lama tanpa owner_teacher_id dicocokkan lewat nama penyusun.
      jumlah: props.packages.filter(p => p.ownerTeacherId === t.id || (!p.ownerTeacherId && p.teacherName?.trim().toLowerCase() === t.name.trim().toLowerCase())).length,
      kosong: kurang.length > 0
    }
  })
})
const barisGuru = computed(() => urutkan([...semuaGuru.value]))

const kirim = async (teacherIds: string[], pesanUntuk: (teacherId: string) => string) => {
  if (!teacherIds.length || mengirim.value) return
  mengirim.value = true
  const { error } = await client.from('bank_soal_alert').upsert(
    teacherIds.map(teacher_id => ({ teacher_id, source: props.source, pesan: pesanUntuk(teacher_id), created_at: new Date().toISOString(), dibaca_at: null })),
    { onConflict: 'teacher_id,source' }
  )
  mengirim.value = false
  emit('toast', error ? `Alert gagal dikirim: ${error.message}` : `Alert dikirim ke ${teacherIds.length} guru.`)
}
const pesanGuru = (g: { kurang: string[] }) => `Anda belum memiliki Bank Soal ${label.value}. Mohon segera buat bank soal untuk: ${g.kurang.join(', ')}.`
const kirimGuru = (g: (typeof barisGuru.value)[number]) => kirim([g.id], () => pesanGuru(g))
const kirimSemuaGuru = () => {
  const kosong = semuaGuru.value.filter(g => g.kosong)
  void kirim(kosong.map(g => g.id), id => pesanGuru(kosong.find(g => g.id === id)!))
}
const kirimMapel = (m: (typeof barisMapel.value)[number]) => kirim(m.guruIds, () => `Bank Soal ${label.value} untuk mapel ${m.nama} belum ada. Mohon segera dibuat.`)
const jumlahGuruKosong = computed(() => semuaGuru.value.filter(g => g.kosong).length)
const jumlahMapelKosong = computed(() => semuaMapel.value.filter(m => m.kosong).length)
const kelasJumlah = (kosong: boolean) => kosong ? 'bg-[#FDECEA] text-[#B42318]' : 'bg-[#ECFDF3] text-[#027A48]'
</script>

<template>
  <div ref="akar" class="relative">
    <button type="button" class="relative min-h-11 rounded-xl border border-[#E7EBF2] bg-white px-3 text-xs font-bold text-[#344054] inline-flex items-center gap-2" aria-haspopup="true" :aria-expanded="buka" @click="buka = !buka">
      Rekap Guru &amp; Mapel
      <span v-if="jumlahGuruKosong || jumlahMapelKosong" class="rounded-full bg-[#B42318] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white" :title="`${jumlahGuruKosong} guru dan ${jumlahMapelKosong} mapel belum punya bank soal`">{{ jumlahGuruKosong + jumlahMapelKosong }}</span>
      <span class="text-[10px] text-[#98A2B3] transition-transform" :class="buka ? 'rotate-180' : ''" aria-hidden="true">&#9662;</span>
    </button>

    <div v-if="buka" class="absolute left-0 z-30 mt-2 w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-[#E7EBF2] bg-white shadow-xl sm:left-auto sm:right-0">
      <div class="flex items-center justify-between gap-2 border-b border-[#EFF2F7] p-2">
        <div class="flex gap-1 rounded-xl bg-[#EDF1F7] p-1" role="tablist" aria-label="Rekap bank soal">
          <button type="button" role="tab" :aria-selected="tab === 'guru'" class="min-h-9 rounded-[10px] px-3 text-xs font-bold transition" :class="tab === 'guru' ? 'bg-white text-[#0A2A5C] shadow-sm' : 'text-[#667085]'" @click="tab = 'guru'">Guru <span v-if="jumlahGuruKosong" class="text-[#B42318]">({{ jumlahGuruKosong }})</span></button>
          <button type="button" role="tab" :aria-selected="tab === 'mapel'" class="min-h-9 rounded-[10px] px-3 text-xs font-bold transition" :class="tab === 'mapel' ? 'bg-white text-[#0A2A5C] shadow-sm' : 'text-[#667085]'" @click="tab = 'mapel'">Mapel <span v-if="jumlahMapelKosong" class="text-[#B42318]">({{ jumlahMapelKosong }})</span></button>
        </div>
        <select v-model="urut" aria-label="Urutan rekap" class="min-h-9 rounded-lg border border-[#E7EBF2] bg-white px-2 text-xs font-semibold">
          <option value="sedikit">Tersedikit dulu</option>
          <option value="banyak">Terbanyak dulu</option>
        </select>
      </div>

      <ul class="max-h-72 divide-y divide-[#EFF2F7] overflow-y-auto">
        <template v-if="tab === 'guru'">
          <li v-for="g in barisGuru" :key="g.id" class="flex items-center gap-2.5 px-3 py-2">
            <span class="inline-flex min-w-14 shrink-0 justify-center rounded-md px-1.5 py-0.5 text-[11px] font-bold" :class="kelasJumlah(g.kosong)">{{ g.kosong ? `Kurang ${g.kurang.length}` : g.jumlah }}</span>
            <div class="min-w-0 flex-1">
              <b class="block truncate text-xs text-[#101828]">{{ g.nama }}</b>
              <span class="block truncate text-[11px]" :class="g.kosong ? 'text-[#B42318]' : 'text-[#667085]'" :title="g.kosong ? g.kurang.join(', ') : ''">{{ g.kosong ? `Belum ada: ${g.kurang.join(', ')}` : g.mapel.join(', ') }}</span>
            </div>
            <button v-if="g.kosong" type="button" class="min-h-9 shrink-0 rounded-lg border border-[#F8D3CE] px-2.5 text-xs font-bold text-[#B42318] disabled:opacity-50" :disabled="mengirim" @click="kirimGuru(g)">Kirim alert</button>
          </li>
          <li v-if="!barisGuru.length" class="px-3 py-6 text-center text-xs text-[#667085]">Tidak ada guru yang cocok.</li>
        </template>
        <template v-else>
          <li v-for="m in barisMapel" :key="m.id" class="flex items-center gap-2.5 px-3 py-2">
            <span class="inline-flex min-w-14 shrink-0 justify-center rounded-md px-1.5 py-0.5 text-[11px] font-bold" :class="kelasJumlah(m.kosong)">{{ m.jumlah || 'Belum ada' }}</span>
            <div class="min-w-0 flex-1">
              <b class="block truncate text-xs text-[#101828]">{{ m.nama }}</b>
              <span class="block truncate text-[11px] text-[#667085]">{{ m.guru.join(', ') || 'Belum ada guru pengampu di jadwal' }}</span>
            </div>
            <button v-if="m.kosong && m.guruIds.length" type="button" class="min-h-9 shrink-0 rounded-lg border border-[#F8D3CE] px-2.5 text-xs font-bold text-[#B42318] disabled:opacity-50" :disabled="mengirim" @click="kirimMapel(m)">Kirim alert</button>
          </li>
          <li v-if="!barisMapel.length" class="px-3 py-6 text-center text-xs text-[#667085]">Tidak ada mapel yang cocok.</li>
        </template>
      </ul>

      <div class="flex items-center justify-between gap-2 border-t border-[#EFF2F7] p-2">
        <label class="inline-flex min-h-9 cursor-pointer items-center gap-2 text-xs font-semibold text-[#344054]">
          <input v-model="hanyaKosong" type="checkbox" class="h-4 w-4 accent-[#B42318]"> Hanya yang belum punya
        </label>
        <button v-if="tab === 'guru'" type="button" class="min-h-9 rounded-lg bg-[#B42318] px-3 text-xs font-bold text-white disabled:bg-[#98A2B3]" :disabled="!jumlahGuruKosong || mengirim" @click="kirimSemuaGuru">Alert {{ jumlahGuruKosong }} guru</button>
      </div>
    </div>
  </div>
</template>
