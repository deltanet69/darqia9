<script setup lang="ts">
import { computed, ref } from 'vue'
import { jumlahEkskulPilihan, ketentuanSmk, kolomLeger, opsiKeputusan, pisahEkskul, peringkatRombel, persenHari, ringkasNilai, type RaportSiswa } from '~/composables/raportCore'

// Leger satu rombel, susunan kolom mengikuti tab Legger Master Data SMK:
// nilai raport per mapel, Jumlah, Rata-rata, Rangking, Ekskul, Absensi, Ket. Naik/Lulus (diisi di semester genap).
const props = defineProps<{
  students: RaportSiswa[]
  grade: 'SMP' | 'SMK'
  semester: 1 | 2
  academicYear: string
  className: string
  /** teachers.id wali kelas rombel ini (untuk izin ubah nilai manual). */
  waliId: string
}>()
const emit = defineEmits<{ toast: [pesan: string] }>()

const supabase = useSupabaseClient()
const rbac = useRbac()
const bolehUbah = computed(() => rbac.adalahSuperadmin.value || (rbac.penegakanAktif.value ? rbac.bisaSaya('Raport Siswa', 'ubah') : true))

// Nilai manual: hanya Superadmin dan wali kelas rombel ini (sama dengan aturan tabel raport_nilai_manual, 0127).
const bolehUbahNilai = computed(() => rbac.adalahSuperadmin.value || (!!props.waliId && rbac.state.value.subjekSaya === props.waliId))

const kolom = computed(() => kolomLeger(props.students, props.grade))
// Ekskul seperti tab Legger: kolom Muhadoroh (SMK) + Ekskul Pilihan 1..n (Nama Ekskul | Nilai), n mengikuti rombel.
const adaMuhadoroh = computed(() => props.grade === 'SMK')
const nPilihan = computed(() => jumlahEkskulPilihan(props.students, props.grade))
const ekskulSiswa = (s: RaportSiswa) => pisahEkskul(s.ekskul, props.grade)
// Warna nilai: >= nilai terendah tabel ketentuan SMK hijau, di bawahnya merah. SMP belum punya tabel -> pakai KKM.
const terendah = computed(() => props.grade === 'SMK' ? ketentuanSmk(props.className, props.semester)?.terendah ?? null : null)
// Rata-rata pakai batas yang sama; SMP (tanpa tabel) pakai KKM mapel pertama.
const batasRata = computed(() => terendah.value ?? kolom.value[0]?.kkm ?? 0)
const warnaNilai = (v: number | null, kkm: number) => v === null ? '' : v >= (terendah.value ?? kkm) ? 'aman' : 'kurang'
const urut = computed(() => [...props.students].sort((a, b) => a.name.localeCompare(b.name)))
const opsi = computed(() => opsiKeputusan(props.className))
const persen = (hari: number, s: RaportSiswa) => { const p = persenHari(hari, s.hariEfektif); return p === null ? '-' : `${p}%` }
const nilaiMapel = (s: RaportSiswa, bukuId: string) => s.mapel.find(m => m.bukuId === bukuId)?.nilai ?? null

const menyimpan = ref('')

