<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import AdminV2Icon from '../AdminV2Icon.vue'
import CbtV2RoomDetail from './CbtV2RoomDetail.vue'
import type { GradeType } from './cbtV2Data'
import { useAdminCbtData } from '~/composables/useAdminCbtData'
import { useRuangUjian, type RuangUjian, type SiswaBebas, type TautanUjian } from '~/composables/useRuangUjian'
import { periodeOpsi, validasiRuang } from '~/composables/ruangUjianCore'

const props = defineProps<{ grade: GradeType }>()
const emit = defineEmits<{ (e: 'toast', msg: string): void, (e: 'detail', nama: string | null): void }>()

const api = useRuangUjian()
const cbtData = useAdminCbtData('cbt')
const { tahun, muatOpsi } = useTahunAjaran()

const riwayat = ref<string[]>([])
const periode = ref('')
const ruang = ref<RuangUjian[]>([])
const tautan = ref<TautanUjian[]>([])
const loading = ref(false)
const error = ref('')
// Ruang yang dibuka disimpan di URL (?ruang=), jadi tombol kembali browser dan breadcrumb ikut bekerja.
const route = useRoute()
const router = useRouter()
const selectedId = computed(() => typeof route.query.ruang === 'string' ? route.query.ruang : null)
const bukaRuang = (id: string, jadwal?: 'atur') => router.push({ query: { ...route.query, ruang: id, jadwal } })
const tutupRuang = () => { const { ruang: _ruang, ...sisa } = route.query; return router.push({ query: sisa }) }
const saving = ref(false)

const periodeList = computed(() => periodeOpsi(tahun.value, riwayat.value))
// Empat opsi pertama = tahun ajaran aktif; sisanya arsip (hanya dilihat, tidak diubah).
const arsip = computed(() => !periodeList.value.slice(0, 4).includes(periode.value))
// Buat/ubah/hapus ruang hanya Superadmin; guru dan wali kelas hanya melihat dan memantau.
// RBAC sub-modul Ruang Ujian (akun belum ditugaskan: aturan lama — hanya Superadmin).
const bolehRuang = (aksi: 'buat' | 'ubah' | 'hapus') => useRbac().bolehAksi('Manajemen CBT', 'rooms', aksi, cbtData.adalahSuperadmin.value)
const bolehBuat = computed(() => bolehRuang('buat'))
const bolehUbah = computed(() => bolehRuang('ubah'))
const bolehHapus = computed(() => bolehRuang('hapus'))
const bolehKelola = computed(() => bolehBuat.value || bolehUbah.value || bolehHapus.value)
// Selain pengelola Ruang Ujian, akun hanya melihat ruang yang salah satu jadwalnya ia awasi (pengawas per ruang + jadwal, 0088).
const saya = computed(() => useRbac().state.value.subjekSaya ?? '')
const ruangTampil = computed(() => bolehUbah.value ? ruang.value
  : ruang.value.filter(item => tautan.value.some(t => t.room_id === item.id && !!saya.value && t.supervisor_id === saya.value)))
// Jadwal yang diawasi akun ini, satu baris per ruang + mapel + jam (ujian beberapa kelas digabung).
const jadwalSaya = computed(() => {
  const examById = new Map(cbtData.exams.value.map(item => [item.id, item]))
  const grup = new Map<string, { key: string, roomId: string, ruang: string, subject: string, name: string, date: string, time: string, startsAt: string, status: string, kelas: number }>()
  for (const t of tautan.value) {
    const exam = examById.get(t.exam_id)
    if (!exam || !saya.value || t.supervisor_id !== saya.value) continue
    const key = `${t.room_id}|${exam.subjectId}|${exam.startsAt}|${exam.name}`
    const ada = grup.get(key)
    if (ada) { ada.kelas++; continue }
    grup.set(key, {
      key, roomId: t.room_id, ruang: ruang.value.find(item => item.id === t.room_id)?.name ?? '-', subject: exam.subject, name: exam.name,
      date: exam.date, time: exam.time, startsAt: exam.startsAt ?? '', status: exam.status, kelas: 1
    })
  }
  return [...grup.values()].sort((a, b) => a.startsAt.localeCompare(b.startsAt))
})
const selected = computed(() => ruangTampil.value.find(item => item.id === selectedId.value) ?? null)
// Beri tahu halaman induk (untuk menyembunyikan sub menu CBT dan mengisi breadcrumb).
watch(selected, item => emit('detail', item?.name ?? null), { immediate: true })
onUnmounted(() => emit('detail', null))

