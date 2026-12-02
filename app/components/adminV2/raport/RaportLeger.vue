<script setup lang="ts">
import { computed, ref } from 'vue'
import { kolomLeger, opsiKeputusan, persenHari, type RaportSiswa } from '~/composables/raportCore'

// Leger satu rombel, susunan kolom mengikuti tab Legger Master Data SMK:
// nilai raport per mapel, Jumlah, Rata-rata, Rangking, Ekskul, Absensi, Ket. Naik/Lulus (diisi di semester genap).
const props = defineProps<{
  students: RaportSiswa[]
  grade: 'SMP' | 'SMK'
  semester: 1 | 2
  academicYear: string
  className: string
}>()
const emit = defineEmits<{ toast: [pesan: string] }>()

const supabase = useSupabaseClient()
const rbac = useRbac()
const bolehUbah = computed(() => rbac.adalahSuperadmin.value || (rbac.penegakanAktif.value ? rbac.bisaSaya('Raport Siswa', 'ubah') : true))

const kolom = computed(() => kolomLeger(props.students, props.grade))
const urut = computed(() => [...props.students].sort((a, b) => a.name.localeCompare(b.name)))
const opsi = computed(() => opsiKeputusan(props.className))
const persen = (hari: number, s: RaportSiswa) => { const p = persenHari(hari, s.hariEfektif); return p === null ? '-' : `${p}%` }
const nilaiMapel = (s: RaportSiswa, bukuId: string) => s.mapel.find(m => m.bukuId === bukuId)?.nilai ?? null

const menyimpan = ref('')
const ubahKeputusan = async (s: RaportSiswa, nilai: string) => {
  const lama = s.keputusan
  s.keputusan = nilai
  menyimpan.value = s.id
  const r = nilai
    ? await supabase.from('raport_keputusan' as any).upsert({ student_id: s.id, tahun_ajaran: props.academicYear, keputusan: nilai })
    : await supabase.from('raport_keputusan' as any).delete().eq('student_id', s.id).eq('tahun_ajaran', props.academicYear)
  menyimpan.value = ''
  if (r.error) {
    s.keputusan = lama
    emit('toast', /raport_keputusan/.test(r.error.message)
      ? 'Tabel keputusan belum ada. Jalankan migrasi 0126_raport_keputusan.sql di Supabase.'
      : 'Keputusan gagal disimpan: ' + r.error.message)
    return
  }
  emit('toast', `Keputusan ${s.name} tersimpan.`)
}
</script>

