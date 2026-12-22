<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

// Tugas Pengujian Bank Soal SPMB — sisi guru. Layar pengerjaan meniru tes
// calon siswa (section mapel, timer, kumpul) + banner mode pengujian dan
// tanda soal bermasalah. Tanpa kunci anti-cheat; kunci tampil sesudah kumpul.
const pill = {
  ok: 'bg-emerald-50 text-emerald-700', warn: 'bg-amber-50 text-amber-700',
  bad: 'bg-rose-50 text-rose-600', mut: 'bg-slate-100 text-slate-500', blue: 'bg-blue-50 text-blue-700'
}
const memuat = ref(true)
const siap = ref<boolean | null>(null)
const pesan = ref('')
const namaGuru = ref('')
const tugas = ref<any[]>([])
const aktif = ref<any>(null) // tugas yang sedang dikerjakan / direview
const soal = ref<any[]>([])
const jawaban = ref<Record<string, number>>({})
const tanda = ref<Set<string>>(new Set())
const sisa = ref<number | null>(null)
const mengirim = ref(false)
const hasil = ref<any>(null)
const catatan = ref('')
const catatanTerkirim = ref(false)
let pewaktu: ReturnType<typeof setInterval> | null = null
let simpanTunda: ReturnType<typeof setTimeout> | null = null

const labelStatus = (s: string) => ({ belum: 'Belum Dikerjakan', sedang: 'Sedang Mengerjakan', selesai: 'Selesai', kedaluwarsa: 'Kedaluwarsa' } as any)[s] || s
const statusPill = (s: string) => s === 'selesai' ? pill.ok : s === 'sedang' ? pill.warn : s === 'kedaluwarsa' ? pill.bad : pill.mut
const fmtBatas = (iso: string) => new Date(iso).toLocaleString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(':', '.')
const terjawab = computed(() => Object.keys(jawaban.value).length)
const sisaTeks = computed(() => {
  if (sisa.value === null) return 'Tanpa batas durasi'
  const s = Math.max(0, sisa.value)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
})
const judulSection = computed(() => {
  const judul: Record<number, string> = {}
  soal.value.forEach((q, i) => {
    if (!q.mapel || q.mapel === soal.value[i - 1]?.mapel) return
    let akhir = i
    while (soal.value[akhir + 1]?.mapel === q.mapel) akhir++
    judul[i] = `${q.mapel} · Soal ${i + 1}–${akhir + 1}`
  })
  return judul
})

async function muat() {
  memuat.value = true
  try {
    const d = await $fetch<any>('/api/spmb-pengujian/tugas')
    siap.value = d.siap
    pesan.value = d.pesan || ''
    namaGuru.value = d.guru?.nama || ''
    tugas.value = d.tugas || []
  } catch (e: any) {
    siap.value = false
    pesan.value = e?.data?.statusMessage || 'Tugas pengujian tidak dapat dimuat.'
  } finally { memuat.value = false }
}
onMounted(muat)
onBeforeUnmount(() => { if (pewaktu) clearInterval(pewaktu); if (simpanTunda) clearTimeout(simpanTunda) })

async function mulai(t: any) {
  try {
    const r = await $fetch<any>('/api/spmb-pengujian/aksi', { method: 'POST', body: { id: t.id, aksi: 'mulai' } })
    aktif.value = t
    hasil.value = null
    soal.value = r.soal || []
    jawaban.value = r.jawaban || {}
    tanda.value = new Set(r.tanda || [])
    sisa.value = r.sisa_detik
    if (pewaktu) clearInterval(pewaktu)
    if (sisa.value !== null) {
      pewaktu = setInterval(() => {
        if (sisa.value === null) return
        sisa.value--
        if (sisa.value <= 0) { if (pewaktu) clearInterval(pewaktu); void kumpul(true) }
      }, 1000)
    }
    window.scrollTo({ top: 0 })
  } catch (e: any) { window.alert(e?.data?.statusMessage || 'Pengujian gagal dimulai.') }
}

function jadwalSimpan() {
  if (simpanTunda) clearTimeout(simpanTunda)
  simpanTunda = setTimeout(() => {
    $fetch('/api/spmb-pengujian/aksi', {
      method: 'POST',
      body: { id: aktif.value.id, aksi: 'simpan', jawaban: jawaban.value, tanda: [...tanda.value] }
    }).catch(() => {})
  }, 800)
}
function pilih(q: any, indeksAsli: number) { jawaban.value[q.id] = indeksAsli; jadwalSimpan() }
function toggleTanda(q: any) {
  const s = new Set(tanda.value)
  s.has(q.id) ? s.delete(q.id) : s.add(q.id)
  tanda.value = s
  jadwalSimpan()
}

