<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { hostProduksi, tautanUji } from '~/utils/cbtUji'

// Pintasan penguji: bank soal yang ditugaskan kepada akun ini untuk diuji coba di CBT Darqia.
interface Baris { id: string, nama: string, mapel: string, kelas: string }

const emit = defineEmits<{ (e: 'toast', pesan: string): void }>()
const daftar = ref<Baris[]>([])
const memuat = ref(true)
const galat = ref(false)
const membuka = ref('')

// Tombol Kembali memulihkan halaman dari bfcache dengan state lama; setel ulang agar tidak macet di "Membuka…".
const pulihkan = () => { membuka.value = '' }
onUnmounted(() => window.removeEventListener('pageshow', pulihkan))

onMounted(async () => {
  window.addEventListener('pageshow', pulihkan)
  try {
    const r = await $fetch<{ ujian?: Baris[] }>('/api/cbt-uji/login', { method: 'POST', body: { grade: 'SMK' } })
    daftar.value = r.ujian ?? []
  } catch { galat.value = true } finally { memuat.value = false }
})

const uji = async (b: Baris) => {
  if (membuka.value) return
  membuka.value = b.id
  let beralih = false
  try {
    if (hostProduksi(location.hostname)) {
      const { tiket } = await $fetch<{ tiket: string }>('/api/cbt-uji/tiket', { method: 'POST' })
      // Tombol tetap terkunci sampai halaman berpindah, agar klik ganda tidak meminta tiket kedua.
      beralih = true
      window.location.href = tautanUji(location.hostname, b.id, tiket)
      return
    }
    await navigateTo(tautanUji(location.hostname, b.id))
  } catch (e: any) {
    emit('toast', e?.data?.statusMessage || 'Aplikasi uji gagal dibuka.')
  } finally { if (!beralih) membuka.value = '' }
}
</script>

<template>
  <section aria-labelledby="judul-uji-dashboard" class="bg-white border border-[#E7EBF2] rounded-[18px] p-[18px] shadow-[0_1px_2px_rgba(16,24,40,0.04),0_8px_24px_-12px_rgba(16,24,40,0.1)]">
    <h3 id="judul-uji-dashboard" class="text-[15px] font-extrabold text-[#101828]">Pengujian Bank Soal</h3>
    <p class="text-[11.5px] text-[#667085] mt-0.5 mb-3">Bank soal yang dapat Anda uji coba di CBT Darqia sebelum dirilis kepada siswa.</p>
    <p v-if="memuat" class="text-xs text-[#667085]" role="status">Memuat daftar pengujian…</p>
    <p v-else-if="galat" class="text-xs text-[#B42318]" role="alert">Daftar pengujian belum dapat dimuat. Muat ulang halaman ini.</p>
    <p v-else-if="!daftar.length" class="text-xs text-[#667085]">Belum ada bank soal yang ditugaskan kepada Anda untuk diuji.</p>
    <ul v-else class="flex flex-col divide-y divide-[#EFF2F7]">
      <li v-for="b in daftar" :key="b.id" class="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:gap-3">
        <div class="min-w-0 flex-1">
          <b class="block text-[13px] font-bold text-[#101828] break-words">{{ b.nama }}</b>
          <span class="block text-[11.5px] text-[#667085] mt-0.5">{{ b.mapel }} · {{ b.kelas ? 'Kelas ' + b.kelas : 'Tanpa kelas' }}</span>
        </div>
        <button type="button" class="min-h-11 shrink-0 rounded-xl bg-[#1B5FD9] px-4 text-xs font-bold text-white hover:bg-[#12459B] disabled:bg-[#98A2B3]" :disabled="!!membuka" @click="uji(b)">{{ membuka === b.id ? 'Membuka…' : 'Uji Bank Soal' }}</button>
      </li>
    </ul>
  </section>
</template>
