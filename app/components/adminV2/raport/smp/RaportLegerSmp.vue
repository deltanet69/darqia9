<script setup lang="ts">
import { computed, ref } from 'vue'
import { KOKURIKULER_SMP } from '~/composables/raportSmp'
import { PRAMUKA, jumlahEkskulPilihan, kolomLeger, mencapaiKkm, opsiKeputusan, pisahEkskul, peringkatRombel, persenHari, ringkasNilai, type RaportSiswa } from '~/composables/raportCore'

// Leger satu rombel SMP, susunan kolom mengikuti tab Leger raport SMP IT BCA:
// nilai raport per mapel, Jumlah, Rata-rata, Rangking, Ekskul, Absensi, Ket. Naik/Lulus (diisi di semester genap).
const props = defineProps<{
  students: RaportSiswa[]
  semester: 1 | 2
  academicYear: string
  className: string
  /** teachers.id wali kelas rombel ini (untuk izin ubah nilai manual). */
  waliId: string
}>()
const emit = defineEmits<{ toast: [pesan: string], berubah: [] }>()

// Tabel raport (0126/0127) belum ada di tipe Database proyek; klien tanpa tipe tabel.
const supabase = useSupabaseClient<any>()
const rbac = useRbac()
const bolehUbah = computed(() => rbac.adalahSuperadmin.value || (rbac.penegakanAktif.value ? rbac.bisaSaya('Raport Siswa', 'ubah') : true))

// Nilai manual: hanya Superadmin dan wali kelas rombel ini (sama dengan aturan tabel raport_nilai_manual, 0127).
const bolehUbahNilai = computed(() => rbac.adalahSuperadmin.value || (!!props.waliId && rbac.state.value.subjekSaya === props.waliId))

