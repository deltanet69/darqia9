<script setup lang="ts">
import { ref, computed, watch, onMounted, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import AdminV2Header from '~/components/adminV2/AdminV2Header.vue'
import AdminV2MegaPanel from '~/components/adminV2/AdminV2MegaPanel.vue'
import AdminV2BottomNav from '~/components/adminV2/AdminV2BottomNav.vue'
import AdminV2MobileMenu from '~/components/adminV2/AdminV2MobileMenu.vue'
import AdminV2Popovers from '~/components/adminV2/AdminV2Popovers.vue'
import AdminV2Toast from '~/components/adminV2/AdminV2Toast.vue'
import AdminV2Icon from '~/components/adminV2/AdminV2Icon.vue'
import AdminV2Breadcrumb from '~/components/adminV2/AdminV2Breadcrumb.vue'
import RaportPreviewModal from '~/components/adminV2/raport/RaportPreviewModal.vue'
import RaportKertasSmp from '~/components/adminV2/raport/smp/RaportKertasSmp.vue'
import RaportKertasSmk from '~/components/adminV2/raport/smk/RaportKertasSmk.vue'
import RaportLegerSmp from '~/components/adminV2/raport/smp/RaportLegerSmp.vue'
import RaportLegerSmk from '~/components/adminV2/raport/smk/RaportLegerSmk.vue'
import RekapKehadiranTab from '~/components/adminV2/raport/RekapKehadiranTab.vue'
import StatusRaporDetailModal from '~/components/adminV2/raport/StatusRaporDetailModal.vue'
import { ringkasanStatusSiswa, urutAbjadDaftarRaport, type RaportSiswa, type RekapKehadiranSiswa } from '~/composables/raportCore'
import { kunciSiswaRaport } from '~/composables/raportCache'
import { cakupanRaporDariRbac } from '~/composables/rbacCore'
import { cetakLeger } from '~/composables/cetakLeger'
import { tanggalWib } from '~/composables/dashboardCore'
import {
  PILIHAN_TTD_ORANG_TUA, ayahSudahAlm, bolehUbahTtdOrangTua, labelPilihanTtd,
  namaPilihanTtd, namaTercetakTtd, type PilihanTtdOrangTua
} from '~/utils/ttdOrangTua'
import { GROUPS, getAdminDestination, type GroupItem } from '~/components/adminV2/adminV2Data'

definePageMeta({
  layout: false
})

useHead({
  title: 'Raport Siswa — Admin Portal Darqia 9',
  meta: [
    { name: 'description', content: 'Rekapitulasi pencapaian nilai kompetensi, ketuntasan belajar per rombel kelas, dan cetak rapor digital' }
  ]
})

const router = useRouter()

// Reactive Jenjang & Role
const jenjang = useAdminJenjang()
const role = ref<'superadmin' | 'admin_tu' | 'guru'>('superadmin')

const grade = computed<'SMP' | 'SMK'>(() => jenjang.value.toUpperCase() as 'SMP' | 'SMK')
const schoolName = computed(() => grade.value === 'SMP' ? 'SMP IT Bina Cendekia Assalam' : 'SMK IT Attaqwa 9')

// Header Popovers & Mobile Navigation
const isMegaOpen = ref(false)
const activeMegaGroup = ref<GroupItem | null>(null)
const isMobileMenuOpen = ref(false)
const isSearchOpen = ref(false)
const isNotifOpen = ref(false)
const isProfileOpen = ref(false)

// Toast
const toastMessage = ref('')
const isToastVisible = ref(false)
let toastTimer: ReturnType<typeof setTimeout> | null = null

const triggerToast = (msg: string) => {
  toastMessage.value = msg
  isToastVisible.value = true
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    isToastVisible.value = false
  }, 2600)
}

// Filter State (Berdasarkan Kelas). Bawaan satu rombel pertama agar data nilai yang
// diunduh hanya rombel yang dibuka; Semua Rombel mengunduh se-jenjang saat dipilih.
// Rombel + semester disimpan di useState agar pindah tab/modul lalu kembali membuka
// cakupan yang sama dari cache sesi, bukan memuat ulang dari awal.
const selectedClass = useState('raport-rombel', () => '')
const searchQuery = ref('')
const selectedStatus = ref('all')
const activePreviewStudent = ref<RaportSiswa | null>(null)
const tampilan = useQueryRef('tampilan', 'daftar', ['daftar', 'leger', 'kehadiran'] as const)
const siswaLeger = computed(() => reportStudents.value.filter(s => s.classId === selectedClass.value))

