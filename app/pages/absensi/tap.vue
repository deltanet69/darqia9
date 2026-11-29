<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

definePageMeta({ layout: false })

// Halaman Tap Gerbang — stasiun tap untuk RFID reader USB (keyboard wedge).
// Reader "mengetik" UID kartu + Enter; halaman ini menangkap ketikan itu
// secara global, mengirim ke POST /api/absensi/tap (field rfid_uid), lalu
// menampilkan hasil tap besar-besar. TV Absensi membaca data yang sama.
// Juga bisa tap via NFC HP (Chrome Android) dan input manual.

const jam = ref('')
const tanggal = ref('')
let timerJam: ReturnType<typeof setInterval> | null = null
const segarkanJam = () => {
  const now = new Date()
  jam.value = now.toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).replace(/\./g, ':')
  tanggal.value = now.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

interface HasilTap { nama: string; kelas: string | null; mode: string; status: string; jam: string; uid: string }
const hasil = ref<HasilTap | null>(null)
const galat = ref('')
const sibuk = ref(false)
const riwayat = ref<HasilTap[]>([])
const uidManual = ref('')
let timerHasil: ReturnType<typeof setTimeout> | null = null

const labelStatus: Record<string, string> = { tepat_waktu: 'TEPAT WAKTU', terlambat: 'TERLAMBAT', alpa: 'ALPA', izin: 'IZIN', sakit: 'SAKIT' }

const kirimTap = async (uidMentah: string) => {
  const uidKirim = uidMentah.replace(/[^0-9a-zA-Z]/g, '').toUpperCase()
  if (!uidKirim || sibuk.value) return
  sibuk.value = true
  galat.value = ''
  try {
    const res: any = await $fetch('/api/absensi/tap', { method: 'POST', body: { rfid_uid: uidKirim } })
    const d = res?.data || {}
    const h: HasilTap = { nama: d.nama || '(tanpa nama)', kelas: d.kelas || null, mode: d.mode || 'masuk', status: d.status || '', jam: d.jam || '', uid: uidKirim }
    hasil.value = h
    riwayat.value = [h, ...riwayat.value].slice(0, 8)
  } catch (e: any) {
    hasil.value = null
    galat.value = e?.data?.statusMessage || e?.statusMessage || 'Tap gagal — periksa koneksi lalu coba lagi.'
  } finally {
    sibuk.value = false
    if (timerHasil) clearTimeout(timerHasil)
    timerHasil = setTimeout(() => { hasil.value = null; galat.value = '' }, 5000)
  }
}

// Tangkap ketikan RFID reader USB: karakter cepat berurutan + Enter.
let buffer = ''
let waktuCharTerakhir = 0
const padaTekan = (e: KeyboardEvent) => {
  const target = e.target as HTMLElement | null
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
  const now = Date.now()
  if (now - waktuCharTerakhir > 120) buffer = ''
  waktuCharTerakhir = now
  if (e.key === 'Enter') {
    if (buffer.length >= 4) kirimTap(buffer)
    buffer = ''
  } else if (e.key.length === 1) {
    buffer += e.key
  }
}

const memindaiNfc = ref(false)
const bacaNfc = async () => {
  const W: any = window as any
  if (!('NDEFReader' in W)) { galat.value = 'Browser ini tidak mendukung Web NFC — gunakan Chrome di Android atau reader USB.'; return }
  try {
    const reader = new W.NDEFReader()
    await reader.scan()
    memindaiNfc.value = true
    galat.value = ''
    reader.onreading = (ev: any) => {
      memindaiNfc.value = false
      if (ev.serialNumber) kirimTap(String(ev.serialNumber))
    }
    reader.onreadingerror = () => { memindaiNfc.value = false; galat.value = 'Kartu tidak terbaca NFC — coba tempelkan lagi.' }
  } catch {
    memindaiNfc.value = false
    galat.value = 'Izin NFC ditolak / NFC HP mati.'
  }
}

onMounted(() => {
  segarkanJam()
  timerJam = setInterval(segarkanJam, 1000)
  window.addEventListener('keydown', padaTekan)
})
onBeforeUnmount(() => {
  if (timerJam) clearInterval(timerJam)
  if (timerHasil) clearTimeout(timerHasil)
  window.removeEventListener('keydown', padaTekan)
})
</script>

