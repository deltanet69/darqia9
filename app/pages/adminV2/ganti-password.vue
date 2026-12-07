<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'

definePageMeta({ layout: false })

useHead({ title: 'Ganti Kata Sandi — Admin Portal Darqia 9' })

const supabase = useSupabaseClient()
const user = useSupabaseUser()

const sandiBaru = ref('')
const konfirmasi = ref('')
const sibuk = ref(false)
const galat = ref('')
const berhasil = ref(false)
const lihat = reactive<Record<string, boolean>>({})
const kolom = [
  { id: 'gp-baru', label: 'Kata sandi baru', ph: 'Minimal 8 karakter', model: sandiBaru },
  { id: 'gp-konfirmasi', label: 'Konfirmasi kata sandi baru', ph: 'Ulangi kata sandi baru', model: konfirmasi }
]

const emailSaya = computed(() => (user.value as any)?.email || '')
const namaSaya = computed(() => {
  const m = (user.value as any)?.user_metadata || {}
  return m.name || m.full_name || emailSaya.value
})

onMounted(async () => {
  const { data } = await supabase.auth.getUser()
  if (!data.user) return navigateTo('/adminV2/login')
  if (!data.user.user_metadata?.must_change_password) {
    // Klaim JWT bisa masih membawa must_change_password lama: middleware membacanya dan
    // mengembalikan ke halaman ini, halaman ini membalas ke /adminV2 — loop redirect yang
    // menembak GET /user ~9x/detik (60 rb/jam pada 7 Des). Segarkan sesi dulu agar klaim
    // ikut baru, dan jangan memantul lebih dari sekali per tab bila segarkan gagal.
    if (sessionStorage.getItem('gp-sudah-balik')) return
    sessionStorage.setItem('gp-sudah-balik', '1')
    await supabase.auth.refreshSession().catch(() => {})
    return navigateTo('/adminV2')
  }
})

const keluar = async () => {
  await supabase.auth.signOut({ scope: 'local' })
  return navigateTo('/adminV2/login')
}

const simpan = async () => {
  galat.value = ''
  if (sandiBaru.value.length < 8) {
    galat.value = 'Kata sandi baru minimal 8 karakter.'
    return
  }
  if (sandiBaru.value !== konfirmasi.value) {
    galat.value = 'Konfirmasi kata sandi tidak sama.'
    return
  }
  sibuk.value = true
  try {
    const { error } = await supabase.auth.updateUser({
      password: sandiBaru.value,
      data: { must_change_password: false }
    })
    if (error) throw error
    await supabase.auth.refreshSession()
    berhasil.value = true
    setTimeout(() => navigateTo('/adminV2', { replace: true }), 1200)
  } catch (e: any) {
    galat.value = e?.message || 'Kata sandi gagal diganti. Coba lagi.'
  } finally {
    sibuk.value = false
  }
}

const kelasInput = 'w-full min-h-11 px-3.5 rounded-xl border border-[#D0D5DD] bg-white text-sm text-[#101828] outline-none focus:border-[#1B5FD9] focus:ring-2 focus:ring-[#1B5FD9]/15 placeholder:text-[#98A2B3]'
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-[#0A2A5C] via-[#0D2F63] to-[#123E7C] flex items-center justify-center p-4 font-sans">
    <div class="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 sm:p-8">
      <div class="w-12 h-12 rounded-[11px] bg-gradient-to-br from-[#1B5FD9] to-[#0A2A5C] flex items-center justify-center text-white text-xl font-extrabold">
        D
      </div>
      <h1 class="text-xl font-extrabold text-[#101828] mt-4">Ganti Kata Sandi Awal</h1>
      <p class="text-sm text-[#667085] mt-1.5">
        Halo, <strong class="text-[#344054]">{{ namaSaya }}</strong>. Kata sandi akun Anda dibuatkan oleh administrator,
        jadi demi keamanan Anda wajib menggantinya sebelum mulai menggunakan portal.
      </p>
      <p v-if="emailSaya" class="text-xs text-[#98A2B3] mt-2">{{ emailSaya }}</p>

      <div v-if="berhasil" class="mt-6 text-sm font-semibold text-[#027A48] bg-[#ECFDF3] border border-[#ABEFC6] rounded-xl px-4 py-3" role="status">
        Kata sandi berhasil diganti. Mengalihkan ke portal…
      </div>

      <form v-else class="mt-6 space-y-4" @submit.prevent="simpan">
        <div v-for="k in kolom" :key="k.id">
          <label class="block text-xs font-bold text-[#344054] mb-1.5" :for="k.id">{{ k.label }}</label>
          <div class="relative">
            <input :id="k.id" v-model="k.model.value" :type="lihat[k.id] ? 'text' : 'password'" autocomplete="new-password" :class="[kelasInput, 'pr-12']" :placeholder="k.ph">
            <button
              type="button"
              class="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700"
              :aria-label="lihat[k.id] ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'"
              @click="lihat[k.id] = !lihat[k.id]"
            >
              <svg v-if="!lihat[k.id]" class="w-4 h-4 fill-none stroke-current stroke-2" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
              <svg v-else class="w-4 h-4 fill-none stroke-current stroke-2" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                <line x1="1" y1="1" x2="23" y2="23" />
              </svg>
            </button>
          </div>
        </div>
        <p v-if="galat" class="text-sm text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-xl px-3.5 py-2.5">{{ galat }}</p>
        <button type="submit" :disabled="sibuk" class="w-full min-h-11 px-4 rounded-xl bg-[#101828] text-white text-sm font-bold hover:bg-[#1D2939] disabled:opacity-60">
          {{ sibuk ? 'Menyimpan…' : 'Simpan Kata Sandi Baru' }}
        </button>
        <button type="button" class="w-full min-h-10 px-4 rounded-xl text-sm font-bold text-[#667085] hover:text-[#344054]" @click="keluar">
          Keluar dari akun
        </button>
      </form>
    </div>
  </div>
</template>