// Data asli: rombel, siswa aktif, dan nilai dari buku Agenda Mengajar (lihat raportCore.ts).
const { tahun } = useTahunAjaran()
const semester = useState<1 | 2>('raport-semester', () => Number(tanggalWib().slice(5, 7)) >= 7 ? 1 : 2)
const raport = useRaportSiswa()
const classes = ref<{ id: string, name: string, waliId: string, jumlah?: number }[]>([])
const reportStudents = ref<RaportSiswa[]>([])
// Rincian tab Rekap Kehadiran dari data Agenda rombel terpilih yang sudah
// dimuat useRaportSiswa (tanpa query tambahan); hanya dirender saat tab dibuka.
const rekapKehadiranSiswa = ref<Record<string, RekapKehadiranSiswa>>({})
// Tanggal terbit rapor & leger jenjang+TA+semester terpilih (0176, satu sumber
// dari Pengaturan Rapor & Leger); null = belum diset, tampil kosong/"-".
const tanggalRapor = ref<string | null>(null)
const tanggalLeger = ref<string | null>(null)
// Pilihan mapel Ujian Praktik per rombel + opsi dropdown leger (0178).
const praktik = ref<{ tersedia: boolean; pilihan: Record<string, string>; opsi: Record<string, { id: string; nama: string }[]> }>({ tersedia: false, pilihan: {}, opsi: {} })
// Pilihan TTD Orang Tua (0180): kolom tersimpan sudah ada di DB atau belum.
// Belum ada = dropdown tetap bisa diganti untuk cetak sesi ini, toast jujur.
const ttdTersedia = ref(false)
const rbac = useRbac()
const bolehUbahTtd = computed(() => bolehUbahTtdOrangTua({
  adalahSuperadmin: rbac.adalahSuperadmin.value,
  kunciPeran: rbac.peranSaya.value?.kunci,
  penegakanAktif: rbac.penegakanAktif.value
}))
// Cakupan daftar rapor mengikuti setting RBAC peran ini (adjustable di
// panel Hak Akses: izin Lihat + Cakupan data modul Raport Siswa).
// Bawaan 18 Des 2026: Superadmin/pimpinan semua kelas, wali kelas hanya
// rombelnya, peran lain tanpa akses rapor.
const cakupanRapor = computed(() => cakupanRaporDariRbac({
  adalahSuperadmin: rbac.adalahSuperadmin.value,
  penegakanAktif: rbac.penegakanAktif.value,
  bolehLihatRapor: rbac.bisaSaya('Raport Siswa', 'lihat'),
  cakupan: rbac.cakupanSaya('Raport Siswa')
}))
const kelasTermuat = ref(false)
// Rombel yang boleh ditampilkan akun ini: semua, atau hanya rombel yang
// diwalikan (homeroom_teacher_id = teachers.id akun ini).
const kelasTampil = computed(() => cakupanRapor.value === 'semua'
  ? classes.value
  : cakupanRapor.value === 'rombel-saya'
    ? classes.value.filter(k => !!k.waliId && k.waliId === rbac.state.value.subjekSaya)
    : [])
const aksesRaporKosong = computed(() => cakupanRapor.value === 'tidak-ada'
  || (cakupanRapor.value === 'rombel-saya' && kelasTermuat.value && kelasTampil.value.length === 0))
const loading = ref(false)
const loadError = ref('')

// Data nilai di-cache per cakupan (jenjang+tahun+semester+rombel) di cache sesi
// (raportCache.ts, di luar komponen): pindah tab/modul lalu kembali tampil dari cache
// tanpa unduh ulang dan tanpa indikator memuat. Cakupan baru tetap diunduh; muat ulang
// halaman browser (F5) selalu mengambil data segar.
let loadNo = 0
const loadReports = async () => {
  const no = ++loadNo
  loadError.value = ''
  if (!raport.kelasSudahDimuat(grade.value, tahun.value)) loading.value = true
  try {
    const daftar = await raport.muatKelas(grade.value, tahun.value)
    if (no !== loadNo) return
    classes.value = daftar
    kelasTermuat.value = true
    // Cakupan RBAC: wali kelas hanya rombelnya — rombel lain tidak dipilih
    // dan data nilainya tidak ikut diunduh; tanpa akses = tidak unduh nilai.
    const tampil = kelasTampil.value
    if (cakupanRapor.value === 'tidak-ada' || (cakupanRapor.value === 'rombel-saya' && !tampil.length)) {
      reportStudents.value = []
      selectedClass.value = ''
      return
    }
    if (cakupanRapor.value === 'rombel-saya') {
      if (!tampil.some(k => k.id === selectedClass.value)) selectedClass.value = tampil[0]!.id
    } else if (selectedClass.value !== 'all' && !daftar.some(k => k.id === selectedClass.value)) {
      selectedClass.value = daftar[0]?.id ?? 'all'
    }
    const kelasId = selectedClass.value === 'all' ? null : selectedClass.value
    if (!raport.sudahDimuat(grade.value, tahun.value, semester.value, kelasId)) loading.value = true
    const res = await raport.muat(grade.value, tahun.value, semester.value, kelasId, tampil)
    if (no !== loadNo) return
    reportStudents.value = res.siswa
    rekapKehadiranSiswa.value = res.rekapKehadiran
    tanggalRapor.value = res.tanggalRapor
    tanggalLeger.value = res.tanggalLeger
    praktik.value = res.praktik
    ttdTersedia.value = res.ttdTersedia
  } catch (e: any) {
    if (no !== loadNo) return
    reportStudents.value = []
    rekapKehadiranSiswa.value = {}
    loadError.value = 'Data rapor gagal dimuat: ' + (e?.message || 'periksa koneksi.')
  } finally {
    if (no === loadNo) loading.value = false
  }
}

// Edit di Leger memperbarui objek siswa rombel ini di tempat (cache rombel tetap segar);
// cakupan lain yang sudah terunduh (Semua Rombel, semester lain) diinvalidasi agar
// dimuat ulang saat dibuka, bukan menampilkan nilai lama.
const legerBerubah = () => {
  raport.invalidasiCache(kunciSiswaRaport(grade.value, tahun.value, semester.value, selectedClass.value))
}

