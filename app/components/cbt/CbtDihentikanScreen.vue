<template>
  <section v-show="screen === 'dihentikan'" class="min-h-screen py-8 px-4 bg-[#F1F5F9] flex items-start sm:items-center justify-center antialiased">
    <div class="max-w-xl w-full mx-auto space-y-4">
      <div class="rounded-3xl bg-[#7A271A] p-6 sm:p-8 text-white shadow-xl text-center">
        <span class="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-black bg-white/15 border border-white/25">
          Dihentikan Paksa — Kecurangan
        </span>
        <h1 class="mt-4 text-2xl font-black">Ujian Dihentikan Superadmin</h1>
        <p class="mt-2 text-sm leading-relaxed text-white/85">
          Ujian {{ subject || examName }} kamu dihentikan oleh Superadmin/panitia ujian.
          <span v-if="alasan">Alasan: <b>{{ alasan }}</b>.</span>
        </p>
      </div>

      <div class="bg-white border border-slate-200/90 rounded-3xl p-5 sm:p-6 shadow-sm space-y-3">
        <span class="text-xs font-black uppercase tracking-wider text-slate-500 block">Keadaan Jawabanmu</span>
        <dl class="space-y-2.5 text-xs sm:text-sm">
          <div class="flex justify-between gap-4 border-b border-slate-100 pb-2">
            <dt class="text-slate-500 font-medium">Nama Peserta</dt>
            <dd class="font-black text-right text-slate-900">{{ studentName || '-' }}</dd>
          </div>
          <div v-if="totalSoal" class="flex justify-between gap-4 border-b border-slate-100 pb-2">
            <dt class="text-slate-500 font-medium">Jawaban Tersimpan</dt>
            <dd class="font-bold text-slate-800">{{ terjawab }} dari {{ totalSoal }} soal</dd>
          </div>
          <div v-if="dihentikanPada" class="flex justify-between gap-4">
            <dt class="text-slate-500 font-medium">Dihentikan Pada</dt>
            <dd class="font-bold text-slate-800">{{ fmtWaktu(dihentikanPada) }}</dd>
          </div>
        </dl>
        <p class="text-xs leading-relaxed text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
          Jawaban terakhir yang tersimpan di server sudah terkumpul dan dinilai apa adanya.
          Ujian ini tidak bisa dilanjutkan dengan memuat ulang halaman atau masuk kembali,
          sampai dipulihkan oleh Superadmin. Silakan hubungi pengawas ruang untuk tindak lanjut.
        </p>
      </div>

      <button
        type="button"
        class="w-full py-4 px-6 rounded-2xl bg-merek-600 hover:bg-merek-700 text-white font-black text-sm shadow-xl active:scale-[0.98] disabled:opacity-60"
        :disabled="memeriksa"
        @click="$emit('cek-pulih')"
      >
        {{ memeriksa ? 'Memeriksa…' : 'Sudah Dipulihkan? Lanjut' }}
      </button>
      <button
        type="button"
        class="w-full py-3.5 px-6 rounded-2xl bg-white border border-slate-200 text-slate-700 font-bold text-sm active:scale-[0.98]"
        @click="$emit('reset-home')"
      >
        Kembali ke Beranda CBT
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
defineProps<{
  screen: string
  studentName: string
  subject: string
  examName: string
  alasan: string
  terjawab: number
  totalSoal: number
  dihentikanPada: string
  memeriksa: boolean
}>()

defineEmits<{
  (e: 'cek-pulih'): void
  (e: 'reset-home'): void
}>()

const fmtWaktu = (iso: string) =>
  new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(new Date(iso)) + ' WIB'
</script>
