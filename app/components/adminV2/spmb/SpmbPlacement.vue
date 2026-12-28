<script setup lang="ts">
import { computed, onMounted, ref, watch, watchEffect } from 'vue'
import PaginationSpmb from '~/components/adminV2/spmb/flow/PaginationSpmb.vue'
import { usePaginasiSpmb } from '~/composables/usePaginasiSpmb'
import { jenjangKeyDari, type SpmbJenjangKey } from '~/composables/useSpmbAdmin'

// Penempatan Kelas: siswa yang sudah dicatat sebagai Siswa SPMB (Langkah 5) ditampung tanpa kelas,
// lalu kapan saja dicentang beberapa sekaligus dan dipindahkan ke kelas asli Manajemen Kelas.
const props = defineProps<{ jenjang: SpmbJenjangKey }>()
const emit = defineEmits<{ toast: [pesan: string, tipe?: 'success' | 'failed'] }>()

// Sama dengan NAMA_KELAS di server/api/admin/spmb/flow/penempatan.post.ts (penampung Siswa SPMB).
const KELAS_SPMB = 'SPMB 2027/2028'

interface Baris { id: string, nama: string, jurusan: string, studentId: string, nis: string, classId: string }
interface Kelas { id: string, name: string, academic_year: string | null }

const supabase = useSupabaseClient()
const baris = ref<Baris[]>([])
const kelas = ref<Kelas[]>([])
const belumDicatat = ref(0)
const memuat = ref(false)
const menyimpan = ref(false)
const terpilih = ref<Set<string>>(new Set())
const tujuan = ref('')

const namaKelas = computed(() => new Map(kelas.value.map(k => [k.id, k.name])))
const pg = usePaginasiSpmb(() => baris.value, () => [props.jenjang])
const kotakHalaman = ref<HTMLInputElement | null>(null)
const halamanTerpilih = computed(() => pg.barisHalaman.value.filter(b => terpilih.value.has(b.id)).length)
watchEffect(() => {
  if (kotakHalaman.value) kotakHalaman.value.indeterminate = halamanTerpilih.value > 0 && halamanTerpilih.value < pg.barisHalaman.value.length
})
const toggleHalaman = (on: boolean) => pg.barisHalaman.value.forEach(b => toggle(b.id, on))

async function muat() {
  memuat.value = true
  try {
    const [{ data: regs }, { data: kls }] = await Promise.all([
      supabase.from('spmb_registrations').select('id, s_nama, jurusan, jenjang, student_id, keputusan_tes').is('deleted_at', null),
      supabase.from('classes').select('id, name, academic_year').eq('grade', props.jenjang).eq('active', true).neq('name', KELAS_SPMB).order('name')
    ])
    const milik = ((regs || []) as any[]).filter(r => jenjangKeyDari(r) === props.jenjang)
    belumDicatat.value = milik.filter(r => !r.student_id && r.keputusan_tes === 'Lulus').length
    const tercatat = milik.filter(r => r.student_id)
    const { data: siswa } = tercatat.length
      ? await supabase.from('students').select('id, nis, class_id').in('id', tercatat.map(r => r.student_id))
      : { data: [] }
    const peta = new Map(((siswa || []) as any[]).map(s => [s.id, s]))
    baris.value = tercatat
      .map(r => ({ id: r.id, nama: r.s_nama, jurusan: r.jurusan || '', studentId: r.student_id, nis: peta.get(r.student_id)?.nis || '', classId: peta.get(r.student_id)?.class_id || '' }))
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
    kelas.value = (kls || []) as Kelas[]
    terpilih.value = new Set([...terpilih.value].filter(id => baris.value.some(b => b.id === id)))
  } finally {
    memuat.value = false
  }
}

function toggle(id: string, on: boolean) {
  const s = new Set(terpilih.value)
  if (on) s.add(id)
  else s.delete(id)
  terpilih.value = s
}

async function pindahkan() {
  const pilih = baris.value.filter(b => terpilih.value.has(b.id))
  if (!pilih.length) return emit('toast', 'Centang dulu siswa yang akan dipindahkan.', 'failed')
  const k = kelas.value.find(x => x.id === tujuan.value) || null
  menyimpan.value = true
  try {
    const { error } = await supabase.from('students').update({ class_id: k?.id ?? null } as never).in('id', pilih.map(b => b.studentId))
    if (error) return emit('toast', `Gagal memindahkan siswa: ${error.message}`, 'failed')
    // Nama kelas di data pendaftaran ikut diperbarui agar panel SPMB lain tetap sinkron.
    await supabase.from('spmb_registrations').update({ kelas: k?.name ?? KELAS_SPMB } as never).in('id', pilih.map(b => b.id))
    emit('toast', k ? `${pilih.length} siswa dipindahkan ke kelas ${k.name}.` : `${pilih.length} siswa dikembalikan ke Siswa SPMB (tanpa kelas).`)
    terpilih.value = new Set()
    await muat()
  } finally {
    menyimpan.value = false
  }
}

