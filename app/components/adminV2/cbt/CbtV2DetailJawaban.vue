<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AdminV2Icon from '../AdminV2Icon.vue'
import { isArabicText, renderKaTeXHtml } from '~/utils/cbtFormula'
import {
  hurufDipilih, hurufKunci, jawabanKosong, labelJawaban, labelKunci, modeObjektif,
  ringkasJawaban, saringJawaban, statusJawaban, tandaCurigaAI,
  type FilterJawaban, type JawabanPenugasan
} from '~/utils/cbtDetailJawaban'

// Detail Jawaban satu siswa: SATU daftar semua soal urut nomor (PG, Isian,
// Interaktif, Esai campur) — guru tidak pindah-pindah tombol/tab. Koreksi esai
// dilakukan langsung di baris esainya.
interface Props {
  nama: string
  kelas: string
  nisn: string | null
  mapel: string
  objektif: number
  esaiNilai: number
  esaiSoal: number
  menunggu: number
  nilaiAkhir: number | null
  nilaiManual?: number | null
  alasanManual?: string | null
  label: string
  kkm: number
  daftar: JawabanPenugasan[]
  memuat: boolean
  bolehKoreksi: boolean
  simpanEsai: (questionId: string, persen: number) => Promise<void>
}
const props = defineProps<Props>()
const emit = defineEmits<{ (e: 'toast', msg: string): void, (e: 'kembali'): void }>()

const filter = ref<FilterJawaban>('semua')
const cariNomor = ref('')
const terbuka = ref<Set<string>>(new Set())
const ringkas = computed(() => ringkasJawaban(props.daftar))
const tampil = computed(() => saringJawaban(props.daftar, filter.value, cariNomor.value))

const FILTER: { kunci: FilterJawaban, label: string }[] = [
  { kunci: 'semua', label: 'Semua' },
  { kunci: 'PG', label: 'PG' },
  { kunci: 'Esai', label: 'Esai' },
  { kunci: 'salah', label: 'Salah' },
  { kunci: 'kosong', label: 'Kosong' }
]

const cuplikan = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
const persenDari = (j: JawabanPenugasan) => j.skor === null || !j.bobot ? null : Math.round(j.skor / j.bobot * 100)

// Input skor esai 0-100 (persen bobot soal), sama seperti koreksi esai sebelumnya.
const inputEsai = ref<Record<string, number | null>>({})
watch(() => props.daftar, (daftar) => {
  const berikut: Record<string, number | null> = {}
  for (const j of daftar) if (j.tipe === 'Esai') berikut[j.questionId] = inputEsai.value[j.questionId] ?? persenDari(j)
  inputEsai.value = berikut
}, { immediate: true })

const menyimpanId = ref('')
const simpanSkor = async (j: JawabanPenugasan) => {
  const nilai = inputEsai.value[j.questionId]
  if (nilai === null || nilai === undefined || !Number.isFinite(nilai) || nilai < 0 || nilai > 100) {
    emit('toast', 'Skor esai harus 0 sampai 100.')
    return
  }
  menyimpanId.value = j.questionId
  try {
    await props.simpanEsai(j.questionId, nilai)
    emit('toast', `Skor esai nomor ${j.nomor} tersimpan.`)
  } catch (e: any) {
    emit('toast', e?.message ?? 'Skor esai gagal disimpan.')
  } finally {
    menyimpanId.value = ''
  }
}

const alihTerbuka = (id: string) => {
  const berikut = new Set(terbuka.value)
  if (berikut.has(id)) berikut.delete(id)
  else berikut.add(id)
  terbuka.value = berikut
}

const chipStatus = (j: JawabanPenugasan): { teks: string, kelas: string } => {
  if (j.tipe === 'Esai') {
    if (jawabanKosong(j.jawaban)) return { teks: 'Tidak dijawab', kelas: 'bg-[#EFF2F7] text-[#667085]' }
    return j.skor === null
      ? { teks: 'Menunggu koreksi', kelas: 'bg-[#FEF4E5] text-[#AD6504]' }
      : { teks: 'Sudah dikoreksi', kelas: 'bg-[#E7F8F0] text-[#087C52]' }
  }
  const s = statusJawaban(j)
  if (s === 'benar') return { teks: 'Benar', kelas: 'bg-[#E7F8F0] text-[#087C52]' }
  if (s === 'salah') return { teks: 'Salah', kelas: 'bg-[#FDECEA] text-[#C43232]' }
  return { teks: 'Kosong', kelas: 'bg-[#EFF2F7] text-[#667085]' }
}

