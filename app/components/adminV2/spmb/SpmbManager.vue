<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useQueryRef, useRiwayatTampilan } from '~/composables/useQueryRef'
import SpmbDetail from '~/components/adminV2/spmb/SpmbDetail.vue'
import SpmbFormEdit from '~/components/adminV2/spmb/SpmbFormEdit.vue'
import SpmbFormManual from '~/components/adminV2/spmb/SpmbFormManual.vue'
import SpmbFlow from '~/components/adminV2/spmb/SpmbFlow.vue'
import SpmbWaPanel from '~/components/adminV2/spmb/SpmbWaPanel.vue'
import SpmbExcelModal from '~/components/adminV2/spmb/SpmbExcelModal.vue'
import PaginationSpmb from '~/components/adminV2/spmb/flow/PaginationSpmb.vue'
import { usePaginasiSpmb } from '~/composables/usePaginasiSpmb'
import {
  SPMB_JURUSAN_SMK, SPMB_TAHUN_AJARAN, csvSpmb, fmtWaktuSpmb, jenjangKeyDari, useSpmbAdmin,
  type SpmbAdminRecord, type SpmbJenjangKey, type SpmbStatus
} from '~/composables/useSpmbAdmin'

const props = defineProps<{ jenjang: SpmbJenjangKey }>()

const admin = useSpmbAdmin()
const menyegarkan = ref(false)
async function segarkan() {
  menyegarkan.value = true
  await admin.muatDariDb()
  menyegarkan.value = false
}
onMounted(() => admin.muat())

type Tampilan = 'daftar' | 'detail' | 'formulir'
// Sub-tampilan disimpan di URL (?detail= / ?edit= / ?form=manual / ?sampah=1)
// agar Back kembali ke tab/langkah/menu sebelumnya persis.
const route = useRoute()
const riwayat = useRiwayatTampilan()
const pilihanId = computed(() => typeof route.query.detail === 'string' ? route.query.detail : '')
const editId = computed(() => typeof route.query.edit === 'string' ? route.query.edit : '')
const formManual = computed(() => route.query.form === 'manual')
const tampilan = computed<Tampilan>(() => (editId.value || formManual.value ? 'formulir' : pilihanId.value ? 'detail' : 'daftar'))
// Satu navigasi: stepper 5 langkah. Tab lama (?tab=) dipertahankan sebagai
// state internal + kompatibilitas tautan lama, tapi tidak lagi ditampilkan.
const tabAktif = useQueryRef('tab', 'pendaftar', ['pendaftar', 'alur', 'penempatan'] as const)
const langkahQ = useQueryRef('langkah', '1', ['1', '2', '3', '4', '5'] as const)
const LANGKAH_SPMB = [
  { n: 1, judul: 'Pendaftar', sub: 'data & berkas' },
  { n: 2, judul: 'Notifikasi WA', sub: 'pengingat ke wali' },
  { n: 3, judul: 'Tes & Wawancara', sub: 'jadwal · soal · hasil' },
  { n: 4, judul: 'Keputusan', sub: 'lulus / tidak' },
  { n: 5, judul: 'Siswa SPMB', sub: 'NIS sementara · penempatan' }
]
const langkahAktif = computed(() => tabAktif.value === 'pendaftar' ? 1 : tabAktif.value === 'penempatan' ? 5 : Math.max(1, Number(langkahQ.value)))
const router = useRouter()
function keLangkah(n: number) {
  const q = { ...route.query }
  if (n === 1) { delete q.tab; delete q.langkah; delete q.bagian }
  else {
    q.tab = 'alur'; q.langkah = String(n)
    if (n !== 5) delete q.bagian
  }
  void router.push({ query: q })
}
// Tautan lama: ?tab=penempatan -> langkah 5 bagian penempatan;
// ?tab=alur&langkah=1 -> langkah 1 (daftar pendaftar utama).
watch([tabAktif, langkahQ], ([tab, langkah]) => {
  if (tab === 'penempatan') void router.replace({ query: { ...route.query, tab: 'alur', langkah: '5', bagian: 'penempatan' } })
  else if (tab === 'alur' && langkah === '1') void router.replace({ query: { ...route.query, tab: undefined, langkah: undefined, bagian: undefined } })
}, { immediate: true })
const menuLainnya = ref(false)
const sampahQ = useQueryRef('sampah', '0', ['0', '1'])
const tampilSampah = computed(() => sampahQ.value === '1')
const filterStatus = ref('Semua')
const filterJurusan = ref('Semua jurusan')
const filterSumber = ref('Semua sumber')
const cari = ref('')
const urut = ref('Terbaru')
const toastPesan = ref('')
let toastTimer: ReturnType<typeof setTimeout> | undefined