// TTD Orang Tua (0180): nama tercetak + tanda per baris listing.
const namaTtdSiswa = (s: RaportSiswa) => ({ ayah: s.ttdNamaAyah, ibu: s.ttdNamaIbu, wali: s.ttdNamaWali })
const cetakTtd = (s: RaportSiswa) => namaTercetakTtd(namaTtdSiswa(s), s.ttdPilihan)
const labelOpsiTtd = (s: RaportSiswa, pilihan: PilihanTtdOrangTua) => {
  const hubungan = pilihan === 'wali' && s.ttdHubunganWali ? ` (${s.ttdHubunganWali})` : ''
  const kosong = namaPilihanTtd(namaTtdSiswa(s), pilihan) ? '' : ' — nama kosong'
  return labelPilihanTtd(pilihan) + hubungan + kosong
}
// Siswa rombel tampil yang ayahnya (Alm) tapi TTD masih Ayah: banner
// pengingat di atas listing, tidak diganti otomatis.
const jumlahAyahAlmBelumDiganti = computed(() => reportStudents.value.filter(s =>
  (selectedClass.value === 'all' || s.classId === selectedClass.value)
  && ayahSudahAlm(s.ttdNamaAyah) && s.ttdPilihan === 'ayah'
).length)

const gantiTtd = async (s: RaportSiswa, pilihanBaru: PilihanTtdOrangTua) => {
  if (!bolehUbahTtd.value || pilihanBaru === s.ttdPilihan) return
  const pilihanLama = s.ttdPilihan
  s.ttdPilihan = pilihanBaru
  s.orangTua = cetakTtd(s).nama
  // Cakupan cache lain (Semua Rombel, semester lain) dimuat ulang saat
  // dibuka; cakupan ini sudah berubah di tempat.
  raport.invalidasiCache(kunciSiswaRaport(grade.value, tahun.value, semester.value, selectedClass.value))
  if (!ttdTersedia.value) {
    triggerToast(`TTD orang tua ${s.name} diganti ke ${labelPilihanTtd(pilihanBaru)} untuk cetak sesi ini. Belum tersimpan permanen — migrasi 0180 belum dijalankan.`)
    return
  }
  const { error } = await raport.simpanPilihanTtd(s.id, pilihanBaru)
  if (error) {
    s.ttdPilihan = pilihanLama
    s.orangTua = cetakTtd(s).nama
    triggerToast(`Pilihan TTD ${s.name} gagal disimpan: ${error}`)
    return
  }
  triggerToast(`TTD orang tua ${s.name} diganti ke ${labelPilihanTtd(pilihanBaru)} (${s.orangTua}). Tersimpan.`)
}

const pilihKelas = (id: string) => {
  if (selectedClass.value === id) return
  // Di luar cakupan RBAC akun ini tidak bisa dipilih (termasuk Semua Rombel
  // untuk wali kelas), apa pun yang dikirim UI.
  if (cakupanRapor.value === 'tidak-ada') return
  if (cakupanRapor.value === 'rombel-saya' && !kelasTampil.value.some(k => k.id === id)) return
  selectedClass.value = id
  void loadReports()
}

onMounted(loadReports)
watch([grade, tahun, semester], () => { void loadReports() })
// Setting RBAC berubah (panel Hak Akses) / identitas guru baru termuat:
// cakupan rapor mengikuti tanpa muat ulang halaman.
watch([cakupanRapor, () => rbac.state.value.subjekSaya], () => { void loadReports() })

// Class Pill Options with Count
const classPills = computed(() => [
  ...(cakupanRapor.value === 'semua'
    ? [{ label: 'Semua Rombel', value: 'all', count: kelasTampil.value.reduce((n, c) => n + (c.jumlah ?? 0), 0) }]
    : []),
  ...kelasTampil.value.map(c => ({ label: c.name, value: c.id, count: c.jumlah ?? 0 }))
])

// Filtered List: urut abjad nama A-Z per rombel (bukan peringkat); kolom
// Peringkat tetap menampilkan peringkat siswa. Pencarian/filter di atasnya.
const filteredList = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return urutAbjadDaftarRaport(reportStudents.value.filter(s => {
    if (selectedClass.value !== 'all' && s.classId !== selectedClass.value) return false
    if (selectedStatus.value !== 'all' && s.status !== selectedStatus.value) return false
    if (q) return s.name.toLowerCase().includes(q) || s.nisn.includes(q) || s.nis.includes(q)
    return true
  }))
})

// Ringkasan detail status PER SISWA (kekurangan tiap anak) dari data yang
// sudah dimuat. Detail TIDAK tampil inline di tabel (baris melar/acak-acakan);
// badge Ketuntasan/Status Rapor diklik -> popup detail siswa itu.
const ringkasanPerSiswa = computed(() => new Map(filteredList.value.map(s => [s.id, ringkasanStatusSiswa(s, grade.value)])))
const detailStatusSiswa = ref<RaportSiswa | null>(null)
let badgeDetailTerakhir: HTMLElement | null = null
const bukaDetailStatus = (s: RaportSiswa, e: MouseEvent) => {
  badgeDetailTerakhir = e.currentTarget as HTMLElement
  detailStatusSiswa.value = s
}
const tutupDetailStatus = () => {
  detailStatusSiswa.value = null
  badgeDetailTerakhir?.focus()
  badgeDetailTerakhir = null
}
const gradedCount = computed(() => filteredList.value.filter(s => s.ketuntasan !== 'Belum Dinilai').length)
const completedCount = computed(() => filteredList.value.filter(s => s.ketuntasan === 'Tuntas').length)
const completionRate = computed(() => gradedCount.value ? Math.round((completedCount.value / gradedCount.value) * 100) : 0)
const readyCount = computed(() => filteredList.value.filter(s => s.status === 'Siap Cetak').length)
const incompleteCount = computed(() => filteredList.value.length - readyCount.value)
const selectedClassName = computed(() => kelasTampil.value.find(c => c.id === selectedClass.value)?.name ?? '')

