<script setup lang="ts">
// Halaman Tes Masuk SPMB untuk calon siswa.
// Alamat: https://spmb.<domain-sekolah>/tes/<no-pendaftaran>
// Gerbang waktu & penilaian sepenuhnya di server (/api/spmb/tes).
definePageMeta({ layout: false })
useHead({
  title: 'Tes Masuk SPMB — Darqia Attaqwa',
  meta: [{ name: 'color-scheme', content: 'light' }]
})

const route = useRoute()
const id = computed(() => String(route.params.id || ''))

interface SoalPublik { id: string, pertanyaan: string, opsi: string[] }
interface KeadaanTes {
  keadaan: 'belum_diatur' | 'belum_dibuka' | 'berakhir' | 'sudah' | 'bisa'
  nama: string
  jenjang: string
  jadwal?: string
  buka?: string
  setNama?: string
  soal?: SoalPublik[]
  sisaDetik?: number
}

const memuat = ref(true)
const galat = ref('')
const data = ref<KeadaanTes | null>(null)
const jawaban = ref<(number | null)[]>([])
const sisa = ref(0)
const mengirim = ref(false)
const hasil = ref<{ skor: number, benar: number, total: number } | null>(null)
let pewaktu: ReturnType<typeof setInterval> | null = null

const sisaTeks = computed(() => {
  const s = Math.max(0, sisa.value)
  const m = Math.floor(s / 60)
  const d = s % 60
  return `${String(m).padStart(2, '0')}:${String(d).padStart(2, '0')}`
})
const terjawab = computed(() => jawaban.value.filter(j => j !== null && j !== undefined).length)

async function muat() {
  memuat.value = true
  galat.value = ''
  try {
    data.value = await $fetch<KeadaanTes>('/api/spmb/tes', { query: { id: id.value } })
    if (data.value.keadaan === 'bisa' && data.value.soal) {
      jawaban.value = data.value.soal.map(() => null)
      sisa.value = data.value.sisaDetik || 0
      if (pewaktu) clearInterval(pewaktu)
      pewaktu = setInterval(() => {
        sisa.value--
        if (sisa.value <= 0) {
          if (pewaktu) clearInterval(pewaktu)
          void kirim(true)
        }
      }, 1000)
    }
  } catch (e: any) {
    galat.value = e?.data?.statusMessage || 'Halaman tes tidak dapat dimuat. Periksa kembali link dari panitia.'
  } finally {
    memuat.value = false
  }
}

async function kirim(otomatis = false) {
  if (mengirim.value || hasil.value) return
  if (!otomatis) {
    const kosong = (data.value?.soal?.length || 0) - terjawab.value
    const pesan = kosong > 0
      ? `Masih ada ${kosong} soal belum dijawab. Kirim jawaban sekarang?`
      : 'Kirim jawaban sekarang? Setelah terkirim, jawaban tidak dapat diubah.'
    if (!window.confirm(pesan)) return
  }
  mengirim.value = true
  try {
    const r = await $fetch<any>('/api/spmb/tes', { method: 'POST', body: { id: id.value, jawaban: jawaban.value } })
    if (r?.ok) {
      hasil.value = { skor: r.skor, benar: r.benar, total: r.total }
      if (pewaktu) clearInterval(pewaktu)
    } else if (r?.keadaan === 'sudah') {
      data.value = { ...(data.value as KeadaanTes), keadaan: 'sudah' }
    } else {
      galat.value = 'Jawaban tidak terkirim karena berada di luar jendela tes.'
    }
  } catch {
    galat.value = 'Jawaban gagal terkirim. Periksa koneksi internet lalu coba lagi.'
  } finally {
    mengirim.value = false
  }
}

onMounted(muat)
onBeforeUnmount(() => { if (pewaktu) clearInterval(pewaktu) })
</script>