const kolom = computed(() => kolomLeger(props.students, 'SMP'))
// Ekskul seperti tab Leger: kolom Pramuka + Ekskul Pilihan 1..n (Nama Ekskul | Nilai), n mengikuti rombel.
const nPilihan = computed(() => jumlahEkskulPilihan(props.students, 'SMP'))
const ekskulSiswa = (s: RaportSiswa) => pisahEkskul(s.ekskul, 'SMP')
// Warna nilai: hijau hanya nilai >= KKM efektif rombel (override per kelas ikut,
// kolom leger membawa kkm hasil resolver), merah di bawah KKM.
const kkmRombel = computed(() => kolom.value[0]?.kkm ?? null)
// Rata-rata pakai batas yang sama; tanpa tabel pakai KKM mapel pertama.
const batasRata = computed(() => kkmRombel.value ?? 0)
// Kelas sel (Tailwind). Latar diberi per sel supaya kolom terkunci (sticky) tidak tembus saat digeser.
const SEL = 'border-r border-b border-[#E7EBF2] px-2 py-1.5 tabular-nums'
const TH_KIRI = `${SEL} text-left bg-[#F8FAFC] text-[#475467] font-bold text-[10.5px]`
const TH = `${SEL} text-center bg-[#F8FAFC] text-[#475467] font-bold text-[10.5px]`
const TD_KIRI = `${SEL} text-left bg-white group-hover:bg-[#F8FAFC]`
const TD = `${SEL} text-center bg-white group-hover:bg-[#F8FAFC]`
const TEGAK = `${TH} align-bottom px-1 py-2`
const TEKS_TEGAK = 'leger-tegak inline-block max-h-40 rotate-180 whitespace-normal text-left leading-tight [writing-mode:vertical-rl]'
// Desktop: No, NIS, NISN, Nama terkunci di kiri saat tabel digeser.
const KUNCI = {
  no: 'md:sticky md:z-[1] md:left-0 md:w-[44px] md:min-w-[44px] md:max-w-[44px]',
  nis: 'md:sticky md:z-[1] md:left-[44px] md:w-[100px] md:min-w-[100px] md:max-w-[100px]',
  nisn: 'md:sticky md:z-[1] md:left-[144px] md:w-[112px] md:min-w-[112px] md:max-w-[112px]',
  nama: 'md:sticky md:z-[1] md:left-[256px] md:w-[220px] md:min-w-[220px] md:max-w-[220px] md:shadow-[4px_0_6px_-4px_rgba(16,24,40,0.18)]'
}
const warnaNilai = (v: number | null, kkm: number) => v === null
  ? TD
  : mencapaiKkm(v, kkm) ? `${SEL} text-center bg-[#ECFDF3] text-[#101828]` : `${SEL} text-center bg-[#FEF3F2] text-[#B42318] font-bold`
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
  // Nilai manual per buku Agenda (raport_nilai_manual, 0127).
  const r = pakaiOtomatis
    ? await supabase.from('raport_nilai_manual').delete().eq('student_id', s.id).eq('buku_id', bukuId)
    : await supabase.from('raport_nilai_manual').upsert({ student_id: s.id, buku_id: bukuId, nilai: baru })
  menyimpan.value = ''
  if (r.error) {
    el.value = m.nilai === null ? '' : String(m.nilai)
    emit('toast', r.error.message.includes('raport_nilai_manual')
      ? 'Tabel nilai manual belum ada. Jalankan migrasi 0127_raport_nilai_manual.sql di Supabase.'
      : 'Nilai gagal disimpan: ' + r.error.message)
    return
  }
  // Satu buku bisa tampil di dua kolom: Seni Budaya & Prakarya dari "Seni dan Prakarya".
  for (const x of s.mapel.filter(x => x.bukuId === bukuId)) {
    x.manual = !pakaiOtomatis
    x.nilai = pakaiOtomatis ? x.nilaiOtomatis : baru
  }
  ringkasNilai(s)
  peringkatRombel(props.students)
  emit('berubah')
  emit('toast', !pakaiOtomatis ? `Nilai ${m.mapel} ${s.name} disimpan manual.` : `Nilai ${m.mapel} ${s.name} kembali otomatis.`)
}
// Deskripsi Kelompok Kokurikuler (raport_kokurikuler, 0129): teks kualitatif, kosong = baris dihapus.
const ubahKokurikuler = async (s: RaportSiswa, kegiatan: string, el: HTMLTextAreaElement) => {
  const lama = s.kokurikuler[kegiatan] ?? ''
  const baru = el.value.trim().replace(/\s+/g, ' ')
  if (baru === lama) { el.value = lama; return }
  menyimpan.value = `${s.id}:kk:${kegiatan}`
  const kunci = { student_id: s.id, tahun_ajaran: props.academicYear, semester: props.semester, kegiatan }
  const r = baru
    ? await supabase.from('raport_kokurikuler').upsert({ ...kunci, deskripsi: baru })
    : await supabase.from('raport_kokurikuler').delete().match(kunci)
  menyimpan.value = ''
  if (r.error) {
    el.value = lama
    emit('toast', /raport_kokurikuler/.test(r.error.message)
      ? 'Tabel kokurikuler belum ada. Jalankan migrasi 0129_raport_kokurikuler.sql di Supabase.'
      : 'Deskripsi gagal disimpan: ' + r.error.message)
    return
  }
  el.value = baru
  if (baru) s.kokurikuler[kegiatan] = baru
  else delete s.kokurikuler[kegiatan]
  emit('berubah')
  emit('toast', `Deskripsi ${kegiatan} ${s.name} ${baru ? 'tersimpan' : 'dikosongkan'}.`)
}
const ubahKeputusan = async (s: RaportSiswa, nilai: string) => {
  const lama = s.keputusan
  s.keputusan = nilai
  menyimpan.value = s.id
  const r = nilai
    ? await supabase.from('raport_keputusan').upsert({ student_id: s.id, tahun_ajaran: props.academicYear, keputusan: nilai })
    : await supabase.from('raport_keputusan').delete().eq('student_id', s.id).eq('tahun_ajaran', props.academicYear)
  menyimpan.value = ''
  if (r.error) {
    s.keputusan = lama
    emit('toast', /raport_keputusan/.test(r.error.message)
      ? 'Tabel keputusan belum ada. Jalankan migrasi 0126_raport_keputusan.sql di Supabase.'
      : 'Keputusan gagal disimpan: ' + r.error.message)
    return
  }
  emit('berubah')
  emit('toast', `Keputusan ${s.name} tersimpan.`)
}
</script>

