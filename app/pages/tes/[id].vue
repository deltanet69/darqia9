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

interface SoalPublik { id: string, mapel?: string, pertanyaan: string, opsi: string[], urut: number[] }
interface KeadaanTes {
  keadaan: 'butuh_token' | 'belum_diatur' | 'belum_dibuka' | 'menunggu' | 'berakhir' | 'sudah' | 'bisa'
  nama?: string
  jenjang?: string
  jadwal?: string
  mulaiDetik?: number
  soal?: SoalPublik[]
  sisaDetik?: number
}

const memuat = ref(true)
const galat = ref('')
const data = ref<KeadaanTes | null>(null)
// soalId -> indeks pilihan ASLI (pilihan tampil diacak per siswa)
const jawaban = ref<Record<string, number>>({})
const token = ref('')
const sesi = ref('')
const sesiHilang = ref(false)
let detak: ReturnType<typeof setInterval> | null = null
const kunciSesi = computed(() => `spmb-tes-sesi-${id.value}`)
// Token & jawaban disimpan di perangkat agar refresh tidak mengeluarkan siswa atau menghapus jawabannya.
const kunciDraf = computed(() => `spmb-tes-draf-${id.value}`)
const simpanLokal = (k: string, v: string | null) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch {} }
const bacaLokal = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const tokenInput = ref('')
const sisa = ref(0)
const mengirim = ref(false)
const hasil = ref<{ total: number } | null>(null)
let pewaktu: ReturnType<typeof setInterval> | null = null

const sisaTeks = computed(() => {
  const s = Math.max(0, sisa.value)
  const m = Math.floor(s / 60)
  const d = s % 60
  return `${String(m).padStart(2, '0')}:${String(d).padStart(2, '0')}`
})
const terjawab = computed(() => Object.keys(jawaban.value).length)
// Judul section mapel di soal pertama tiap mapel: "Matematika · Soal 1–25".
const judulSection = computed(() => {
  const soal = data.value?.soal || []
  const judul: Record<number, string> = {}
  soal.forEach((q, i) => {
    if (!q.mapel || q.mapel === soal[i - 1]?.mapel) return
    let akhir = i
    while (soal[akhir + 1]?.mapel === q.mapel) akhir++
    judul[i] = `${q.mapel} · Soal ${i + 1}–${akhir + 1}`
  })
  return judul
})

async function muat() {
  memuat.value = true
  galat.value = ''
  if (pewaktu) clearInterval(pewaktu)
  try {
    data.value = await $fetch<KeadaanTes>('/api/spmb/tes', {
      query: { id: id.value },
      headers: token.value ? { 'x-token-tes': token.value, 'x-sesi-tes': sesi.value || localStorage.getItem(kunciSesi.value) || '' } : {}
    })
    simpanLokal(kunciDraf.value, JSON.stringify({ token: token.value, jawaban: jawaban.value }))
    const baru = (data.value as { sesi?: string }).sesi
    if (baru) { sesi.value = baru; try { localStorage.setItem(kunciSesi.value, baru) } catch {} ; mulaiDetak() }
    if (data.value.keadaan === 'bisa' && data.value.soal) {
      sisa.value = data.value.sisaDetik || 0
      const ada = new Set(data.value.soal.map(q => q.id))
      jawaban.value = Object.fromEntries(Object.entries(jawaban.value).filter(([k]) => ada.has(k)))
      pewaktu = setInterval(() => {
        sisa.value--
        if (sisa.value <= 0) {
          if (pewaktu) clearInterval(pewaktu)
          void kirim(true)
        }
      }, 1000)
    } else if (data.value.keadaan === 'menunggu') {
      sisa.value = data.value.mulaiDetik || 0
      pewaktu = setInterval(() => {
        if (--sisa.value <= 0) void muat() // jam tes tiba: ambil soal
      }, 1000)
    }
  } catch (e: any) {
    token.value = ''
    // Token tersimpan dibuang agar tidak mengulang galat yang sama tiap refresh; jawaban tetap aman.
    simpanLokal(kunciDraf.value, JSON.stringify({ token: '', jawaban: jawaban.value }))
    galat.value = e?.data?.statusMessage || 'Halaman tes tidak dapat dimuat. Periksa kembali link dari panitia.'
  } finally {
    memuat.value = false
  }
}

