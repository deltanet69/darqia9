<script setup lang="ts">
// Halaman detail berita & artikel PUBLIK (utuh, bukan popup/modal).
// Dipakai rute /smk/berita/[slug] dan /smp/berita/[slug]; data 100% dari
// endpoint /api/konten/berita (Admin Portal -> website_articles -> website).
// Angka tayangan yang tampil di sini adalah angka publik (views); hitungan
// tayangan REAL dicatat server di kolom tayangan_asli untuk Admin Portal.
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { ArtikelPublik } from '~/composables/useBeritaPublik'

const props = defineProps<{
  jenjang: 'smk' | 'smp'
  artikel: ArtikelPublik
  terkait: ArtikelPublik[]
}>()

const smk = computed(() => props.jenjang === 'smk')
const namaSekolah = computed(() => smk.value ? 'SMK IT Attaqwa 9' : 'SMP IT Bina Cendekia Assalam (BCA)')
const aksen = computed(() => smk.value ? '#1B5FD9' : '#0E7A4E')
const kelas = computed(() => smk.value
  ? {
      page: 'bg-[#F5F8FF] text-[#0F1E38]',
      heading: 'text-[#061A3E]',
      sub: 'text-[#8FA6CC]',
      quoteBg: 'bg-[#EEF4FF]',
      avatar: 'bg-[#0A2A5C]',
      btnBack: 'bg-[#0A2A5C] hover:bg-[#1B5FD9]',
      cta: 'bg-[radial-gradient(700px_400px_at_85%_100%,rgba(43,124,216,0.45),transparent_65%),linear-gradient(135deg,#0C2C61_0%,#0A2A5C_55%,#061A3E_100%)]'
    }
  : {
      page: 'bg-[#F2F9F5] text-[#0E241B]',
      heading: 'text-[#052E22]',
      sub: 'text-[#55705F]',
      quoteBg: 'bg-[#E4F4EC]',
      avatar: 'bg-[#063826]',
      btnBack: 'bg-[#063826] hover:bg-[#0E7A4E]',
      cta: 'bg-[radial-gradient(700px_400px_at_85%_100%,rgba(52,199,123,0.4),transparent_65%),linear-gradient(135deg,#0A4A30_0%,#063826_55%,#052E22_100%)]'
    })

const inisial = computed(() => {
  const kata = String(props.artikel.author || 'A').split(/\s+/).filter(Boolean)
  return ((kata[0]?.[0] || 'A') + (kata[1]?.[0] || '')).toUpperCase()
})

const tautanWa = computed(() =>
  `https://api.whatsapp.com/send?text=${encodeURIComponent(`${props.artikel.title} - Baca di: `)}`
)

// Progress baca + salin tautan
const progress = ref(0)
const toast = ref(false)
let toastTimer: ReturnType<typeof setTimeout> | null = null
const onScroll = () => {
  const el = document.documentElement
  const maks = el.scrollHeight - el.clientHeight
  progress.value = maks > 0 ? Math.min(100, (el.scrollTop / maks) * 100) : 0
}
const salinTautan = () => {
  if (typeof window !== 'undefined' && navigator.clipboard) {
    navigator.clipboard.writeText(window.location.href).catch(() => {})
  }
  toast.value = true
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.value = false }, 2200)
}
onMounted(() => { window.addEventListener('scroll', onScroll, { passive: true }); onScroll() })
onUnmounted(() => { window.removeEventListener('scroll', onScroll) })
</script>