<template>
  <div
    class="leger-rombel bg-white border border-[#E7EBF2] rounded-3xl shadow-xs overflow-hidden"
    :class="students.length > 44 ? 'leger-ekstrem-padat' : students.length > 36 ? 'leger-sangat-padat' : students.length > 30 ? 'leger-padat' : ''"
  >
    <div class="leger-kepala px-4 py-3.5 sm:px-5 border-b border-[#F1F5F9]">
      <h3 class="text-sm font-extrabold text-[#101828]">Leger Rombel {{ className }}</h3>
      <p class="text-xs text-[#667085] mt-0.5">
        Semester {{ semester === 1 ? 'Ganjil' : 'Genap' }} &bull; T.A {{ academicYear }} &bull;
        Nilai katrol yang dibulatkan per mata pelajaran &bull; Absensi dari 120 hari efektif
      </p>
      <p v-if="semester === 1" class="text-xs text-[#667085] mt-0.5">Ket. Naik/Lulus diisi pada semester genap.</p>
      <p class="text-xs text-[#667085] mt-0.5">
        Hijau: nilai mencapai KKM{{ kkmRombel !== null ? ` (${kkmRombel})` : '' }} &bull; Merah: di bawah KKM.
      </p>
      <p v-if="bolehUbahNilai" class="leger-petunjuk text-xs text-[#667085] mt-0.5">
        Nilai bisa diubah manual (0–100). Kosongkan kolom untuk kembali ke nilai otomatis. Arahkan kursor ke sel untuk melihat nilai otomatisnya bila nilai diubah manual.
      </p>
      <p v-if="bolehUbahNilai" class="leger-petunjuk text-xs text-[#667085] mt-0.5">
        Kolom Kokurikuler berisi deskripsi kualitatif (maks. 500 karakter), tersimpan otomatis saat kolom ditinggalkan.
      </p>
    </div>

    <p v-if="!students.length" class="py-12 text-center text-xs text-[#98A2B3] font-medium">Belum ada siswa di rombel ini.</p>

    <div v-else class="leger-gulir overflow-x-auto">
      <table class="leger-tabel min-w-full border-separate border-spacing-0 border-t border-l border-[#E7EBF2] text-xs text-[#344054]">
        <colgroup>
          <col class="leger-k-no"><col class="leger-k-nis"><col class="leger-k-nisn"><col class="leger-k-nama">
          <col v-for="k in kolom" :key="k.kunci">
          <col class="leger-k-jumlah"><col class="leger-k-rata"><col class="leger-k-rangking">
          <col class="leger-k-wajib">
          <template v-for="n in nPilihan" :key="`epk${n}`"><col class="leger-k-ekskul-nama"><col class="leger-k-ekskul-nilai"></template>
          <col class="leger-k-absensi"><col class="leger-k-absensi"><col class="leger-k-absensi">
          <col v-for="k in KOKURIKULER_SMP" :key="`kkk${k}`" class="leger-k-kokurikuler">
          <col v-if="semester === 2" class="leger-k-keputusan">
        </colgroup>
        <thead>
          <tr>
            <th rowspan="2" :class="[TH, KUNCI.no, 'md:z-[2]']">No</th>
            <th rowspan="2" :class="[TH_KIRI, KUNCI.nis, 'md:z-[2]']">NIS</th>
            <th rowspan="2" :class="[TH_KIRI, KUNCI.nisn, 'md:z-[2]']">NISN</th>
            <th rowspan="2" :class="[TH_KIRI, KUNCI.nama, 'md:z-[2]']">Nama Siswa</th>
            <th :colspan="kolom.length || 1" :class="TH">Mata Pelajaran</th>
            <th rowspan="2" :class="TEGAK"><span :class="TEKS_TEGAK">Jumlah</span></th>
            <th rowspan="2" :class="TEGAK"><span :class="TEKS_TEGAK">Rata-rata</span></th>
            <th rowspan="2" :class="TEGAK"><span :class="TEKS_TEGAK">Rangking</span></th>
            <th :colspan="1 + nPilihan * 2" :class="TH">Ekskul</th>
            <th colspan="3" :class="TH">Absensi</th>
            <th :colspan="KOKURIKULER_SMP.length" :class="TH">Kokurikuler</th>
            <th v-if="semester === 2" rowspan="2" :class="TH">Ket. Naik/Lulus</th>
          </tr>
          <tr>
            <th
              v-for="k in kolom" :key="k.kunci" :class="TEGAK"
              :title="k.tanpaBuku ? `${k.nama}: belum ada buku Agenda Mengajar (cek guru di jadwal rombel)` : `${k.nama} (KKM ${k.kkm})`"
            >
              <span :class="TEKS_TEGAK">{{ k.nama }}</span>
            </th>
            <th v-if="!kolom.length" :class="TH">-</th>
            <th :class="TEGAK"><span :class="TEKS_TEGAK">{{ PRAMUKA }}</span></th>
            <th v-for="n in nPilihan" :key="`ep${n}`" colspan="2" :class="TH">Ekskul Pilihan {{ n }}</th>
            <th :class="TH">S</th><th :class="TH">I</th><th :class="TH">A</th>
            <th v-for="k in KOKURIKULER_SMP" :key="`kk${k}`" :class="TH">{{ k }}</th>
          </tr>
          <tr>
            <td colspan="4" :class="[TH, 'text-xs md:sticky md:left-0 md:z-[2] md:w-[476px] md:min-w-[476px] md:max-w-[476px] md:shadow-[4px_0_6px_-4px_rgba(16,24,40,0.18)]']">KKM</td>
            <td v-for="k in kolom" :key="k.kunci" :class="[TH, 'text-xs']">{{ k.kkm }}</td>
            <td v-if="!kolom.length" :class="TH" />
            <td colspan="3" :class="TH" />
            <td :class="TH" />
            <template v-for="n in nPilihan" :key="`epj${n}`">
              <td :class="[TH, 'font-semibold text-[#667085]']">Nama Ekskul</td>
              <td :class="[TH, 'font-semibold text-[#667085]']">Nilai</td>
            </template>
            <td colspan="3" :class="TH" />
            <td :colspan="KOKURIKULER_SMP.length" :class="[TH, 'font-semibold text-[#667085]']">Deskripsi kualitatif</td>
            <td v-if="semester === 2" :class="TH" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="(s, i) in urut" :key="s.id" class="group">
            <td :class="[TD, KUNCI.no]">{{ i + 1 }}</td>
            <td :class="[TD_KIRI, KUNCI.nis, 'font-mono']">{{ s.nis || '-' }}</td>
            <td :class="[TD_KIRI, KUNCI.nisn, 'font-mono']">{{ s.nisn || '-' }}</td>
            <td :class="[TD_KIRI, KUNCI.nama, 'font-bold text-[#101828]']">{{ s.name }}</td>
            <td
              v-for="k in kolom" :key="k.kunci"
              :class="warnaNilai(nilaiMapel(s, k.bukuId), k.kkm)"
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
                class="w-[3.25rem] px-1 py-[3px] text-center tabular-nums text-inherit [font-weight:inherit] bg-transparent border border-transparent rounded-md hover:border-[#E2E8F0] focus:outline-none focus:border-[#1B5FD9] focus:bg-white"
                @change="ubahNilai(s, k.bukuId, $event.target as HTMLInputElement)"
                @keydown.enter="($event.target as HTMLInputElement).blur()"
              >
              <template v-else>{{ nilaiMapel(s, k.bukuId) ?? '-' }}</template>
            </td>
            <td v-if="!kolom.length" :class="TD">-</td>
            <td :class="[TD, 'font-bold']">{{ s.jumlah ?? '-' }}</td>
            <td :class="[TD, 'font-bold', s.rataRata === null ? '' : s.rataRata >= batasRata ? 'text-[#067647]' : 'text-[#B42318]']">{{ s.rataRata ?? '-' }}</td>
            <td :class="TD">{{ s.peringkat ?? '-' }}</td>
            <td :class="[TD, 'font-bold']">{{ ekskulSiswa(s).wajib || '-' }}</td>
            <template v-for="n in nPilihan" :key="`ep${n}`">
              <td :class="[TD_KIRI, 'whitespace-nowrap']">{{ ekskulSiswa(s).pilihan[n - 1]?.nama || '-' }}</td>
              <td :class="[TD, 'font-bold']">{{ ekskulSiswa(s).pilihan[n - 1]?.nilai || '-' }}</td>
            </template>
            <td :class="TD">{{ persen(s.absen.sakit, s) }}</td>
            <td :class="TD">{{ persen(s.absen.izin, s) }}</td>
            <td :class="TD">{{ persen(s.absen.alpa, s) }}</td>
            <td v-for="k in KOKURIKULER_SMP" :key="`kk${k}`" :class="[TD_KIRI, 'min-w-[14rem] align-top']">
              <textarea
                v-if="bolehUbahNilai"
                :value="s.kokurikuler[k] ?? ''"
                rows="2"
                maxlength="500"
                placeholder="-"
                :disabled="menyimpan === `${s.id}:kk:${k}`"
                :aria-label="`Deskripsi ${k} ${s.name}`"
                class="w-full min-w-[13rem] px-1.5 py-1 text-xs leading-snug resize-y bg-transparent border border-transparent rounded-md hover:border-[#E2E8F0] focus:outline-none focus:border-[#1B5FD9] focus:bg-white"
                @change="ubahKokurikuler(s, k, $event.target as HTMLTextAreaElement)"
              />
              <span v-else class="block whitespace-normal">{{ s.kokurikuler[k] || '-' }}</span>
            </td>
            <td v-if="semester === 2" :class="TD">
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
