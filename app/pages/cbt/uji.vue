<template>
  <div class="min-h-screen bg-[#F1F5F9] text-slate-900 font-sans antialiased">
    <!-- MASUK: akun portal (email + kata sandi), bukan NIS/token siswa -->
    <section v-if="memeriksa" class="flex min-h-screen items-center justify-center bg-merek-d1" role="status" aria-live="polite">
      <p class="text-sm font-bold text-merek-100">Memeriksa akun…</p>
    </section>
    <CbtUjiMasuk v-else-if="cbt.screen.value === 'login'" :loading="masukMemuat" :galat="galatMasuk" @masuk="masuk" />

    <!-- APLIKASI PENGUJI (Beranda, Jadwal, Rekap, Profil) -->
    <CbtAppScreen
      v-model:tab="cbt.appTab.value"
      :screen="cbt.screen.value"
      :jenjang-text="cbt.jenjangText.value"
      :profil="cbt.siswa.state.value.siswa"
      :ujian="cbt.siswa.state.value.ujian"
      :rekap="cbt.siswa.state.value.rekap"
      :memuat="cbt.siswa.state.value.memuat"
      :sekarang="cbt.siswa.sekarang"
      @buka-ujian="klikUjian"
      @muat-ulang="segarkan"
      @keluar="keluar"
    />

    <!-- SCREEN 2 : VERIFIKASI & TATA TERTIB -->
    <CbtConfirmScreen
      :screen="cbt.screen.value"
      :jenjang-text="cbt.jenjangText.value"
      :grade="cbt.grade.value"
      :nis="cbt.siswa.state.value.siswa?.nis ?? ''"
      :token="cbt.siswa.state.value.siswa?.token ?? ''"
      :ruang="cbt.siswa.state.value.siswa?.ruang"
      :total-questions="cbt.totalQuestions.value"
      :exam="cbt.activeExam.value"
      :sections="cbt.sections"
      :opened-acc="cbt.openedAcc.value"
      :agree-start="cbt.agreeStart.value"
      :sec-range="cbt.secRange"
      @toggle-acc="cbt.toggleAcc"
      @update:agree-start="cbt.setAgreeStart"
      @start-exam="cbt.startExam"
      @kembali="cbt.screen.value = 'app'"
    />

    <!-- SCREEN 3 : UJIAN -->
    <CbtExamScreen
      v-if="muatUjian"
      :screen="cbt.screen.value"
      :grade="cbt.grade.value"
      :remaining-time="cbt.remainingTime.value"
      :is-saving="cbt.isSaving.value"
      :is-timer-frozen="cbt.isTimerFrozen.value"
      :sections="cbt.sections"
      :questions="cbt.questions.value"
      :cur-question="cbt.curQuestion.value"
      :exam="cbt.activeExam.value"
      :total-questions="cbt.totalQuestions.value"
      :q-idx="cbt.qIdx.value"
      :answered-count="cbt.answeredCount.value"
      :answers="cbt.answers"
      :letters="cbt.letters"
      :audio-playing="cbt.audioPlaying.value"
      :show-mobile-palette="cbt.showMobilePalette.value"
      :fmt-time="cbt.fmtTime"
      :is-section-done="cbt.isSectionDone"
      :section-done-count="cbt.sectionDoneCount"
      :sec-range="cbt.secRange"
      :type-label="cbt.typeLabel"
      :is-flagged="cbt.isFlagged"
      :is-answered="cbt.isAnswered"
      :is-option-selected="cbt.isOptionSelected"
      :count-words="cbt.countWords"
      :violations="cbt.violations.value"
      @go-to-section="cbt.goToSection"
      @toggle-flag="cbt.toggleFlag"
      @toggle-audio="cbt.toggleAudio"
      @toast="cbt.triggerToast"
      @select-option="cbt.selectOption"
      @text-input="cbt.onTextAnswerInput"
      @go-to="cbt.goTo"
      @open-mobile-palette="cbt.openMobilePalette"
      @update:show-mobile-palette="cbt.setShowMobilePalette"
      @next="cbt.handleNextClick"
      @go-review="cbt.goReview"
      @simulate-violation="cbt.simulateViolation"
    />

    <!-- SCREEN 4 : REVIEW & SUBMIT -->
    <CbtReviewScreen
      v-if="muatUjian"
      :screen="cbt.screen.value"
      :remaining-time="cbt.remainingTime.value"
      :answered-count="cbt.answeredCount.value"
      :unanswered-count="cbt.unansweredCount.value"
      :flagged-count="cbt.flaggedCount.value"
      :total-questions="cbt.totalQuestions.value"
      :sections="cbt.sections"
      :rev-filter="cbt.revFilter.value"
      :filtered-questions="cbt.filteredQuestions.value"
      :rev-filter-title="cbt.revFilterTitle.value"
      :submit-agree="cbt.submitAgree.value"
      :pring-circumference="cbt.pringCircumference"
      :pring-offset="cbt.pringOffset.value"
      :fmt-time="cbt.fmtTime"
      :section-done-count="cbt.sectionDoneCount"
      :sec-range="cbt.secRange"
      @update:rev-filter="cbt.setRevFilter"
      @update:submit-agree="cbt.setSubmitAgree"
      @go-to-from-review="cbt.goToFromReview"
      @back-to-exam="cbt.goToExamScreen"
      @attempt-submit="cbt.attemptSubmit"
    />

    <!-- SCREEN 5 : SELESAI -->
    <CbtDoneScreen
      :screen="cbt.screen.value"
      :grade="cbt.grade.value"
      :student-name="cbt.activeExam.value?.studentName ?? ''"
      :subject="cbt.activeExam.value?.subject ?? ''"
      :exam-name="cbt.activeExam.value?.name ?? ''"
      :hasil="cbt.hasil.value"
      :done-msg="cbt.doneMsg.value"
      :done-time="cbt.doneTime.value"
      :done-dur="cbt.doneDur.value"
      :answered-count="cbt.answeredCount.value"
      :total-questions="cbt.totalQuestions.value"
      @reset-home="cbt.resetToHome"
    >
      <!-- Catatan hanya ada di halaman uji: masukan untuk penyusun bank soal -->
      <form v-if="cbt.hasil.value?.sesiId && !catatanTerkirim" class="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm" @submit.prevent="kirimCatatan">
        <label for="uji-catatan" class="block text-xs font-black uppercase tracking-wider text-slate-700">Catatan untuk penyusun bank soal</label>
        <textarea
          id="uji-catatan"
          v-model="catatan"
          rows="4"
          maxlength="4000"
          class="mt-2 w-full rounded-2xl border-2 border-slate-200/90 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none focus:border-merek-600 focus:bg-white focus:ring-4 focus:ring-merek-100"
        />
        <button type="submit" :disabled="catatanMemuat || !catatan.trim()" class="mt-3 min-h-12 w-full cursor-pointer rounded-2xl bg-merek-600 text-sm font-black text-white active:scale-95 disabled:opacity-60">
          {{ catatanMemuat ? 'Mengirim…' : 'Kirim Catatan' }}
        </button>
      </form>
    </CbtDoneScreen>

    <!-- ATUR PENGUJIAN: jumlah soal per jenis dipilih penguji sebelum sesi dibuat -->
    <CbtUjiAtur v-if="aturItem" :u="aturItem" :memuat="aturMemuat" @mulai="mulaiUji" @tutup="aturItem = null" />

    <!-- SCREEN 6 : DIHENTIKAN PAKSA SUPERADMIN -->
    <CbtDihentikanScreen
      :screen="cbt.screen.value"
      :student-name="cbt.dihentikan.value?.studentName ?? ''"
      :subject="cbt.dihentikan.value?.subject ?? ''"
      :exam-name="cbt.dihentikan.value?.examName ?? ''"
      :alasan="cbt.dihentikan.value?.alasan ?? ''"
      :terjawab="cbt.dihentikan.value?.terjawab ?? 0"
      :total-soal="cbt.dihentikan.value?.totalSoal ?? 0"
      :dihentikan-pada="cbt.dihentikan.value?.dihentikanPada ?? ''"
      :memeriksa="cbt.memeriksaPulih.value"
      @cek-pulih="cbt.cekPulihDihentikan"
      @reset-home="cbt.resetToHome"
    />

    <!-- MENGHITUNG NILAI (setelah mengumpulkan) -->
    <div v-if="cbt.menghitung.value" class="fixed inset-0 z-[200] flex items-center justify-center bg-merek-d1/80 p-6" role="status" aria-live="polite">
      <div class="w-full max-w-xs rounded-3xl bg-white p-6 text-center shadow-2xl">
        <div class="relative mx-auto h-20 w-20">
          <span class="absolute inset-0 rounded-full border-4 border-merek-100" />
          <span class="absolute inset-0 rounded-full border-4 border-transparent border-t-merek-600 border-r-merek2-500 animate-spin" />
          <span class="absolute inset-3 rounded-full bg-merek-50 animate-pulse" />
        </div>
        <p class="mt-4 text-base font-black text-slate-900">Menghitung nilaimu…</p>
        <p class="mt-1 text-xs text-slate-500">Jawaban sedang diperiksa. Mohon tunggu sebentar dan jangan tutup halaman ini.</p>
      </div>
    </div>

    <!-- LAYAR PENUH WAJIB: muncul saat ujian berjalan di luar layar penuh (setelah muat ulang atau keluar layar penuh) -->
    <div
      v-if="cbt.perluLayarPenuh.value"
      class="fixed inset-0 z-[150] flex items-center justify-center bg-merek-d1/95 p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="judul-layar-penuh"
    >
      <div class="w-full max-w-xs rounded-3xl bg-white p-6 text-center shadow-2xl">
        <p id="judul-layar-penuh" class="text-base font-black text-slate-900">Ujian harus dalam layar penuh</p>
        <p class="mt-1 text-xs text-slate-500">Layar penuh menyembunyikan bilah status selama ujian. Timer tetap berjalan dan jawabanmu aman.</p>
        <button type="button" class="mt-4 min-h-12 w-full rounded-2xl bg-merek-600 text-sm font-bold text-white active:scale-95" @click="cbt.masukLayarPenuh">
          Lanjutkan Ujian
        </button>
      </div>
    </div>

    <!-- TOAST NOTIFICATION -->
    <div
      v-if="cbt.toastMsg.value !== ''"
      class="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl bg-slate-900 text-white font-bold text-xs sm:text-sm shadow-2xl border border-slate-700 animate-fadeIn"
    >
      {{ cbt.toastMsg.value }}
    </div>

    <!-- MODAL POPUP & ANTI-CHEAT -->
    <CbtCheatModal
      :grade="cbt.grade.value"
      :modal="cbt.modal"
      @back-click="cbt.onModalBackClick"
      @close="cbt.closeModal"
      @ok="cbt.handleModalOk"
    />
  </div>