watch(() => props.jenjang, () => {
  // Ganti jenjang tidak memindahkan tab: admin tetap di halaman yang dibuka.
  riwayat.ganti({ detail: undefined, edit: undefined, form: undefined, sampah: undefined })
  filterStatus.value = 'Semua'
  filterJurusan.value = 'Semua jurusan'
  filterSumber.value = 'Semua sumber'
  cari.value = ''
})

const tabelEl = ref<HTMLElement | null>(null)
function toggleSampah() {
  const masuk = !tampilSampah.value
  sampahQ.value = masuk ? '1' : '0'
  if (masuk) {
    // Masuk mode sampah: longgarkan semua filter agar data terhapus
    // tidak tersembunyi filter lama, lalu gulir tabel ke pandangan.
    filterStatus.value = 'Semua'
    filterJurusan.value = 'Semua jurusan'
    filterSumber.value = 'Semua sumber'
    cari.value = ''
    void nextTick(() => tabelEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
}

const toastTipe = ref<'success' | 'failed'>('success')
function toast(pesan: string, tipe: 'success' | 'failed' = 'success') {
  toastPesan.value = pesan
  toastTipe.value = tipe
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toastPesan.value = '' }, 3600)
}

const perJenjang = computed(() => admin.records.value.filter(r => jenjangKeyDari(r) === props.jenjang))
const aktif = computed(() => perJenjang.value.filter(r => !r.deleted))
const sampah = computed(() => perJenjang.value.filter(r => r.deleted))
const kuotaJenjang = computed(() => admin.kuota.value[props.jenjang])
const jumlahDiterima = computed(() => aktif.value.filter(r => r.status === 'Diterima').length)
const kuotaPenuh = computed(() => jumlahDiterima.value >= kuotaJenjang.value)

const chips = computed(() => ['Semua', 'Menunggu verifikasi', 'Pembayaran terverifikasi', 'Diterima', 'Ditolak'].map(s => ({
  label: s,
  jumlah: s === 'Semua' ? aktif.value.length : aktif.value.filter(r => r.status === s).length
})))
const belumDitempatkan = computed(() => aktif.value.filter(r => r.status === 'Diterima' && !r.kelas).length)

const tersaring = computed(() => {
  let rows = tampilSampah.value ? [...sampah.value] : [...aktif.value]
  if (filterStatus.value !== 'Semua') rows = rows.filter(r => r.status === filterStatus.value)
  if (props.jenjang === 'SMK' && filterJurusan.value !== 'Semua jurusan') rows = rows.filter(r => r.jurusan === filterJurusan.value)
  if (filterSumber.value === 'Online') rows = rows.filter(r => r.via === 'Online')
  if (filterSumber.value === 'Manual') rows = rows.filter(r => r.via === 'Manual')
  const q = cari.value.trim().toLowerCase()
  if (q) rows = rows.filter(r => r.s_nama.toLowerCase().includes(q) || r.s_nisn.includes(q) || r.id.toLowerCase().includes(q))
  rows.sort((a, b) => {
    if (urut.value === 'Terlama') return a.waktu.localeCompare(b.waktu)
    if (urut.value === 'Nama A–Z') return a.s_nama.localeCompare(b.s_nama)
    return b.waktu.localeCompare(a.waktu)
  })
  return rows
})
const pg = usePaginasiSpmb(() => tersaring.value, () => [cari.value, filterStatus.value, filterJurusan.value, filterSumber.value, urut.value, tampilSampah.value, props.jenjang])

const pilihan = computed(() => admin.records.value.find(r => r.id === pilihanId.value) || null)
const untukEdit = computed(() => (editId.value ? admin.records.value.find(r => r.id === editId.value) || null : null))

