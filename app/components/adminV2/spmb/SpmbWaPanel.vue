<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import QRCode from 'qrcode'

// Panel sesi WhatsApp sekolah (gateway OpenWA di server sekolah).
// Admin TU memindai kode QR dari sini memakai HP nomor resmi SPMB:
// WhatsApp > Perangkat tertaut > Tautkan perangkat.
// Pengiriman notifikasi dibatasi governor anti-ban di gateway, jadi
// panel ini hanya menampilkan indikator: hijau tersambung, merah terputus.

interface StatusSesi {
  nama: string
  status: string
  terhubung: boolean
  nomor: string | null
  qr: string | null
}

const status = ref<StatusSesi | null>(null)
const qrGambar = ref('')
const galat = ref('')
const memuat = ref(false)
const sudahDicek = ref(false)
const tersambung = computed(() => !galat.value && status.value?.terhubung === true)
let pewaktu: ReturnType<typeof setInterval> | undefined

async function muatStatus() {
  if (memuat.value) return
  memuat.value = true
  try {
    const s = await $fetch<StatusSesi>('/api/admin/spmb/wa-sesi')
    status.value = s
    galat.value = ''
    if (s.qr) {
      qrGambar.value = s.qr.startsWith('data:image') ? s.qr : await QRCode.toDataURL(s.qr, { width: 220, margin: 1 })
    } else {
      qrGambar.value = ''
    }
  } catch (e: any) {
    galat.value = e?.data?.statusMessage || e?.statusMessage || 'Gateway WhatsApp belum dapat dihubungi.'
  } finally {
    memuat.value = false
    sudahDicek.value = true
  }
}

onMounted(() => {
  void muatStatus()
  // QR WhatsApp kedaluwarsa ±20 detik; segarkan berkala selama panel terbuka.
  pewaktu = setInterval(() => { if (!tersambung.value) void muatStatus() }, 20000)
})
onBeforeUnmount(() => { if (pewaktu) clearInterval(pewaktu) })
</script>

<template>
  <div class="flex flex-wrap items-center gap-3">
    <button
      type="button"
      class="inline-flex min-h-9 items-center gap-2 rounded-full px-3.5 text-sm font-semibold ring-1 transition disabled:opacity-60"
      :class="tersambung ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : sudahDicek ? 'bg-red-50 text-red-700 ring-red-200' : 'bg-slate-100 text-slate-500 ring-slate-200'"
      :title="galat || 'Klik untuk memeriksa ulang'"
      :disabled="memuat"
      @click="muatStatus"
    >
      <span class="h-2.5 w-2.5 rounded-full" :class="[tersambung ? 'bg-emerald-500' : sudahDicek ? 'bg-red-500' : 'animate-pulse bg-slate-400']" />
      {{ tersambung ? `WhatsApp tersambung${status?.nomor ? ` · ${status.nomor}` : ''}` : sudahDicek ? 'WhatsApp terputus' : 'Memeriksa WhatsApp…' }}
    </button>
    <!-- Kode QR hanya muncul saat terputus, supaya sesi bisa ditautkan ulang tanpa panel besar. -->
    <div v-if="!tersambung && qrGambar" class="flex items-center gap-3 rounded-2xl bg-white p-2 pr-4 ring-1 ring-slate-200">
      <img :src="qrGambar" alt="Kode QR penautan WhatsApp sekolah" class="h-24 w-24 rounded-lg">
      <p class="max-w-[200px] text-xs text-slate-500">Pindai dengan HP nomor resmi SPMB: WhatsApp › Perangkat tertaut › Tautkan perangkat.</p>
    </div>
  </div>
</template>