const kelasOpsi = (j: JawabanPenugasan, huruf: string) => {
  const kunci = hurufKunci(j).includes(huruf.toUpperCase())
  const dipilih = hurufDipilih(j).includes(huruf.toUpperCase())
  if (kunci) return 'border-[#A6E4C5] bg-[#E7F8F0] text-[#065F46]'
  if (dipilih) return 'border-[#F5B5B5] bg-[#FDECEA] text-[#912018]'
  return 'border-[#E7EBF2] bg-white text-[#475467]'
}
const labelOpsi = (j: JawabanPenugasan, huruf: string) => {
  const kunci = hurufKunci(j).includes(huruf.toUpperCase())
  const dipilih = hurufDipilih(j).includes(huruf.toUpperCase())
  if (kunci && dipilih) return 'Jawaban siswa · Kunci'
  if (kunci) return 'Kunci'
  if (dipilih) return 'Jawaban siswa'
  return ''
}
</script>

<template>
  <div class="max-w-3xl mx-auto space-y-4">
    <button
      type="button"
      class="text-xs font-bold text-[#667085] hover:text-[#101828] inline-flex items-center gap-1.5 transition"
      @click="emit('kembali')"
    >
      <AdminV2Icon name="back" :size="12" />
      <span>Kembali ke daftar nilai</span>
    </button>

    <section class="bg-white border border-[#E7EBF2] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
      <div class="p-3.5 rounded-xl bg-[#E8F0FE] text-[#0A2A5C] flex items-center gap-2.5 text-xs font-bold">
        <AdminV2Icon name="users" :size="16" />
        <span>Detail Jawaban · {{ nama }} · {{ kelas }} · NISN {{ nisn || '-' }} · {{ mapel }}</span>
      </div>

      <div
        v-if="nilaiManual != null"
        class="p-3.5 rounded-xl bg-[#FFFAEB] border border-[#FEDF89] text-[#7A3A06] text-xs leading-relaxed"
      >
        <b>Nilai akhir ditetapkan manual: {{ nilaiManual }}.</b>
        <span v-if="alasanManual"> Alasan: {{ alasanManual }}</span>
        <span class="block mt-1">Jawaban di bawah tampil apa adanya dari server dan tidak diubah oleh nilai manual.</span>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-[#E7EBF2] pb-4">
        <div>
          <span class="block text-[10px] text-[#667085]">Nilai Objektif</span>
          <b class="text-xl font-mono font-semibold text-[#101828]">{{ objektif }}</b>
          <span class="block text-[11px] text-[#667085]">{{ memuat && !daftar.length ? 'Benar … · Salah … · Kosong …' : `Benar ${ringkas.benar} · Salah ${ringkas.salah} · Kosong ${ringkas.kosong}` }}</span>
        </div>
        <div>
          <span class="block text-[10px] text-[#667085]">Nilai Esai</span>
          <b class="text-xl font-mono font-semibold text-[#1B5FD9]">{{ !esaiSoal ? '-' : menunggu ? 'Belum dikoreksi' : esaiNilai }}</b>
          <span v-if="esaiSoal" class="block text-[11px] text-[#667085]">{{ esaiSoal }} soal esai</span>
        </div>
        <div>
          <span class="block text-[10px] text-[#667085]">Nilai Akhir (KKM {{ kkm }})</span>
          <b class="text-xl font-mono font-semibold text-[#087C52]">{{ nilaiAkhir ?? '-' }}<span v-if="nilaiManual != null" class="ml-1.5 align-middle text-[10px] font-sans font-extrabold px-2 py-0.5 rounded-full bg-[#FFFAEB] border border-[#FEDF89] text-[#B54708]">Nilai Manual</span> · {{ label }}</b>
        </div>
        <div>
          <span class="block text-[10px] text-[#667085]">Total Soal</span>
          <b class="text-xl font-mono font-semibold text-[#101828]">{{ memuat && !daftar.length ? '…' : daftar.length }}</b>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          v-for="f in FILTER"
          :key="f.kunci"
          type="button"
          class="px-3 py-1.5 rounded-full text-xs font-bold border transition"
          :class="filter === f.kunci ? 'bg-[#1B5FD9] border-[#1B5FD9] text-white' : 'bg-white border-[#E7EBF2] text-[#344054] hover:bg-[#F3F5F9]'"
          @click="filter = f.kunci"
        >
          {{ f.label }}
        </button>
        <input
          v-model="cariNomor"
          type="number"
          min="1"
          placeholder="Cari nomor"
          aria-label="Cari nomor soal"
          class="w-28 ml-auto border border-[#E7EBF2] rounded-xl px-3 py-1.5 text-xs text-[#101828] outline-none focus:border-[#1B5FD9]"
        >
      </div>

      <p v-if="memuat" class="text-xs text-[#667085]">Memuat jawaban siswa...</p>
      <p v-else-if="!tampil.length" class="text-xs text-[#667085] py-4 text-center">Tidak ada soal pada filter ini.</p>

      <div class="space-y-2">
        <article v-for="j in tampil" :key="j.questionId" class="rounded-xl border border-[#E7EBF2] bg-[#F9FAFC] overflow-hidden">
          <button type="button" class="w-full text-left p-3.5 flex items-start gap-3" @click="alihTerbuka(j.questionId)">
            <span class="shrink-0 w-8 h-8 rounded-lg bg-white border border-[#E7EBF2] flex items-center justify-center text-xs font-mono font-semibold text-[#344054]">{{ j.nomor }}</span>
            <span class="flex-1 min-w-0">
              <span class="flex flex-wrap items-center gap-1.5">
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E8F0FE] text-[#1B5FD9]">{{ j.tipe }}</span>
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full" :class="chipStatus(j).kelas">{{ chipStatus(j).teks }}</span>
                <span v-if="j.tipe === 'Esai' && tandaCurigaAI(typeof j.jawaban === 'string' ? j.jawaban : '').length" class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FFFAEB] border border-[#FEDF89] text-[#B54708]">
                  Perlu dicek guru
                </span>
              </span>
              <span class="block mt-1 text-xs font-semibold text-[#101828] truncate">{{ cuplikan(j.pertanyaan) }}</span>
              <span v-if="j.tipe !== 'Esai'" class="block mt-0.5 text-[11px] text-[#667085] truncate">
                Jawaban: <b class="text-[#344054]">{{ labelJawaban(j) }}</b> · Kunci: <b class="text-[#087C52]">{{ labelKunci(j) }}</b>
              </span>
              <span v-else class="block mt-0.5 text-[11px] text-[#667085] truncate">
                {{ jawabanKosong(j.jawaban) ? 'Tidak dijawab' : cuplikan(String(j.jawaban)) }}
              </span>
            </span>
            <span class="shrink-0 text-right">
              <span class="block text-xs font-mono font-semibold text-[#101828]">{{ j.skor === null ? '-' : j.skor }}<span class="text-[#98A2B3]">/{{ j.bobot }}</span></span>
              <span class="block text-[10px] text-[#98A2B3]">poin</span>
            </span>
          </button>

          <div v-if="terbuka.has(j.questionId)" class="px-3.5 pb-3.5 space-y-2.5 text-xs">
            <div v-if="j.storyText" class="overflow-x-auto text-[#475467] leading-relaxed p-2.5 bg-white rounded-lg border border-[#E7EBF2]" :dir="isArabicText(j.storyText) ? 'rtl' : 'ltr'" v-html="renderKaTeXHtml(j.storyText)" />
            <div class="overflow-x-auto font-semibold text-[#101828] leading-relaxed" :dir="j.isRtl || isArabicText(j.pertanyaan) ? 'rtl' : 'ltr'" v-html="renderKaTeXHtml(j.pertanyaan)" />
            <img v-if="j.imageUrl" :src="j.imageUrl" alt="Gambar pendukung soal" class="max-h-64 rounded-lg border border-[#E7EBF2] object-contain">
            <audio v-if="j.mediaType === 'audio' && j.mediaUrl" :src="j.mediaUrl" controls class="w-full" />
            <video v-if="j.mediaType === 'video' && j.mediaUrl" :src="j.mediaUrl" controls class="w-full max-h-64 rounded-lg" />

            <!-- PG / Interaktif pilihan: opsi dengan penanda jawaban siswa vs kunci -->
            <div v-if="(modeObjektif(j) === 'single' || modeObjektif(j) === 'multi') && j.options?.length" class="space-y-1.5">
              <div
                v-for="o in j.options"
                :key="o.key"
                class="flex items-start gap-2 rounded-lg border px-2.5 py-2"
                :class="kelasOpsi(j, o.key)"
              >
                <b class="shrink-0 font-mono">{{ o.key }}.</b>
                <span class="flex-1 min-w-0 overflow-x-auto" :dir="isArabicText(o.text) ? 'rtl' : 'ltr'" v-html="renderKaTeXHtml(o.text)" />
                <span v-if="labelOpsi(j, o.key)" class="shrink-0 text-[10px] font-bold">{{ labelOpsi(j, o.key) }}</span>
              </div>
            </div>

            <!-- Isian / Interaktif isian -->
            <div v-else-if="modeObjektif(j) === 'isian'" class="grid sm:grid-cols-2 gap-2">
              <div class="p-2.5 bg-white rounded-lg border border-[#E7EBF2]">
                <span class="block text-[10px] text-[#667085]">Jawaban siswa</span>
                <b class="text-[#101828]">{{ labelJawaban(j) }}</b>
              </div>
              <div class="p-2.5 bg-[#E7F8F0] rounded-lg border border-[#A6E4C5]">
                <span class="block text-[10px] text-[#065F46]">Kunci</span>
                <b class="text-[#065F46]">{{ labelKunci(j) }}</b>
              </div>
            </div>

            <!-- Esai: jawaban, rubrik, koreksi langsung di baris yang sama -->
            <template v-else-if="j.tipe === 'Esai'">
              <p v-if="tandaCurigaAI(typeof j.jawaban === 'string' ? j.jawaban : '').length" class="inline-flex items-center gap-1.5 rounded-full bg-[#FFFAEB] border border-[#FEDF89] px-2.5 py-1 text-[11px] font-bold text-[#B54708]">
                Perlu dicek guru: {{ tandaCurigaAI(typeof j.jawaban === 'string' ? j.jawaban : '').join(' · ') }}
              </p>
              <div class="overflow-x-auto text-[#475467] leading-relaxed p-2.5 bg-white rounded-lg border border-[#E7EBF2]" :dir="isArabicText(String(j.jawaban ?? '')) ? 'rtl' : 'ltr'" v-html="j.jawaban ? renderKaTeXHtml(String(j.jawaban)) : '<i>Tidak dijawab</i>'" />
              <div v-if="j.jawabanPasti || j.rubrik" class="overflow-x-auto text-[#475467]" :dir="isArabicText(j.jawabanPasti || j.rubrik || '') ? 'rtl' : 'ltr'" v-html="renderKaTeXHtml(j.jawabanPasti || j.rubrik || '')" />
              <img v-if="j.rubricImageUrl" :src="j.rubricImageUrl" alt="Gambar rubrik penilaian" class="max-h-64 rounded-lg border border-[#E7EBF2] object-contain">
              <div class="flex flex-wrap items-center gap-2 pt-1">
                <label class="flex items-center gap-2">
                  <span class="font-bold text-[#344054]">Skor soal (0–100)</span>
                  <input
                    v-model.number="inputEsai[j.questionId]"
                    type="number"
                    min="0"
                    max="100"
                    :disabled="!bolehKoreksi"
                    placeholder="Belum dinilai"
                    class="w-28 border border-[#E7EBF2] rounded-xl p-2 text-sm font-mono font-semibold text-[#101828] outline-none focus:border-[#1B5FD9] disabled:bg-[#F3F5F9]"
                  >
                </label>
                <span class="text-[11px] text-[#667085]">bobot {{ j.bobot }} poin</span>
                <button
                  v-if="bolehKoreksi"
                  type="button"
                  :disabled="menyimpanId === j.questionId"
                  class="px-4 py-2 rounded-xl bg-[#101828] hover:bg-[#1E293B] text-white text-xs font-bold shadow-sm disabled:opacity-60"
                  @click="simpanSkor(j)"
                >
                  {{ menyimpanId === j.questionId ? 'Menyimpan...' : 'Simpan skor' }}
                </button>
              </div>
            </template>
          </div>
        </article>
      </div>

      <p class="text-[11px] text-[#667085]">
        Kunci jawaban hanya tampil untuk guru/staf berizin Nilai Siswa, tidak pernah ke siswa.
        Skor esai dari AI saat siswa mengumpulkan bisa diubah guru; nilai akhir dihitung ulang otomatis.
      </p>
    </section>
  </div>
</template>
