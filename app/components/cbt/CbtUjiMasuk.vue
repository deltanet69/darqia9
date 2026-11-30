<template>
  <section class="min-h-screen flex flex-col items-center justify-center bg-merek-d1 px-4 py-8 font-sans antialiased">
    <img src="/asset/logo.png" alt="Logo Sekolah" class="h-16 w-16 rounded-2xl border border-white/20 bg-white/10 object-contain p-2.5">
    <p class="mt-3 text-center text-xs font-black text-merek-100">Darqia Attaqwa</p>

    <div class="mt-6 w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.35)] sm:p-6">
      <h1 class="text-xl font-black tracking-tight text-slate-900">Masuk Penguji Bank Soal</h1>
      <p class="mt-1 text-xs font-medium text-slate-500">Gunakan akun yang sama dengan Portal Darqia.</p>

      <form class="mt-4 space-y-4" @submit.prevent="emit('masuk', email.trim(), sandi)">
        <div>
          <label for="uji-email" class="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700">Email</label>
          <input
            id="uji-email"
            v-model="email"
            type="email"
            autocomplete="username"
            inputmode="email"
            required
            class="w-full rounded-2xl border-2 border-slate-200/90 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-900 outline-none transition-all focus:border-merek-600 focus:bg-white focus:ring-4 focus:ring-merek-100"
          >
        </div>
        <div>
          <label for="uji-sandi" class="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700">Kata Sandi</label>
          <input
            id="uji-sandi"
            v-model="sandi"
            type="password"
            autocomplete="current-password"
            required
            class="w-full rounded-2xl border-2 border-slate-200/90 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-900 outline-none transition-all focus:border-merek-600 focus:bg-white focus:ring-4 focus:ring-merek-100"
          >
        </div>
        <p v-if="galat" class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700" role="alert">{{ galat }}</p>
        <button
          type="submit"
          :disabled="loading"
          class="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-merek-600 px-6 text-sm font-black text-white shadow-xl shadow-merek-500/30 transition-all active:scale-[0.98] disabled:opacity-60"
        >
          <span v-if="loading" class="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
          <span>{{ loading ? 'Memeriksa akun…' : 'Masuk' }}</span>
        </button>
      </form>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'

defineProps<{ loading?: boolean, galat?: string }>()
const emit = defineEmits<{ (e: 'masuk', email: string, sandi: string): void }>()

const email = ref('')
const sandi = ref('')
</script>
