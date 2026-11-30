<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { jarakMeter } from '~/composables/useAbsensiPengaturan'

// Absensi NFC Smartphone — KHUSUS GURU (tidak diumumkan ke siswa).
// Guru menempelkan kartu siswa ke HP (Web NFC, Chrome Android) atau
// memasukkan NIS manual; tap tercatat ke tabel attendance yang sama
// (POST /api/absensi/tap, sumber 'nfc'). Berlaku hanya bila:
//  - switch NFC guru AKTIF di Setup Absensi, dan
//  - posisi HP di dalam radius geolokasi yang diatur di Setup Absensi.
definePageMeta({ layout: false })

interface Atur {
  fitur_aktif: boolean
  nfc_siswa_aktif: boolean
  lokasi_label: string
  lokasi_lat: number | null
  lokasi_lng: number | null
  radius_m: number
  dari_db: boolean
}

const atur = ref<Atur | null>(null)
const memuatAtur = ref(true)
const posisi = ref<{ lat: number; lng: number; akurasi: number } | null>(null)
const galatPosisi = ref('')
const memindai = ref(false)
const nfcDidukung = ref(false)
const nisManual = ref('')
const sibuk = ref(false)
const hasil = ref<{ jenis: 'ok' | 'galat'; teks: string } | null>(null)
const riwayat = ref<{ nama: string; kelas: string; mode: string; jam: string }[]>([])

const jarak = computed(() => {
  if (!atur.value?.lokasi_lat || !atur.value?.lokasi_lng || !posisi.value) return null
  return jarakMeter(posisi.value.lat, posisi.value.lng, atur.value.lokasi_lat, atur.value.lokasi_lng)
})
const dalamRadius = computed(() => jarak.value !== null && atur.value !== null && jarak.value <= (atur.value.radius_m || 20))
const siap = computed(() => !!atur.value?.fitur_aktif && dalamRadius.value)

const ambilPosisi = () => {
  galatPosisi.value = ''
  if (!('geolocation' in navigator)) { galatPosisi.value = 'Perangkat tidak mendukung GPS.'; return }
  navigator.geolocation.getCurrentPosition((pos) => {
    posisi.value = { lat: pos.coords.latitude, lng: pos.coords.longitude, akurasi: Math.round(pos.coords.accuracy) }
  }, () => {
    galatPosisi.value = 'Izin lokasi ditolak — aktifkan GPS & izin lokasi browser, lalu coba lagi.'
  }, { enableHighAccuracy: true, timeout: 12000 })
}

const catatTap = async (payload: Record<string, string>) => {
  sibuk.value = true
  hasil.value = null
  try {
    const res: any = await $fetch('/api/absensi/tap', { method: 'POST', body: { ...payload, sumber: 'nfc' } })
    const d = res?.data || {}
    const jam = d.jam || new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    const kelas = d.kelas || 'Guru / Staff'
    hasil.value = { jenis: 'ok', teks: d.mode === 'ulang' ? `${d.nama || '-'} (${kelas}) — sudah tercatat hari ini, tap ulang diabaikan.` : `${d.nama || '-'} (${kelas}) — tap ${d.mode === 'pulang' ? 'pulang' : 'masuk'} tercatat ${jam} WIB.` }
    riwayat.value.unshift({ nama: d.nama || '-', kelas, mode: d.mode || 'masuk', jam })
  } catch (e: any) {
    hasil.value = { jenis: 'galat', teks: e?.data?.statusMessage || e?.statusMessage || 'Tap gagal tercatat — periksa koneksi lalu coba lagi.' }
  } finally {
    sibuk.value = false
  }
}

const mulaiPindai = async () => {
  hasil.value = null
  const W: any = window as any
  if (!('NDEFReader' in W)) {
    hasil.value = { jenis: 'galat', teks: 'Browser ini tidak mendukung Web NFC. Gunakan Chrome di Android, atau pakai mode NIS manual di bawah.' }
    return
  }
  try {
    const reader = new W.NDEFReader()
    await reader.scan()
    memindai.value = true
    reader.onreading = (ev: any) => {
      const uid = String(ev.serialNumber || '').replace(/:/g, '').toUpperCase()
      if (uid) void catatTap({ rfid_uid: uid })
    }
    reader.onreadingerror = () => {
      hasil.value = { jenis: 'galat', teks: 'Kartu tidak terbaca — tempelkan lagi perlahan di punggung HP.' }
    }
  } catch {
    hasil.value = { jenis: 'galat', teks: 'Izin NFC ditolak atau NFC HP mati — aktifkan NFC di pengaturan HP lalu coba lagi.' }
    memindai.value = false
  }
}

const kirimNis = async () => {
  const nis = nisManual.value.trim()
  if (!nis) return
  await catatTap({ nis })
  if (hasil.value?.jenis === 'ok') nisManual.value = ''
}

onMounted(async () => {
  nfcDidukung.value = 'NDEFReader' in window
  try {
    atur.value = await $fetch<Atur>('/api/absensi/pengaturan')
  } catch {
    atur.value = null
  } finally {
    memuatAtur.value = false
  }
  ambilPosisi()
})
</script>