<template>
  <div class="min-h-screen font-sans antialiased overflow-x-hidden" :class="kelas.page" :style="{ '--accent': aksen } as any">
    <!-- Progress baca -->
    <div class="fixed top-0 left-0 h-[3px] z-[60] bg-[var(--accent)] transition-[width] duration-150" :style="{ width: `${progress}%` }" />

    <main class="max-w-[1180px] mx-auto px-5 lg:px-6">
      <article class="max-w-[760px] mx-auto pt-[116px] sm:pt-[122px] lg:pt-[130px] pb-2">
        <!-- Breadcrumb -->
        <nav class="flex flex-wrap items-center gap-1.5 text-[12.5px] font-semibold mb-5" :class="kelas.sub" aria-label="Breadcrumb">
          <NuxtLink :to="`/${jenjang}`" class="hover:underline">Beranda</NuxtLink>
          <span>/</span>
          <NuxtLink :to="`/${jenjang}/berita`" class="hover:underline">Berita &amp; Artikel</NuxtLink>
          <span>/</span>
          <span class="text-[var(--accent)] font-bold">{{ artikel.category }}</span>
        </nav>

        <!-- Meta atas -->
        <div class="flex flex-wrap items-center gap-2.5 mb-3.5">
          <span class="inline-flex items-center text-[12px] font-extrabold uppercase tracking-wider py-1 px-3 rounded-full" :class="[artikel.badgeBg, artikel.badgeText]">{{ artikel.categoryLabel }}</span>
          <span class="text-[12.5px] font-semibold" :class="kelas.sub">{{ artikel.date }}</span>
        </div>

        <h1 class="text-[28px] sm:text-[34px] lg:text-[40px] font-extrabold leading-[1.22] lg:leading-[1.18] tracking-[-0.01em]" :class="kelas.heading">{{ artikel.title }}</h1>
        <p v-if="artikel.summary" class="mt-3.5 text-[16.5px] lg:text-[18px] leading-relaxed text-[#334155]">{{ artikel.summary }}</p>

        <!-- Byline -->
        <div class="mt-5 py-3.5 border-y border-[#E2E8F0] flex flex-wrap items-center gap-3">
          <span class="flex-none w-11 h-11 rounded-full text-white flex items-center justify-center font-extrabold text-[15px]" :class="kelas.avatar">{{ inisial }}</span>
          <span class="min-w-0">
            <span class="block text-[14.5px] font-bold leading-tight">{{ artikel.author }}</span>
            <span class="block text-[12.5px]" :class="kelas.sub">{{ artikel.authorRole }}</span>
          </span>
          <span class="ml-auto flex items-center gap-3.5 text-[12.5px] font-semibold" :class="kelas.sub">
            <span>{{ artikel.readTime }}</span>
            <span>{{ artikel.views.toLocaleString('id-ID') }} tayangan</span>
          </span>
        </div>

        <!-- Bagikan -->
        <div class="flex flex-wrap items-center gap-2 mt-3.5">
          <span class="text-[12.5px] font-bold" :class="kelas.sub">Bagikan:</span>
          <button type="button" class="inline-flex items-center text-[12.5px] font-bold py-2 px-3.5 rounded-full bg-white border border-[#E2E8F0] text-[#334155] whitespace-nowrap" @click="salinTautan">Salin Tautan</button>
          <a :href="tautanWa" target="_blank" rel="noopener" class="inline-flex items-center text-[12.5px] font-bold py-2 px-3.5 rounded-full bg-white border border-[#E2E8F0] text-[#334155] whitespace-nowrap">WhatsApp</a>
        </div>

        <!-- Foto utama -->
        <figure class="mt-5">
          <img v-if="artikel.image" :src="artikel.image" :alt="artikel.title" class="w-full aspect-[16/10] lg:aspect-[16/8.5] object-cover rounded-2xl">
          <div v-else class="w-full aspect-[16/8] rounded-2xl flex items-center justify-center text-white/60 text-[15px] font-extrabold tracking-wider uppercase px-6 text-center" :class="kelas.avatar">{{ artikel.category }}</div>
          <figcaption class="flex flex-wrap justify-between gap-1.5 mt-2.5 text-[12.5px]" :class="kelas.sub">
            <span>Dokumentasi Resmi {{ namaSekolah }}</span>
            <span class="font-bold">{{ artikel.views.toLocaleString('id-ID') }} tayangan</span>
          </figcaption>
        </figure>

        <!-- Isi artikel -->
        <div v-if="artikel.isiHtml" class="konten-isi mt-4 text-[#263449]" v-html="artikel.isiHtml" />
        <div v-else class="mt-4">
          <p v-for="(para, i) in artikel.content" :key="i" class="text-[16.5px] lg:text-[17.5px] leading-[1.85] text-[#263449] mb-5">{{ para }}</p>
        </div>

        <!-- Kutipan -->
        <blockquote v-if="artikel.quote" class="my-6 rounded-r-2xl border-l-4 border-[var(--accent)] p-5" :class="kelas.quoteBg">
          <p class="text-[17px] leading-relaxed italic font-semibold" :class="kelas.heading">&ldquo;{{ artikel.quote.text }}&rdquo;</p>
          <cite class="block mt-2.5 text-[13px] not-italic font-bold text-[var(--accent)]">— {{ artikel.quote.author }}</cite>
        </blockquote>

        <!-- Tags -->
        <div v-if="artikel.tags.length" class="flex flex-wrap gap-2 mt-2 mb-6">
          <span v-for="tag in artikel.tags" :key="tag" class="text-[12.5px] font-semibold text-[#334155] bg-white border border-[#E2E8F0] py-1.5 px-3 rounded-full">{{ tag }}</span>
        </div>

        <!-- Kotak penulis -->
        <div class="flex gap-3.5 bg-white border border-[#E2E8F0] rounded-2xl p-[18px] mb-8">
          <span class="flex-none w-[52px] h-[52px] rounded-full text-white flex items-center justify-center font-extrabold text-[17px]" :class="kelas.avatar">{{ inisial }}</span>
          <div class="min-w-0">
            <h3 class="text-[15px] font-bold">{{ artikel.author }}</h3>
            <div class="text-[12.5px] font-bold text-[var(--accent)] mb-1.5">{{ artikel.authorRole }}</div>
            <p class="text-[13.5px] leading-relaxed text-[#334155]">Penulis artikel ini di {{ namaSekolah }}. Baca artikel lain dari penulis yang sama di halaman Berita &amp; Artikel.</p>
          </div>
        </div>

        <!-- Artikel terkait -->
        <section v-if="terkait.length" class="border-t border-[#E2E8F0] pt-7">
          <div class="flex items-baseline justify-between gap-3 mb-4">
            <h2 class="text-[20px] font-extrabold" :class="kelas.heading">Artikel Terkait</h2>
            <NuxtLink :to="`/${jenjang}/berita`" class="text-[13px] font-bold text-[var(--accent)] whitespace-nowrap">Lihat Semua Berita</NuxtLink>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <NuxtLink v-for="rel in terkait" :key="rel.slug" :to="`/${jenjang}/berita/${rel.slug}`" class="block bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden hover:shadow-lg transition-shadow">
              <img v-if="rel.image" :src="rel.image" :alt="rel.title" class="w-full aspect-[16/9] object-cover" loading="lazy">
              <div v-else class="w-full aspect-[16/9] flex items-center justify-center text-white/60 text-[12px] font-extrabold tracking-wider uppercase px-4 text-center" :class="kelas.avatar">{{ rel.category }}</div>
              <div class="p-4">
                <div class="text-[11px] font-extrabold tracking-wider uppercase text-[var(--accent)] mb-1.5">{{ rel.category }}</div>
                <div class="text-[15.5px] font-bold leading-snug">{{ rel.title }}</div>
                <div class="mt-2 text-[12px] font-semibold" :class="kelas.sub">{{ rel.date }} · {{ rel.readTime }}</div>
              </div>
            </NuxtLink>
          </div>
        </section>

        <!-- Aksi bawah -->
        <div class="flex flex-wrap gap-2.5 py-6">
          <NuxtLink :to="`/${jenjang}/berita`" class="inline-flex items-center gap-2 text-white font-bold text-[14px] py-3 px-5 rounded-full transition-colors" :class="kelas.btnBack">&larr; Kembali ke Berita &amp; Artikel</NuxtLink>
          <button type="button" class="inline-flex items-center text-[14px] font-bold py-3 px-5 rounded-full bg-white border border-[#E2E8F0] text-[#334155]" @click="salinTautan">Salin Tautan Artikel</button>
        </div>

        <!-- CTA SPMB -->
        <div class="mb-10 rounded-[20px] p-6 sm:p-8 text-center text-white" :class="kelas.cta">
          <h2 class="text-[21px] lg:text-[25px] font-extrabold leading-snug mb-2">Pendaftaran SPMB 2027/2028 Sudah Dibuka</h2>
          <p class="text-[14px] leading-relaxed text-[#C7D6F5] mb-[18px]">Kuota terbatas 7 rombel untuk 3 gelombang pendaftaran. Biaya registrasi hanya Rp50.000 — gratis bagi yatim dan santri berprestasi.</p>
          <NuxtLink :to="`/${jenjang}/spmb`" class="inline-block bg-[#F59E0B] text-[#1A1202] font-extrabold text-[14.5px] py-3 px-6 rounded-full">Daftar SPMB Sekarang</NuxtLink>
        </div>
      </article>
    </main>

    <!-- Toast salin -->
    <div v-if="toast" class="fixed left-1/2 bottom-[22px] -translate-x-1/2 z-[70] bg-[#061A3E] text-white text-[13.5px] font-bold py-2.5 px-5 rounded-full whitespace-nowrap shadow-xl">Tautan artikel tersalin</div>
  </div>
</template>

<style scoped>
.konten-isi { font-size: 16.5px; line-height: 1.85; }
.konten-isi p { line-height: 1.85; margin-bottom: 1.15rem; overflow-wrap: break-word; }
.konten-isi h2 { font-size: 1.3em; font-weight: 800; margin: 1.2em 0 .5em; line-height: 1.35; }
.konten-isi h3 { font-size: 1.12em; font-weight: 800; margin: 1.1em 0 .45em; line-height: 1.4; }
.konten-isi ul { list-style: disc; padding-left: 1.5em; margin-bottom: 1rem; }
.konten-isi ol { list-style: decimal; padding-left: 1.5em; margin-bottom: 1rem; }
.konten-isi a { color: var(--accent); text-decoration: underline; }
.konten-isi img { max-width: 100%; border-radius: 14px; }
@media (min-width: 1024px) { .konten-isi { font-size: 17.5px; } }
</style>