const chipStatusKelas: Record<string, string> = {
  'Menunggu verifikasi': 'bg-[#FFFAEB] text-[#B54708]',
  'Pembayaran terverifikasi': 'bg-[#EFF8FF] text-[#175CD3]',
  'Diterima': 'bg-[#ECFDF3] text-[#027A48]',
  'Ditolak': 'bg-[#FEF3F2] text-[#B42318]'
}
const titikStatusKelas: Record<string, string> = {
  'Menunggu verifikasi': 'bg-amber-500',
  'Pembayaran terverifikasi': 'bg-sky-500',
  'Diterima': 'bg-emerald-500',
  'Ditolak': 'bg-red-500'
}
function inisialNama(nama: string): string {
  const kata = (nama || '?').trim().split(/\s+/).slice(0, 2)
  return kata.map(k => k[0]?.toUpperCase() || '').join('') || '?'
}

function bukaDetail(id: string) { riwayat.dorong({ detail: id, edit: undefined, form: undefined }) }
// Detail dari Tes & Kelulusan tidak memindahkan tab: Back kembali ke langkah asal persis.
function bukaDetailDariFlow(id: string) { bukaDetail(id) }
function bukaFormulir(id = '') {
  if (id) riwayat.dorong({ edit: id, form: undefined })
  else riwayat.dorong({ form: 'manual', edit: undefined, detail: undefined })
}
function kembaliDetail() { riwayat.kembali({ detail: undefined, edit: undefined, form: undefined }) }
function kembaliFormulir() { riwayat.kembali({ edit: undefined, form: undefined }) }

async function simpanFormulir(record: SpmbAdminRecord, asli?: File | null) {
  if (asli) {
    try {
      const supabase = useSupabaseClient()
      const berkas = await kompresGambar(asli)
      const nama = berkas.name.replace(/[^\w.\-]+/g, '_')
      const { error } = await supabase.storage.from('spmb-bukti').upload(`${record.id}/${nama}`, berkas)
      if (!error) {
        record.bukti_path = `${record.id}/${nama}`
        record.bukti = nama
      }
    } catch { /* nama berkas tetap tercatat dari formulir */ }
  }
  const i = admin.records.value.findIndex(r => r.id === record.id)
  const waBerubah = i >= 0 && admin.records.value[i]!.o_hp !== record.o_hp
  if (i >= 0) admin.records.value[i] = record
  else admin.records.value.push(record)
  admin.simpan()
  const tersimpanDb = await admin.simpanRecordDb(record)
  if (!tersimpanDb) {
    toast(`Data ${record.s_nama} belum tersimpan ke database. Periksa koneksi lalu simpan lagi.`, 'failed')
    return
  }
  if (i >= 0) {
    toast(waBerubah
      ? `Nomor WA wali ${record.s_nama} diperbarui ke ${record.o_hp}. Kirim ulang notifikasi WA dari tombol di bawah.`
      : `Data ${record.s_nama} diperbarui.`)
    riwayat.ganti({ detail: record.id, edit: undefined, form: undefined })
  } else {
    toast(`Pendaftaran manual ${record.s_nama} tersimpan dengan ID ${record.id}.`)
    riwayat.ganti({ detail: undefined, edit: undefined, form: undefined })
  }
}

// Wizard edit menyimpan langsung ke database; daftar dimuat ulang dari sana,
// lalu kembali ke detail agar notifikasi WA bisa dikirim ulang.
function editSelesai(waBerubah: boolean) {
  const id = editId.value
  const nama = untukEdit.value?.s_nama || ''
  admin.termuat.value = false
  admin.muat()
  toast(waBerubah
    ? `Nomor WA penerima notifikasi ${nama} diperbarui. Kirim ulang notifikasi WA dari tombol di bawah.`
    : `Data ${nama} diperbarui.`)
  riwayat.ganti({ detail: id, edit: undefined, form: undefined })
}

// Wizard manual menyimpan langsung ke database; daftar dimuat ulang dari sana.
function manualSelesai(reg: { id: string, s_nama: string }) {
  admin.termuat.value = false
  admin.muat()
  toast(`Pendaftaran manual ${reg.s_nama} tersimpan dengan ID ${reg.id}.`)
  riwayat.ganti({ detail: undefined, edit: undefined, form: undefined })
}

