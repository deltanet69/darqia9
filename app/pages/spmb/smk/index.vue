<template>
  <div class="min-h-screen bg-[#F8FAFC] text-slate-900 font-sans antialiased flex flex-col justify-between">
    <!-- ======= HEADER SPMB SMK ======= -->
    <header
      class="fixed top-0 inset-x-0 z-40 transition-all duration-300 border-b"
      :class="isScrolled ? 'bg-white/95 backdrop-blur-md shadow-sm border-slate-200/80 py-3.5' : 'bg-transparent border-transparent py-4'"
    >
      <div class="max-w-6xl mx-auto px-4 sm:px-6 flex items-center justify-between">
        <NuxtLink to="/spmb" class="flex items-center gap-3 group" aria-label="Kembali ke portal SPMB">
          <img src="/asset/logo.png" alt="Logo SMK IT Attaqwa 9" class="w-10 h-10 object-contain transition-transform duration-300 group-hover:scale-105">
          <div>
            <b class="block text-base font-extrabold leading-tight" :class="isScrolled ? 'text-slate-900' : 'text-white'">SPMB Online</b>
            <small class="block text-xs font-semibold" :class="isScrolled ? 'text-slate-500' : 'text-white/70'">SMK IT Attaqwa 9</small>
          </div>
        </NuxtLink>
        <div class="flex items-center gap-2.5">
          <button
            class="px-4 py-2 text-xs sm:text-sm font-bold text-slate-700 hover:text-blue-600 bg-slate-100 hover:bg-blue-50 rounded-xl transition-all duration-200"
            @click="openTrackModal"
          >
            Cek Status
          </button>
          <NuxtLink
            to="/smk"
            class="px-4 py-2 text-xs sm:text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-md shadow-blue-500/20 rounded-xl transition-all duration-200"
          >
            Beranda
          </NuxtLink>
        </div>
      </div>
    </header>

    <main class="flex-1">
      <!-- ======= HERO SPMB SMK ======= -->
      <section class="relative overflow-hidden bg-gradient-to-b from-[#0F1E38] via-[#122748] to-[#0D192F] text-white pt-28 pb-14 sm:pt-32 sm:pb-16">
        <div class="absolute -top-24 left-1/4 w-96 h-96 bg-blue-600/20 rounded-full blur-3xl pointer-events-none"></div>
        <div class="absolute -bottom-24 right-1/4 w-96 h-96 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none"></div>

        <div class="relative max-w-4xl mx-auto px-4 sm:px-6 text-center">
          <span class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 mb-4">
            Jenjang SMK • Tahun Ajaran 2027/2028
          </span>
          <h1 class="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight leading-tight mb-4">
            SPMB <span class="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-sky-300 to-indigo-300">SMK IT Attaqwa 9</span>
          </h1>
          <p class="text-sm sm:text-base md:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed mb-6">
            Formulir pendaftaran murid baru online resmi <strong class="text-white">SMK IT Attaqwa 9</strong> — pilih jurusan impianmu, isi data secara lengkap, tuntaskan pembayaran, dan simpan ID pendaftaranmu.
          </p>

          <div class="flex flex-wrap items-center justify-center gap-3">
            <span class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold bg-white/10 backdrop-blur-md border border-white/10 text-slate-200">
              <svg class="w-4 h-4 text-blue-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5h.01M18 14.5h.01"/></svg>
              Biaya pendaftaran Rp50.000
            </span>
            <span class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold bg-white/10 backdrop-blur-md border border-white/10 text-slate-200">
              <svg class="w-4 h-4 text-sky-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>
              Online 24 Jam
            </span>
            <span class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold bg-white/10 backdrop-blur-md border border-white/10 text-slate-200">
              <svg class="w-4 h-4 text-indigo-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z"/><path d="M9.5 12l2 2 3.5-4"/></svg>
              Akreditasi A &amp; Terverifikasi
            </span>
          </div>
        </div>
      </section>

      <!-- ======= WIZARD SPMB SMK ======= -->
      <section class="py-10 sm:py-14 max-w-4xl mx-auto px-4 sm:px-6">
        <div ref="wizEl" class="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-10 shadow-xl shadow-slate-200/50">
          <!-- Step Indicator -->
          <ol class="grid grid-cols-3 gap-2 sm:gap-4 mb-8 pb-8 border-b border-slate-100">
            <li class="flex items-center gap-2.5 sm:gap-3.5" :class="step === 1 ? 'text-blue-600' : step > 1 ? 'text-emerald-600' : 'text-slate-400'">
              <span
                class="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-bold text-xs sm:text-sm shrink-0 transition-all"
                :class="step === 1 ? 'bg-blue-600 text-white shadow-md shadow-blue-500/30 ring-4 ring-blue-100' : step > 1 ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-500'"
              >
                <svg v-if="step > 1" class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l5 5L19.5 7"/></svg>
                <template v-else>1</template>
              </span>
              <span class="text-xs sm:text-sm font-bold truncate">Data Siswa</span>
            </li>
            <li class="flex items-center gap-2.5 sm:gap-3.5" :class="step === 2 ? 'text-blue-600' : step > 2 ? 'text-emerald-600' : 'text-slate-400'">
              <span
                class="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-bold text-xs sm:text-sm shrink-0 transition-all"
                :class="step === 2 ? 'bg-blue-600 text-white shadow-md shadow-blue-500/30 ring-4 ring-blue-100' : step > 2 ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-500'"
              >
                <svg v-if="step > 2" class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l5 5L19.5 7"/></svg>
                <template v-else>2</template>
              </span>
              <span class="text-xs sm:text-sm font-bold truncate">Data Orang Tua</span>
            </li>
            <li class="flex items-center gap-2.5 sm:gap-3.5" :class="step === 3 ? 'text-blue-600' : step > 3 ? 'text-emerald-600' : 'text-slate-400'">
              <span
                class="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-bold text-xs sm:text-sm shrink-0 transition-all"
                :class="step === 3 ? 'bg-blue-600 text-white shadow-md shadow-blue-500/30 ring-4 ring-blue-100' : step > 3 ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-500'"
              >
                <svg v-if="step > 3" class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l5 5L19.5 7"/></svg>
                <template v-else>3</template>
              </span>
              <span class="text-xs sm:text-sm font-bold truncate">Pembayaran</span>
            </li>
          </ol>

          <!-- Banner Keterangan Unit Sekolah -->
          <div class="mb-8 p-3.5 sm:p-4 rounded-2xl bg-indigo-50 border border-indigo-200/80 flex items-center gap-3 text-indigo-900 text-xs sm:text-sm font-semibold">
            <svg class="w-5 h-5 text-indigo-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z"/><path d="M9.5 12l2 2 3.5-4"/></svg>
            <span>Unit Terpilih: <strong class="text-indigo-950 font-black">SMK IT Attaqwa 9</strong> (Khusus Lulusan SMP / MTs)</span>
          </div>

          <SpmbFormulir :key="wiz.pulih" :w="wiz" jenjang="smk" />
        </div>
      </section>
    </main>

    <!-- ======= FOOTER ======= -->
    <footer class="bg-white border-t border-slate-200 py-6 text-slate-600 text-xs sm:text-sm">
      <div class="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
        <span>&copy; 2026 SMK IT Attaqwa 9 — Babelan, Kab. Bekasi</span>
        <span>Butuh bantuan? <a href="tel:02188886776" class="font-bold text-blue-600 hover:underline">021-88886776</a></span>
      </div>
    </footer>

    <!-- ======= MODAL SUKSES ======= -->
    <div v-if="modalSuccess" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="msTitle">
      <div class="fixed inset-0" @click="modalSuccess = false"></div>
      <div class="relative w-full max-w-lg bg-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-100 z-10 max-h-[90vh] overflow-y-auto">
        <button
          class="absolute top-5 right-5 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors"
          @click="modalSuccess = false"
          aria-label="Tutup"
        >
          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>

        <div class="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4">
          <svg class="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l5 5L19.5 7"/></svg>
        </div>

        <h2 id="msTitle" class="text-xl sm:text-2xl font-black text-slate-900 text-center tracking-tight mb-2">
          Pendaftaran SMK Berhasil!
        </h2>
        <p class="text-xs sm:text-sm text-slate-600 text-center mb-6">
          Data pendaftaran calon murid SMK IT Attaqwa 9 sudah kami terima. Panitia akan memverifikasi berkas dan pembayaran maksimal 1&times;24 jam.
        </p>

        <div class="bg-blue-50 border border-blue-200 rounded-2xl p-4 text-center mb-5">
          <small class="block text-xs font-bold text-blue-600 uppercase tracking-wider mb-1">ID Pendaftaran SMK</small>
          <div class="text-xl font-black text-blue-950 tracking-wider font-mono mb-2">{{ submittedReg.id }}</div>
          <button
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-blue-300 text-blue-700 hover:bg-blue-100 text-xs font-bold transition-all shadow-sm"
            @click="copyId"
          >
            <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            <span>{{ copyText }}</span>
          </button>
        </div>

        <dl class="grid grid-cols-2 gap-2.5 text-xs mb-5">
          <div class="bg-slate-50 p-2.5 rounded-xl"><dt class="text-slate-500 font-medium">Jenjang</dt><dd class="font-bold text-slate-800 mt-0.5">{{ submittedReg.jenjang }}</dd></div>
          <div v-if="submittedReg.jurusan" class="bg-slate-50 p-2.5 rounded-xl"><dt class="text-slate-500 font-medium">Jurusan</dt><dd class="font-bold text-blue-600 mt-0.5">{{ submittedReg.jurusan }}</dd></div>
          <div class="bg-slate-50 p-2.5 rounded-xl"><dt class="text-slate-500 font-medium">Nama Siswa</dt><dd class="font-bold text-slate-800 mt-0.5">{{ submittedReg.s_nama }}</dd></div>
          <div class="bg-slate-50 p-2.5 rounded-xl"><dt class="text-slate-500 font-medium">NISN</dt><dd class="font-bold text-slate-800 mt-0.5">{{ submittedReg.s_nisn }}</dd></div>
          <div class="bg-slate-50 p-2.5 rounded-xl col-span-2"><dt class="text-slate-500 font-medium">SMP / MTs Asal</dt><dd class="font-bold text-slate-800 mt-0.5">{{ submittedReg.s_sekolah }}</dd></div>
          <div class="bg-slate-50 p-2.5 rounded-xl"><dt class="text-slate-500 font-medium">Orang Tua</dt><dd class="font-bold text-slate-800 mt-0.5">{{ submittedReg.o_nama }} ({{ submittedReg.o_hub }})</dd></div>
          <div class="bg-slate-50 p-2.5 rounded-xl"><dt class="text-slate-500 font-medium">No. WhatsApp</dt><dd class="font-bold text-slate-800 mt-0.5">{{ submittedReg.o_hp }}</dd></div>
        </dl>

        <div class="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed mb-6">
          <strong>Simpan ID pendaftaranmu!</strong> Gunakan ID tersebut pada menu <strong>Cek Status</strong> untuk memantau proses verifikasi berkas dan jadwal tes pemetaan kejuruan.
        </div>

        <button
          class="w-full py-3.5 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-lg shadow-blue-500/25 transition-all"
          @click="modalSuccess = false"
        >
          Selesai
        </button>
      </div>
    </div>

    <!-- ======= MODAL CEK STATUS ======= -->
    <div v-if="modalTrack" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="mtTitle">
      <div class="fixed inset-0" @click="modalTrack = false"></div>
      <div class="relative w-full max-w-lg bg-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-100 z-10">
        <button
          class="absolute top-5 right-5 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors"
          @click="modalTrack = false"
          aria-label="Tutup"
        >
          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>

        <h2 id="mtTitle" class="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mb-2">
          Cek Status Pendaftaran SMK
        </h2>
        <p class="text-xs sm:text-sm text-slate-600 mb-6">
          Masukkan ID pendaftaranmu untuk melihat progres verifikasi data.
        </p>

        <div class="mb-4">
          <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">ID Pendaftaran (cth: SPMB27-SMK-XXXXXX)</label>
          <input
            v-model="trackQuery"
            @keydown.enter="doTrack"
            type="text"
            placeholder="SPMB27-SMK-XXXXXX"
            class="w-full px-4 py-3 text-sm font-semibold uppercase bg-slate-50 border-2 border-slate-200 rounded-xl focus:bg-white focus:border-blue-600 focus:ring-4 focus:ring-blue-100 outline-none transition-all"
          >
        </div>

        <div class="mb-4">
          <button
            class="w-full py-3.5 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-lg shadow-blue-500/25 transition-all"
            @click="doTrack"
          >
            Lacak Sekarang
          </button>
        </div>

        <div v-if="trackNotFound" class="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm font-medium">
          ID tidak ditemukan di perangkat ini. Pastikan ID sudah benar atau hubungi panitia SPMB.
        </div>
        
        <div v-if="trackResult" class="mt-6 pt-6 border-t border-slate-100">
          <div class="bg-blue-50 border border-blue-200 rounded-2xl p-4 text-center mb-4">
            <small class="block text-xs font-bold text-blue-600 uppercase tracking-wider mb-1">ID Pendaftaran</small>
            <div class="text-lg font-black text-blue-950 tracking-wider font-mono">{{ trackResult.id }}</div>
          </div>
          <dl class="grid grid-cols-2 gap-3 text-xs sm:text-sm">
            <div class="bg-slate-50 p-3 rounded-xl"><dt class="text-slate-500 font-medium">Nama Siswa</dt><dd class="font-bold text-slate-800 mt-0.5">{{ trackResult.s_nama }}</dd></div>
            <div class="bg-slate-50 p-3 rounded-xl"><dt class="text-slate-500 font-medium">Jenjang</dt><dd class="font-bold text-slate-800 mt-0.5">{{ trackResult.jenjang }}</dd></div>
            <div v-if="trackResult.jurusan" class="bg-slate-50 p-3 rounded-xl col-span-2"><dt class="text-slate-500 font-medium">Jurusan</dt><dd class="font-bold text-blue-600 mt-0.5">{{ trackResult.jurusan }}</dd></div>
            <div class="bg-slate-50 p-3 rounded-xl"><dt class="text-slate-500 font-medium">SMP / MTs Asal</dt><dd class="font-bold text-slate-800 mt-0.5">{{ trackResult.s_sekolah }}</dd></div>
            <div class="bg-slate-50 p-3 rounded-xl"><dt class="text-slate-500 font-medium">Status</dt><dd class="font-bold text-blue-600 mt-0.5">{{ trackResult.status }}</dd></div>
          </dl>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, onUnmounted } from 'vue'
import { useSpmbForm } from '~/composables/useSpmbForm'

// tanpa layout: halaman SPMB tidak memakai ChatbotAI dari layout default
definePageMeta({ layout: false })

useHead({
  title: 'SPMB 2027/2028 — SMK IT Attaqwa 9',
  meta: [
    { name: 'description', content: 'Penerimaan Murid Baru SMK IT Attaqwa 9 Babelan Tahun Ajaran 2027/2028. Jurusan AKL, OTKP, TBSM, TKR, TKJ, dan DKV.' }
  ]
})

const isScrolled = ref(false)
const onScroll = () => { isScrolled.value = window.scrollY > 40 }

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()
})
onUnmounted(() => {
  window.removeEventListener('scroll', onScroll)
})

const spmb = useSpmbForm('smk')
const wiz = reactive(spmb)
const {
  step,
  wizEl,
  modalSuccess,
  submittedReg,
  copyText,
  copyId,
  modalTrack,
  trackQuery,
  trackResult,
  trackNotFound,
  openTrackModal,
  doTrack
} = spmb
</script>
