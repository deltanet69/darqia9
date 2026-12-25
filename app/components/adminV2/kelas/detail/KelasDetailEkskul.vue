<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { EKSKUL_WAJIB, NILAI_EKSKUL, daftarEkskul, keteranganEkskul, rapikanEkskul, urutkanEkskul, type EkskulSiswa } from '~/composables/raportCore'
import { tanggalWib } from '~/composables/dashboardCore'
import { invalidasiCacheRaport } from '~/composables/raportCache'

// Nilai Ekstrakurikuler per siswa per semester (tabel nilai_ekskul, 0125); dipakai raport & leger.
// Jumlah ekskul per siswa bebas; ekskul wajib (SMK Muhadoroh, SMP Pramuka) selalu ada di baris pertama.
const props = withDefaults(defineProps<{
  classId: string
  className: string
  academicYear: string
  students: Array<{ id: string; name: string; nisn: string }>
  jenjang?: 'smp' | 'smk'
  /** Akun ini wali rombel tersebut: boleh simpan ekskul walau peran RBAC-nya bukan wali_kelas (RLS 0169). */
  waliSaya?: boolean
}>(), { jenjang: 'smk', waliSaya: false })

// Tabel nilai_ekskul (0125) belum ada di tipe Database proyek; klien tanpa tipe tabel.
const supabase = useSupabaseClient<any>()
const rbac = useRbac()
const bolehUbah = computed(() => props.waliSaya || rbac.bolehAksi('Manajemen Kelas', 'ekskul', 'ubah', true))

const semester = ref<1 | 2>(Number(tanggalWib().slice(5, 7)) >= 7 ? 1 : 2)
const isian = ref<Record<string, EkskulSiswa[]>>({})
const awal = ref<Record<string, string>>({})
const idLama = ref<Array<{ id: string; student_id: string; nama: string }>>([])
const memuat = ref(false)
const menyimpan = ref(false)
const galat = ref('')
const info = ref('')

// SMP: Pramuka wajib (tanpa Muhadoroh); SMK: Muhadoroh wajib.
const grade = computed(() => props.jenjang === 'smp' ? 'SMP' as const : 'SMK' as const)
const wajib = computed(() => EKSKUL_WAJIB[grade.value])
const saranEkskul = computed(() => daftarEkskul(grade.value))
const siapkan = (daftar: EkskulSiswa[]) => {
  const urut = urutkanEkskul(daftar, grade.value)
  return !urut.some(e => e.nama === wajib.value) ? [{ nama: wajib.value, nilai: null }, ...urut] : urut
}

const muat = async () => {
  galat.value = ''
  info.value = ''
  const ids = props.students.map(s => s.id)
  if (!ids.length || !props.academicYear) { isian.value = {}; awal.value = {}; idLama.value = []; return }
  memuat.value = true
  const { data, error } = await supabase.from('nilai_ekskul')
    .select('id, student_id, nama, nilai, urutan')
    .in('student_id', ids).eq('tahun_ajaran', props.academicYear).eq('semester', semester.value)
    .order('urutan')
  memuat.value = false
  if (error) {
    galat.value = /nilai_ekskul/.test(error.message)
      ? 'Tabel nilai ekstrakurikuler belum ada. Jalankan migrasi 0125_nilai_ekskul.sql di Supabase, lalu muat ulang halaman.'
      : 'Nilai ekstrakurikuler gagal dimuat: ' + error.message
    return
  }
  const rows = (data ?? []) as any[]
  idLama.value = rows.map(r => ({ id: r.id, student_id: r.student_id, nama: r.nama }))
  const baru: Record<string, EkskulSiswa[]> = {}
  for (const id of ids) baru[id] = siapkan(rows.filter(r => r.student_id === id).map(r => ({ nama: r.nama, nilai: r.nilai })))
  isian.value = baru
  awal.value = Object.fromEntries(ids.map(id => [id, JSON.stringify(baru[id])]))
}

watch(() => [props.students.map(s => s.id).join(), props.academicYear, semester.value], () => { void muat() }, { immediate: true })

