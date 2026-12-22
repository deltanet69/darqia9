<script setup lang="ts">
// Arsip Ujian & Riwayat Susulan: semua ujian tercatat (reguler, susulan
// tambahan, susulan per siswa) terorganisir per minggu. Time Table tetap
// fokus jadwal mendatang; yang sudah lewat tampil di sini, tidak hilang.
// Murni tampilan baca — tidak ada data yang dihapus atau dipindah.
import { computed, onMounted, ref, watch } from 'vue'
import AdminV2Icon from '../AdminV2Icon.vue'
import type { ExamItem, GradeType } from './cbtV2Data'
import { kelompokJadwalSusulan, ringkasRuangPengawasSusulan, type BarisJadwalSusulan } from '~/utils/cbtSusulan'
import {
  barisArsipReguler, barisArsipSusulan, barisArsipTambahan, csvArsip, fmtAngkaArsip,
  kelompokMingguArsip, labelJenisArsip, labelRentangJamWib, labelStatusArsip,
  labelTanggalWib, ringkasArsip, saringArsip,
  type JenisArsip, type SesiArsipSusulanTambahan
} from '~/utils/cbtArsip'

interface HasilTambahanArsip {
  sesi: SesiArsipSusulanTambahan[]
  belumAktif: boolean
  pesan?: string
}

const props = defineProps<{
  grade: GradeType
  exams: ExamItem[] // ujian jenjang aktif yang sudah dimuat halaman
  muatSusulanArsip: () => Promise<BarisJadwalSusulan[]>
  muatTambahanArsip: (grade: GradeType) => Promise<HasilTambahanArsip>
}>()

const emit = defineEmits<{
  (e: 'detail', examId: string): void
  (e: 'lihat-nilai'): void
  (e: 'toast', msg: string): void
}>()

const memuat = ref(true)
const susulanRows = ref<BarisJadwalSusulan[]>([])
const tambahanSesi = ref<SesiArsipSusulanTambahan[]>([])
const tambahanBelumAktif = ref(false)
const tambahanPesan = ref('')

// Dimuat malas hanya saat tab Arsip dibuka (komponen ini baru dirender saat
// tab aktif): 1 query jendela susulan lewat + 1 RPC arsip susulan tambahan.
const muat = async () => {
  memuat.value = true
  try {
    const [susulan, tambahan] = await Promise.all([
      props.muatSusulanArsip().catch(() => [] as BarisJadwalSusulan[]),
      props.muatTambahanArsip(props.grade)
    ])
    susulanRows.value = susulan
    tambahanSesi.value = tambahan.sesi
    tambahanBelumAktif.value = tambahan.belumAktif
    tambahanPesan.value = tambahan.pesan ?? ''
  } finally {
    memuat.value = false
  }
}
onMounted(() => { void muat() })
watch(() => props.grade, () => { void muat() })

const barisSemua = computed(() => {
  const perId = new Map(props.exams.map(e => [e.id, e]))
  const jendela = kelompokJadwalSusulan(susulanRows.value)
    .filter(entri => perId.has(entri.examId)) // jenjang halaman ini saja
    .map(entri => {
      const asli = perId.get(entri.examId)!
      return {
        examId: entri.examId,
        namaUjian: asli.name,
        mapel: asli.subject,
        rombel: asli.classroom,
        mulai: entri.mulai,
        selesai: entri.selesai,
        jumlah: entri.jumlah,
        namaSiswa: entri.namaSiswa,
        ruanganLabel: ringkasRuangPengawasSusulan(entri.ruangan)
      }
    })
  return [
    ...barisArsipReguler(props.exams),
    ...barisArsipTambahan(tambahanSesi.value),
    ...barisArsipSusulan(jendela)
  ]
})