onMounted(muat)
watch(() => props.jenjang, () => { terpilih.value = new Set(); tujuan.value = ''; void muat() })
</script>

<template>
  <section class="mt-4 rounded-2xl border border-[#E7EBF2] bg-white">
    <div class="flex flex-col gap-3 border-b border-[#EFF2F7] p-4 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <h3 class="font-semibold text-[#101828]">Siswa SPMB <span class="font-normal text-[#667085]">({{ baris.length }})</span></h3>
        <p class="mt-0.5 text-xs text-[#667085]">Centang siswa, pilih kelas tujuan, lalu klik Pindahkan. Bisa dilakukan kapan saja dan diubah lagi.</p>
      </div>
      <div class="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div class="min-w-0 sm:w-72">
          <label for="kelas-tujuan" class="block text-xs font-medium text-[#667085]">Kelas tujuan</label>
          <select id="kelas-tujuan" v-model="tujuan" class="mt-1 min-h-11 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 text-sm">
            <option value="">Siswa SPMB (tanpa kelas)</option>
            <option v-for="k in kelas" :key="k.id" :value="k.id">{{ k.name }}{{ k.academic_year ? ` · ${k.academic_year}` : '' }}</option>
          </select>
        </div>
        <button type="button" :disabled="!terpilih.size || menyimpan" class="min-h-11 rounded-lg bg-[#1B5FD9] px-4 text-sm font-medium text-white transition hover:bg-[#164DB0] disabled:opacity-50" @click="pindahkan">
          {{ menyimpan ? 'Memindahkan…' : `Pindahkan${terpilih.size ? ` (${terpilih.size})` : ''}` }}
        </button>
      </div>
    </div>

    <div class="overflow-x-auto">
      <table class="tabel-kartu w-full min-w-[560px] text-left text-sm">
        <thead>
          <tr class="border-b border-[#EFF2F7] text-xs text-[#667085]">
            <th class="w-12 px-4 py-2.5 font-medium"><input ref="kotakHalaman" type="checkbox" class="h-5 w-5 accent-[#1B5FD9]" aria-label="Pilih semua di halaman ini" :checked="pg.barisHalaman.length > 0 && halamanTerpilih === pg.barisHalaman.length" @change="toggleHalaman(($event.target as HTMLInputElement).checked)"></th>
            <th class="px-2 py-2.5 font-medium">Siswa</th>
            <th class="px-2 py-2.5 font-medium">{{ jenjang === 'SMK' ? 'Jurusan' : 'Minat' }}</th>
            <th class="px-2 py-2.5 font-medium">NIS</th>
            <th class="px-4 py-2.5 font-medium">Kelas</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="b in pg.barisHalaman" :key="b.id" class="border-b border-[#F5F7FA]" :class="terpilih.has(b.id) ? 'bg-[#F5F8FF]' : ''">
            <td class="px-4 py-3"><input type="checkbox" class="h-5 w-5 accent-[#1B5FD9]" :aria-label="`Pilih ${b.nama}`" :checked="terpilih.has(b.id)" @change="toggle(b.id, ($event.target as HTMLInputElement).checked)"></td>
            <td data-label="Siswa" class="px-2 py-3">
              <span class="font-medium text-[#101828]">{{ b.nama }}</span>
              <span class="block text-xs text-[#98A2B3]">{{ b.id }}</span>
            </td>
            <td :data-label="jenjang === 'SMK' ? 'Jurusan' : 'Minat'" class="px-2 py-3 text-[#475467]">{{ b.jurusan || '–' }}</td>
            <td data-label="NIS" class="px-2 py-3 font-mono text-[13px] text-[#475467]">{{ b.nis || '–' }}</td>
            <td data-label="Kelas" class="px-4 py-3">
              <span v-if="namaKelas.get(b.classId)" class="whitespace-nowrap rounded-full bg-[#EEF3FC] px-2.5 py-0.5 text-xs font-medium text-[#1B5FD9]">{{ namaKelas.get(b.classId) }}</span>
              <span v-else class="whitespace-nowrap rounded-full bg-[#F2F4F7] px-2.5 py-0.5 text-xs font-medium text-[#475467]">Siswa SPMB</span>
            </td>
          </tr>
          <tr v-if="!pg.barisHalaman.length">
            <td colspan="5" class="px-4 py-8 text-center text-[#667085]">{{ memuat ? 'Memuat Siswa SPMB…' : `Belum ada Siswa SPMB ${jenjang}.` }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="px-4 pb-4">
      <PaginationSpmb v-model:halaman="pg.halaman" v-model:per-halaman="pg.perHalaman" :total="baris.length" />
    </div>

    <p v-if="belumDicatat" class="border-t border-[#EFF2F7] px-4 py-3 text-xs text-[#93370D]">{{ belumDicatat }} siswa sudah Lulus tapi belum dicatat sebagai Siswa SPMB — catat dulu di tab Tes &amp; Kelulusan, Langkah 5.</p>
  </section>
</template>