const waMengirim = ref(false)
// WA status masuk satu antrean wa_outbox (tercatat di Log WA Langkah 2),
// terkirim bergiliran jeda 15-30 detik pukul 06.00-21.00 WIB.
// ulang=true untuk tombol manual Kirim WA (kirim ulang); ubah status otomatis
// tidak mengulang status yang sama ke nomor yang sama.
async function kirimWa(r: SpmbAdminRecord, ulang = false) {
  if (waMengirim.value) return
  waMengirim.value = true
  try {
    const hasil = await $fetch<{ ok: boolean; pesan: string }>('/api/admin/spmb/wa-kirim', { method: 'POST', body: { id: r.id, ulang } })
    toast(hasil.pesan, hasil.ok ? 'success' : 'failed')
  } catch (e: any) {
    toast(`Notifikasi WA gagal diantrekan — ${e?.data?.statusMessage || 'server bermasalah.'}`, 'failed')
  } finally {
    waMengirim.value = false
  }
}
function kirimWaId(id: string) {
  const r = admin.records.value.find(x => x.id === id)
  if (r) void kirimWa(r, true)
}

async function ubahStatus(id: string, status: SpmbStatus) {
  const r = admin.records.value.find(x => x.id === id)
  if (!r) return
  if (status === 'Diterima' && r.status !== 'Diterima' && kuotaPenuh.value) {
    toast(`Kuota ${props.jenjang} sudah penuh (${kuotaJenjang.value}). Naikkan kuota dulu bila memang ditambah.`, 'failed')
    return
  }
  r.status = status
  admin.simpan()
  void admin.simpanRecordDb(r)
  toast(`Status ${r.s_nama} sekarang: ${status}.`)
  // Notifikasi WhatsApp ke wali mengikuti setiap perubahan status.
  await kirimWa(r)
}

function hapus(id: string) {
  const r = admin.records.value.find(x => x.id === id)
  if (!r) return
  r.deleted = true
  admin.simpan()
  void admin.simpanRecordDb(r)
  riwayat.ganti({ detail: undefined, edit: undefined, form: undefined })
  toast(`${r.s_nama} dipindahkan ke sampah (soft delete).`)
}
function pulihkan(id: string) {
  const r = admin.records.value.find(x => x.id === id)
  if (!r) return
  r.deleted = false
  admin.simpan()
  void admin.simpanRecordDb(r)
  toast(`${r.s_nama} dipulihkan ke daftar pendaftar.`)
}

function ubahKuota() {
  const jawab = window.prompt(`Kuota penerimaan ${props.jenjang} tahun ajaran ${SPMB_TAHUN_AJARAN} (gabungan online + manual):`, String(kuotaJenjang.value))
  if (jawab === null) return
  const n = parseInt(jawab, 10)
  if (!n || n < 1) return toast('Kuota harus berupa angka lebih dari 0.', 'failed')
  admin.kuota.value = { ...admin.kuota.value, [props.jenjang]: n }
  admin.simpanPengaturan()
  toast(`Kuota ${props.jenjang} diubah menjadi ${n}.`)
}

const excelBuka = ref(false)

function eksporCsv() {
  const csv = csvSpmb(aktif.value)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }))
  a.download = `spmb-${props.jenjang.toLowerCase()}-2027.csv`
  a.click()
  URL.revokeObjectURL(a.href)
  toast('File CSV pendaftar diunduh.')
}
</script>