const ringkasan = computed(() => ringkasArsip(barisSemua.value))
const statistik = computed(() => [
  { nilai: ringkasan.value.sesiReguler, label: 'Sesi ujian reguler tercatat' },
  { nilai: ringkasan.value.klaimTambahan, label: 'Klaim Susulan Tambahan', detail: `${ringkasan.value.selesaiTambahan} selesai` },
  { nilai: ringkasan.value.selesaiTambahan, label: 'Susulan Tambahan selesai' },
  { nilai: ringkasan.value.menungguEsai, label: 'Menunggu skor esai', detail: 'nilai final bisa berubah' }
])

const jenisFilter = ref<JenisArsip | 'semua'>('semua')
const kataCari = ref('')
const urut = ref<'baru' | 'lama'>('baru')
const opsiJenis: { nilai: JenisArsip | 'semua', label: string }[] = [
  { nilai: 'semua', label: 'Semua' },
  { nilai: 'reguler', label: 'Reguler' },
  { nilai: 'tambahan', label: 'Susulan Tambahan' },
  { nilai: 'susulan', label: 'Susulan per Siswa' }
]
const barisTampil = computed(() => saringArsip(barisSemua.value, jenisFilter.value, kataCari.value))
const grupMinggu = computed(() => kelompokMingguArsip(barisTampil.value, urut.value))

// Grup minggu pertama (sesuai urutan) terbuka; sisanya bisa dibuka manual.
const grupTertutup = ref<Set<string>>(new Set())
const grupTerbukaManual = ref<Set<string>>(new Set())
const grupTerbuka = (kunci: string, indeks: number) =>
  grupTerbukaManual.value.has(kunci) || (indeks === 0 && !grupTertutup.value.has(kunci))
const alihGrup = (kunci: string, indeks: number) => {
  if (grupTerbuka(kunci, indeks)) {
    grupTerbukaManual.value.delete(kunci)
    grupTertutup.value.add(kunci)
  } else {
    grupTertutup.value.delete(kunci)
    grupTerbukaManual.value.add(kunci)
  }
  grupTertutup.value = new Set(grupTertutup.value)
  grupTerbukaManual.value = new Set(grupTerbukaManual.value)
}
const barisTerbuka = ref<Set<string>>(new Set())
const alihBaris = (id: string) => {
  if (barisTerbuka.value.has(id)) barisTerbuka.value.delete(id)
  else barisTerbuka.value.add(id)
  barisTerbuka.value = new Set(barisTerbuka.value)
}