const openPreview = (s: RaportSiswa) => {
  activePreviewStudent.value = s
}

// Cetak masal: lembar rapor seluruh siswa pada daftar yang tampil (urutan
// sama persis dengan daftar: rombel lalu abjad nama), dirender khusus cetak
// di luar halaman portal. window.print() halaman portal mencetak daftarnya,
// bukan rapornya.
const cetakMasalSiswa = ref<RaportSiswa[] | null>(null)

const handleBulkPrint = async () => {
  if (aksesRaporKosong.value) return
  if (loading.value) { triggerToast('Data rapor masih dimuat, tunggu sebentar.'); return }
  if (tampilan.value === 'leger') {
    // Dokumen cetak mandiri landscape 1 halaman; mencetak halaman portal
    // membuat Chrome mengabaikan orientasi (leger portrait ter-stretch).
    if (selectedClass.value === 'all' || !siswaLeger.value.length) { triggerToast('Pilih rombel dulu untuk mencetak leger.'); return }
    triggerToast('Mempersiapkan cetak leger rombel (landscape, 1 halaman)...')
    cetakLeger(siswaLeger.value, { grade: grade.value, className: selectedClassName.value, semester: semester.value, academicYear: tahun.value, tanggalTerbit: tanggalLeger.value })
    return
  }
  if (cetakMasalSiswa.value) return
  if (!filteredList.value.length) { triggerToast('Tidak ada siswa pada daftar ini untuk dicetak.'); return }
  cetakMasalSiswa.value = [...filteredList.value]
  triggerToast(`Mempersiapkan ${cetakMasalSiswa.value.length} rapor untuk dicetak...`)
  await nextTick()
  // Beri waktu font + logo lembar rapor termuat (pengecilan teks sel diukur
  // dari lebar tampil) sebelum dialog cetak dibuka.
  await document.fonts?.ready
  await new Promise(resolve => setTimeout(resolve, 300))
  window.addEventListener('afterprint', () => { cetakMasalSiswa.value = null }, { once: true })
  window.print()
}

// Global Nav & Mega Menu
const closeAllModals = () => {
  isMegaOpen.value = false
  isMobileMenuOpen.value = false
  isSearchOpen.value = false
  isNotifOpen.value = false
  isProfileOpen.value = false
}

const toggleMega = (g: GroupItem) => {
  if (isMegaOpen.value && activeMegaGroup.value?.id === g.id) {
    isMegaOpen.value = false
    activeMegaGroup.value = null
  } else {
    activeMegaGroup.value = g
    isMegaOpen.value = true
  }
}

const handleSelectModule = (title: string) => {
  closeAllModals()
  const dest = getAdminDestination(title)
  if (dest) return router.push(dest)
  triggerToast(`${title} — modul demo`)
}
</script>