</template>

<script setup lang="ts">
import { defineAsyncComponent, onErrorCaptured, onMounted, onUnmounted, ref, watch } from 'vue'
import { useCbtExam } from '~/composables/useCbtExam'
import CbtUjiMasuk from '~/components/cbt/CbtUjiMasuk.vue'
import CbtUjiAtur from '~/components/cbt/CbtUjiAtur.vue'
import CbtAppScreen from '~/components/cbt/CbtAppScreen.vue'
import CbtConfirmScreen from '~/components/cbt/CbtConfirmScreen.vue'
import CbtDoneScreen from '~/components/cbt/CbtDoneScreen.vue'
import CbtDihentikanScreen from '~/components/cbt/CbtDihentikanScreen.vue'
import CbtCheatModal from '~/components/cbt/CbtCheatModal.vue'
import type { UjianSiswa } from '~/utils/cbtSiswaJadwal'
import type { OpsiUji } from '~/utils/cbtUji'

definePageMeta({
  layout: 'exam'
})

useHead({
  title: 'Uji Bank Soal — CBT Darqia Attaqwa',
  meta: [
    { name: 'description', content: 'Guru dan staf mencoba bank soal di aplikasi CBT sebelum dirilis ke siswa.' },
    { name: 'theme-color', content: '#0A2A5C' }
  ]
})

