<script setup lang="ts">
import { reactive, ref, computed, watch, onMounted } from 'vue'
import { useGsapReveal } from '~/composables/useGsapReveal'

useGsapReveal()
definePageMeta({ layout: 'smp' })

interface Article {
  id: string | number
  slug: string
  title: string
  category: string
  categoryLabel: string
  badgeBg: string
  badgeText: string
  date: string
  isoDate: string
  author: string
  authorRole: string
  readTime: string
  views: number
  featured: boolean
  tags: string[]
  summary: string
  content: string[]
  isiHtml?: string
  quote?: {
    text: string
    author: string
  }
}

const articlesData = reactive<Article[]>([])

// Peta id lama (?id=1..6) -> slug: hanya untuk mengalihkan tautan lama ke
// halaman detail, BUKAN data tampilan. Data artikel 100% dari API.
const slugLamaSmp = [
  'spmb-2027-2028-smp-it-bca-dibuka',
  'milad-ke-6-enam-tahun-smp-it-bina-cendekia-assalam',
  'mengenal-sekolah-berbasis-kelas-gender',
  'program-tahfidz-yanbua-target-hafalan-terukur',
  'entrepreneur-day-melatih-jiwa-wirausaha-sejak-dini',
  'public-speaking-with-school-america'
]
const petaIdLama = new Map<number, string>(slugLamaSmp.map((slug, i) => [i + 1, slug]))

// Filter, Search, Sort & Pagination State
const searchQuery = ref('')
const activeCategory = ref<string>('semua')
const sortBy = ref<'terbaru' | 'terlama' | 'populer'>('terbaru')
const currentPage = ref(1)
const itemsPerPage = 6

const categories = computed(() => {
  const unik = [...new Set(articlesData.map(a => a.category).filter(Boolean))]
  return [{ id: 'semua', label: 'Semua Artikel' }, ...unik.map(k => ({ id: k, label: k }))]
})

const getCategoryCount = (catId: string) => {
  if (catId === 'semua') return articlesData.length
  return articlesData.filter(a => a.category === catId).length
}

const filteredArticles = computed(() => {
  let result = [...articlesData]
  if (activeCategory.value !== 'semua') {
    result = result.filter(item => item.category === activeCategory.value)
  }
  if (searchQuery.value.trim()) {
    const q = searchQuery.value.toLowerCase().trim()
    result = result.filter(item => 
      item.title.toLowerCase().includes(q) ||
      item.summary.toLowerCase().includes(q) ||
      item.author.toLowerCase().includes(q) ||
      item.tags.some(t => t.toLowerCase().includes(q))
    )
  }
  if (sortBy.value === 'terbaru') {
    result.sort((a, b) => new Date(b.isoDate).getTime() - new Date(a.isoDate).getTime())
  } else if (sortBy.value === 'terlama') {
    result.sort((a, b) => new Date(a.isoDate).getTime() - new Date(b.isoDate).getTime())
  } else if (sortBy.value === 'populer') {
    result.sort((a, b) => b.views - a.views)
  }
  return result
})

const featuredHeadline = computed(() => {
  if (searchQuery.value.trim()) return null
  if (activeCategory.value === 'semua' || activeCategory.value === 'Pengumuman') {
    return articlesData.find(a => a.featured) || articlesData[0]
  }
  return null
})

const totalPages = computed(() => Math.max(1, Math.ceil(filteredArticles.value.length / itemsPerPage)))

const paginatedArticles = computed(() => {
  const start = (currentPage.value - 1) * itemsPerPage
  return filteredArticles.value.slice(start, start + itemsPerPage)
})

watch([searchQuery, activeCategory, sortBy], () => {
  currentPage.value = 1
})