const eksporCsv = () => {
  if (!barisTampil.value.length) {
    emit('toast', 'Tidak ada catatan arsip yang cocok untuk diekspor.')
    return
  }
  const blob = new Blob(['\uFEFF' + csvArsip(barisTampil.value)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `arsip-ujian-${props.grade.toLowerCase()}.csv`
  a.click()
  URL.revokeObjectURL(url)
  emit('toast', `Rekap arsip ${props.grade} diekspor (${barisTampil.value.length} catatan).`)
}

const kelasBadgeJenis = (jenis: JenisArsip) => jenis === 'tambahan'
  ? 'border-blue-200 bg-blue-50 text-[#12459B]'
  : jenis === 'susulan'
    ? 'border-amber-200 bg-amber-50 text-amber-700'
    : 'border-slate-200 bg-slate-50 text-slate-500'
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-900">
      <AdminV2Icon name="cal" :size="15" class="mt-0.5 shrink-0 text-emerald-700" />
      <p class="min-w-0">
        <b class="font-semibold">Data aman.</b>
        Arsip ini hanya tampilan baca — tidak ada ujian, jawaban, atau nilai yang dihapus atau dipindah.
        Jadwal mendatang tetap di Time Table; yang sudah lewat tercatat di sini.
      </p>
    </div>

    <div
      v-if="tambahanBelumAktif || tambahanPesan"
      class="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900"
      role="status"
    >
      <AdminV2Icon name="alert" :size="15" class="mt-0.5 shrink-0 text-amber-700" />
      <p class="min-w-0">
        <template v-if="tambahanBelumAktif">
          <b class="font-semibold">Riwayat Susulan Tambahan belum aktif di database.</b>
          Jalankan SQL <code class="font-semibold">0184_arsip_susulan_tambahan.sql</code> di Supabase SQL Editor,
          lalu muat ulang halaman ini. Arsip reguler dan susulan per siswa di bawah tetap tampil.
        </template>
        <template v-else>{{ tambahanPesan }}</template>
      </p>
    </div>

    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div v-for="s in statistik" :key="s.label" class="min-w-0 rounded-2xl border border-[#E7EBF2] bg-white px-4 py-3.5">
        <div class="text-[22px] font-semibold leading-none text-slate-900 tabular-nums">{{ s.nilai }}</div>
        <div class="mt-1.5 text-xs font-medium text-slate-500">{{ s.label }}</div>
        <div v-if="s.detail" class="mt-0.5 text-[11px] text-slate-400">{{ s.detail }}</div>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <div class="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter jenis arsip">
        <button
          v-for="opsi in opsiJenis"
          :key="opsi.nilai"
          type="button"
          role="tab"
          :aria-selected="jenisFilter === opsi.nilai"
          class="rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
          :class="jenisFilter === opsi.nilai ? 'border-[#101828] bg-[#101828] text-white' : 'border-[#E7EBF2] bg-white text-slate-500 hover:text-slate-800'"
          @click="jenisFilter = opsi.nilai"
        >{{ opsi.label }}</button>
      </div>
      <div class="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
        <input
          v-model="kataCari"
          type="search"
          placeholder="Cari mapel, sesi, rombel…"
          aria-label="Cari arsip ujian"
          class="min-w-0 flex-1 rounded-xl border border-[#E7EBF2] bg-white px-3.5 py-2 text-xs font-medium text-slate-900 outline-none focus:border-[#1B5FD9] sm:w-52 sm:flex-none"
        >
        <select
          v-model="urut"
          aria-label="Urutan arsip"
          class="rounded-xl border border-[#E7EBF2] bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-[#1B5FD9] cursor-pointer"
        >
          <option value="baru">Terbaru dulu</option>
          <option value="lama">Terlama dulu</option>
        </select>
        <button
          type="button"
          class="rounded-xl border border-[#E7EBF2] bg-white px-3.5 py-2 text-xs font-semibold text-[#12459B] transition-colors hover:border-[#1B5FD9] cursor-pointer"
          @click="eksporCsv"
        >Ekspor Rekap</button>
      </div>
    </div>

    <p class="text-xs text-slate-400">
      <b class="font-semibold text-slate-500">{{ grade === 'SMK' ? 'SMK IT Attaqwa 9' : 'SMP IT BCA' }}</b>
      · Tahun Ajaran 2026/2027 · semua ujian tercatat, terorganisir per minggu
    </p>

    <div v-if="memuat" class="rounded-2xl border border-[#E7EBF2] bg-white p-10 text-center text-[13px] font-medium text-slate-500">
      Memuat arsip ujian…
    </div>
    <div v-else-if="!grupMinggu.length" class="rounded-2xl border border-dashed border-[#E7EBF2] bg-white p-10 text-center text-[13px] font-medium text-slate-500">
      Tidak ada catatan arsip yang cocok dengan filter ini.
    </div>

    <template v-else>
      <section v-for="(grup, gi) in grupMinggu" :key="grup.kunci" class="min-w-0">
        <button
          type="button"
          class="flex w-full min-w-0 items-center gap-2.5 px-1 py-1.5 text-left cursor-pointer"
          :aria-expanded="grupTerbuka(grup.kunci, gi)"
          @click="alihGrup(grup.kunci, gi)"
        >
          <span class="shrink-0 text-[15px] font-semibold text-slate-900">{{ grup.label }}</span>
          <span class="min-w-0 truncate text-xs text-slate-400">{{ grup.meta }}</span>
          <AdminV2Icon
            name="chev"
            :size="14"
            class="ml-auto shrink-0 text-slate-400 transition-transform"
            :class="grupTerbuka(grup.kunci, gi) ? 'rotate-90' : ''"
          />
        </button>

        <div v-if="grupTerbuka(grup.kunci, gi)" class="overflow-hidden rounded-2xl border border-[#E7EBF2] bg-white">
          <div v-for="baris in grup.baris" :key="baris.id" class="border-t border-[#EEF1F6] first:border-t-0">
            <button
              type="button"
              class="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 text-left transition-colors hover:bg-[#F8FAFF] cursor-pointer sm:grid-cols-[118px_minmax(0,1fr)_auto] sm:gap-x-4"
              :aria-expanded="barisTerbuka.has(baris.id)"
              @click="alihBaris(baris.id)"
            >
              <span class="col-span-2 flex items-baseline gap-2 sm:col-span-1 sm:block">
                <span class="text-[13px] font-semibold text-slate-900">{{ labelTanggalWib(baris.mulai) }}</span>
                <span class="text-xs text-slate-400 sm:mt-0.5 sm:block">{{ labelRentangJamWib(baris.mulai, baris.selesai) }} WIB</span>
              </span>
              <span class="min-w-0">
                <span class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <span class="min-w-0 truncate text-sm font-semibold text-slate-900">{{ baris.nama }}</span>
                  <span class="shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold" :class="kelasBadgeJenis(baris.jenis)">{{ labelJenisArsip(baris.jenis) }}</span>
                  <span
                    class="shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold"
                    :class="baris.status === 'arsip' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-blue-200 bg-white text-[#12459B]'"
                  >{{ labelStatusArsip(baris.status) }}</span>
                </span>
                <span class="mt-0.5 block truncate text-xs font-medium text-slate-500">{{ baris.meta }}</span>
              </span>
              <span class="flex shrink-0 gap-4 text-right sm:gap-6">
                <span>
                  <span class="block text-[15px] font-semibold leading-none text-slate-900 tabular-nums">{{ baris.peserta }}</span>
                  <span class="mt-1 block text-[11px] text-slate-400">{{ baris.pesertaLabel }}</span>
                </span>
                <span>
                  <span class="block text-[15px] font-semibold leading-none text-slate-900 tabular-nums">{{ baris.selesaiCount ?? '—' }}</span>
                  <span class="mt-1 block text-[11px] text-slate-400">selesai</span>
                </span>
                <span class="hidden sm:block">
                  <span class="block text-[15px] font-semibold leading-none text-slate-900 tabular-nums">{{ fmtAngkaArsip(baris.rataRata) }}</span>
                  <span class="mt-1 block text-[11px] text-slate-400">rata-rata</span>
                </span>
              </span>
            </button>

            <div v-if="barisTerbuka.has(baris.id)" class="border-t border-dashed border-[#E7EBF2] bg-[#FBFCFE] px-4 py-3.5 sm:pl-[150px]">
              <dl class="grid grid-cols-2 gap-x-4 gap-y-3 lg:grid-cols-3">
                <div v-for="d in baris.detail" :key="d.label" class="min-w-0">
                  <dt class="text-[11px] font-medium text-slate-400">{{ d.label }}</dt>
                  <dd class="mt-0.5 break-words text-[13px] font-semibold text-slate-800">{{ d.nilai }}</dd>
                </div>
              </dl>
              <div class="mt-3.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  class="rounded-lg bg-[#1B5FD9] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#12459B] cursor-pointer"
                  @click="emit('lihat-nilai')"
                >Lihat Nilai</button>
                <button
                  v-if="baris.examId"
                  type="button"
                  class="rounded-lg border border-[#E7EBF2] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#12459B] transition-colors hover:border-[#1B5FD9] cursor-pointer"
                  @click="emit('detail', baris.examId)"
                >Detail Ujian Asli</button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>
