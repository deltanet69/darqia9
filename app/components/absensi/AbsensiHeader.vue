<template>
  <header class="flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-4 pb-2 sm:pb-2.5 border-b shrink-0" :class="isSmp ? 'border-[#1E3A2A]' : 'border-[#1D2C4E]'">
    <!-- Brand: mengikuti jenjang dari kode halaman.
         Kelas 7/8/9 = SMP IT BCA (logo & aksen hijau SMP);
         Kelas 10/11/12 = SMK IT Attaqwa 9 (logo & aksen biru SMK). -->
    <div class="flex items-center gap-3">
      <img
        :src="brand.logo"
        :alt="`Logo ${brand.nama}`"
        class="h-10 sm:h-11 w-auto shrink-0 object-contain filter"
        :class="isSmp ? 'drop-shadow-[0_0_10px_rgba(34,197,94,0.35)]' : 'drop-shadow-[0_0_10px_rgba(46,155,255,0.4)]'"
      />
      <div>
        <div class="text-sm sm:text-base font-black text-white leading-tight tracking-wider">
          {{ brand.nama1 }} <span :class="brand.accent">{{ brand.nama2 }}</span>
        </div>
        <div class="text-[10px] sm:text-[11px] font-semibold text-slate-400">
          {{ brand.sub }}
        </div>
      </div>
    </div>

    <!-- URL Chip -->
    <div class="hidden md:flex items-center px-3.5 py-1.5 rounded-full border text-xs font-mono text-slate-300" :class="isSmp ? 'bg-[#0A2016] border-[#1E3A2A]' : 'bg-[#0A1730] border-[#1D2C4E]'">
      {{ brand.domain }}/<b class="ml-1" :class="brand.accent">{{ kode }}</b>
    </div>

    <!-- Clock -->
    <div class="text-center sm:text-right">
      <div class="text-[11px] font-semibold text-slate-400 mb-0.5">{{ dateLine }}</div>
      <div class="text-2xl sm:text-3xl font-black font-mono tracking-wider text-white leading-none">
        {{ hours }}<span class="animate-pulse" :class="brand.accent">:</span>{{ minutes }}<span class="animate-pulse" :class="brand.accent">:</span>{{ seconds }}
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  kode: string
  hours: string
  minutes: string
  seconds: string
  dateLine: string
}>()

// Jenjang dari angka tingkat di kode slug: 7/8/9 -> SMP, 10/11/12 -> SMK.
const isSmp = computed(() => {
  const angka = parseInt(props.kode, 10)
  return !Number.isNaN(angka) && angka <= 9
})

const brand = computed(() => isSmp.value
  ? {
      logo: '/asset/logosmp.webp',
      nama: 'SMP IT BCA',
      nama1: 'SMP IT',
      nama2: 'BCA',
      sub: 'Bina Cendekia Assalam',
      domain: 'absen.smpitbca.sch.id',
      accent: 'text-emerald-400'
    }
  : {
      logo: '/asset/logo.png',
      nama: 'SMK IT Attaqwa 9',
      nama1: 'SMK IT',
      nama2: 'ATTAQWA 9',
      sub: 'Unggul dalam IMTAQ, Terdepan dalam IPTEK',
      domain: 'absen.smkitattaqwa9.sch.id',
      accent: 'text-blue-400'
    })
</script>