<template>
  <div class="min-h-screen bg-[#F6F8FC] px-4 py-8 text-slate-800" style="color-scheme: light">
    <div class="mx-auto w-full max-w-2xl">
      <div class="rounded-3xl bg-[#0B2A5B] px-6 py-6 text-white shadow-lg">
        <p class="text-xs font-semibold uppercase tracking-widest text-sky-300">SPMB Darqia Attaqwa · 2027/2028</p>
        <h1 class="mt-1 text-2xl font-bold">Tes Masuk Online</h1>
        <p v-if="data" class="mt-1 text-sm text-sky-100">{{ data.nama }} · {{ data.jenjang }} · No. Pendaftaran {{ id }}</p>
      </div>

      <div v-if="memuat" class="mt-6 rounded-3xl border border-slate-200 bg-white p-8 text-center text-slate-500 shadow-sm">
        Memeriksa jadwal tes…
      </div>

      <div v-else-if="galat" class="mt-6 rounded-3xl border border-rose-200 bg-rose-50 p-8 text-center shadow-sm">
        <p class="text-4xl">⚠️</p>
        <h2 class="mt-2 font-bold text-rose-800">Terjadi Kendala</h2>
        <p class="mt-1 text-sm text-rose-700">{{ galat }}</p>
        <button type="button" class="mt-4 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white" @click="muat">Coba Lagi</button>
      </div>

      <template v-else-if="data">
        <div v-if="data.keadaan === 'belum_diatur'" class="mt-6 rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p class="text-4xl">🗓️</p>
          <h2 class="mt-2 text-lg font-bold">Jadwal Tes Belum Diatur</h2>
          <p class="mt-1 text-sm text-slate-500">Panitia belum menetapkan jadwal atau soal untuk gelombang ini. Silakan hubungi panitia SPMB.</p>
        </div>

        <div v-else-if="data.keadaan === 'belum_dibuka'" class="mt-6 rounded-3xl border border-amber-200 bg-amber-50 p-8 text-center shadow-sm">
          <p class="text-4xl">🔒</p>
          <h2 class="mt-2 text-lg font-bold text-amber-800">Tes Belum Dibuka</h2>
          <p class="mt-1 text-sm text-amber-700">Jadwal tes: <b>{{ data.jadwal }}</b>.<br>Link ini baru bisa dibuka <b>10 menit sebelum</b> tes dimulai. Silakan kembali lagi nanti.</p>
        </div>

        <div v-else-if="data.keadaan === 'berakhir'" class="mt-6 rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p class="text-4xl">⏰</p>
          <h2 class="mt-2 text-lg font-bold">Jendela Tes Sudah Berakhir</h2>
          <p class="mt-1 text-sm text-slate-500">Tes pada {{ data.jadwal }} sudah selesai. Silakan hubungi panitia SPMB untuk informasi lebih lanjut.</p>
        </div>

        <div v-else-if="data.keadaan === 'sudah' && !hasil" class="mt-6 rounded-3xl border border-emerald-200 bg-emerald-50 p-8 text-center shadow-sm">
          <p class="text-4xl">✅</p>
          <h2 class="mt-2 text-lg font-bold text-emerald-800">Tes Sudah Dikerjakan</h2>
          <p class="mt-1 text-sm text-emerald-700">Jawaban ananda sudah tercatat. Hasil akhir akan diumumkan panitia melalui WhatsApp dan halaman hasil.</p>
        </div>

        <div v-else-if="hasil" class="mt-6 rounded-3xl border border-emerald-200 bg-emerald-50 p-8 text-center shadow-sm">
          <p class="text-4xl">🎉</p>
          <h2 class="mt-2 text-lg font-bold text-emerald-800">Tes Terkirim!</h2>
          <p class="mt-1 text-sm text-emerald-700">Skor ananda: <b class="text-xl">{{ hasil.skor }}</b> ({{ hasil.benar }} dari {{ hasil.total }} soal benar).</p>
          <p class="mt-2 text-sm text-emerald-700">Hasil akhir (lulus/tidak) diumumkan panitia setelah wawancara orang tua selesai, melalui WhatsApp dan halaman hasil.</p>
        </div>

        <div v-else-if="data.keadaan === 'bisa'">
          <div class="sticky top-3 z-10 mt-6 flex items-center justify-between gap-3 rounded-2xl bg-[#0B2A5B] px-5 py-3 text-white shadow-lg">
            <span class="text-sm">Soal dari <b>Bank Soal SPMB — {{ data.setNama }}</b></span>
            <span class="rounded-lg bg-white/15 px-3 py-1 font-mono text-sm font-bold">⏱ {{ sisaTeks }}</span>
          </div>
          <p class="mt-3 text-sm text-slate-500">Terjawab {{ terjawab }} dari {{ data.soal?.length }} soal. Jawaban terkirim otomatis saat waktu habis.</p>

          <div v-for="(q, qi) in data.soal" :key="q.id" class="mt-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <p class="font-semibold"><span class="text-[#1B5FD9]">{{ qi + 1 }}.</span> {{ q.pertanyaan }}</p>
            <div class="mt-3 grid gap-2">
              <button
                v-for="(opsi, oi) in q.opsi" :key="oi" type="button"
                class="rounded-xl border px-4 py-2.5 text-left text-sm transition"
                :class="jawaban[qi] === oi ? 'border-[#1B5FD9] bg-blue-50 font-semibold text-[#0B2A5B]' : 'border-slate-200 hover:border-slate-300'"
                @click="jawaban[qi] = oi"
              >
                <span class="mr-2 font-bold">{{ 'ABCD'[oi] }}.</span>{{ opsi }}
              </button>
            </div>
          </div>

          <button
            type="button" :disabled="mengirim"
            class="mt-6 w-full rounded-2xl bg-[#1B5FD9] px-5 py-3.5 font-semibold text-white shadow disabled:opacity-60"
            @click="kirim(false)"
          >
            {{ mengirim ? 'Mengirim…' : 'Kirim Jawaban' }}
          </button>
        </div>
      </template>

      <p class="mt-6 text-center text-xs text-slate-400">Darqia Attaqwa · SMP IT Bina Cendekia Assalam & SMK IT Attaqwa 9</p>
    </div>
  </div>
</template>