const berubah = computed(() => Object.keys(isian.value).filter(id => JSON.stringify(isian.value[id]) !== awal.value[id]))

const tambah = (id: string) => { isian.value[id]!.push({ nama: '', nilai: null }) }
const hapus = (id: string, i: number) => { isian.value[id]!.splice(i, 1) }

const simpan = async () => {
  galat.value = ''
  info.value = ''
  const ubah = berubah.value
  if (!ubah.length) return
  const tulis: any[] = []
  for (const id of ubah) {
    const { baris, galat: g } = rapikanEkskul(isian.value[id]!, grade.value)
    if (g) { galat.value = `${props.students.find(s => s.id === id)?.name ?? 'Siswa'}: ${g}`; return }
    baris.forEach((e, i) => tulis.push({ student_id: id, tahun_ajaran: props.academicYear, semester: semester.value, nama: e.nama, nilai: e.nilai, urutan: i }))
  }
  const tetap = new Set(tulis.map(t => `${t.student_id}:${t.nama}`))
  const buang = idLama.value.filter(r => ubah.includes(r.student_id) && !tetap.has(`${r.student_id}:${r.nama}`)).map(r => r.id)
  // Tidak ada baris yang benar-benar ditulis/dihapus (mis. ekskul wajib
  // dibiarkan tanpa nilai): jangan tampilkan pesan tersimpan palsu.
  if (!tulis.length && !buang.length) {
    galat.value = 'Belum ada nilai ekstrakurikuler yang tersimpan: isi nilai (A/B/C/D) pada ekskulnya, lalu simpan lagi.'
    return
  }
  menyimpan.value = true
  // Simpan dulu, baru hapus baris yang dibuang: bila simpan gagal, data lama tidak hilang.
  // select() sesudah tulis memastikan barisnya benar-benar tersimpan;
  // penolakan diam-diam (RLS) tidak boleh terlihat seperti berhasil.
  if (tulis.length) {
    const r = await supabase.from('nilai_ekskul').upsert(tulis, { onConflict: 'student_id,tahun_ajaran,semester,nama' }).select('id')
    if (r.error) { menyimpan.value = false; galat.value = 'Gagal menyimpan: ' + r.error.message; return }
    if ((r.data ?? []).length !== tulis.length) {
      menyimpan.value = false
      galat.value = 'Nilai ekstrakurikuler tidak tersimpan: server tidak menerima semua baris. Muat ulang halaman lalu coba simpan lagi.'
      return
    }
  }
  if (buang.length) {
    const r = await supabase.from('nilai_ekskul').delete().in('id', buang).select('id')
    if (r.error || (r.data ?? []).length !== buang.length) {
      menyimpan.value = false
      invalidasiCacheRaport()
      galat.value = 'Nilai tersimpan, tetapi ekskul yang dihapus gagal dibuang' + (r.error ? ': ' + r.error.message : '.')
      await muat(); return
    }
  }
  menyimpan.value = false
  // Rapor & leger membaca nilai_ekskul yang sama: cache sesi rapor dibuang
  // agar kunjungan berikutnya mengambil data segar, bukan data basi.
  invalidasiCacheRaport()
  await muat()
  info.value = `Nilai ekstrakurikuler ${ubah.length} siswa tersimpan.`
}
</script>