// Detak ringan tiap 15 detik menjaga sesi tetap milik siswa ini. Gagal jaringan diabaikan (tidak mengganggu tes).
function mulaiDetak() {
  if (detak) return
  detak = setInterval(async () => {
    try {
      await $fetch('/api/spmb/tes-sesi', { method: 'POST', body: { id: id.value, token: token.value, sesi: sesi.value } })
      sesiHilang.value = false
    } catch (e: any) { if (e?.statusCode === 409 || e?.status === 409) sesiHilang.value = true }
  }, 15000)
}

function pilih(soalId: string, indeks: number) {
  jawaban.value[soalId] = indeks
  simpanLokal(kunciDraf.value, JSON.stringify({ token: token.value, jawaban: jawaban.value }))
}

async function masuk() {
  token.value = tokenInput.value.trim()
  if (token.value) await muat()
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
    const r = await $fetch<any>('/api/spmb/tes', { method: 'POST', body: { id: id.value, token: token.value, sesi: sesi.value, jawaban: jawaban.value } })
    if (r?.ok) {
      hasil.value = { total: r.total }
      simpanLokal(kunciDraf.value, null)
      if (pewaktu) clearInterval(pewaktu)
      if (detak) clearInterval(detak)
    } else if (r?.keadaan === 'sudah') {
      data.value = { ...(data.value as KeadaanTes), keadaan: 'sudah' }
    } else {
      galat.value = 'Jawaban tidak terkirim karena berada di luar jendela tes.'
    }
  } catch (e: any) {
    // Pesan dari server (mis. sesi ganda) ditampilkan apa adanya; hanya galat jaringan yang memakai pesan umum.
    galat.value = e?.data?.statusMessage || 'Jawaban gagal terkirim. Periksa koneksi internet lalu coba lagi.'
  } finally {
    mengirim.value = false
  }
}

onMounted(() => {
  // Pulihkan sesi setelah refresh: token & jawaban terakhir dibaca dari perangkat.
  try {
    const d = JSON.parse(bacaLokal(kunciDraf.value) || 'null')
    if (d?.token) { token.value = d.token; jawaban.value = d.jawaban || {} }
  } catch {}
  void muat()
})
onBeforeUnmount(() => { if (pewaktu) clearInterval(pewaktu); if (detak) clearInterval(detak) })
</script>