<template>
  <div class="bg-white border border-[#E7EBF2] rounded-3xl shadow-xs overflow-hidden">
    <div class="px-4 py-3.5 sm:px-5 border-b border-[#F1F5F9]">
      <h3 class="text-sm font-extrabold text-[#101828]">Leger Rombel {{ className }}</h3>
      <p class="text-xs text-[#667085] mt-0.5">
        Semester {{ semester === 1 ? 'Ganjil' : 'Genap' }} &bull; T.A {{ academicYear }} &bull;
        {{ grade === 'SMK' ? 'Nilai katrol yang dibulatkan' : 'Nilai asli' }} per mata pelajaran &bull; Absensi dari 120 hari efektif
      </p>
      <p v-if="semester === 1" class="text-xs text-[#667085] mt-0.5">Ket. Naik/Lulus diisi pada semester genap.</p>
    </div>

    <p v-if="!students.length" class="py-12 text-center text-xs text-[#98A2B3] font-medium">Belum ada siswa di rombel ini.</p>

    <div v-else class="overflow-x-auto">
      <table class="leger text-xs text-[#344054]">
        <thead>
          <tr>
            <th rowspan="2">No</th>
            <th rowspan="2">NIS</th>
            <th rowspan="2">NISN</th>
            <th rowspan="2" class="text-left">Nama Siswa</th>
            <th :colspan="kolom.length || 1">Mata Pelajaran</th>
            <th rowspan="2" class="tegak"><span>Jumlah</span></th>
            <th rowspan="2" class="tegak"><span>Rata-rata</span></th>
            <th rowspan="2" class="tegak"><span>Rangking</span></th>
            <th rowspan="2" class="text-left">Ekskul</th>
            <th colspan="3">Absensi</th>
            <th v-if="semester === 2" rowspan="2">Ket. Naik/Lulus</th>
          </tr>
          <tr>
            <th v-for="k in kolom" :key="k.bukuId" class="tegak" :title="`${k.nama} (KKM ${k.kkm})`"><span>{{ k.nama }}</span></th>
            <th v-if="!kolom.length">-</th>
            <th>S</th><th>I</th><th>A</th>
          </tr>
          <tr class="kkm">
            <td colspan="4" class="text-right">KKM</td>
            <td v-for="k in kolom" :key="k.bukuId">{{ k.kkm }}</td>
            <td v-if="!kolom.length" />
            <td colspan="3" /><td /><td colspan="3" />
            <td v-if="semester === 2" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="(s, i) in urut" :key="s.id">
            <td>{{ i + 1 }}</td>
            <td class="font-mono">{{ s.nis || '-' }}</td>
            <td class="font-mono">{{ s.nisn || '-' }}</td>
            <td class="text-left font-bold text-[#101828] whitespace-nowrap">{{ s.name }}</td>
            <td
              v-for="k in kolom" :key="k.bukuId"
              :class="nilaiMapel(s, k.bukuId) !== null && nilaiMapel(s, k.bukuId)! < k.kkm ? 'text-[#B42318] font-bold' : ''"
            >
              {{ nilaiMapel(s, k.bukuId) ?? '-' }}
            </td>
            <td v-if="!kolom.length">-</td>
            <td class="font-bold">{{ s.jumlah ?? '-' }}</td>
            <td class="font-bold text-[#1B5FD9]">{{ s.rataRata ?? '-' }}</td>
            <td>{{ s.peringkat ?? '-' }}</td>
            <td class="text-left whitespace-nowrap">
              <template v-if="s.ekskul.length">
                <span v-for="(e, j) in s.ekskul" :key="j" class="block">{{ e.nama }} ({{ e.nilai || '-' }})</span>
              </template>
              <template v-else>-</template>
            </td>
            <td>{{ persen(s.absen.sakit, s) }}</td>
            <td>{{ persen(s.absen.izin, s) }}</td>
            <td>{{ persen(s.absen.alpa, s) }}</td>
            <td v-if="semester === 2">
              <select
                :disabled="!bolehUbah || menyimpan === s.id"
                :aria-label="`Ket. Naik/Lulus ${s.name}`"
                class="px-2 py-1 text-xs font-bold bg-white border border-[#E2E8F0] rounded-lg text-[#344054] focus:outline-none focus:border-[#1B5FD9] cursor-pointer disabled:opacity-60"
                @change="ubahKeputusan(s, ($event.target as HTMLSelectElement).value)"
              >
                <option value="" :selected="!s.keputusan">Belum diputuskan</option>
                <option v-for="o in opsi" :key="o" :value="o" :selected="s.keputusan === o">{{ o }}</option>
              </select>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.leger { border-collapse: collapse; min-width: 100%; }
.leger th, .leger td { border: 1px solid #E7EBF2; padding: 6px 8px; text-align: center; font-variant-numeric: tabular-nums; }
.leger thead th { background: #F8FAFC; color: #475467; font-weight: 700; font-size: 10.5px; }
.leger .kkm td { background: #F8FAFC; font-weight: 700; color: #475467; }
.leger .tegak { vertical-align: bottom; padding: 8px 4px; }
.leger .tegak span { writing-mode: vertical-rl; transform: rotate(180deg); display: inline-block; max-height: 160px; white-space: normal; line-height: 1.2; text-align: left; }
.leger tbody tr:hover td { background: #F8FAFC; }
</style>