const totalSiswaAktif = computed(() => cbtData.classes.value.filter(item => item.grade === props.grade).reduce((sum, item) => sum + item.studentCount, 0))
const siswaDiRuang = computed(() => ruang.value.reduce((sum, item) => sum + item.jumlahSiswa, 0))
const siswaBelumRuang = computed(() => Math.max(0, totalSiswaAktif.value - siswaDiRuang.value))
const gradeClasses = computed(() => cbtData.classes.value.filter(item => item.grade === props.grade))

const muat = async () => {
  if (!periode.value) return
  loading.value = true
  error.value = ''
  try {
    ruang.value = await api.muatRuang(props.grade, periode.value)
    tautan.value = await api.muatTautanUjian(ruang.value.map(item => item.id))
    riwayat.value = await api.muatPeriodeRiwayat(props.grade)
    // ?ruang= yang tidak ada di periode ini / tidak diawasi akun ini dibersihkan agar tidak menjebak.
    if (selectedId.value && !ruangTampil.value.some(item => item.id === selectedId.value)) await tutupRuang()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Ruang ujian gagal dimuat.'
    ruang.value = []
    tautan.value = []
  } finally { loading.value = false }
}

onMounted(async () => {
  void cbtData.load()
  await muatOpsi()
  periode.value = periodeList.value[1] ?? periodeList.value[0] ?? ''
  riwayat.value = await api.muatPeriodeRiwayat(props.grade).catch(() => [])
})
watch([periode, () => props.grade], () => { void muat() })

// ---- Form ruang (satuan) ----
const formOpen = ref(false)
const mode = ref<'satu' | 'banyak'>('satu')
const form = ref({ id: '', name: '', capacity: 30 })
const bukaForm = (item?: RuangUjian) => {
  form.value = item
    ? { id: item.id, name: item.name, capacity: item.capacity }
    : { id: '', name: `Ruang ${String(ruang.value.length + 1).padStart(2, '0')}`, capacity: 30 }
  mode.value = 'satu'
  formOpen.value = true
}
const simpanForm = async () => {
  const pesan = validasiRuang(form.value)
  if (pesan) return emit('toast', pesan)
  const lama = ruang.value.find(item => item.id === form.value.id)
  if (lama && form.value.capacity < lama.jumlahSiswa) return emit('toast', `Kapasitas tidak boleh di bawah jumlah siswa saat ini (${lama.jumlahSiswa}).`)
  saving.value = true
  try {
    const id = await api.simpanRuang({
      id: form.value.id || undefined, grade: props.grade, periode: periode.value,
      name: form.value.name, capacity: form.value.capacity, supervisorId: null
    })
    formOpen.value = false
    await muat()
    emit('toast', lama ? 'Ruang ujian diperbarui.' : 'Ruang ujian dibuat. Tambahkan siswa di dalam ruang.')
    if (!lama) await bukaRuang(id)
  } catch (e) { emit('toast', e instanceof Error ? e.message : 'Ruang gagal disimpan.') } finally { saving.value = false }
}
const hapus = async (item: RuangUjian) => {
  if (!confirm(`Hapus ${item.name}? Siswa di dalamnya kembali tanpa ruang.`)) return
  try {
    await api.hapusRuang(item.id)
    await muat()
    emit('toast', `${item.name} dihapus.`)
  } catch (e) { emit('toast', e instanceof Error ? e.message : 'Ruang gagal dihapus.') }
}