// Basis API harus diset sebelum useCbtExam() memanggil apa pun; state ini dipakai bersama halaman siswa.
useState<string>('cbt-api', () => '/api/cbt').value = '/api/cbt-uji'

// Layar ujian & review membawa KaTeX dan editor soal: baru diunduh saat ujian dibuka.
const CbtExamScreen = defineAsyncComponent(() => import('~/components/cbt/CbtExamScreen.vue'))
const CbtReviewScreen = defineAsyncComponent(() => import('~/components/cbt/CbtReviewScreen.vue'))

const cbt = useCbtExam()
const route = useRoute()
const router = useRouter()
const supabase = useSupabaseClient()
cbt.grade.value = 'SMK'

const muatUjian = ref(false)
watch(() => cbt.screen.value, (s) => { if (s === 'confirm' || s === 'exam' || s === 'review') muatUjian.value = true }, { immediate: true })

// Sesi uji milik akun lain/siswa yang tertinggal di state bersama tidak boleh terbawa.
if (cbt.siswa.state.value.sesi && cbt.siswa.state.value.sesi.token !== 'UJI') cbt.siswa.keluar()

const memeriksa = ref(true)
const masukMemuat = ref(false)
const galatMasuk = ref('')
const aturItem = ref<UjianSiswa | null>(null)
const aturMemuat = ref(false)
const catatan = ref('')
const catatanMemuat = ref(false)
const catatanTerkirim = ref(false)

const segarkan = async () => {
  await cbt.siswa.muatJadwal(true)
  if (cbt.appTab.value === 'rekap') await cbt.siswa.muatRekap(true)
}

// Setelah akun terverifikasi: sesi CBT dibuat dari id akun, token tetap 'UJI' (server memeriksa sesi Supabase).
const mulaiSesi = async (uid: string) => {
  cbt.siswa.state.value.sesi = { nis: uid, token: 'UJI', grade: 'SMK' }
  await cbt.siswa.muatJadwal(true)
  cbt.screen.value = 'app'
  if (!cbt.siswa.state.value.sesi) { cbt.screen.value = 'login'; return }
  if (await cbt.pulihkanUjian()) return
  bukaDariKueri()
}