async function kumpul(otomatis = false) {
  if (mengirim.value || hasil.value) return
  if (!otomatis) {
    const kosong = soal.value.length - terjawab.value
    const teks = kosong > 0
      ? `Masih ada ${kosong} soal belum dijawab. Kumpulkan pengujian sekarang?`
      : 'Kumpulkan pengujian sekarang? Sesudah itu skor dan kunci jawaban tampil untuk review.'
    if (!window.confirm(teks)) return
  }
  mengirim.value = true
  try {
    const r = await $fetch<any>('/api/spmb-pengujian/aksi', {
      method: 'POST',
      body: { id: aktif.value.id, aksi: 'kumpul', jawaban: jawaban.value, tanda: [...tanda.value] }
    })
    hasil.value = r
    catatanTerkirim.value = false
    if (pewaktu) clearInterval(pewaktu)
    window.scrollTo({ top: 0 })
  } catch (e: any) { window.alert(e?.data?.statusMessage || 'Jawaban gagal dikumpulkan. Coba lagi.') }
  finally { mengirim.value = false }
}

async function lihatReview(t: any) {
  try {
    const r = await $fetch<any>('/api/spmb-pengujian/aksi', { method: 'POST', body: { id: t.id, aksi: 'review' } })
    aktif.value = t
    soal.value = []
    hasil.value = r
    catatan.value = r.catatan_guru || ''
    catatanTerkirim.value = !!r.catatan_guru
    window.scrollTo({ top: 0 })
  } catch (e: any) { window.alert(e?.data?.statusMessage || 'Review tidak dapat dimuat.') }
}

async function kirimCatatan() {
  try {
    await $fetch('/api/spmb-pengujian/aksi', { method: 'POST', body: { id: aktif.value.id, aksi: 'catatan', catatan: catatan.value } })
    catatanTerkirim.value = true
  } catch (e: any) { window.alert(e?.data?.statusMessage || 'Catatan gagal terkirim.') }
}

async function kembali() {
  aktif.value = null
  hasil.value = null
  soal.value = []
  if (pewaktu) clearInterval(pewaktu)
  await muat()
}
</script>