// ---- Generate massal ----
const gen = ref({ jumlah: 5, kapasitas: 30, classIds: [] as string[] })
const bebas = ref<SiswaBebas[]>([])
const bebasMuat = ref(false)
const bebasTerpilih = computed(() => gen.value.classIds.length ? bebas.value.filter(item => gen.value.classIds.includes(item.classId)) : bebas.value)
const perRuang = computed(() => gen.value.jumlah > 0 ? Math.ceil(bebasTerpilih.value.length / gen.value.jumlah) : 0)
const kelebihan = computed(() => Math.max(0, bebasTerpilih.value.length - gen.value.jumlah * gen.value.kapasitas))
const pilihMode = async (baru: 'satu' | 'banyak') => {
  mode.value = baru
  if (baru !== 'banyak') return
  gen.value = { jumlah: Math.max(1, Math.ceil(siswaBelumRuang.value / 30)), kapasitas: 30, classIds: [] }
  bebasMuat.value = true
  try { bebas.value = await api.muatSiswaBebas(props.grade, periode.value) } catch (e) { emit('toast', e instanceof Error ? e.message : 'Data siswa gagal dimuat.') } finally { bebasMuat.value = false }
}
const jalankanGenerate = async () => {
  if (!Number.isInteger(gen.value.jumlah) || gen.value.jumlah < 1 || gen.value.jumlah > 100) return emit('toast', 'Jumlah ruang harus 1 sampai 100.')
  if (!Number.isInteger(gen.value.kapasitas) || gen.value.kapasitas < 1 || gen.value.kapasitas > 60) return emit('toast', 'Kapasitas ruang harus 1 sampai 60 siswa.')
  if (!bebasTerpilih.value.length) return emit('toast', 'Tidak ada siswa tanpa ruang untuk dibagi.')
  saving.value = true
  try {
    const hasil = await api.generateRuang({
      grade: props.grade, periode: periode.value, jumlahRuang: gen.value.jumlah,
      kapasitas: gen.value.kapasitas, classIds: gen.value.classIds, supervisorId: null
    })
    formOpen.value = false
    await muat()
    emit('toast', `${hasil.ruang} ruang dibuat, ${hasil.siswa} siswa dibagi acak${hasil.sisa ? `, ${hasil.sisa} siswa belum kebagian` : ''}.`)
  } catch (e) { emit('toast', e instanceof Error ? e.message : 'Ruang gagal dibuat.') } finally { saving.value = false }
}
const toggleKelas = (id: string) => {
  gen.value.classIds = gen.value.classIds.includes(id) ? gen.value.classIds.filter(item => item !== id) : [...gen.value.classIds, id]
}
const persenIsi = (item: RuangUjian) => Math.min(100, Math.round((item.jumlahSiswa / item.capacity) * 100))
</script>

