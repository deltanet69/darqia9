<script setup lang="ts">
// Menu mobile layar penuh untuk web Yayasan, SMP, dan SMK (satu komponen, beda tema).
import { watch, onMounted, onUnmounted } from 'vue'

interface MenuLink {
  label: string
  to: string
  aktif?: boolean
}

const props = withDefaults(defineProps<{
  open: boolean
  logos: Array<{ src: string, alt: string }>
  nama: string
  subjudul: string
  links: MenuLink[]
  kontakTo: string
  tema?: 'biru' | 'hijau'
}>(), { tema: 'biru' })

const emit = defineEmits<{ (e: 'close'): void }>()

// Tautan "#..." tetap pakai <a> biasa agar perilaku gulir ke section sama seperti sebelumnya.
const isHash = (to: string) => to.startsWith('#')
const NuxtLink = resolveComponent('NuxtLink')

const kunciGulir = (kunci: boolean) => {
  document.documentElement.style.overflow = kunci ? 'hidden' : ''
}

watch(() => props.open, v => kunciGulir(v))

const onEsc = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && props.open) emit('close')
}

onMounted(() => window.addEventListener('keydown', onEsc))
onUnmounted(() => {
  window.removeEventListener('keydown', onEsc)
  kunciGulir(false)
})
</script>

<template>
  <Transition name="smm">
    <div
      v-if="open"
      class="smm fixed inset-0 z-[90] flex flex-col xl:hidden"
      :class="tema === 'hijau' ? 'smm--hijau' : 'smm--biru'"
      role="dialog"
      aria-modal="true"
      aria-label="Menu navigasi"
    >
      <!-- Bar atas: logo + nama lengkap, tombol tutup -->
      <div class="smm-top flex items-center gap-3 px-5 pt-[max(18px,env(safe-area-inset-top))] pb-4">
        <div class="flex items-center gap-3 min-w-0 flex-1">
          <div class="flex items-center gap-1.5 shrink-0">
            <img
              v-for="l in logos"
              :key="l.src"
              :src="l.src"
              :alt="l.alt"
              class="w-[38px] h-[44px] object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,.3)]"
            >
          </div>
          <div class="min-w-0">
            <b class="block text-white text-[15px] font-extrabold leading-snug tracking-tight">{{ nama }}</b>
            <small class="smm-sub block text-[11.5px] font-semibold mt-0.5 truncate">{{ subjudul }}</small>
          </div>
        </div>
        <button
          type="button"
          class="smm-close shrink-0 w-11 h-11 rounded-full flex items-center justify-center text-white"
          aria-label="Tutup menu"
          @click="emit('close')"
        >
          <svg class="w-[20px] h-[20px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <!-- Daftar menu -->
      <nav class="flex-1 overflow-y-auto px-5 pt-4 pb-6" aria-label="Menu utama">
        <ul class="smm-list">
          <li
            v-for="(link, i) in links"
            :key="link.to"
            class="smm-item"
            :style="{ '--i': i }"
          >
            <component
              :is="isHash(link.to) ? 'a' : NuxtLink"
              v-bind="isHash(link.to) ? { href: link.to } : { to: link.to }"
              class="smm-link group flex items-center justify-between gap-4 py-[17px]"
              :class="{ 'is-aktif': link.aktif }"
              :aria-current="link.aktif ? 'page' : undefined"
              @click="emit('close')"
            >
              <span class="text-[21px] font-bold tracking-[-0.02em] leading-tight">{{ link.label }}</span>
              <svg class="smm-arrow w-[18px] h-[18px] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </component>
          </li>
        </ul>
      </nav>

      <!-- Bawah: tombol Kontak Kami -->
      <div class="smm-bottom px-5 pt-4 pb-[max(20px,env(safe-area-inset-bottom))]">
        <component
          :is="isHash(kontakTo) ? 'a' : NuxtLink"
          v-bind="isHash(kontakTo) ? { href: kontakTo } : { to: kontakTo }"
          class="flex items-center justify-center w-full h-[54px] rounded-[14px] text-[16px] font-extrabold text-[#3D2C00] bg-gradient-to-r from-[#E9A319] to-[#F0B429] shadow-[0_10px_24px_rgba(240,180,41,.3)] active:scale-[.98] transition-transform"
          @click="emit('close')"
        >
          Kontak Kami
        </component>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.smm--biru {
  --smm-bg: #0A2A5C;
  --smm-bg2: #0F3A7A;
  --smm-sub: #9FB8E3;
  --smm-line: rgba(220, 231, 250, .12);
  --smm-link: #E8EFFC;
}
.smm--hijau {
  --smm-bg: #063826;
  --smm-bg2: #0A4D34;
  --smm-sub: #9FD3B9;
  --smm-line: rgba(196, 228, 212, .13);
  --smm-link: #E0F2E9;
}
.smm {
  background:
    radial-gradient(120% 60% at 100% 0%, var(--smm-bg2) 0%, transparent 60%),
    var(--smm-bg);
}
.smm-top { border-bottom: 1px solid var(--smm-line); }
.smm-bottom { border-top: 1px solid var(--smm-line); }
.smm-sub { color: var(--smm-sub); }
.smm-close {
  background: rgba(255, 255, 255, .1);
  border: 1px solid rgba(255, 255, 255, .18);
  transition: background .2s;
}
.smm-close:active { background: rgba(255, 255, 255, .2); }
.smm-close:focus-visible,
.smm-link:focus-visible {
  outline: 2px solid #F0B429;
  outline-offset: 3px;
  border-radius: 10px;
}
.smm-item + .smm-item { border-top: 1px solid var(--smm-line); }
.smm-link { color: var(--smm-link); transition: color .2s; }
.smm-link:hover { color: #fff; }
.smm-arrow { opacity: .45; transition: transform .25s cubic-bezier(.16, 1, .3, 1), opacity .2s; }
.smm-link:hover .smm-arrow { transform: translateX(3px); opacity: .9; }
.smm-link.is-aktif { color: #FCD34D; }
.smm-link.is-aktif .smm-arrow { opacity: 1; }

/* Masuk: panel memudar, item naik berurutan */
.smm-enter-active { transition: opacity .3s cubic-bezier(.16, 1, .3, 1); }
.smm-leave-active { transition: opacity .18s ease-in; }
.smm-enter-from, .smm-leave-to { opacity: 0; }
.smm-enter-active .smm-item {
  animation: smm-naik .5s cubic-bezier(.16, 1, .3, 1) both;
  animation-delay: calc(60ms + var(--i) * 40ms);
}
@keyframes smm-naik {
  from { opacity: 0; transform: translateY(12px); }
  to { opacity: 1; transform: none; }
}
@media (prefers-reduced-motion: reduce) {
  .smm-enter-active, .smm-leave-active { transition: none; }
  .smm-enter-active .smm-item { animation: none; }
}
</style>