<template>
  <div class="min-h-screen bg-[#F6F8FC] px-4 py-8 text-slate-800" style="color-scheme: light">
    <div class="mx-auto w-full max-w-2xl">
      <div class="rounded-3xl bg-[#0B2A5B] px-6 py-6 text-white shadow-lg">
        <p class="text-xs font-semibold uppercase tracking-widest text-sky-300">SPMB Darqia Attaqwa · 2027/2028</p>
        <h1 class="mt-1 text-2xl font-bold">Tes Masuk Online</h1>
        <p class="mt-1 text-sm text-sky-100">No. Pendaftaran {{ id }}<template v-if="data?.nama"> · {{ data.nama }} · {{ data.jenjang }}</template></p>
      </div>

      <div v-if="memuat" class="mt-6 rounded-3xl border border-slate-200 bg-white p-8 text-center text-slate-500 shadow-sm">
        Memeriksa jadwal tes…
      </div>

      <div v-else-if="galat" class="mt-6 rounded-3xl border border-rose-200 bg-rose-50 p-8 text-center shadow-sm">
        <p class="text-4xl">⚠️</p>
        <h2 class="mt-2 font-bold text-rose-800">Terjadi Kendala</h2>
        <p class="mt-1 text-sm text-rose-700">{{ galat }}</p>
        <button type="button" class="mt-4 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white" @click="galat = ''; data = null; tokenInput = ''">Coba Lagi</button>
      </div>

      <form v-else-if="!data || data.keadaan === 'butuh_token'" class="mt-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm" @submit.prevent="masuk">
        <h2 class="text-lg font-bold">Masuk Tes</h2>
        <p class="mt-1 text-sm text-slate-500">Masukkan token yang tercetak di Kartu Tes Masuk. Login dibuka 10 menit sebelum jadwal tes; soal tampil saat jam tes dimulai.</p>
        <label class="mt-4 block text-sm font-medium" for="token-tes">Token Tes</label>
        <input id="token-tes" v-model="tokenInput" autocomplete="off" autocapitalize="characters" maxlength="16" class="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 font-mono text-lg uppercase tracking-widest">
        <button type="submit" :disabled="!tokenInput.trim()" class="mt-4 w-full rounded-2xl bg-[#1B5FD9] px-5 py-3 font-semibold text-white disabled:opacity-60">Masuk</button>
      </form>

      <template v-else-if="data">
        <div v-if="data.keadaan === 'menunggu'" class="mt-6 rounded-3xl border border-blue-200 bg-blue-50 p-8 text-center shadow-sm">
          <h2 class="text-lg font-bold text-blue-900">Anda Sudah Masuk, Tes Belum Dimulai</h2>
          <p class="mt-1 text-sm text-blue-800">Jadwal tes: <b>{{ data.jadwal }}</b>. Soal akan tampil otomatis saat jam tes tiba.</p>
          <p class="mt-3 font-mono text-3xl font-bold text-blue-900">{{ sisaTeks }}</p>
        </div>

        <div v-else-if="data.keadaan === 'belum_diatur'" class="mt-6 rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p class="text-4xl">🗓️</p>
          <h2 class="mt-2 text-lg font-bold">Jadwal Tes Belum Diatur</h2>
          <p class="mt-1 text-sm text-slate-500">Panitia belum menetapkan jadwal atau soal untuk gelombang ini. Silakan hubungi panitia SPMB.</p>
        </div>

        <div v-else-if="data.keadaan === 'belum_dibuka'" class="mt-6 rounded-3xl border border-amber-200 bg-amber-50 p-8 text-center shadow-sm">
          <p class="text-4xl">🔒</p>
          <h2 class="mt-2 text-lg font-bold text-amber-800">Tes Belum Dibuka</h2>
          <p class="mt-1 text-sm text-amber-700">Jadwal tes: <b>{{ data.jadwal }}</b>.<br>Anda baru bisa masuk <b>10 menit sebelum</b> tes dimulai. Silakan kembali lagi nanti dengan token yang sama.</p>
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
          <p class="mt-1 text-sm text-emerald-700">{{ hasil.total }} soal sudah terjawab dan tercatat.</p>
          <p class="mt-2 text-sm text-emerald-700">Hasil akhir (lulus/tidak) diumumkan panitia setelah wawancara orang tua selesai, melalui WhatsApp dan halaman hasil.</p>
        </div>

        <div v-else-if="data.keadaan === 'bisa'">
          <div class="sticky top-3 z-10 mt-6 flex items-center justify-between gap-3 rounded-2xl bg-[#0B2A5B] px-5 py-3 text-white shadow-lg">
            <span class="text-sm">Tes Masuk SPMB</span>
            <span class="rounded-lg bg-white/15 px-3 py-1 font-mono text-sm font-bold">⏱ {{ sisaTeks }}</span>
          </div>
          <p v-if="sesiHilang" class="mt-3 rounded-xl bg-amber-50 px-4 py-2 text-xs text-amber-800">Sesi ananda sempat terputus dan perangkat lain mencoba masuk. Tetap kerjakan; bila kirim jawaban ditolak, hubungi pengawas.</p>
          <p class="mt-3 text-sm text-slate-500">Terjawab {{ terjawab }} dari {{ data.soal?.length }} soal. Jawaban terkirim otomatis saat waktu habis.</p>

          <template v-for="(q, qi) in data.soal" :key="q.id">
            <h2 v-if="judulSection[qi]" class="mt-8 rounded-2xl bg-[#E8F0FE] px-5 py-3 text-base font-bold text-[#0B2A5B]">{{ judulSection[qi] }}</h2>
            <div class="mt-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <p class="font-semibold"><span class="text-[#1B5FD9]">{{ qi + 1 }}.</span> {{ q.pertanyaan }}</p>
              <div class="mt-3 grid gap-2">
                <button
                  v-for="(opsi, oi) in q.opsi" :key="oi" type="button"
                  class="rounded-xl border px-4 py-2.5 text-left text-sm transition"
                  :class="jawaban[q.id] === q.urut[oi] ? 'border-[#1B5FD9] bg-blue-50 font-semibold text-[#0B2A5B]' : 'border-slate-200 hover:border-slate-300'"
                  @click="pilih(q.id, q.urut[oi]!)"
                >
                  <span class="mr-2 font-bold">{{ 'ABCD'[oi] }}.</span>{{ opsi }}
                </button>
              </div>
            </div>
          </template>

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