<template>
  <div class="min-h-screen bg-[#060B18] text-white flex flex-col" style="color-scheme: dark">
    <header class="flex items-center justify-between px-6 py-4 border-b border-white/10">
      <div>
        <div class="text-[17px] font-extrabold tracking-wide">DARQIA 9 · GERBANG ABSENSI</div>
        <div class="text-[12px] text-white/50 font-medium">SMK IT Attaqwa 9 &amp; SMP IT BCA — tap kartu RFID di reader</div>
      </div>
      <div class="text-right">
        <div class="text-[26px] font-extrabold tabular-nums leading-none">{{ jam }}</div>
        <div class="text-[12px] text-white/50 font-medium mt-1">{{ tanggal }}</div>
      </div>
    </header>

    <main class="flex-1 flex flex-col items-center justify-center px-6 py-8 gap-6">
      <!-- Hasil tap -->
      <div v-if="hasil" class="w-full max-w-2xl rounded-3xl border border-emerald-400/40 bg-emerald-400/10 px-8 py-8 text-center">
        <div class="text-[13px] font-bold tracking-widest text-emerald-300">TAP {{ hasil.mode === 'pulang' ? 'PULANG' : 'MASUK' }} TERCATAT · {{ hasil.jam }}</div>
        <div class="mt-2 text-[34px] font-extrabold leading-tight">{{ hasil.nama }}</div>
        <div class="mt-1 text-[16px] text-white/70 font-semibold">{{ hasil.kelas || 'Guru / Staff' }} · {{ labelStatus[hasil.status] || hasil.status }}</div>
      </div>
      <div v-else-if="galat" class="w-full max-w-2xl rounded-3xl border border-red-400/40 bg-red-400/10 px-8 py-8 text-center">
        <div class="text-[15px] font-bold text-red-300">{{ galat }}</div>
        <div class="mt-1 text-[13px] text-white/60 font-medium">Pastikan kartu sudah terdaftar di Admin Portal (Data Induk / Registrasi Kartu).</div>
      </div>
      <div v-else class="w-full max-w-2xl rounded-3xl border border-white/10 bg-white/5 px-8 py-8 text-center">
        <div class="text-[22px] font-extrabold">{{ sibuk ? 'Memproses…' : 'Siap — silakan tap kartu di reader' }}</div>
        <div class="mt-1.5 text-[13.5px] text-white/55 font-medium">Reader USB terhubung ke perangkat ini akan mengirim UID otomatis. Halaman TV Absensi menampilkan hasilnya.</div>
      </div>

      <!-- Input cadangan -->
      <div class="w-full max-w-2xl flex flex-col sm:flex-row gap-2.5">
        <input v-model="uidManual" type="text" placeholder="Atau ketik UID kartu lalu Enter…" class="flex-1 rounded-2xl bg-white/5 border border-white/15 px-4 py-3 text-[15px] font-mono text-white placeholder:text-white/35" @keyup.enter="kirimTap(uidManual); uidManual = ''" />
        <button type="button" :disabled="memindaiNfc" class="rounded-2xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 px-5 py-3 text-[14px] font-bold cursor-pointer" @click="bacaNfc">{{ memindaiNfc ? 'Tempelkan kartu…' : 'Tap via NFC HP' }}</button>
      </div>

      <!-- Riwayat tap terakhir -->
      <div v-if="riwayat.length" class="w-full max-w-2xl">
        <div class="text-[12px] font-bold tracking-widest text-white/40 mb-2">TAP TERAKHIR</div>
        <div class="divide-y divide-white/8 rounded-2xl border border-white/10 bg-white/[0.03]">
          <div v-for="(h, i) in riwayat" :key="i" class="flex items-center justify-between px-4 py-2.5">
            <span class="text-[14px] font-semibold">{{ h.nama }} <span class="text-white/45 font-medium">· {{ h.kelas || 'Guru' }}</span></span>
            <span class="text-[12.5px] font-bold text-white/60">{{ h.mode === 'pulang' ? 'PULANG' : 'MASUK' }} · {{ h.jam }}</span>
          </div>
        </div>
      </div>
    </main>

    <footer class="px-6 py-3 border-t border-white/10 text-[12px] text-white/40 font-medium flex items-center justify-between">
      <span class="flex items-center gap-2"><span class="w-2 h-2 rounded-full bg-emerald-400 inline-block"></span> LIVE — terhubung ke data presensi Darqia 9</span>
      <span>absen.darqiaattaqwa.sch.id/tap</span>
    </footer>
  </div>
</template>