<template>
  <div class="bg-white border border-[#E7EBF2] rounded-2xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] space-y-4">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#F1F5F9]">
      <div>
        <h4 class="text-sm font-extrabold text-[#101828]">Nilai Ekstrakurikuler Rombel {{ className }}</h4>
        <p class="text-xs text-[#667085] mt-0.5">
          Tahun Ajaran {{ academicYear || '-' }} &bull; Nilai A (Sangat Baik), B (Baik), C (Cukup), D (Kurang) &bull; {{ wajib }} wajib
        </p>
      </div>
      <div class="flex items-center gap-2 flex-wrap">
        <select
          v-model="semester"
          aria-label="Semester"
          class="px-3 py-1.5 text-xs font-bold bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-[#344054] focus:outline-none cursor-pointer"
        >
          <option :value="1">Semester Ganjil</option>
          <option :value="2">Semester Genap</option>
        </select>
        <button
          v-if="bolehUbah"
          type="button"
          :disabled="!berubah.length || menyimpan"
          class="px-4 py-1.5 rounded-xl text-xs font-bold text-white bg-[#1B5FD9] hover:bg-[#154EBC] transition disabled:opacity-50 disabled:cursor-not-allowed"
          @click="simpan"
        >
          {{ menyimpan ? 'Menyimpan…' : berubah.length ? `Simpan (${berubah.length} siswa)` : 'Tersimpan' }}
        </button>
      </div>
    </div>

    <p v-if="galat" class="text-xs font-semibold text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-xl px-3 py-2">{{ galat }}</p>
    <p v-if="info" class="text-xs font-semibold text-[#067647] bg-[#ECFDF3] border border-[#ABEFC6] rounded-xl px-3 py-2">{{ info }}</p>

    <datalist id="daftar-ekskul">
      <option v-for="n in saranEkskul" :key="n" :value="n" />
    </datalist>

    <p v-if="memuat" class="py-8 text-center text-xs text-[#98A2B3]">Memuat nilai ekstrakurikuler…</p>
    <p v-else-if="!students.length" class="py-8 text-center text-xs text-[#98A2B3]">Belum ada siswa di rombel ini.</p>

    <ol v-else class="divide-y divide-[#F1F5F9]">
      <li v-for="(s, no) in students" :key="s.id" class="py-3 grid gap-2 sm:grid-cols-[minmax(0,220px)_1fr] sm:gap-4">
        <div class="min-w-0">
          <p class="text-xs font-bold text-[#101828] truncate">{{ no + 1 }}. {{ s.name }}</p>
          <p class="text-[11px] text-[#98A2B3] font-mono">{{ s.nisn }}</p>
        </div>
        <div class="space-y-1.5">
          <div v-for="(e, i) in isian[s.id]" :key="i" class="flex items-center gap-1.5">
            <input
              v-model="e.nama"
              list="daftar-ekskul"
              :readonly="!bolehUbah || (e.nama === wajib && i === 0)"
              :aria-label="`Nama ekskul ${s.name}`"
              placeholder="Nama ekskul"
              maxlength="60"
              class="min-w-0 flex-1 px-2.5 py-1.5 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#101828] focus:outline-none focus:border-[#1B5FD9] read-only:text-[#475467]"
            >
            <select
              v-model="e.nilai"
              :disabled="!bolehUbah"
              :aria-label="`Nilai ekskul ${e.nama || ''} ${s.name}`"
              :title="keteranganEkskul(e.nilai)"
              class="w-16 px-2 py-1.5 text-xs font-bold bg-white border border-[#E2E8F0] rounded-lg text-[#344054] focus:outline-none focus:border-[#1B5FD9] cursor-pointer"
            >
              <option :value="null">-</option>
              <option v-for="n in NILAI_EKSKUL" :key="n" :value="n">{{ n }}</option>
            </select>
            <button
              v-if="bolehUbah && !(e.nama === wajib && i === 0)"
              type="button"
              class="px-2 py-1.5 text-[11px] font-bold text-[#B42318] rounded-lg hover:bg-[#FEF3F2] transition"
              :aria-label="`Hapus ekskul ${e.nama || ''} ${s.name}`"
              @click="hapus(s.id, i)"
            >
              Hapus
            </button>
          </div>
          <button
            v-if="bolehUbah"
            type="button"
            class="text-[11px] font-bold text-[#1B5FD9] hover:text-[#154EBC] px-1 py-1"
            @click="tambah(s.id)"
          >
            + Tambah Ekskul
          </button>
          <p v-else-if="!isian[s.id]?.length" class="text-[11px] text-[#98A2B3]">Belum ada ekskul.</p>
        </div>
      </li>
    </ol>
  </div>
</template>