<template>
  <div class="min-h-screen bg-[#F4F7FD] text-[#101828] font-sans antialiased px-4 py-6">
    <div class="max-w-md mx-auto space-y-4">
      <div>
        <div class="text-[11px] font-bold tracking-wider text-[#12459B] uppercase">Khusus Guru · Tidak untuk Siswa</div>
        <h1 class="text-[22px] font-extrabold mt-1">Absensi NFC Smartphone</h1>
        <p class="text-[13px] text-[#667085] font-medium mt-1">Tempelkan kartu siswa ke punggung HP — presensi tercatat ke sistem yang sama dengan gerbang RFID.</p>
      </div>

      <div v-if="memuatAtur" class="bg-white border border-[#E7EBF2] rounded-2xl p-4 text-[13px] font-medium text-[#667085]">Memuat pengaturan…</div>

      <template v-else>
        <div v-if="!atur?.fitur_aktif" class="bg-[#FEF3F2] border border-[#FECDCA] rounded-2xl p-4 text-[13px] font-semibold text-[#B42318]">Fitur absensi sedang NONAKTIF dari Setup Absensi.</div>
        <div v-else class="bg-[#ECFDF3] border border-[#A6F4C5] rounded-2xl p-4 text-[13px] font-semibold text-[#027A48]">NFC guru otomatis aktif — halaman ini hanya bekerja di dalam radius Gedung BLK yang diatur di Setup Absensi.</div>

        <div class="bg-white border border-[#E7EBF2] rounded-2xl p-4 space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-[13px] font-bold">Lokasi: {{ atur?.lokasi_label || 'Gedung BLK' }}</span>
            <button type="button" class="text-[12px] font-bold text-[#1B5FD9]" @click="ambilPosisi">Segarkan GPS</button>
          </div>
          <p v-if="!atur?.lokasi_lat" class="text-[12.5px] font-medium text-[#B54708]">Titik lokasi belum diatur di Setup Absensi — geofence belum bisa memeriksa posisi.</p>
          <p v-else-if="galatPosisi" class="text-[12.5px] font-medium text-[#B42318]">{{ galatPosisi }}</p>
          <p v-else-if="posisi" class="text-[12.5px] font-medium" :class="dalamRadius ? 'text-[#067647]' : 'text-[#B42318]'">
            Jarak dari titik: <b>{{ jarak }} m</b> (radius {{ atur?.radius_m }} m, akurasi GPS ±{{ posisi.akurasi }} m) — {{ dalamRadius ? 'di dalam area absensi ✓' : 'di LUAR area absensi ✗' }}
          </p>
          <p v-else class="text-[12.5px] font-medium text-[#667085]">Mengambil posisi GPS…</p>
        </div>

        <div class="bg-white border border-[#E7EBF2] rounded-2xl p-4 space-y-3">
          <button
            type="button"
            :disabled="!siap || sibuk"
            class="w-full py-3.5 rounded-xl text-[14px] font-bold text-white transition disabled:opacity-50"
            :class="memindai ? 'bg-[#027A48]' : 'bg-[#1B5FD9]'"
            @click="mulaiPindai"
          >
            {{ memindai ? 'Pemindaian NFC aktif — tempelkan kartu…' : 'Mulai Pindai Kartu (NFC)' }}
          </button>
          <p v-if="!nfcDidukung" class="text-[11.5px] font-medium text-[#B54708]">Web NFC hanya tersedia di Chrome Android. Di browser ini gunakan mode NIS manual.</p>
          <div class="flex items-center gap-2">
            <span class="flex-1 border-t border-[#EEF2F7]" />
            <span class="text-[11px] font-bold text-[#98A2B3]">ATAU MANUAL</span>
            <span class="flex-1 border-t border-[#EEF2F7]" />
          </div>
          <div class="flex gap-2">
            <input v-model="nisManual" type="text" inputmode="numeric" placeholder="Ketik NIS siswa" class="flex-1 rounded-xl border border-[#E7EBF2] px-3 py-2.5 text-[13.5px] font-medium" @keyup.enter="kirimNis" />
            <button type="button" :disabled="!siap || sibuk || !nisManual.trim()" class="px-4 py-2.5 rounded-xl text-[13px] font-bold text-white bg-[#101828] disabled:opacity-50" @click="kirimNis">Catat</button>
          </div>
          <p v-if="hasil" class="text-[12.5px] font-semibold rounded-xl px-3 py-2.5" :class="hasil.jenis === 'ok' ? 'bg-[#ECFDF3] text-[#027A48]' : 'bg-[#FEF3F2] text-[#B42318]'">{{ hasil.teks }}</p>
        </div>

        <div v-if="riwayat.length" class="bg-white border border-[#E7EBF2] rounded-2xl p-4">
          <div class="text-[13px] font-bold mb-2">Tercatat dari HP ini</div>
          <div v-for="(r, i) in riwayat" :key="i" class="flex items-center justify-between py-1.5 text-[12.5px] font-medium border-b border-[#F8FAFD] last:border-0">
            <span>{{ r.nama }} <span class="text-[#667085]">· {{ r.kelas }}</span></span>
            <span class="font-bold" :class="r.mode === 'pulang' ? 'text-[#B54708]' : 'text-[#027A48]'">{{ r.mode }} {{ r.jam }}</span>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>