<template>
  <div class="space-y-4">
    <SpmbDetail
      v-if="tampilan === 'detail' && pilihan"
      :record="pilihan"
      @kembali="kembaliDetail"
      @status="ubahStatus"
      @hapus="hapus"
      @ubah="bukaFormulir"
      @wa="kirimWaId"
    />
    <SpmbFormManual
      v-else-if="tampilan === 'formulir' && formManual"
      :jenjang="jenjang"
      @selesai="manualSelesai"
      @batal="kembaliFormulir"
    />
    <SpmbFormEdit
      v-else-if="tampilan === 'formulir' && untukEdit"
      :key="untukEdit.id"
      :jenjang="jenjang"
      :record="untukEdit"
      @selesai="editSelesai"
      @batal="kembaliFormulir"
    />

    <template v-else>
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 class="text-[22px] font-bold tracking-tight text-slate-900">Manajemen SPMB</h1>
          <p class="mt-0.5 text-[13px] text-slate-500">{{ jenjang === 'SMK' ? 'SMK IT Attaqwa 9' : 'SMP IT Bina Cendekia Assalam' }} · Tahun Ajaran {{ SPMB_TAHUN_AJARAN }}</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <SpmbWaPanel />
          <div class="relative">
            <button type="button" class="inline-flex min-h-10 items-center rounded-lg px-3 text-[13px] font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800" :aria-expanded="menuLainnya" @click="menuLainnya = !menuLainnya">Lainnya ▾</button>
            <div v-if="menuLainnya" class="absolute right-0 z-40 mt-1 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
              <button type="button" class="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] text-slate-700 transition hover:bg-slate-50" @click="menuLainnya = false; keLangkah(1); toggleSampah()">{{ tampilSampah ? '← Daftar Pendaftar' : 'Sampah' }} <span class="rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-600">{{ sampah.length }}</span></button>
              <button type="button" class="block w-full rounded-lg px-3 py-2 text-left text-[13px] text-slate-700 transition hover:bg-slate-50" @click="menuLainnya = false; eksporCsv()">Ekspor CSV</button>
              <button type="button" class="block w-full rounded-lg px-3 py-2 text-left text-[13px] text-slate-700 transition hover:bg-slate-50" @click="menuLainnya = false; excelBuka = true">Impor / Ekspor Excel</button>
            </div>
          </div>
          <button v-if="langkahAktif === 1" type="button" class="inline-flex min-h-10 items-center rounded-lg bg-[#1B5FD9] px-4 text-[13px] font-semibold text-white transition hover:bg-[#175CD3]" @click="bukaFormulir()">+ Tambah Manual</button>
        </div>
      </div>

      <SpmbExcelModal :open="excelBuka" :jenjang="jenjang" @close="excelBuka = false" @selesai="toast" />

      <nav class="flex min-w-0 overflow-x-auto rounded-xl border border-slate-200 bg-white" aria-label="Langkah Manajemen SPMB">
        <button
          v-for="s in LANGKAH_SPMB" :key="s.n" type="button"
          class="flex flex-1 items-center gap-2.5 whitespace-nowrap border-b-2 px-4 py-3 text-left transition"
          :class="[langkahAktif === s.n ? 'border-[#1B5FD9] bg-blue-50/70' : 'border-transparent hover:bg-slate-50', s.n > 1 ? 'border-l border-l-slate-100' : '']"
          :aria-current="langkahAktif === s.n ? 'step' : undefined"
          @click="keLangkah(s.n)"
        >
          <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full text-xs font-semibold" :class="langkahAktif === s.n ? 'bg-[#1B5FD9] text-white' : 'border border-slate-200 text-slate-500'">{{ s.n }}</span>
          <span class="min-w-0">
            <span class="block text-[13.5px] font-semibold text-slate-800">{{ s.judul }}<span v-if="s.n === 5 && belumDitempatkan" class="ml-1.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700">{{ belumDitempatkan }} menunggu</span></span>
            <span class="hidden text-[11.5px] font-normal text-slate-500 lg:block">{{ s.sub }}</span>
          </span>
        </button>
      </nav>

      <SpmbFlow v-if="tabAktif === 'alur'" :jenjang="jenjang" @toast="toast" @detail="bukaDetailDariFlow" />

      <template v-if="tabAktif === 'pendaftar'">
        <div class="rounded-2xl border border-slate-200 bg-white p-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p class="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-400">Kuota {{ jenjang }} · {{ SPMB_TAHUN_AJARAN }}</p>
              <p class="mt-1 text-sm text-slate-600">Diterima <span class="font-bold text-slate-900">{{ jumlahDiterima }}</span> dari <span class="font-bold text-slate-900">{{ kuotaJenjang }}</span> · Sisa <span class="font-bold text-emerald-600">{{ Math.max(0, kuotaJenjang - jumlahDiterima) }}</span></p>
            </div>
            <div class="flex items-center gap-2.5">
              <span class="rounded-full bg-blue-50 px-3 py-1 text-sm font-black text-blue-700 ring-1 ring-blue-100">{{ Math.min(100, Math.round(jumlahDiterima / kuotaJenjang * 100)) }}%</span>
              <button type="button" class="rounded-full border border-slate-200 px-3.5 py-1.5 text-sm font-semibold text-slate-600 transition hover:border-slate-300 hover:text-slate-800" @click="ubahKuota">Ubah Kuota</button>
            </div>
          </div>
          <div class="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100"><div class="h-full rounded-full bg-gradient-to-r from-[#1B5FD9] to-[#38BDF8] transition-all" :style="{ width: `${Math.min(100, Math.round(jumlahDiterima / kuotaJenjang * 100))}%` }" /></div>
          <p class="mt-2.5 text-xs text-slate-400">Total pendaftar {{ aktif.length }} — Online {{ aktif.filter(r => r.via === 'Online').length }} · Manual {{ aktif.filter(r => r.via === 'Manual').length }}. Kuota berlaku gabungan untuk pendaftaran online dan manual.</p>
        </div>

        <div v-if="tampilSampah" class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-5 py-3.5">
          <p class="text-sm font-semibold text-red-700">Mode Sampah — menampilkan {{ sampah.length }} data yang dihapus (soft delete). Data di sini tidak terhitung dalam kuota &amp; statistik.</p>
          <button type="button" class="rounded-full bg-white px-3.5 py-1.5 text-[13px] font-bold text-red-700 ring-1 ring-red-200 transition hover:bg-red-100" @click="toggleSampah">Kembali ke daftar pendaftar</button>
        </div>

        <div ref="tabelEl" class="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div class="space-y-3 border-b border-slate-100 p-4">
            <div class="grid grid-cols-2 gap-2 lg:grid-cols-[1fr_auto_auto_auto]">
              <div class="relative col-span-2 lg:col-span-1">
                <svg class="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
                <input v-model="cari" type="search" aria-label="Cari pendaftar" placeholder="Cari nama, NISN, atau ID pendaftaran" class="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-10 pr-3 text-sm outline-none transition focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50">
              </div>
              <select v-if="jenjang === 'SMK'" v-model="filterJurusan" aria-label="Filter jurusan" class="min-h-11 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-400"><option>Semua jurusan</option><option v-for="j in SPMB_JURUSAN_SMK" :key="j">{{ j }}</option></select>
              <select v-model="filterSumber" aria-label="Filter sumber pendaftaran" class="min-h-11 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-400"><option>Semua sumber</option><option>Online</option><option>Manual</option></select>
              <select v-model="urut" aria-label="Urutkan" class="min-h-11 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-400"><option>Terbaru</option><option>Terlama</option><option>Nama A–Z</option></select>
            </div>
            <div class="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button v-for="c in chips" :key="c.label" type="button" class="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition" :class="filterStatus === c.label ? 'bg-slate-900 text-white shadow' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'" :aria-pressed="filterStatus === c.label" @click="filterStatus = c.label">{{ c.label }} <span class="rounded-full px-1.5 text-xs" :class="filterStatus === c.label ? 'bg-white/20' : 'bg-white text-slate-500'">{{ c.jumlah }}</span></button>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span class="inline-flex items-center gap-1">{{ tersaring.length }} dari {{ tampilSampah ? sampah.length : aktif.length }} pendaftar {{ jenjang }} cocok dengan saringan
                <button type="button" title="Muat ulang data pendaftar" aria-label="Muat ulang data pendaftar" :disabled="menyegarkan" class="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-60" @click="segarkan"><svg class="h-4 w-4" :class="{ 'animate-spin': menyegarkan }" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36" /><path d="M21 3v6h-6" /></svg></button>
              </span>
              <button v-if="filterStatus !== 'Semua' || filterJurusan !== 'Semua jurusan' || filterSumber !== 'Semua sumber' || cari" type="button" class="min-h-9 rounded-full px-3 font-semibold text-blue-700 transition hover:bg-blue-50" @click="filterStatus = 'Semua'; filterJurusan = 'Semua jurusan'; filterSumber = 'Semua sumber'; cari = ''">Reset filter</button>
            </div>
          </div>

          <div v-if="tersaring.length" class="hidden overflow-x-auto lg:block">
            <table class="w-full text-left text-sm">
              <thead>
                <tr class="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500">
                  <th scope="col" class="px-4 py-3 font-bold">Calon Siswa</th>
                  <th v-if="jenjang === 'SMK'" scope="col" class="px-4 py-3 font-bold">Jurusan</th>
                  <th scope="col" class="px-4 py-3 font-bold">Asal Sekolah</th>
                  <th scope="col" class="px-4 py-3 font-bold">Orang Tua / Wali</th>
                  <th scope="col" class="px-4 py-3 font-bold">Waktu Daftar</th>
                  <th scope="col" class="px-4 py-3 font-bold">Status</th>
                  <th scope="col" class="px-4 py-3 text-right font-bold">Aksi</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in pg.barisHalaman" :key="r.id" class="border-t border-slate-100 align-top transition hover:bg-blue-50/40">
                  <td class="px-4 py-3">
                    <div class="flex items-center gap-3">
                      <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-black text-blue-600 ring-1 ring-blue-100">{{ inisialNama(r.s_nama) }}</span>
                      <div class="min-w-0">
                        <p class="font-semibold text-slate-800">{{ r.s_nama }} <span v-if="r.via === 'Manual'" class="ml-1 rounded-full bg-sky-50 px-2 py-0.5 align-middle text-[10px] font-bold text-sky-700 ring-1 ring-sky-100">MANUAL</span></p>
                        <p class="text-xs text-slate-500">NISN {{ r.s_nisn }}</p>
                        <p class="font-mono text-[11px] text-slate-500">{{ r.id }}</p>
                      </div>
                    </div>
                  </td>
                  <td v-if="jenjang === 'SMK'" class="max-w-[170px] px-4 py-3 text-slate-600">{{ r.jurusan || '-' }}</td>
                  <td class="max-w-[200px] px-4 py-3 text-slate-600">{{ r.s_sekolah || '-' }}</td>
                  <td class="px-4 py-3"><span class="font-medium text-slate-700">{{ r.o_nama }}</span><br><a :href="`https://wa.me/62${r.o_hp.replace(/\D/g, '').replace(/^0/, '')}`" target="_blank" rel="noopener" class="text-[13px] font-semibold text-[#027A48] hover:underline">{{ r.o_hp }}</a></td>
                  <td class="px-4 py-3 text-[13px] text-slate-600">{{ fmtWaktuSpmb(r.waktu) }}</td>
                  <td class="px-4 py-3"><span class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold" :class="chipStatusKelas[r.status]"><span class="h-1.5 w-1.5 rounded-full" :class="titikStatusKelas[r.status]" />{{ r.status }}</span></td>
                  <td class="whitespace-nowrap px-4 py-3 text-right">
                    <button type="button" class="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 transition hover:bg-blue-100" @click="bukaDetail(r.id)">Detail</button>
                    <template v-if="tampilSampah">
                      <button type="button" class="ml-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100" @click="pulihkan(r.id)">Pulihkan</button>
                    </template>
                    <template v-else>
                      <button type="button" class="ml-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-200" @click="bukaFormulir(r.id)">Edit</button>
                      <button type="button" class="ml-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100" @click="kirimWa(r, true)">Kirim WA</button>
                      <button type="button" class="ml-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-red-600 transition hover:bg-red-50" @click="hapus(r.id)">Hapus</button>
                    </template>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <ul v-if="tersaring.length" class="grid gap-3 bg-slate-50/60 p-4 sm:grid-cols-2 lg:hidden">
            <li v-for="r in pg.barisHalaman" :key="r.id" class="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-blue-200 hover:shadow-md">
              <div class="flex items-start gap-3">
                <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-50 to-sky-100 text-sm font-black text-blue-700 ring-1 ring-blue-100">{{ inisialNama(r.s_nama) }}</span>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-[15px] font-bold text-slate-900">{{ r.s_nama }}</p>
                  <p class="mt-0.5 text-xs text-slate-500">NISN {{ r.s_nisn }}</p>
                </div>
                <span v-if="r.via === 'Manual'" class="shrink-0 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700 ring-1 ring-sky-100">MANUAL</span>
              </div>
              <span class="mt-3 inline-flex items-center gap-1.5 self-start whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold" :class="chipStatusKelas[r.status]"><span class="h-1.5 w-1.5 rounded-full" :class="titikStatusKelas[r.status]" />{{ r.status }}</span>
              <dl class="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 text-[13px]">
                <div v-if="jenjang === 'SMK'" class="col-span-2"><dt class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Jurusan</dt><dd class="font-medium text-slate-800">{{ r.jurusan || '-' }}</dd></div>
                <div class="col-span-2"><dt class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Asal sekolah</dt><dd class="truncate text-slate-700">{{ r.s_sekolah || '-' }}</dd></div>
                <div class="min-w-0"><dt class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Orang tua / wali</dt><dd class="truncate font-medium text-slate-800">{{ r.o_nama }}</dd><dd><a :href="`https://wa.me/62${r.o_hp.replace(/\D/g, '').replace(/^0/, '')}`" target="_blank" rel="noopener" class="font-semibold text-[#027A48] hover:underline">{{ r.o_hp }}</a></dd></div>
                <div><dt class="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Waktu daftar</dt><dd class="text-slate-700">{{ fmtWaktuSpmb(r.waktu) }}</dd></div>
              </dl>
              <p class="mt-3 truncate font-mono text-[11px] text-slate-500">{{ r.id }}</p>
              <div class="mt-3 flex gap-2 border-t border-slate-100 pt-3">
                <button type="button" class="min-h-10 flex-1 rounded-xl bg-blue-600 px-3 text-sm font-bold text-white transition hover:bg-blue-700" @click="bukaDetail(r.id)">Detail</button>
                <template v-if="tampilSampah">
                  <button type="button" class="min-h-10 flex-1 rounded-xl bg-emerald-50 px-3 text-sm font-bold text-emerald-700 transition hover:bg-emerald-100" @click="pulihkan(r.id)">Pulihkan</button>
                </template>
                <template v-else>
                  <button type="button" class="min-h-10 flex-1 rounded-xl bg-slate-100 px-3 text-sm font-bold text-slate-700 transition hover:bg-slate-200" @click="bukaFormulir(r.id)">Edit</button>
                  <button type="button" class="min-h-10 flex-1 rounded-xl bg-emerald-50 px-3 text-sm font-bold text-emerald-700 transition hover:bg-emerald-100" @click="kirimWa(r, true)">Kirim WA</button>
                  <button type="button" class="min-h-10 rounded-xl px-3 text-sm font-bold text-red-600 transition hover:bg-red-50" @click="hapus(r.id)">Hapus</button>
                </template>
              </div>
            </li>
          </ul>
          <div v-if="tersaring.length" class="border-t border-slate-100 px-4 pb-4">
            <PaginationSpmb v-model:halaman="pg.halaman" v-model:per-halaman="pg.perHalaman" :total="tersaring.length" satuan="pendaftar" />
          </div>
          <div v-else class="px-4 py-12 text-center">
            <span class="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
            </span>
            <span class="text-slate-500">{{ tampilSampah ? 'Sampah kosong.' : aktif.length ? 'Tidak ada pendaftar yang cocok dengan filter.' : 'Belum ada pendaftaran masuk. Data dari formulir pendaftaran publik akan tampil di sini.' }}</span>
          </div>
        </div>
      </template>
    </template>

    <div
      v-if="toastPesan" role="status" aria-live="polite"
      class="fixed bottom-5 left-1/2 z-[90] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-start gap-3 rounded-2xl px-4 py-3 text-sm text-white shadow-2xl"
      :class="toastTipe === 'success' ? 'bg-emerald-600' : 'bg-rose-600'"
    >
      <span class="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-white/25 text-xs font-bold" aria-hidden="true">{{ toastTipe === 'success' ? '✓' : '✕' }}</span>
      <span class="min-w-0"><b class="block">{{ toastTipe === 'success' ? 'Success' : 'Failed' }}</b>{{ toastPesan }}</span>
    </div>
  </div>
</template>