const mapelSiswa = (s: RaportSiswa, bukuId: string) => s.mapel.find(m => m.bukuId === bukuId)
const ubahNilai = async (s: RaportSiswa, bukuId: string, el: HTMLInputElement) => {
  const m = mapelSiswa(s, bukuId)
  if (!m) return
  const teks = el.value.trim()
  // Kosong atau sama dengan nilai otomatis = kembali ke otomatis (baris manual dihapus).
  const baru = teks === '' ? null : Number(teks)
  if (baru !== null && (!Number.isInteger(baru) || baru < 0 || baru > 100)) {
    el.value = m.nilai === null ? '' : String(m.nilai)
    emit('toast', 'Nilai harus bilangan bulat 0 sampai 100.')
    return
  }
  const pakaiOtomatis = baru === null || baru === m.nilaiOtomatis
  if (pakaiOtomatis ? !m.manual : baru === m.nilai) { el.value = m.nilai === null ? '' : String(m.nilai); return }
  const kunci = `${s.id}:${bukuId}`
  menyimpan.value = kunci
  const r = pakaiOtomatis
    ? await supabase.from('raport_nilai_manual' as any).delete().eq('student_id', s.id).eq('buku_id', bukuId)
    : await supabase.from('raport_nilai_manual' as any).upsert({ student_id: s.id, buku_id: bukuId, nilai: baru })
  menyimpan.value = ''
  if (r.error) {
    el.value = m.nilai === null ? '' : String(m.nilai)
    emit('toast', /raport_nilai_manual/.test(r.error.message)
      ? 'Tabel nilai manual belum ada. Jalankan migrasi 0127_raport_nilai_manual.sql di Supabase.'
      : 'Nilai gagal disimpan: ' + r.error.message)
    return
  }
  m.manual = !pakaiOtomatis
  m.nilai = pakaiOtomatis ? m.nilaiOtomatis : baru
  ringkasNilai(s)
  peringkatRombel(props.students)
  emit('toast', pakaiOtomatis ? `Nilai ${m.mapel} ${s.name} kembali otomatis.` : `Nilai ${m.mapel} ${s.name} disimpan manual.`)
}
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
      <p class="text-xs text-[#667085] mt-0.5">
        Hijau: nilai {{ terendah !== null ? `di atas atau sama dengan nilai terendah (${terendah})` : 'mencapai KKM' }} &bull; Merah: di bawahnya.
      </p>
      <p v-if="bolehUbahNilai" class="text-xs text-[#667085] mt-0.5">
        Nilai bisa diubah manual (0–100). Kosongkan kolom untuk kembali ke nilai otomatis. Arahkan kursor ke sel untuk melihat nilai otomatisnya bila nilai diubah manual.
      </p>
    </div>

    <p v-if="!students.length" class="py-12 text-center text-xs text-[#98A2B3] font-medium">Belum ada siswa di rombel ini.</p>

    <div v-else class="overflow-x-auto">
      <table class="leger text-xs text-[#344054]">
        <thead>
          <tr>
            <th rowspan="2" class="kunci k-no">No</th>
            <th rowspan="2" class="kunci k-nis">NIS</th>
            <th rowspan="2" class="kunci k-nisn">NISN</th>
            <th rowspan="2" class="kunci k-nama text-left">Nama Siswa</th>
            <th :colspan="kolom.length || 1">Mata Pelajaran</th>
            <th rowspan="2" class="tegak"><span>Jumlah</span></th>
            <th rowspan="2" class="tegak"><span>Rata-rata</span></th>
            <th rowspan="2" class="tegak"><span>Rangking</span></th>
            <th :colspan="(adaMuhadoroh ? 1 : 0) + nPilihan * 2">Ekskul</th>
            <th colspan="3">Absensi</th>
            <th v-if="semester === 2" rowspan="2">Ket. Naik/Lulus</th>
          </tr>
          <tr>
            <th v-for="k in kolom" :key="k.bukuId" class="tegak" :title="k.tanpaBuku ? `${k.nama}: belum ada buku Agenda Mengajar (cek guru di jadwal rombel)` : `${k.nama} (KKM ${k.kkm})`"><span>{{ k.nama }}</span></th>
            <th v-if="!kolom.length">-</th>
            <th v-if="adaMuhadoroh" class="tegak"><span>Muhadoroh</span></th>
            <th v-for="n in nPilihan" :key="`ep${n}`" colspan="2">Ekskul Pilihan {{ n }}</th>
            <th>S</th><th>I</th><th>A</th>
          </tr>
          <tr class="kkm">
            <td colspan="4" class="kunci k-no k-akhir text-right">KKM</td>
            <td v-for="k in kolom" :key="k.bukuId">{{ k.kkm }}</td>
            <td v-if="!kolom.length" />
            <td colspan="3" />
            <td v-if="adaMuhadoroh" />
            <template v-for="n in nPilihan" :key="`epj${n}`"><td class="sub">Nama Ekskul</td><td class="sub">Nilai</td></template>
            <td colspan="3" />
            <td v-if="semester === 2" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="(s, i) in urut" :key="s.id">
            <td class="kunci k-no">{{ i + 1 }}</td>
            <td class="kunci k-nis font-mono">{{ s.nis || '-' }}</td>
            <td class="kunci k-nisn font-mono">{{ s.nisn || '-' }}</td>
            <td class="kunci k-nama text-left font-bold text-[#101828]">{{ s.name }}</td>
            <td
              v-for="k in kolom" :key="k.bukuId"
              :class="[
                warnaNilai(nilaiMapel(s, k.bukuId), k.kkm),
                mapelSiswa(s, k.bukuId)?.manual ? 'manual' : ''
              ]"
              :title="mapelSiswa(s, k.bukuId)?.manual ? `Nilai manual (otomatis: ${mapelSiswa(s, k.bukuId)?.nilaiOtomatis ?? '-'})` : undefined"
            >
              <input
                v-if="bolehUbahNilai && mapelSiswa(s, k.bukuId) && !k.tanpaBuku"
                :value="nilaiMapel(s, k.bukuId) ?? ''"
                type="text"
                inputmode="numeric"
                maxlength="3"
                :disabled="menyimpan === `${s.id}:${k.bukuId}`"
                :aria-label="`Nilai ${k.nama} ${s.name}`"
                class="nilai-input"
                @change="ubahNilai(s, k.bukuId, $event.target as HTMLInputElement)"
                @keydown.enter="($event.target as HTMLInputElement).blur()"
              >
              <template v-else>{{ nilaiMapel(s, k.bukuId) ?? '-' }}</template>
            </td>
            <td v-if="!kolom.length">-</td>
            <td class="font-bold">{{ s.jumlah ?? '-' }}</td>
            <td class="font-bold" :class="s.rataRata === null ? '' : s.rataRata >= batasRata ? 'text-[#067647]' : 'text-[#B42318]'">{{ s.rataRata ?? '-' }}</td>
            <td>{{ s.peringkat ?? '-' }}</td>
            <td v-if="adaMuhadoroh" class="font-bold">{{ ekskulSiswa(s).muhadoroh || '-' }}</td>
            <template v-for="n in nPilihan" :key="`ep${n}`">
              <td class="text-left whitespace-nowrap">{{ ekskulSiswa(s).pilihan[n - 1]?.nama || '-' }}</td>
              <td class="font-bold">{{ ekskulSiswa(s).pilihan[n - 1]?.nilai || '-' }}</td>
            </template>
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
/* border-collapse: separate supaya garis kolom terkunci (sticky) tidak hilang saat digeser. */
.leger { border-collapse: separate; border-spacing: 0; min-width: 100%; border-top: 1px solid #E7EBF2; border-left: 1px solid #E7EBF2; }
.leger th, .leger td { border-right: 1px solid #E7EBF2; border-bottom: 1px solid #E7EBF2; padding: 6px 8px; text-align: center; font-variant-numeric: tabular-nums; background: #fff; }
.leger thead th { background: #F8FAFC; color: #475467; font-weight: 700; font-size: 10.5px; }
.leger .kkm td { background: #F8FAFC; font-weight: 700; color: #475467; }
.leger .kkm td.sub { font-size: 10.5px; font-weight: 600; color: #667085; }
.leger .tegak { vertical-align: bottom; padding: 8px 4px; }
.leger .tegak span { writing-mode: vertical-rl; transform: rotate(180deg); display: inline-block; max-height: 160px; white-space: normal; line-height: 1.2; text-align: left; }
.leger tbody tr:hover td { background: #F8FAFC; }
.leger td.aman, .leger tbody tr:hover td.aman { background: #ECFDF3; color: #101828; }
.leger td.kurang, .leger tbody tr:hover td.kurang { background: #FEF3F2; color: #B42318; font-weight: 700; }
.nilai-input { width: 3.25rem; padding: 3px 4px; text-align: center; font-variant-numeric: tabular-nums; color: inherit; font-weight: inherit; background: transparent; border: 1px solid transparent; border-radius: 6px; }
.nilai-input:hover { border-color: #E2E8F0; }
.nilai-input:focus { outline: none; border-color: #1B5FD9; background: #fff; }
/* Desktop: kolom No, NIS, NISN, Nama tetap terlihat saat tabel digeser ke samping. */
@media (min-width: 768px) {
  .leger .k-no { min-width: 44px; max-width: 44px; width: 44px; }
  .leger .k-nis { min-width: 100px; max-width: 100px; width: 100px; }
  .leger .k-nisn { min-width: 112px; max-width: 112px; width: 112px; }
  .leger .k-nama { min-width: 220px; max-width: 220px; width: 220px; }
  .leger .kunci { position: sticky; z-index: 1; }
  .leger thead .kunci { z-index: 2; }
  .leger .k-no { left: 0; }
  .leger .k-nis { left: 44px; }
  .leger .k-nisn { left: 144px; }
  .leger .k-nama { left: 256px; }
  .leger .k-nama, .leger .k-akhir { box-shadow: 4px 0 6px -4px rgba(16, 24, 40, 0.18); }
  .leger .k-akhir { min-width: 476px; max-width: 476px; width: 476px; }
}
</style>