// ?uji=<id penugasan>: langsung buka panel Atur untuk bank yang dipilih dari portal.
const bukaDariKueri = () => {
  const id = route.query.uji
  if (typeof id !== 'string') return
  const { uji: _uji, ...sisa } = route.query
  void router.replace({ query: sisa })
  const u = cbt.siswa.state.value.ujian.find(x => x.id === id)
  if (u) klikUjian(u)
}

const klikUjian = (u: UjianSiswa) => {
  if (u.statusSiswa === 'berlangsung') { void cbt.bukaUjian(u); return }
  aturItem.value = u
}

// Item dari jadwal lama bisa sudah lewat jamnya; ambil ulang dari server sebelum dibuka.
const bukaTerbaru = async (u: UjianSiswa) => {
  await cbt.siswa.muatJadwal(true)
  await cbt.bukaUjian(cbt.siswa.state.value.ujian.find(x => x.id === u.id) ?? u)
}

const mulaiUji = async (opsi: OpsiUji) => {
  const u = aturItem.value
  if (!u || aturMemuat.value) return
  aturMemuat.value = true
  try {
    await $fetch('/api/cbt-uji/atur', { method: 'POST', body: { examId: u.id, ...opsi } })
    aturItem.value = null
    await bukaTerbaru(u)
  } catch (e: any) {
    // 409: sudah ada pengujian berjalan; lanjutkan yang itu agar penguji tidak buntu.
    if ((e?.statusCode ?? e?.status) === 409) { aturItem.value = null; await bukaTerbaru(u); return }
    cbt.triggerToast(e?.data?.statusMessage || e?.statusMessage || 'Pengujian belum bisa disiapkan. Coba lagi.', 3500)
  } finally { aturMemuat.value = false }
}

const masuk = async (email: string, sandi: string) => {
  if (masukMemuat.value) return
  masukMemuat.value = true
  galatMasuk.value = ''
  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: sandi })
    if (error || !data.user) { galatMasuk.value = 'Email atau kata sandi salah.'; return }
    await mulaiSesi(data.user.id)
  } catch {
    galatMasuk.value = 'Belum bisa masuk. Periksa koneksi lalu coba lagi.'
  } finally { masukMemuat.value = false }
}

const keluar = async () => {
  try { await supabase.auth.signOut() } catch { /* sesi lokal tetap dibersihkan */ }
  cbt.keluarAplikasi()
}

const kirimCatatan = async () => {
  const sesiId = cbt.hasil.value?.sesiId
  if (!sesiId || !catatan.value.trim() || catatanMemuat.value) return
  catatanMemuat.value = true
  try {
    await $fetch('/api/cbt-uji/catatan', { method: 'POST', body: { sesiId, catatan: catatan.value } })
    catatanTerkirim.value = true
    cbt.triggerToast('Catatan terkirim ke penyusun bank soal.')
  } catch (e: any) {
    cbt.triggerToast(e?.data?.statusMessage || 'Catatan belum terkirim. Coba lagi.', 3500)
  } finally { catatanMemuat.value = false }
}
// Catatan baru untuk tiap hasil: form dibuka lagi saat ujian berikutnya selesai.
watch(() => cbt.screen.value, (s) => { if (s !== 'done') { catatan.value = ''; catatanTerkirim.value = false } })

onMounted(async () => {
  cbt.registerListeners()
  try {
    // Tiket dari portal/aplikasi: dibuang dari URL lebih dulu agar tidak tertinggal bila verifikasi gagal.
    const tiket = route.query.t
    if (typeof tiket === 'string' && tiket) {
      const { t: _t, ...sisa } = route.query
      await router.replace({ query: sisa })
      const { error } = await supabase.auth.verifyOtp({ token_hash: tiket, type: 'magiclink' }).catch(() => ({ error: true }))
      if (error) galatMasuk.value = 'Tautan masuk sudah kedaluwarsa. Masuk dengan email dan kata sandi.'
    }
    const { data } = await supabase.auth.getUser()
    if (data?.user) await mulaiSesi(data.user.id)
  } catch { /* tanpa sesi: form masuk tampil */ } finally { memeriksa.value = false }
})

// Buka tab: ambil ulang jadwal/rekap hanya bila data sudah lebih dari 1 menit.
watch(() => cbt.appTab.value, (tab) => {
  if (cbt.screen.value !== 'app') return
  void cbt.siswa.muatJadwal()
  if (tab === 'rekap') void cbt.siswa.muatRekap()
})

onUnmounted(() => {
  cbt.unregisterListeners()
})

onErrorCaptured((e) => {
  cbt.triggerToast(`Galat: ${(e as Error)?.message || e}`, 10000)
})
</script>