<template>
  <div class="mx-auto w-full max-w-3xl">
    <div v-if="memuat" class="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Memuat tugas pengujian…</div>
    <div v-else-if="siap === false" class="rounded-2xl border border-amber-200 bg-amber-50 p-5">
      <h3 class="font-semibold text-amber-800">Pengujian Bank Soal belum aktif</h3>
      <p class="mt-1 text-sm text-amber-700">{{ pesan }}</p>
    </div>

    <!-- Daftar tugas -->
    <template v-else-if="!aktif">
      <h2 class="text-[17px] font-semibold">Tugas Pengujian Bank Soal SPMB</h2>
      <p class="mt-1 text-sm text-slate-500">
        <template v-if="namaGuru">Assalamu'alaikum, {{ namaGuru }}. </template>
        Kerjakan seperti calon siswa, tandai soal yang terasa bermasalah, lalu tulis catatan untuk Superadmin. Hasil tidak masuk data calon siswa.
      </p>
      <p v-if="pesan" class="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{{ pesan }}</p>
      <div v-if="!tugas.length && !pesan" class="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-400">
        Belum ada tugas pengujian untuk Bapak/Ibu. Tugas muncul di sini setelah Superadmin menugaskan.
      </div>
      <div v-for="t in tugas" :key="t.id" class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
        <div class="min-w-0">
          <p class="font-semibold">Bank Soal {{ t.jenjang }}<span v-if="t.set_nama" class="font-normal text-slate-500"> · {{ t.set_nama }}</span></p>
          <p class="mt-1 text-[13px] text-slate-500">
            {{ t.mode === 'semua' ? 'Semua soal di bank · tanpa batas durasi' : `${t.jumlah_soal} soal · ${t.durasi_menit} menit · persis ujian calon siswa` }}
          </p>
          <p class="text-[13px] text-slate-500">Batas selesai: <b>{{ fmtBatas(t.batas_at) }} WIB</b></p>
          <p v-if="t.catatan_superadmin" class="mt-1 text-[13px] text-slate-500">Catatan Superadmin: {{ t.catatan_superadmin }}</p>
        </div>
        <div class="text-right">
          <span class="rounded-full px-2.5 py-0.5 text-xs font-medium" :class="statusPill(t.status_tampil)">
            {{ labelStatus(t.status_tampil) }}<template v-if="t.status_tampil === 'selesai' && t.skor != null"> · Skor {{ t.skor }}</template>
          </span>
          <div class="mt-3">
            <button v-if="t.status_tampil === 'belum'" type="button" class="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D4FD0]" @click="mulai(t)">Mulai Pengujian</button>
            <button v-else-if="t.status_tampil === 'sedang'" type="button" class="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D4FD0]" @click="mulai(t)">Lanjutkan Pengujian</button>
            <button v-else-if="t.status_tampil === 'selesai'" type="button" class="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50" @click="lihatReview(t)">Lihat Review Jawaban</button>
          </div>
        </div>
      </div>
    </template>

    <!-- Layar pengujian / review -->
    <template v-else>
      <button type="button" class="text-sm font-medium text-[#1B5FD9]" @click="kembali">‹ Kembali ke daftar tugas</button>
      <div class="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        <b>Mode Pengujian Guru</b> — tampilan, jumlah soal, dan durasi sama persis dengan ujian calon siswa. Hasil tidak masuk data calon siswa.
      </div>

      <template v-if="hasil">
        <div class="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
          <h3 class="text-lg font-bold text-emerald-800">Pengujian Selesai</h3>
          <p class="mt-1 text-sm text-emerald-700">Skor <b>{{ hasil.skor }}</b> · benar {{ hasil.benar }} dari {{ hasil.total }} soal. Review di bawah hanya tampil untuk Bapak/Ibu.</p>
        </div>
        <div v-for="r in hasil.review" :key="r.id" class="mt-3 rounded-2xl border border-slate-200 bg-white p-4">
          <p class="text-sm">
            <b>{{ r.nomor }}.</b> {{ r.pertanyaan }}
            <span class="ml-1 rounded-full px-2 py-0.5 text-xs font-medium" :class="r.benar ? pill.ok : pill.bad">{{ r.benar ? 'Benar' : 'Salah' }}</span>
            <span v-if="r.ditandai" class="ml-1 rounded-full px-2 py-0.5 text-xs font-medium" :class="pill.bad">Ditandai bermasalah</span>
          </p>
          <p class="mt-1 text-[13px] text-slate-500">
            {{ r.mapel }} · Jawaban Bapak/Ibu: {{ r.jawaban_guru != null ? 'ABCD'[r.jawaban_guru] + '. ' + r.opsi[r.jawaban_guru] : '(kosong)' }}
            · Kunci: {{ 'ABCD'[r.kunci] }}. {{ r.opsi[r.kunci] }}
          </p>
        </div>
        <div class="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
          <label class="block text-sm font-medium" for="uji-catatan-guru">Catatan untuk Superadmin</label>
          <p class="mt-0.5 text-xs text-slate-400">Soal janggal, kunci meragukan, tingkat kesulitan, waktu pengerjaan.</p>
          <textarea id="uji-catatan-guru" v-model="catatan" rows="4" class="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-50" placeholder="Contoh: Soal nomor … pilihan B dan C sama-sama bisa benar." />
          <button type="button" class="mt-3 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D4FD0]" @click="kirimCatatan">
            {{ catatanTerkirim ? 'Perbarui Catatan' : 'Kirim Catatan & Selesai' }}
          </button>
          <span v-if="catatanTerkirim" class="ml-2 text-sm text-emerald-700">Catatan tersimpan untuk Superadmin.</span>
        </div>
      </template>

      <template v-else>
        <div class="sticky top-3 z-10 mt-4 flex items-center justify-between gap-3 rounded-2xl bg-[#0B2A5B] px-5 py-3 text-white shadow-lg">
          <span class="text-sm">Pengujian Bank Soal {{ aktif.jenjang }} · Terjawab {{ terjawab }} dari {{ soal.length }}</span>
          <span class="rounded-lg bg-white/15 px-3 py-1 font-mono text-sm font-bold">{{ sisaTeks }}</span>
        </div>
        <template v-for="(q, qi) in soal" :key="q.id">
          <h3 v-if="judulSection[qi]" class="mt-8 rounded-2xl bg-[#E8F0FE] px-5 py-3 text-base font-bold text-[#0B2A5B]">{{ judulSection[qi] }}</h3>
          <div class="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
            <p class="font-semibold"><span class="text-[#1B5FD9]">{{ qi + 1 }}.</span> {{ q.pertanyaan }}</p>
            <div class="mt-3 grid gap-2">
              <button v-for="(opsi, oi) in q.opsi" :key="oi" type="button"
                class="rounded-xl border px-4 py-2.5 text-left text-sm transition"
                :class="jawaban[q.id] === q.urut[oi] ? 'border-[#1B5FD9] bg-blue-50 font-semibold text-[#0B2A5B]' : 'border-slate-200 hover:border-slate-300'"
                @click="pilih(q, q.urut[oi])">
                <span class="mr-2 font-bold">{{ 'ABCD'[oi] }}.</span>{{ opsi }}
              </button>
            </div>
            <button type="button" class="mt-3 rounded-lg border px-3 py-1.5 text-xs font-medium"
              :class="tanda.has(q.id) ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-slate-300 text-slate-500 hover:bg-slate-50'"
              @click="toggleTanda(q)">
              {{ tanda.has(q.id) ? 'Ditandai bermasalah ✓' : 'Tandai soal bermasalah' }}
            </button>
          </div>
        </template>
        <button type="button" :disabled="mengirim" class="mt-6 w-full rounded-2xl bg-[#1B5FD9] px-5 py-3.5 font-semibold text-white shadow disabled:opacity-60" @click="kumpul(false)">
          {{ mengirim ? 'Mengumpulkan…' : 'Selesai & Kumpulkan' }}
        </button>
      </template>
    </template>
  </div>
</template>