<template>
  <div
    class="min-h-screen bg-[#F3F5F9] text-[#101828] font-sans overflow-x-clip antialiased pb-24 lg:pb-12 selection:bg-[#101828] selection:text-white"
    :class="tampilan === 'leger' && !loading && selectedClass !== 'all' ? 'cetak-leger' : ''"
    @click="closeAllModals"
  >
    <!-- STICKY HEADER & MEGA MENU -->
    <div class="sticky top-0 z-50 w-full" @click.stop>
      <AdminV2Header
        :jenjang="jenjang"
        :role="role"
        :groups="GROUPS"
        :active-group-id="activeMegaGroup?.id || 'akademik'"
        :current-route="'akademik'"
        :is-mega-open="isMegaOpen"
        @update:jenjang="jenjang = $event"
        @toggle-mega="toggleMega"
        @open-mobile-menu="isMobileMenuOpen = true"
        @toggle-search="isSearchOpen = !isSearchOpen"
        @toggle-notif="isNotifOpen = !isNotifOpen"
        @toggle-profile="isProfileOpen = !isProfileOpen"
      />

      <!-- SUB NAVBAR KHUSUS BREADCRUMB (Desktop & Mobile: Sticky Sub-Navbar) -->
      <AdminV2Breadcrumb
        :items="[
          { label: 'Portal Admin', to: '/adminV2' },
          { label: 'Akademik' },
          { label: 'Raport Siswa' }
        ]"
        :badge="grade === 'SMP' ? 'SMP IT BCA' : 'SMK IT Attaqwa 9'"
        :jenjang="grade === 'SMP' ? 'smp' : 'smk'"
      />

      <AdminV2MegaPanel
        :open="isMegaOpen"
        :group="activeMegaGroup"
        :jenjang="jenjang"
        @close="isMegaOpen = false"
        @select-item="handleSelectModule"
      />
    </div>

    <!-- MAIN CONTAINER -->
    <main class="max-w-[1440px] mx-auto px-4 py-4 sm:px-6 sm:py-5 lg:px-8 lg:py-6 space-y-4 sm:space-y-6">
      <!-- Header Section -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2 mb-1.5 flex-wrap">
            <span
              class="px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold uppercase tracking-wider"
              :class="grade === 'SMP' ? 'bg-[#E7F6ED] text-[#166534] border border-[#A6E9C5]' : 'bg-[#EFF4FF] text-[#1B5FD9] border border-[#B2CCFF]'"
            >
              {{ schoolName }}
            </span>
            <span class="text-xs font-semibold text-[#667085]">Semester {{ semester === 1 ? 'Ganjil' : 'Genap' }} &bull; T.A {{ tahun }}</span>
          </div>
          <h1 class="text-2xl sm:text-3xl font-extrabold text-[#101828] tracking-tight">
            Raport Siswa (Berdasarkan Kelas)
          </h1>
          <p class="text-xs sm:text-sm text-[#667085] mt-0.5 font-medium">
            Rekapitulasi pencapaian nilai kompetensi, ketuntasan belajar per rombel, dan cetak rapor digital
          </p>
        </div>

        <!-- Action Button -->
        <div v-if="!aksesRaporKosong && tampilan !== 'kehadiran'" class="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            class="px-4 py-2.5 rounded-xl font-bold text-xs text-[#344054] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] shadow-2xs flex items-center gap-2 transition cursor-pointer"
            @click="handleBulkPrint"
          >
            <AdminV2Icon name="printer" :size="14" />
            <span>{{ tampilan === 'leger' ? 'Cetak Leger' : 'Cetak Masal' }}</span>
          </button>
        </div>
      </div>

      <!-- Tanpa akses rapor / bukan wali rombel mana pun -->
      <div v-if="aksesRaporKosong" class="bg-white border border-[#E7EBF2] rounded-3xl px-6 py-14 text-center">
        <p class="text-sm font-bold text-[#101828]">
          {{ cakupanRapor === 'tidak-ada' ? 'Peran Anda tidak memiliki akses ke Raport Siswa' : 'Anda belum terdaftar sebagai wali kelas rombel mana pun' }}
        </p>
        <p class="text-xs text-[#667085] mt-1.5 max-w-md mx-auto">
          {{ cakupanRapor === 'tidak-ada'
            ? 'Khusus rapor, hanya Superadmin/pimpinan yang melihat semua kelas dan wali kelas yang melihat rombelnya. Hubungi Superadmin bila akses ini perlu diubah di panel Hak Akses (RBAC).'
            : 'Daftar rapor hanya menampilkan rombel yang Anda walikan di jenjang ini. Bila seharusnya Anda wali kelas, hubungi Superadmin untuk memeriksa penugasan wali rombelnya.' }}
        </p>
      </div>

      <p v-else-if="cakupanRapor === 'rombel-saya'" class="text-xs font-semibold text-[#475467]">
        Menampilkan rombel yang Anda walikan saja.
      </p>

      <!-- Class Selection Bar (Berdasarkan Kelas) -->
      <div v-if="!aksesRaporKosong" class="bg-white border border-[#E7EBF2] rounded-2xl p-1.5 shadow-xs flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <span class="text-[11px] font-extrabold text-[#98A2B3] shrink-0 mx-2 uppercase tracking-wider">
          Pilih Rombel:
        </span>
        <button
          v-for="pill in classPills"
          :key="pill.value"
          type="button"
          class="flex items-center gap-2 px-3.5 py-2 rounded-xl font-bold text-xs transition-all duration-200 cursor-pointer shrink-0 whitespace-nowrap"
          :class="selectedClass === pill.value
            ? 'bg-[#101828] text-white shadow-xs'
            : 'text-[#475467] hover:text-[#101828] hover:bg-[#F8FAFC] font-semibold'"
          @click="pilihKelas(pill.value)"
        >
          <span>{{ pill.label }}</span>
          <span
            class="px-1.5 py-0.2 rounded-md text-[10px] font-mono font-bold"
            :class="selectedClass === pill.value ? 'bg-white/20 text-white' : 'bg-[#EFF2F7] text-[#344054]'"
          >
            {{ pill.count }}
          </span>
        </button>
      </div>

      <!-- 4 KPI Cards -->
      <div v-if="!aksesRaporKosong" class="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div class="p-4 sm:p-5 rounded-3xl bg-white border border-[#E7EBF2] shadow-xs">
          <span class="text-[10.5px] font-extrabold uppercase tracking-wider text-[#98A2B3] block">Total Siswa Terdaftar</span>
          <b class="text-2xl sm:text-3xl font-mono font-extrabold text-[#101828] block mt-1.5">{{ loading && !filteredList.length ? '…' : filteredList.length }} Siswa</b>
          <span class="text-xs text-[#667085] block mt-1">
            {{ selectedClass === 'all' ? 'Seluruh Rombel' : 'Rombel ' + selectedClassName }}
          </span>
        </div>

        <div class="p-4 sm:p-5 rounded-3xl bg-white border border-[#E7EBF2] shadow-xs">
          <span class="text-[10.5px] font-extrabold uppercase tracking-wider text-[#98A2B3] block">Ketuntasan Belajar</span>
          <b class="text-2xl sm:text-3xl font-mono font-extrabold text-[#059669] block mt-1.5">{{ loading && !gradedCount ? '…' : gradedCount ? completionRate + '%' : '—' }}</b>
          <span class="text-xs text-[#667085] block mt-1">{{ loading && !gradedCount ? 'Memuat…' : `${completedCount} dari ${gradedCount} siswa bernilai tuntas KKM` }}</span>
        </div>

        <div class="p-4 sm:p-5 rounded-3xl bg-white border border-[#E7EBF2] shadow-xs">
          <span class="text-[10.5px] font-extrabold uppercase tracking-wider text-[#98A2B3] block">Rapor Siap Cetak</span>
          <b class="text-2xl sm:text-3xl font-mono font-extrabold text-[#1B5FD9] block mt-1.5">{{ loading && !filteredList.length ? '…' : readyCount }}</b>
          <span class="text-xs text-[#667085] block mt-1">Nilai akhir semua mapel lengkap</span>
        </div>

        <div class="p-4 sm:p-5 rounded-3xl bg-white border border-[#E7EBF2] shadow-xs">
          <span class="text-[10.5px] font-extrabold uppercase tracking-wider text-[#98A2B3] block">Belum Lengkap</span>
          <b class="text-2xl sm:text-3xl font-mono font-extrabold text-[#101828] block mt-1.5">{{ loading && !filteredList.length ? '…' : incompleteCount }}</b>
          <span class="text-xs text-[#667085] block mt-1">Masih menunggu nilai / PAS</span>
        </div>
      </div>

      <!-- Toolbar / Filter Bar -->
      <div v-if="!aksesRaporKosong" class="bg-white border border-[#E7EBF2] rounded-3xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row items-center gap-3">
        <div class="relative flex-1 w-full">
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Cari nama siswa, NISN, atau NIS..."
            class="w-full pl-9 pr-4 py-2.5 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl outline-none focus:bg-white focus:border-[#1B5FD9] font-medium transition-colors text-[#101828] placeholder:text-[#98A2B3]"
          />
          <AdminV2Icon name="search" :size="15" class="absolute left-3 top-3 text-[#98A2B3]" />
        </div>

        <select
          :value="selectedClass"
          class="w-full sm:w-48 px-3.5 py-2.5 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl outline-none focus:bg-white focus:border-[#1B5FD9] font-bold text-[#344054] cursor-pointer"
          @change="pilihKelas(($event.target as HTMLSelectElement).value)"
        >
          <option v-if="cakupanRapor === 'semua'" value="all">Semua Rombel</option>
          <option v-for="c in kelasTampil" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>

        <select
          v-model="semester"
          aria-label="Semester"
          class="w-full sm:w-40 px-3.5 py-2.5 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl outline-none focus:bg-white focus:border-[#1B5FD9] font-bold text-[#344054] cursor-pointer"
        >
          <option :value="1">Semester Ganjil</option>
          <option :value="2">Semester Genap</option>
        </select>

        <select
          v-model="selectedStatus"
          class="w-full sm:w-48 px-3.5 py-2.5 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl outline-none focus:bg-white focus:border-[#1B5FD9] font-bold text-[#344054] cursor-pointer"
        >
          <option value="all">Semua Status Rapor</option>
          <option value="Siap Cetak">Siap Cetak</option>
          <option value="Belum Lengkap">Belum Lengkap</option>
          <option value="Belum Ada Nilai">Belum Ada Nilai</option>
        </select>
      </div>

      <p v-if="loadError && tampilan !== 'kehadiran'" class="text-xs font-semibold text-[#D92D20] bg-[#FEF3F2] border border-[#FECDCA] rounded-xl px-3 py-2">{{ loadError }}</p>

      <div v-if="!aksesRaporKosong" class="inline-flex rounded-xl border border-[#E2E8F0] p-1 bg-white" role="group" aria-label="Tampilan">
        <button
          v-for="t in ([['daftar', 'Daftar Raport'], ['leger', 'Leger Rombel'], ['kehadiran', 'Rekap Kehadiran']] as const)" :key="t[0]"
          type="button"
          class="px-4 py-2.5 min-h-[44px] rounded-lg text-[13px] font-bold transition cursor-pointer"
          :class="tampilan === t[0] ? 'bg-[#1B5FD9] text-white' : 'text-[#475467] hover:bg-[#F2F4F7]'"
          :aria-pressed="tampilan === t[0]"
          @click="tampilan = t[0]"
        >
          {{ t[1] }}
        </button>
      </div>

      <template v-if="!aksesRaporKosong && tampilan === 'leger'">
        <p v-if="loading" class="bg-white border border-[#E7EBF2] rounded-3xl py-12 px-4 text-center text-xs text-[#667085] font-medium">
          Memuat data nilai rombel…
        </p>
        <p v-else-if="selectedClass === 'all'" class="bg-white border border-[#E7EBF2] rounded-3xl py-12 px-4 text-center text-xs text-[#667085] font-medium">
          Pilih satu rombel untuk menampilkan leger.
        </p>
        <RaportLegerSmp
          v-else-if="grade === 'SMP'"
          :students="siswaLeger"
          :semester="semester"
          :academic-year="tahun"
          :class-name="selectedClassName"
          :wali-id="classes.find(c => c.id === selectedClass)?.waliId ?? ''"
          :class-id="selectedClass"
          :praktik-tersedia="praktik.tersedia"
          :praktik-pilihan="praktik.pilihan[selectedClass] ?? ''"
          :praktik-opsi="praktik.opsi[selectedClass] ?? []"
          @toast="triggerToast"
          @berubah="legerBerubah"
        />
        <RaportLegerSmk
          v-else
          :students="siswaLeger"
          :semester="semester"
          :academic-year="tahun"
          :class-name="selectedClassName"
          :wali-id="classes.find(c => c.id === selectedClass)?.waliId ?? ''"
          :class-id="selectedClass"
          :praktik-tersedia="praktik.tersedia"
          :praktik-pilihan="praktik.pilihan[selectedClass] ?? ''"
          :praktik-opsi="praktik.opsi[selectedClass] ?? []"
          @toast="triggerToast"
          @berubah="legerBerubah"
        />
      </template>

      <template v-if="!aksesRaporKosong && tampilan === 'kehadiran'">
        <div v-if="selectedClass === 'all'" class="bg-white border border-[#E7EBF2] rounded-3xl px-6 py-14 text-center">
          <p class="text-[19px] font-extrabold text-[#101828]">
            Pilih rombel dulu
          </p>
          <p class="text-[15px] text-[#344054] mt-2">
            Rekap kehadiran ditampilkan per rombel. Tekan nama rombel pada pilihan di atas, misalnya {{ kelasTampil[0]?.name ?? 'rombel Anda' }}.
          </p>
        </div>
        <RekapKehadiranTab
          v-else
          :siswa="siswaLeger"
          :rekap="rekapKehadiranSiswa"
          :class-name="selectedClassName"
          :loading="loading"
          :error="loadError"
          @coba-lagi="loadReports"
        />
      </template>

      <!-- Pengingat TTD: ayah (Alm) tapi pilihan masih Ayah -->
      <div
        v-if="!aksesRaporKosong && tampilan === 'daftar' && jumlahAyahAlmBelumDiganti > 0"
        class="flex items-start gap-2.5 bg-[#FEF6E7] border border-[#F5D9A8] text-[#7A3A06] rounded-2xl px-4 py-3 text-xs"
      >
        <span class="mt-1 w-2 h-2 rounded-full bg-[#E8930C] shrink-0" />
        <p>
          <b>{{ jumlahAyahAlmBelumDiganti }} siswa</b> nama ayahnya mengandung “(Alm)” tapi pilihan TTD Orang Tuanya masih Ayah.
          Ganti ke Ibu/Wali di kolom TTD Orang Tua bila ayah tidak bisa tanda tangan.
        </p>
      </div>

      <!-- Report Table -->
      <div v-if="!aksesRaporKosong && tampilan === 'daftar'" class="bg-white border border-[#E7EBF2] rounded-3xl shadow-xs overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-[#F8FAFC] text-[#475467] font-bold uppercase tracking-wider text-[10.5px] border-b border-[#E7EBF2]">
              <tr>
                <th class="py-3.5 px-4 font-mono text-center">Peringkat</th>
                <th class="py-3.5 px-4">NISN / NIS</th>
                <th class="py-3.5 px-4">Nama Lengkap</th>
                <th class="py-3.5 px-4 text-center">Kelas</th>
                <th class="py-3.5 px-4 text-center">Nilai</th>
                <th class="py-3.5 px-4 text-center">Rata-rata</th>
                <th class="py-3.5 px-4 text-center">Ketuntasan</th>
                <th class="py-3.5 px-4 text-center">Status Rapor</th>
                <th class="py-3.5 px-4">TTD Orang Tua</th>
                <th class="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#F1F5F9] font-medium text-[#344054]">
              <tr
                v-for="s in filteredList"
                :key="s.id"
                class="hover:bg-[#F8FAFC] transition-colors"
              >
                <td class="py-3.5 px-4 font-extrabold text-[#101828] font-mono text-center">
                  <span v-if="s.peringkat" class="px-2 py-0.5 rounded-lg bg-[#EFF2F7]">#{{ s.peringkat }}</span>
                  <span v-else class="text-[#98A2B3]">—</span>
                </td>
                <td class="py-3.5 px-4 font-mono">
                  <b class="text-[#101828] block">{{ s.nisn }}</b>
                  <span class="text-[10.5px] text-[#98A2B3]">NIS: {{ s.nis }}</span>
                </td>
                <td class="py-3.5 px-4 font-extrabold text-[#101828] text-[13px]">{{ s.name }}</td>
                <td class="py-3.5 px-4 text-center">
                  <span class="px-2.5 py-0.5 rounded-xl text-[10.5px] font-bold bg-[#EFF2F7] text-[#344054]">
                    {{ s.className }}
                  </span>
                </td>
                <td class="py-3.5 px-4 text-center font-mono font-bold text-[#101828] text-sm">
                  {{ s.jumlah ?? '—' }}
                </td>
                <td class="py-3.5 px-4 text-center font-mono font-extrabold text-[#1B5FD9] text-sm">
                  {{ s.rataRata ?? '—' }}
                </td>
                <td class="py-3.5 px-4 text-center">
                  <button
                    type="button"
                    class="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border whitespace-nowrap cursor-pointer hover:brightness-95 transition"
                    :class="{
                      'bg-[#E7F6ED] text-[#166534] border-[#A6E9C5]': s.ketuntasan === 'Tuntas',
                      'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]': s.ketuntasan === 'Remedial',
                      'bg-[#EFF2F7] text-[#475467] border-[#E2E8F0]': s.ketuntasan === 'Belum Dinilai'
                    }"
                    :title="`Lihat detail status rapor ${s.name}`"
                    :aria-label="`Lihat detail status rapor ${s.name}`"
                    @click="bukaDetailStatus(s, $event)"
                  >
                    {{ s.ketuntasan }}
                  </button>
                </td>
                <td class="py-3.5 px-4 text-center">
                  <button
                    type="button"
                    class="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border whitespace-nowrap cursor-pointer hover:brightness-95 transition"
                    :class="{
                      'bg-[#EFF4FF] text-[#1B5FD9] border-[#B2CCFF]': s.status === 'Siap Cetak',
                      'bg-[#FEF6EE] text-[#B93815] border-[#F9DBAF]': s.status === 'Belum Lengkap',
                      'bg-[#EFF2F7] text-[#475467] border-[#E2E8F0]': s.status === 'Belum Ada Nilai'
                    }"
                    :title="`Lihat detail status rapor ${s.name}`"
                    :aria-label="`Lihat detail status rapor ${s.name}`"
                    @click="bukaDetailStatus(s, $event)"
                  >
                    {{ s.status }}
                  </button>
                </td>
                <td class="py-3.5 px-4">
                  <select
                    :value="s.ttdPilihan"
                    :disabled="!bolehUbahTtd"
                    :aria-label="`Pilihan TTD orang tua ${s.name}`"
                    class="text-xs font-bold text-[#101828] bg-white border border-[#E2E8F0] rounded-xl px-2.5 py-1.5 cursor-pointer disabled:cursor-not-allowed disabled:bg-[#F2F4F7] disabled:text-[#667085]"
                    @change="gantiTtd(s, ($event.target as HTMLSelectElement).value as PilihanTtdOrangTua)"
                  >
                    <option
                      v-for="p in PILIHAN_TTD_ORANG_TUA"
                      :key="p.nilai"
                      :value="p.nilai"
                      :disabled="!namaPilihanTtd(namaTtdSiswa(s), p.nilai)"
                    >
                      {{ labelOpsiTtd(s, p.nilai) }}
                    </option>
                  </select>
                  <p class="mt-1.5 text-[11px] text-[#667085] max-w-[220px]">
                    Tercetak: <b class="text-[#101828]">{{ cetakTtd(s).nama || '(kosong)' }}</b>
                  </p>
                  <span
                    v-if="ayahSudahAlm(s.ttdNamaAyah) && s.ttdPilihan === 'ayah'"
                    class="inline-block mt-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#FEF6E7] text-[#B54708] border border-[#F5D9A8] whitespace-nowrap"
                  >
                    Ayah (Alm) — cek TTD
                  </span>
                  <span
                    v-else-if="cetakTtd(s).fallback && cetakTtd(s).nama"
                    class="inline-block mt-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#EFF2F7] text-[#475467] border border-[#E2E8F0] whitespace-nowrap"
                  >
                    Nama {{ labelPilihanTtd(s.ttdPilihan).toLowerCase() }} kosong — tampil nama {{ labelPilihanTtd(cetakTtd(s).dari).toLowerCase() }}
                  </span>
                </td>
                <td class="py-3.5 px-4 text-right">
                  <button
                    type="button"
                    class="px-3 py-1.5 rounded-xl text-xs font-bold text-[#1B5FD9] bg-[#EFF4FF] hover:bg-[#D1E0FF] transition cursor-pointer"
                    @click="openPreview(s)"
                  >
                    Lihat Rapor
                  </button>
                </td>
              </tr>
              <tr v-if="filteredList.length === 0">
                <td colspan="10" class="py-12 text-center text-[#98A2B3] font-medium">
                  {{ loading ? 'Memuat data rapor…' : 'Tidak ada data rapor siswa ditemukan pada rombel ini.' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </main>

    <!-- CETAK MASAL: satu lembar rapor 21 x 32 cm per siswa, urutan sama
         dengan daftar yang tampil; hanya muncul saat mencetak. -->
    <Teleport to="body">
      <div v-if="cetakMasalSiswa" class="rapor-cetak-masal">
        <div v-for="s in cetakMasalSiswa" :key="s.id" class="rapor-lembar">
          <RaportKertasSmp v-if="grade === 'SMP'" :student="s" :school-name="schoolName" :semester="semester" :academic-year="tahun" :tanggal-terbit="tanggalRapor" />
          <RaportKertasSmk v-else :student="s" :school-name="schoolName" :semester="semester" :academic-year="tahun" :tanggal-terbit="tanggalRapor" />
        </div>
      </div>
    </Teleport>

    <!-- POPUP DETAIL STATUS RAPOR PER SISWA (klik badge Ketuntasan/Status) -->
    <StatusRaporDetailModal
      :student="detailStatusSiswa"
      :ringkasan="detailStatusSiswa ? ringkasanPerSiswa.get(detailStatusSiswa.id) ?? null : null"
      :grade="grade"
      @close="tutupDetailStatus"
    />

    <!-- MODAL PRATINJAU RAPOR DIGITAL -->
    <RaportPreviewModal
      :student="activePreviewStudent"
      :grade="grade"
      :school-name="schoolName"
      :semester="semester"
      :academic-year="tahun"
      :tanggal-terbit="tanggalRapor"
      @close="activePreviewStudent = null"
    />

    <!-- BOTTOM BAR NAVIGATION (Mobile) -->
    <AdminV2BottomNav
      :role="role"
      :jenjang="jenjang"
      @open-menu="isMobileMenuOpen = true"
      @nav-click="handleSelectModule"
    />

    <!-- MOBILE DRAWER MENU -->
    <AdminV2MobileMenu
      :open="isMobileMenuOpen"
      :role="role"
      :groups="GROUPS"
      :jenjang="jenjang"
      @close="isMobileMenuOpen = false"
      @select-item="handleSelectModule"
    />

    <!-- POPOVERS -->
    <AdminV2Popovers
      :is-search-open="isSearchOpen"
      :is-notif-open="isNotifOpen"
      :is-profile-open="isProfileOpen"
      :role="role"
      :jenjang="jenjang"
      @close-all="closeAllModals"
      @select-module="handleSelectModule"
    />

    <!-- TOAST NOTIFICATION -->
    <AdminV2Toast
      :visible="isToastVisible"
      :message="toastMessage"
    />
  </div>
</template>

<style>
/* Cetak masal rapor: kertas 21 x 32 cm sama dengan cetak rapor satuan,
   satu siswa satu lembar, halaman portal disembunyikan saat mencetak.
   Di layar lembar digeser keluar viewport (bukan display:none) agar
   pengecilan teks sel tetap terukur dari lebar kolom aslinya. */
.rapor-cetak-masal { position: absolute; left: -10000px; top: 0; visibility: hidden; }
@media print {
  @page { size: 210mm 320mm; margin: 0; }
  .rapor-cetak-masal { position: static; visibility: visible; }
  body:has(> .rapor-cetak-masal) > :not(.rapor-cetak-masal) { display: none !important; }
  .rapor-lembar { break-after: page; }
  .rapor-lembar:last-child { break-after: auto; }
}
</style>