<template>
  <div class="space-y-4">
    <CbtV2RoomDetail
      v-if="selected"
      :key="selected.id"
      :room="selected"
      :grade="grade"
      :arsip="arsip"
      @back="tutupRuang"
      @changed="muat"
      @toast="(m: string) => emit('toast', m)"
    />

    <template v-else>
      <!-- Header Halaman: Judul, Deskripsi & Pilihan Periode / Aksi -->
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 class="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Ruang Ujian</h2>
          <p class="mt-0.5 text-xs text-slate-500 font-medium max-w-2xl">
            Ruang diisi siswa lintas kelas; satu ruang boleh berisi beberapa mata pelajaran asalkan kelasnya berbeda. Satu siswa hanya satu ruang per periode.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2.5">
          <label class="sr-only" for="periode-ruang">Periode ujian</label>
          <div class="relative">
            <select
              id="periode-ruang"
              v-model="periode"
              class="min-h-10 rounded-xl border border-[#E7EBF2] bg-white px-3.5 pr-8 text-xs font-bold text-slate-700 outline-none focus:border-[#1B5FD9] shadow-2xs cursor-pointer"
            >
              <option v-for="p in periodeList" :key="p" :value="p">
                {{ p }}{{ periodeList.slice(0, 4).includes(p) ? '' : ' (arsip)' }}
              </option>
            </select>
          </div>
          <template v-if="!arsip && bolehBuat">
            <button
              type="button"
              class="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#101828] hover:bg-black px-4 py-2 text-xs font-bold text-white shadow-sm transition-all active:scale-95 cursor-pointer"
              @click="bukaForm()"
            >
              <AdminV2Icon name="plus" :size="13" />
              <span>Buat Ruang</span>
            </button>
          </template>
        </div>
      </div>

      <div v-if="arsip" class="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900 shadow-2xs">
        <AdminV2Icon name="info" :size="16" class="text-blue-600 shrink-0" />
        <p class="font-medium">Periode arsip: ruang, siswa, dan pelanggaran masih dapat dilihat, tetapi tidak dapat diubah.</p>
      </div>

      <!-- Ringkasan Statistik Ruang Ujian -->
      <div v-if="bolehUbah" class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <!-- Metric 1: Total Ruang -->
        <div class="rounded-2xl border border-[#E7EBF2] bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.04)] flex items-center gap-3.5">
          <div class="w-11 h-11 rounded-xl bg-blue-50 text-[#1B5FD9] border border-blue-100/80 flex items-center justify-center shrink-0 shadow-2xs">
            <AdminV2Icon name="bldg" :size="18" />
          </div>
          <div class="min-w-0">
            <span class="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block">Total Ruang Ujian</span>
            <b class="text-xl font-black text-slate-900 tabular-nums">{{ ruang.length }} <span class="text-xs font-semibold text-slate-500">Ruang</span></b>
          </div>
        </div>

        <!-- Metric 2: Siswa di Ruang -->
        <div class="rounded-2xl border border-[#E7EBF2] bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.04)] flex items-center gap-3.5">
          <div class="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100/80 flex items-center justify-center shrink-0 shadow-2xs">
            <AdminV2Icon name="users" :size="18" />
          </div>
          <div class="min-w-0">
            <span class="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block">Siswa Teralokasi</span>
            <b class="text-xl font-black text-slate-900 tabular-nums">{{ siswaDiRuang }} <span class="text-xs font-semibold text-slate-500">Siswa</span></b>
          </div>
        </div>

        <!-- Metric 3: Siswa Belum Punya Ruang -->
        <div
          class="rounded-2xl border bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.04)] flex items-center gap-3.5"
          :class="siswaBelumRuang && !arsip ? 'border-amber-200 bg-amber-50/20' : 'border-[#E7EBF2]'"
        >
          <div
            class="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-2xs border"
            :class="siswaBelumRuang && !arsip ? 'bg-amber-100/70 text-amber-800 border-amber-200' : 'bg-slate-100 text-slate-500 border-slate-200'"
          >
            <AdminV2Icon :name="siswaBelumRuang && !arsip ? 'alert' : 'check'" :size="18" />
          </div>
          <div class="min-w-0">
            <span class="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider block">Belum Punya Ruang</span>
            <b
              class="text-xl font-black tabular-nums"
              :class="siswaBelumRuang && !arsip ? 'text-amber-800' : 'text-slate-900'"
            >
              {{ siswaBelumRuang }} <span class="text-xs font-semibold text-slate-500">Siswa</span>
            </b>
          </div>
        </div>
      </div>

      <!-- Jadwal pengawasan akun ini -->
      <section v-if="!error && !loading && jadwalSaya.length" class="rounded-2xl border border-[#1B5FD9]/30 bg-white p-4 sm:p-5">
        <h3 class="text-sm font-extrabold text-[#101828]">Jadwal Pengawasan Saya</h3>
        <p class="mt-0.5 text-xs text-[#667085]">Ruang dan jadwal yang ditugaskan kepada Anda pada {{ periode }}. Kode pembuka kunci siswa ada di menu Alert Ujian ruang tersebut.</p>
        <ul class="mt-3 divide-y divide-[#EFF2F7]">
          <li v-for="j in jadwalSaya" :key="j.key" class="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="min-w-0">
              <b class="block break-words text-sm font-bold text-[#101828]">{{ j.ruang }} · {{ j.subject }}</b>
              <span class="text-xs text-[#667085]">{{ j.date }} · {{ j.time }} · {{ j.name }} · {{ j.kelas }} kelas</span>
            </div>
            <div class="flex shrink-0 items-center gap-2">
              <span class="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold" :class="j.status === 'Berlangsung' ? 'bg-[#E7F8F0] text-[#087C52]' : j.status === 'Selesai' ? 'bg-[#EFF2F7] text-[#344054]' : 'bg-[#FEF4E5] text-[#AD6504]'">{{ j.status }}</span>
              <button type="button" class="min-h-11 rounded-xl bg-[#1B5FD9] px-4 text-xs font-bold text-white hover:bg-[#164fb6]" @click="bukaRuang(j.roomId)">Buka Ruang</button>
            </div>
          </li>
        </ul>
      </section>

      <div v-if="error" class="rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-3 text-xs text-rose-700 font-medium" role="alert">{{ error }}. Pastikan migrasi 0033 dan 0088 sudah dijalankan.</div>
      <div v-else-if="loading" class="rounded-2xl border border-[#E7EBF2] bg-white p-8 text-center text-xs text-slate-500">Memuat ruang ujian…</div>

      <!-- Grid Kartu Ruang Ujian Modern & Terstruktur -->
      <div v-else-if="ruangTampil.length" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <article
          v-for="item in ruangTampil"
          :key="item.id"
          class="bg-white border border-[#E7EBF2] hover:border-[#1B5FD9] rounded-2xl p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04),0_6px_16px_-6px_rgba(16,24,40,0.06)] hover:shadow-[0_8px_24px_-4px_rgba(27,95,217,0.12)] -translate-y-0 hover:-translate-y-0.5 transition-all duration-200 group flex flex-col justify-between cursor-pointer"
          @click="bukaRuang(item.id)"
        >
          <div>
            <!-- Top Row: Nama Ruang & Status Badge -->
            <div class="flex items-center justify-between gap-3 mb-3">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="w-10 h-10 rounded-xl bg-blue-50 text-[#1B5FD9] border border-blue-100/80 flex items-center justify-center shrink-0 shadow-2xs group-hover:bg-[#1B5FD9] group-hover:text-white transition-colors">
                  <AdminV2Icon name="bldg" :size="18" />
                </div>
                <h3 class="text-lg font-black text-slate-900 group-hover:text-[#1B5FD9] transition-colors tracking-tight truncate">
                  {{ item.name }}
                </h3>
              </div>

              <!-- Status Badge -->
              <span
                class="text-[10.5px] font-black px-2.5 py-1 rounded-full border shadow-2xs shrink-0 flex items-center gap-1.5"
                :class="item.jumlahSiswa >= item.capacity
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : item.jumlahSiswa > 0
                    ? 'bg-blue-50 border-blue-200 text-blue-700'
                    : 'bg-slate-100 border-slate-200 text-slate-600'"
              >
                <span
                  class="w-1.5 h-1.5 rounded-full"
                  :class="item.jumlahSiswa >= item.capacity
                    ? 'bg-emerald-500'
                    : item.jumlahSiswa > 0
                      ? 'bg-blue-600'
                      : 'bg-slate-400'"
                />
                <span>{{ item.jumlahSiswa >= item.capacity ? 'Penuh' : item.jumlahSiswa > 0 ? 'Terisi' : 'Kosong' }}</span>
              </span>
            </div>

            <!-- Capacity & Progress Tile -->
            <div class="bg-slate-50/80 rounded-xl p-3 border border-slate-150 space-y-2 group-hover:bg-blue-50/30 group-hover:border-blue-200/60 transition-colors">
              <div class="flex items-center justify-between text-xs">
                <span class="text-slate-500 font-medium">Keterisian Siswa</span>
                <span class="font-mono font-bold text-slate-900">
                  <b class="text-slate-900 font-black text-sm">{{ item.jumlahSiswa }}</b>
                  <span class="text-slate-400 font-normal"> / {{ item.capacity }} kursi</span>
                  <span class="text-[10.5px] text-slate-500 font-semibold ml-1">({{ persenIsi(item) }}%)</span>
                </span>
              </div>
              <div class="h-2 overflow-hidden rounded-full bg-slate-200/70">
                <div
                  class="h-full rounded-full transition-all duration-300"
                  :class="item.jumlahSiswa >= item.capacity ? 'bg-emerald-500' : item.jumlahSiswa > 0 ? 'bg-[#1B5FD9]' : 'bg-slate-300'"
                  :style="{ width: `${persenIsi(item)}%` }"
                />
              </div>
            </div>
          </div>

          <!-- Card Actions Footer -->
          <div class="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <span class="inline-flex items-center gap-1.5 text-xs font-bold text-[#1B5FD9] group-hover:text-blue-700 group-hover:translate-x-0.5 transition-transform">
              <span>Buka Ruang</span>
              <span>&rarr;</span>
            </span>

            <div v-if="!arsip && bolehKelola" class="flex items-center gap-1.5">
              <button v-if="bolehUbah"
                type="button"
                class="px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50/60 hover:bg-blue-100 text-xs font-bold text-[#1B5FD9] transition-colors cursor-pointer shadow-2xs active:scale-95"
                title="Atur pengawas tiap jadwal ruang ini"
                @click.stop="bukaRuang(item.id, 'atur')"
              >
                Atur Pengawas
              </button>
              <button v-if="bolehUbah"
                type="button"
                class="px-2.5 py-1 rounded-lg border border-[#E7EBF2] bg-white hover:bg-slate-50 hover:border-slate-300 text-xs font-bold text-slate-700 transition-colors cursor-pointer shadow-2xs active:scale-95"
                title="Ubah ruang"
                @click.stop="bukaForm(item)"
              >
                Ubah
              </button>
              <button v-if="bolehHapus"
                type="button"
                class="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50/50 hover:bg-rose-100 text-xs font-bold text-rose-700 transition-colors cursor-pointer shadow-2xs active:scale-95"
                title="Hapus ruang"
                @click.stop="hapus(item)"
              >
                Hapus
              </button>
            </div>
          </div>
        </article>
      </div>

      <div v-else class="rounded-2xl border border-[#E7EBF2] bg-white p-10 text-center shadow-xs">
        <div class="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center mb-3">
          <AdminV2Icon name="bldg" :size="20" />
        </div>
        <p class="text-base font-bold text-slate-900">{{ bolehUbah ? `Belum ada ruang untuk ${periode}` : `Belum ada tugas pengawasan pada ${periode}` }}</p>
        <p class="mx-auto mt-1 max-w-md text-xs text-slate-500">
          {{ bolehBuat ? "Klik Buat Ruang. Anda dapat membuat satu ruang, atau banyak ruang sekaligus dengan siswa dibagi otomatis." : bolehUbah ? "Ruang ujian dibuat oleh Superadmin." : "Ruang dan jadwal yang Anda awasi akan tampil di sini setelah ditugaskan oleh pengelola Ruang Ujian." }}
        </p>
        <button
          v-if="bolehBuat && !arsip"
          type="button"
          class="mt-4 px-5 py-2.5 rounded-xl bg-[#101828] hover:bg-black text-white text-xs font-bold transition-all cursor-pointer shadow-sm"
          @click="bukaForm()"
        >
          + Buat Ruang Ujian
        </button>
      </div>
    </template>

    <!-- FORM RUANG -->
    <Teleport to="body">
      <div v-if="formOpen" class="fixed inset-0 z-[100] flex items-end justify-center overflow-y-auto bg-black/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Form ruang ujian" @keydown.esc="formOpen = false">
        <div class="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-[#E7EBF2] bg-white shadow-2xl sm:rounded-2xl">
          <div class="flex items-center justify-between border-b border-[#E7EBF2] p-5">
            <div><span class="text-[10px] font-extrabold uppercase tracking-wider text-[#1B5FD9]">{{ periode }}</span><h3 class="mt-0.5 text-base font-extrabold text-[#101828]">{{ form.id ? 'Ubah Ruang Ujian' : 'Buat Ruang Ujian' }}</h3></div>
            <button type="button" class="flex h-9 w-9 items-center justify-center rounded-lg text-[#667085] hover:bg-[#EFF2F7]" aria-label="Tutup" @click="formOpen = false"><AdminV2Icon name="x" :size="16" /></button>
          </div>
          <div v-if="!form.id" class="grid grid-cols-2 gap-2 px-5 pt-5" role="tablist" aria-label="Cara membuat ruang">
            <button type="button" role="tab" :aria-selected="mode === 'satu'" class="rounded-xl border p-3 text-left" :class="mode === 'satu' ? 'border-[#1B5FD9] bg-[#E8F0FE]' : 'border-[#E7EBF2] bg-white'" @click="pilihMode('satu')">
              <b class="block text-xs font-extrabold text-[#101828]">Satu ruang</b>
              <span class="mt-0.5 block text-[11px] leading-snug text-[#667085]">Buat ruang kosong, siswa dipilih sendiri.</span>
            </button>
            <button type="button" role="tab" :aria-selected="mode === 'banyak'" class="rounded-xl border p-3 text-left" :class="mode === 'banyak' ? 'border-[#1B5FD9] bg-[#E8F0FE]' : 'border-[#E7EBF2] bg-white'" @click="pilihMode('banyak')">
              <b class="block text-xs font-extrabold text-[#101828]">Banyak ruang</b>
              <span class="mt-0.5 block text-[11px] leading-snug text-[#667085]">Siswa dibagi acak ke semua ruang otomatis.</span>
            </button>
          </div>
          <div v-if="mode === 'satu'" class="space-y-3.5 p-5 text-xs">
            <div><label class="mb-1 block font-bold text-[#344054]" for="rg-nama">Nama ruang *</label><input id="rg-nama" v-model="form.name" type="text" class="w-full rounded-xl border border-[#E7EBF2] p-3 text-sm outline-none focus:border-[#1B5FD9]"></div>
            <div><label class="mb-1 block font-bold text-[#344054]" for="rg-kap">Kapasitas siswa *</label><input id="rg-kap" v-model.number="form.capacity" type="number" min="1" max="60" inputmode="numeric" class="w-full rounded-xl border border-[#E7EBF2] p-3 text-sm outline-none focus:border-[#1B5FD9]"><p class="mt-1 text-[#667085]">Umumnya 28–30 siswa, menyesuaikan kondisi ruang.</p></div>
          </div>
          <div v-else class="space-y-3.5 p-5 text-xs">
            <div class="grid grid-cols-2 gap-3">
              <div><label class="mb-1 block font-bold text-[#344054]" for="gn-jml">Jumlah ruang *</label><input id="gn-jml" v-model.number="gen.jumlah" type="number" min="1" max="100" inputmode="numeric" class="w-full rounded-xl border border-[#E7EBF2] p-3 text-sm outline-none focus:border-[#1B5FD9]"></div>
              <div><label class="mb-1 block font-bold text-[#344054]" for="gn-kap">Kapasitas per ruang *</label><input id="gn-kap" v-model.number="gen.kapasitas" type="number" min="1" max="60" inputmode="numeric" class="w-full rounded-xl border border-[#E7EBF2] p-3 text-sm outline-none focus:border-[#1B5FD9]"></div>
            </div>
            <fieldset>
              <legend class="mb-1.5 font-bold text-[#344054]">Batasi kelas <span class="font-normal text-[#667085]">(kosong = semua kelas {{ grade }})</span></legend>
              <div class="flex flex-wrap gap-1.5">
                <button v-for="c in gradeClasses" :key="c.id" type="button" class="min-h-9 rounded-lg border px-3 text-xs font-bold" :class="gen.classIds.includes(c.id) ? 'border-[#1B5FD9] bg-[#E8F0FE] text-[#0A2A5C]' : 'border-[#E7EBF2] text-[#475467]'" :aria-pressed="gen.classIds.includes(c.id)" @click="toggleKelas(c.id)">{{ c.name }}</button>
              </div>
            </fieldset>
            <div class="rounded-xl bg-[#E8F0FE] p-3 text-[#0A2A5C]">
              <p v-if="bebasMuat" class="font-semibold">Menghitung siswa…</p>
              <template v-else>
                <p class="font-bold">{{ bebasTerpilih.length }} siswa belum punya ruang akan dibagi acak dan merata, sekitar {{ perRuang }} siswa per ruang.</p>
                <p v-if="kelebihan" class="mt-1 font-bold text-[#B42318]">{{ kelebihan }} siswa tidak kebagian karena melebihi kapasitas. Tambah jumlah ruang atau kapasitas.</p>
              </template>
            </div>
          </div>
          <div class="flex gap-2 border-t border-[#E7EBF2] bg-[#F8FAFD] p-4">
            <button type="button" class="min-h-11 flex-1 rounded-xl border border-[#E7EBF2] bg-white text-xs font-bold text-[#344054]" @click="formOpen = false">Batal</button>
            <button v-if="mode === 'satu'" type="button" class="min-h-11 flex-1 rounded-xl bg-[#1B5FD9] text-xs font-bold text-white disabled:opacity-60" :disabled="saving" @click="simpanForm">{{ saving ? 'Menyimpan…' : 'Simpan' }}</button>
            <button v-else type="button" class="min-h-11 flex-1 rounded-xl bg-[#1B5FD9] text-xs font-bold text-white disabled:opacity-60" :disabled="saving || bebasMuat" @click="jalankanGenerate">{{ saving ? 'Membuat…' : 'Buat & Bagi Siswa' }}</button>
          </div>
        </div>
      </div>
    </Teleport>

  </div>
</template>