const goToPage = (page: number) => {
  if (page < 1 || page > totalPages.value) return
  currentPage.value = page
  const el = document.getElementById('daftar-berita-smp')
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const clearFilters = () => {
  searchQuery.value = ''
  activeCategory.value = 'semua'
  sortBy.value = 'terbaru'
  currentPage.value = 1
}

// Detail berita = halaman utuh /smp/berita/[slug] (bukan popup/modal lagi)
const goDetail = (article: Article) => {
  if (article.slug) navigateTo(`/smp/berita/${article.slug}`)
}

onMounted(async () => {
  if (typeof window !== 'undefined') {
    // Data tampilan 100% dari API: hasil API selalu menggantikan daftar
    // (termasuk bila kosong), tidak ada data cadangan hardcode.
    const segar = await ambilArtikelPublik('smp')
    articlesData.splice(0, articlesData.length, ...(segar as unknown as Article[]))

    // Tautan lama ?slug= / ?id= dialihkan ke halaman detail utuh.
    const urlParams = new URLSearchParams(window.location.search)
    const slugParam = urlParams.get('slug')
    const idParam = urlParams.get('id')
    const slugTarget = slugParam || (idParam ? petaIdLama.get(Number(idParam)) : undefined)
    if (slugTarget) navigateTo(`/smp/berita/${slugTarget}`)
  }
})
</script>

<template>
  <div class="min-h-screen bg-[#F2F9F5] text-[#0E241B] font-sans antialiased overflow-x-hidden">
    
    <!-- ================================================================= -->
    <!-- 1. PAGE HERO (Dark Green Gradient Overlay) -->
    <!-- ================================================================= -->
    <section class="relative overflow-hidden text-white pt-[170px] sm:pt-[180px] md:pt-[190px] lg:pt-[205px] pb-[60px] lg:pb-[75px] bg-[radial-gradient(900px_480px_at_85%_-10%,rgba(52,199,123,0.45),transparent_60%),linear-gradient(135deg,#0A4A30_0%,#063826_55%,#052E22_100%)]">
      <div class="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.08)_1.5px,transparent_1.5px)] [background-size:24px_24px] pointer-events-none"></div>

      <div class="relative max-w-[1180px] mx-auto px-5 lg:px-6">
        <div class="text-[12.5px] text-[#A9D4BC] font-semibold mb-3.5 flex items-center gap-1.5">
          <NuxtLink to="/smp" class="hover:text-white transition-colors">Beranda</NuxtLink>
          <span class="text-[#34C77B]">/</span>
          <b class="text-[#FCD34D]">Berita &amp; Artikel</b>
        </div>

        <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <span class="inline-flex items-center gap-1.5 text-[12px] font-extrabold tracking-[0.16em] text-[#7EE2AE] uppercase py-1 px-3.5 rounded-full bg-white/10 backdrop-blur-md mb-3 border border-white/15">
              <svg class="w-3.5 h-3.5 stroke-current stroke-[2.2] fill-none" viewBox="0 0 24 24"><path d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z"/></svg>
              Publikasi &amp; Kabar Santri
            </span>
            <h1 class="text-[clamp(32px,4.5vw,48px)] font-black tracking-[-0.02em] leading-tight mb-2.5">
              Berita &amp; <span class="bg-gradient-to-r from-[#7EE2AE] to-[#FCD34D] bg-clip-text text-transparent">Artikel</span>
            </h1>
            <p class="text-[#C4E4D4] max-w-[650px] text-[15.5px] md:text-[16.5px] leading-relaxed">
              Kabar kegiatan sekolah, pembinaan kelas gender, program tahfidz Yanbu'a, dan pengumuman resmi SMP IT Bina Cendekia Assalam (BCA).
            </p>
          </div>

          <div class="flex items-center gap-3 shrink-0 self-start lg:self-end">
            <div class="bg-white/10 border border-white/15 rounded-2xl py-3 px-5 text-center">
              <span class="block text-[22px] font-black text-white">{{ articlesData.length }}</span>
              <span class="text-[11.5px] font-bold text-[#A9D4BC] uppercase tracking-wider">Artikel</span>
            </div>
            <div class="bg-white/10 border border-white/15 rounded-2xl py-3 px-5 text-center">
              <span class="block text-[22px] font-black text-[#FCD34D]">3</span>
              <span class="text-[11.5px] font-bold text-[#A9D4BC] uppercase tracking-wider">Kategori</span>
            </div>
          </div>
        </div>

      </div>
    </section>

    <!-- ================================================================= -->
    <!-- 2. CONTROL BAR (SEARCH, CATEGORY & SORT) -->
    <!-- ================================================================= -->
    <section id="daftar-berita-smp" class="py-6 bg-white border-b border-[#D1E7DD] sticky top-[72px] sm:top-[80px] z-30 shadow-sm">
      <div class="max-w-[1180px] mx-auto px-5 lg:px-6">
        
        <div class="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          
          <!-- Search Bar -->
          <div class="relative flex-1 max-w-xl">
            <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[#55705F]">
              <svg class="w-4 h-4 stroke-current stroke-[2.2] fill-none" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            </div>
            <input 
              v-model="searchQuery"
              type="text" 
              placeholder="Cari berita, pengumuman, atau topik santri..." 
              class="w-full pl-11 pr-10 py-3 rounded-xl bg-[#F2F9F5] border border-[#D1E7DD] focus:border-[#0E7A4E] focus:bg-white focus:ring-4 focus:ring-[#0E7A4E]/10 text-[14.5px] text-[#0E241B] placeholder-[#55705F] transition-all outline-none"
            />
            <button 
              v-if="searchQuery" 
              @click="searchQuery = ''" 
              class="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#55705F] hover:text-[#063826]"
            >
              <svg class="w-4 h-4 stroke-current stroke-[2.5] fill-none" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>

          <!-- Sort Selector -->
          <div class="flex items-center gap-3 shrink-0">
            <span class="text-[13px] font-bold text-[#55705F] hidden sm:inline">Urutkan:</span>
            <div class="relative inline-block w-full sm:w-auto">
              <select 
                v-model="sortBy"
                class="w-full sm:w-auto py-3 pl-4 pr-10 rounded-xl bg-[#F2F9F5] border border-[#D1E7DD] focus:border-[#0E7A4E] text-[13.5px] font-bold text-[#063826] outline-none cursor-pointer appearance-none hover:border-[#0E7A4E] transition-all"
              >
                <option value="terbaru">Terbaru (Default)</option>
                <option value="populer">Paling Banyak Dibaca</option>
                <option value="terlama">Terlama</option>
              </select>
              <div class="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-[#55705F]">
                <svg class="w-4 h-4 stroke-current stroke-[2] fill-none" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg>
              </div>
            </div>
          </div>

        </div>

        <!-- Filter Pills -->
        <div class="flex items-center gap-2 overflow-x-auto pt-4 pb-1">
          <button 
            v-for="cat in categories"
            :key="cat.id"
            @click="activeCategory = cat.id"
            class="py-2 px-4 rounded-full font-bold text-[13px] whitespace-nowrap transition-all duration-150 flex items-center gap-2 border cursor-pointer shrink-0"
            :class="activeCategory === cat.id 
              ? 'bg-[#063826] text-white border-[#063826] shadow-sm' 
              : 'bg-[#F2F9F5] text-[#55705F] border-[#D1E7DD] hover:border-[#0E7A4E] hover:text-[#0E7A4E]'"
          >
            <span>{{ cat.label }}</span>
            <span 
              class="text-[11px] py-0.5 px-1.5 rounded-full font-extrabold"
              :class="activeCategory === cat.id ? 'bg-white/20 text-white' : 'bg-[#E4F4EC] text-[#0E7A4E]'"
            >
              {{ getCategoryCount(cat.id) }}
            </span>
          </button>
        </div>

      </div>
    </section>

    <!-- ================================================================= -->
    <!-- 3. ARTIKEL GRID & DETAIL READER -->
    <!-- ================================================================= -->
    <section class="py-[60px] bg-[#F2F9F5]">
      <div class="max-w-[1180px] mx-auto px-5 lg:px-6">

        <!-- Info Hasil Search -->
        <div v-if="searchQuery || activeCategory !== 'semua'" class="mb-6 flex flex-wrap items-center justify-between gap-3 bg-white border border-[#D1E7DD] py-3 px-5 rounded-xl text-[14px]">
          <div class="text-[#55705F]">
            Menemukan <strong class="text-[#063826]">{{ filteredArticles.length }}</strong> artikel
            <span v-if="searchQuery">untuk kata kunci "<strong class="text-[#0E7A4E]">{{ searchQuery }}</strong>"</span>
          </div>
          <button @click="clearFilters" class="text-[13px] font-bold text-[#0E7A4E] hover:underline">
            Reset Filter
          </button>
        </div>

        <!-- Headline Featured Card -->
        <div 
          v-if="featuredHeadline && !searchQuery"
          @click="goDetail(featuredHeadline)"
          class="rv bg-white border border-[#D1E7DD] rounded-[24px] overflow-hidden shadow-sm hover:shadow-md grid grid-cols-1 lg:grid-cols-12 gap-0 mb-10 hover:-translate-y-1 transition-all duration-300 group cursor-pointer"
        >
          <div class="lg:col-span-5 min-h-[260px] bg-gradient-to-br from-[#0A4A30] to-[#052E22] p-8 flex flex-col justify-between text-white relative overflow-hidden">
            <span class="inline-flex items-center gap-1.5 text-[11px] font-black tracking-wider uppercase py-1 px-3 rounded-full bg-[#FEF3C7] text-[#92400E] self-start shadow-sm">
              <span class="w-2 h-2 rounded-full bg-[#D97706] animate-pulse"></span>
              Headline Utama
            </span>
            <div>
              <span class="text-[12px] text-[#A9D4BC] block mb-1 font-semibold">{{ featuredHeadline.date }}</span>
              <strong class="text-[20px] sm:text-[22px] font-black block leading-snug">SMP IT Bina Cendekia Assalam (BCA)</strong>
            </div>
          </div>
          <div class="lg:col-span-7 p-7 sm:p-9 flex flex-col justify-between">
            <div>
              <span class="text-[12.5px] font-bold text-[#0E7A4E] block mb-2">{{ featuredHeadline.categoryLabel }} · {{ featuredHeadline.readTime }}</span>
              <h2 class="text-[22px] sm:text-[26px] font-black text-[#063826] leading-snug mb-3 group-hover:text-[#0E7A4E] transition-colors">
                {{ featuredHeadline.title }}
              </h2>
              <p class="text-[14.5px] text-[#55705F] leading-relaxed mb-5">
                {{ featuredHeadline.summary }}
              </p>
            </div>
            <div class="flex items-center justify-between pt-4 border-t border-[#F2F9F5]">
              <span class="text-[14px] font-extrabold text-[#0E7A4E] flex items-center gap-1.5">
                Baca Selengkapnya →
              </span>
              <span class="text-[12px] text-[#55705F]">{{ featuredHeadline.views }} pembaca</span>
            </div>
          </div>
        </div>

        <!-- 3-Column Articles Grid -->
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
          <div 
            v-for="article in paginatedArticles" 
            :key="article.id"
            @click="goDetail(article)"
            class="rv group bg-white border border-[#D1E7DD] rounded-[22px] p-6 shadow-sm hover:shadow-md hover:-translate-y-1.5 transition-all duration-300 flex flex-col justify-between cursor-pointer"
          >
            <div>
              <div class="flex items-center justify-between gap-2 mb-3">
                <span 
                  class="text-[11px] font-black uppercase tracking-wider py-1 px-3 rounded-full"
                  :class="[article.badgeBg, article.badgeText]"
                >
                  {{ article.categoryLabel }}
                </span>
                <span class="text-[12px] font-semibold text-[#55705F]">{{ article.readTime }}</span>
              </div>
              <span class="text-[12px] text-[#55705F] block mb-2">{{ article.date }} · {{ article.author }}</span>
              <h3 class="text-[17.5px] font-black text-[#063826] leading-snug mb-2.5 group-hover:text-[#0E7A4E] transition-colors line-clamp-2">
                {{ article.title }}
              </h3>
              <p class="text-[14px] text-[#55705F] leading-relaxed mb-4 line-clamp-3">
                {{ article.summary }}
              </p>
            </div>
            <div class="pt-3 border-t border-[#F2F9F5] flex items-center justify-between text-[13px] font-bold text-[#0E7A4E]">
              <span>Baca Artikel →</span>
              <span class="text-[11.5px] text-[#55705F] font-normal">{{ article.views }} pembaca</span>
            </div>
          </div>
        </div>

      </div>
    </section>

    <!-- ================================================================= -->
    <!-- 4. MODAL DETAIL BERITA -->


  </div>
</template>

<style scoped>
/* Isi artikel dari editor kaya admin (HTML) di modal pembaca */
.konten-isi p { line-height: 1.8; margin-bottom: 1rem; }
.konten-isi h2 { font-size: 1.3em; font-weight: 800; margin: 1.2em 0 .5em; line-height: 1.35; }
.konten-isi ul { list-style: disc; padding-left: 1.5em; margin-bottom: 1rem; }
.konten-isi a { color: #1B5FD9; text-decoration: underline; }
.konten-isi img { max-width: 100%; border-radius: 12px; }
.konten-isi pre { overflow: auto; border-radius: .75rem; background: #101828; padding: 1rem; color: #f8fafc; }
</style>
