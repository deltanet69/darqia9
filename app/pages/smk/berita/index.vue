<script setup lang="ts">
import { reactive, ref, computed, watch, onMounted } from 'vue'
import { useGsapReveal } from '~/composables/useGsapReveal'

useGsapReveal()
definePageMeta({ layout: 'smk' })

// =========================================================================
// DATA BERITA & ARTIKEL RESMI SMK IT ATTAQWA 9
// =========================================================================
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
  image: string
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

// Peta id lama (?id=1..8) -> slug: hanya untuk mengalihkan tautan lama ke
// halaman detail, BUKAN data tampilan. Data artikel 100% dari API.
const slugLamaSmk = [
  'spmb-2027-2028-dibuka-7-rombel',
  'mengenal-deep-learning-kurikulum-merdeka',
  'blk-komunitas-jembatan-sekolah-ke-dunia-industri',
  'juara-1-lks-it-network-kabupaten-bekasi',
  'program-tahfidz-yanbua-target-hafalan-semester',
  'showcase-portofolio-desain-uiux-animasi-dkv',
  'jadwal-tes-gelombang-1-spmb-2027-2028',
  'akreditasi-a-komitmen-mutu-vokasi-berkelanjutan'
]
const petaIdLama = new Map<number, string>(slugLamaSmk.map((slug, i) => [i + 1, slug]))

// =========================================================================
// STATE: SEARCH, FILTER, SORT & PAGINATION
// =========================================================================
const searchQuery = ref('')
const activeCategory = ref<string>('semua')
const sortBy = ref<'terbaru' | 'terlama' | 'populer'>('terbaru')
const currentPage = ref(1)
const itemsPerPage = 6

// Kategori Tabs
const categories = computed(() => {
  const unik = [...new Set(articlesData.map(a => a.category).filter(Boolean))]
  return [{ id: 'semua', label: 'Semua Artikel' }, ...unik.map(k => ({ id: k, label: k }))]
})

// Hitung jumlah per kategori
const getCategoryCount = (catId: string) => {
  if (catId === 'semua') return articlesData.length
  return articlesData.filter(a => a.category === catId).length
}

// Filter + Search + Sort
const filteredArticles = computed(() => {
  let result = [...articlesData]

  // Filter Kategori
  if (activeCategory.value !== 'semua') {
    result = result.filter(item => item.category === activeCategory.value)
  }

  // Search Filter (Title, summary, author, tags)
  if (searchQuery.value.trim()) {
    const q = searchQuery.value.toLowerCase().trim()
    result = result.filter(item => 
      item.title.toLowerCase().includes(q) ||
      item.summary.toLowerCase().includes(q) ||
      item.author.toLowerCase().includes(q) ||
      item.tags.some(t => t.toLowerCase().includes(q))
    )
  }

  // Sorting
  if (sortBy.value === 'terbaru') {
    result.sort((a, b) => new Date(b.isoDate).getTime() - new Date(a.isoDate).getTime())
  } else if (sortBy.value === 'terlama') {
    result.sort((a, b) => new Date(a.isoDate).getTime() - new Date(b.isoDate).getTime())
  } else if (sortBy.value === 'populer') {
    result.sort((a, b) => b.views - a.views)
  }

  return result
})

// Artikel Headline (Pertama yang relevan atau featured)
const featuredHeadline = computed(() => {
  if (searchQuery.value.trim()) return null
  if (activeCategory.value === 'semua' || activeCategory.value === 'Pengumuman') {
    return articlesData.find(a => a.featured) || articlesData[0]
  }
  return null
})

// Total Pages
const totalPages = computed(() => {
  return Math.max(1, Math.ceil(filteredArticles.value.length / itemsPerPage))
})

// Paginated Items
const paginatedArticles = computed(() => {
  const start = (currentPage.value - 1) * itemsPerPage
  return filteredArticles.value.slice(start, start + itemsPerPage)
})

// Watcher untuk reset page saat search/filter berubah
watch([searchQuery, activeCategory, sortBy], () => {
  currentPage.value = 1
})

const goToPage = (page: number) => {
  if (page < 1 || page > totalPages.value) return
  currentPage.value = page
  // Scroll halus ke daftar berita
  const el = document.getElementById('daftar-berita')
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

const clearFilters = () => {
  searchQuery.value = ''
  activeCategory.value = 'semua'
  sortBy.value = 'terbaru'
  currentPage.value = 1
}

// =========================================================================
// DETAIL BERITA = HALAMAN UTUH /smk/berita/[slug] (bukan popup/modal lagi)
// =========================================================================
const goDetail = (article: Article) => {
  if (article.slug) navigateTo(`/smk/berita/${article.slug}`)
}

onMounted(async () => {
  if (typeof window !== 'undefined') {
    // Data tampilan 100% dari API: hasil API selalu menggantikan daftar
    // (termasuk bila kosong), tidak ada data cadangan hardcode.
    const segar = await ambilArtikelPublik('smk')
    articlesData.splice(0, articlesData.length, ...(segar as unknown as Article[]))

    // Tautan lama ?slug= / ?id= dialihkan ke halaman detail utuh.
    const urlParams = new URLSearchParams(window.location.search)
    const slugParam = urlParams.get('slug')
    const idParam = urlParams.get('id')
    const slugTarget = slugParam || (idParam ? petaIdLama.get(Number(idParam)) : undefined)
    if (slugTarget) navigateTo(`/smk/berita/${slugTarget}`)
  }
})
</script>

<template>
  <div class="min-h-screen bg-[#F5F8FF] text-[#0F1E38] font-sans antialiased overflow-x-hidden">
    
    <!-- ================================================================= -->
    <!-- 1. PAGE HERO -->
    <!-- ================================================================= -->
    <section class="relative overflow-hidden text-white pt-[170px] sm:pt-[180px] md:pt-[190px] lg:pt-[200px] pb-[60px] lg:pb-[70px] bg-gradient-to-br from-[#0C2C61] to-[#061A3E]">
      <div class="absolute inset-0 opacity-10 bg-[radial-gradient(#ffffff_1.5px,transparent_1.5px)] [background-size:24px_24px] pointer-events-none"></div>
      
      <!-- Subtle Decorative Glows -->
      <div class="absolute -top-32 right-0 w-[500px] h-[500px] bg-[#1B5FD9]/20 rounded-full blur-3xl pointer-events-none"></div>
      <div class="absolute bottom-0 -left-20 w-[400px] h-[400px] bg-[#2B7CD8]/15 rounded-full blur-3xl pointer-events-none"></div>

      <div class="relative max-w-[1180px] mx-auto px-5 lg:px-6">
        <!-- Breadcrumb -->
        <div class="text-[12.5px] text-[#8FA6CC] font-semibold mb-3.5 flex items-center gap-1.5">
          <NuxtLink to="/smk" class="hover:text-white transition-colors">Home</NuxtLink>
          <span class="text-[#4C8DFF]">/</span>
          <b class="text-[#FCD34D]">Berita &amp; Artikel</b>
        </div>

        <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <span class="inline-flex items-center gap-1.5 text-[12px] font-extrabold tracking-[0.16em] text-[#7DB9F5] uppercase py-1 px-3.5 rounded-full bg-white/10 backdrop-blur-md mb-3 border border-white/15">
              <svg class="w-3.5 h-3.5 stroke-current stroke-[2.2] fill-none" viewBox="0 0 24 24"><path d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z"/></svg>
              Pusat Informasi &amp; Kabar Sekolah
            </span>
            <h1 class="text-[clamp(32px,4.5vw,48px)] font-black tracking-[-0.02em] leading-tight mb-2.5">
              Berita &amp; <span class="bg-gradient-to-r from-[#7DB9F5] to-[#FCD34D] bg-clip-text text-transparent">Artikel</span>
            </h1>
            <p class="text-[#B9CBE8] max-w-[650px] text-[15.5px] md:text-[16.5px] leading-relaxed">
              Kabar terkini seputar kegiatan kejuruan, capaian prestasi santri, gagasan edukasi Kurikulum Merdeka, serta pengumuman resmi SMK IT Attaqwa 9.
            </p>
          </div>

          <!-- Quick Stat Badges -->
          <div class="flex items-center gap-3 self-start lg:self-end">
            <div class="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl py-3 px-5 text-center">
              <span class="block text-[22px] font-black text-white">{{ articlesData.length }}</span>
              <span class="text-[11.5px] font-bold text-[#8FA6CC] uppercase tracking-wider">Artikel Dirilis</span>
            </div>
            <div class="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl py-3 px-5 text-center">
              <span class="block text-[22px] font-black text-[#FCD34D]">6</span>
              <span class="text-[11.5px] font-bold text-[#8FA6CC] uppercase tracking-wider">Kategori</span>
            </div>
          </div>
        </div>

      </div>
    </section>

    <!-- ================================================================= -->
    <!-- 2. INTERACTIVE CONTROL BAR (SEARCH, CATEGORY PILLS & SORTING) -->
    <!-- ================================================================= -->
    <section id="daftar-berita" class="py-8 bg-white border-b border-[#E3EAF7] sticky top-[72px] sm:top-[80px] z-30 shadow-[0_4px_20px_rgba(10,42,92,0.04)]">
      <div class="max-w-[1180px] mx-auto px-5 lg:px-6">
        
        <div class="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          
          <!-- Search Input Bar -->
          <div class="relative flex-1 max-w-xl">
            <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[#8FA6CC]">
              <svg class="w-4 h-4 stroke-current stroke-[2.2] fill-none" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            </div>
            <input 
              v-model="searchQuery"
              type="text" 
              placeholder="Cari judul berita, materi, topik, atau kata kunci..." 
              class="w-full pl-11 pr-10 py-3 rounded-xl bg-[#F8FAFC] border border-[#E2ECF8] focus:border-[#1B5FD9] focus:bg-white focus:ring-4 focus:ring-[#1B5FD9]/10 text-[14.5px] text-[#061A3E] placeholder-[#8FA6CC] transition-all outline-none"
            />
            <!-- Clear Search Button -->
            <button 
              v-if="searchQuery" 
              @click="searchQuery = ''" 
              class="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#8FA6CC] hover:text-[#061A3E] transition-colors"
              title="Hapus pencarian"
            >
              <svg class="w-4 h-4 stroke-current stroke-[2.5] fill-none" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>

          <!-- Sort Selector -->
          <div class="flex items-center gap-3 shrink-0">
            <span class="text-[13px] font-bold text-[#5A6B8C] hidden sm:inline">Urutkan:</span>
            <div class="relative inline-block w-full sm:w-auto">
              <select 
                v-model="sortBy"
                class="w-full sm:w-auto py-3 pl-4 pr-10 rounded-xl bg-[#F8FAFC] border border-[#E2ECF8] focus:border-[#1B5FD9] text-[13.5px] font-bold text-[#0A2A5C] outline-none cursor-pointer appearance-none hover:border-[#1B5FD9] transition-all"
              >
                <option value="terbaru">Terbaru (Default)</option>
                <option value="populer">Paling Banyak Dibaca</option>
                <option value="terlama">Terlama</option>
              </select>
              <div class="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-[#5A6B8C]">
                <svg class="w-4 h-4 stroke-current stroke-[2] fill-none" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg>
              </div>
            </div>
          </div>

        </div>

        <!-- Category Filter Pills -->
        <div class="flex items-center gap-2 overflow-x-auto pt-4 pb-1 no-scrollbar">
          <button 
            v-for="cat in categories"
            :key="cat.id"
            @click="activeCategory = cat.id"
            class="py-2 px-4 rounded-full font-bold text-[13px] whitespace-nowrap transition-all duration-150 flex items-center gap-2 border cursor-pointer shrink-0"
            :class="activeCategory === cat.id 
              ? 'bg-[#0A2A5C] text-white border-[#0A2A5C] shadow-sm shadow-[#0A2A5C]/20' 
              : 'bg-[#F8FAFC] text-[#5A6B8C] border-[#E2ECF8] hover:border-[#1B5FD9] hover:text-[#1B5FD9] hover:bg-white'"
          >
            <span>{{ cat.label }}</span>
            <span 
              class="text-[11px] py-0.5 px-1.5 rounded-full font-extrabold"
              :class="activeCategory === cat.id ? 'bg-white/20 text-white' : 'bg-[#E8F0FE] text-[#1B5FD9]'"
            >
              {{ getCategoryCount(cat.id) }}
            </span>
          </button>
        </div>

      </div>
    </section>

    <!-- ================================================================= -->
    <!-- 3. CONTENT AREA: HEADLINE + GRID + PAGINATION -->
    <!-- ================================================================= -->
    <section class="py-[60px] md:py-[80px] bg-[#F5F8FF]">
      <div class="max-w-[1180px] mx-auto px-5 lg:px-6">

        <!-- Info Hasil Pencarian / Filter Status -->
        <div v-if="searchQuery || activeCategory !== 'semua'" class="mb-6 flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E2ECF8] py-3 px-5 rounded-xl text-[14px]">
          <div class="flex items-center gap-2 text-[#5A6B8C]">
            <span>Menemukan <strong class="text-[#061A3E]">{{ filteredArticles.length }}</strong> artikel</span>
            <span v-if="searchQuery">untuk kata kunci "<strong class="text-[#1B5FD9]">{{ searchQuery }}</strong>"</span>
          </div>
          <button 
            @click="clearFilters" 
            class="text-[13px] font-bold text-[#1B5FD9] hover:underline flex items-center gap-1"
          >
            <svg class="w-3.5 h-3.5 stroke-current stroke-[2] fill-none" viewBox="0 0 24 24"><path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
            Reset Filter
          </button>
        </div>

        <!-- 3.A. HEADLINE CARD (Bila tidak sedang mencari kata kunci) -->
        <div 
          v-if="featuredHeadline && !searchQuery"
          @click="goDetail(featuredHeadline)"
          class="rv bg-white border border-[#E2ECF8] rounded-[24px] overflow-hidden shadow-[0_8px_30px_rgba(10,42,92,0.06)] hover:shadow-[0_24px_50px_rgba(10,42,92,0.14)] grid grid-cols-1 lg:grid-cols-12 gap-0 mb-12 hover:-translate-y-1.5 transition-all duration-300 group cursor-pointer"
        >
          <div class="lg:col-span-6 min-h-[280px] lg:min-h-[360px] relative overflow-hidden bg-[#0A2A5C]">
            <img 
              :src="featuredHeadline.image" 
              :alt="featuredHeadline.title" 
              class="w-full h-full object-cover group-hover:scale-108 transition-transform duration-700"
              loading="lazy"
            />
            <div class="absolute inset-0 bg-gradient-to-t from-[#061A3E]/90 via-[#061A3E]/30 to-transparent"></div>
            
            <div class="absolute top-4 left-4 flex flex-wrap gap-2">
              <span class="inline-flex items-center gap-1.5 text-[11px] font-black tracking-wider uppercase py-1.5 px-3 rounded-full bg-[#FEF3C7] text-[#92400E] shadow-sm backdrop-blur-md">
                <span class="w-2 h-2 rounded-full bg-[#D97706] animate-pulse"></span>
                Headline Utama
              </span>
            </div>

            <div class="absolute bottom-4 left-4 right-4 flex items-center justify-between text-white/80 text-[12.5px] font-semibold">
              <span class="flex items-center gap-1">
                <svg class="w-3.5 h-3.5 stroke-current stroke-[2] fill-none" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                {{ featuredHeadline.readTime }}
              </span>
              <span class="flex items-center gap-1">
                <svg class="w-3.5 h-3.5 stroke-current stroke-[2] fill-none" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                {{ featuredHeadline.views.toLocaleString('id-ID') }} dibaca
              </span>
            </div>
          </div>

          <div class="lg:col-span-6 p-7 sm:p-9 md:p-10 flex flex-col justify-between">
            <div>
              <div class="flex items-center gap-2 text-[13px] text-[#8FA6CC] font-semibold mb-3">
                <span class="text-[#1B5FD9] font-bold">{{ featuredHeadline.categoryLabel }}</span>
                <span>·</span>
                <span>{{ featuredHeadline.date }}</span>
                <span>·</span>
                <span>{{ featuredHeadline.author }}</span>
              </div>
              <h2 class="text-[22px] sm:text-[26px] md:text-[28px] font-black text-[#061A3E] leading-snug mb-3.5 group-hover:text-[#1B5FD9] transition-colors">
                {{ featuredHeadline.title }}
              </h2>
              <p class="text-[15px] text-[#5A6B8C] leading-relaxed mb-6">
                {{ featuredHeadline.summary }}
              </p>

              <!-- Tags -->
              <div class="flex flex-wrap gap-1.5 mb-6">
                <span 
                  v-for="tag in featuredHeadline.tags" 
                  :key="tag" 
                  class="text-[11.5px] font-bold text-[#5A6B8C] bg-[#F1F5F9] py-1 px-2.5 rounded-md"
                >
                  #{{ tag }}
                </span>
              </div>
            </div>

            <div class="flex items-center justify-between pt-4 border-t border-[#EEF3FA]">
              <div class="flex items-center gap-2 text-[14.5px] font-extrabold text-[#1B5FD9] group-hover:translate-x-1 transition-transform">
                <span>Baca Selengkapnya</span>
                <svg class="w-4 h-4 stroke-current stroke-[2.5] fill-none" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
              </div>
              <span class="text-[12.5px] font-bold text-[#8FA6CC]">Klik untuk membaca artikel</span>
            </div>
          </div>
        </div>

        <!-- 3.B. EMPTY STATE (Bila tidak ada artikel sesuai filter/search) -->
        <div 
          v-if="filteredArticles.length === 0" 
          class="bg-white border border-[#E2ECF8] rounded-[24px] p-12 text-center max-w-lg mx-auto shadow-sm my-8"
        >
          <div class="w-16 h-16 rounded-2xl bg-[#E8F0FE] text-[#1B5FD9] flex items-center justify-center mx-auto mb-4">
            <svg class="w-8 h-8 stroke-current stroke-[2] fill-none" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
          </div>
          <h3 class="text-[20px] font-black text-[#061A3E] mb-2">Artikel Tidak Ditemukan</h3>
          <p class="text-[14.5px] text-[#5A6B8C] leading-relaxed mb-6">
            Tidak ada berita atau artikel yang cocok dengan kata kunci atau filter yang Anda pilih. Silakan coba kata kunci lain.
          </p>
          <button 
            @click="clearFilters"
            class="inline-flex items-center gap-2 py-3 px-6 rounded-xl font-bold text-[14px] text-white bg-[#0A2A5C] hover:bg-[#1B5FD9] transition-all shadow-md"
          >
            <svg class="w-4 h-4 stroke-current stroke-[2] fill-none" viewBox="0 0 24 24"><path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
            Tampilkan Semua Artikel
          </button>
        </div>

        <!-- 3.C. 3-COLUMN NEWS GRID -->
        <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
          
          <div 
            v-for="article in paginatedArticles" 
            :key="article.id"
            @click="goDetail(article)"
            class="rv group bg-white border border-[#E2ECF8] rounded-[22px] overflow-hidden shadow-[0_4px_20px_rgba(10,42,92,0.05)] hover:shadow-[0_20px_40px_rgba(10,42,92,0.12)] hover:-translate-y-2 transition-all duration-300 flex flex-col justify-between cursor-pointer"
          >
            <div>
              <!-- Thumbnail -->
              <div class="relative h-[210px] overflow-hidden bg-[#0A2A5C]">
                <img 
                  :src="article.image" 
                  :alt="article.title" 
                  class="w-full h-full object-cover group-hover:scale-108 transition-transform duration-500"
                  loading="lazy"
                />
                <div class="absolute inset-0 bg-gradient-to-t from-[#061A3E]/80 via-transparent to-black/15"></div>
                
                <!-- Category Badge -->
                <span 
                  class="absolute top-3.5 left-3.5 inline-block text-[11px] font-black tracking-wider uppercase py-1.5 px-3 rounded-full shadow-sm backdrop-blur-md"
                  :class="[article.badgeBg, article.badgeText]"
                >
                  {{ article.categoryLabel }}
                </span>

                <!-- Reading time on thumbnail -->
                <span class="absolute bottom-3 right-3 text-[11px] font-bold text-white/90 bg-black/40 backdrop-blur-sm py-1 px-2.5 rounded-md flex items-center gap-1">
                  <svg class="w-3 h-3 stroke-current stroke-[2] fill-none" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                  {{ article.readTime }}
                </span>
              </div>

              <!-- Card Body -->
              <div class="p-6">
                <!-- Metadata -->
                <div class="flex items-center gap-1.5 text-[12px] text-[#8FA6CC] font-semibold mb-2.5">
                  <span>{{ article.date }}</span>
                  <span>·</span>
                  <span class="text-[#1B5FD9] font-bold truncate max-w-[140px]">{{ article.author }}</span>
                </div>

                <!-- Title -->
                <h3 class="text-[17.5px] font-black text-[#061A3E] leading-snug mb-2.5 group-hover:text-[#1B5FD9] transition-colors line-clamp-2">
                  {{ article.title }}
                </h3>

                <!-- Summary -->
                <p class="text-[14px] text-[#5A6B8C] leading-relaxed mb-4 line-clamp-3">
                  {{ article.summary }}
                </p>

                <!-- Tags -->
                <div class="flex flex-wrap gap-1">
                  <span 
                    v-for="tag in article.tags.slice(0, 2)" 
                    :key="tag" 
                    class="text-[11px] font-semibold text-[#5A6B8C] bg-[#F1F5F9] py-0.5 px-2 rounded"
                  >
                    #{{ tag }}
                  </span>
                  <span v-if="article.tags.length > 2" class="text-[11px] font-semibold text-[#8FA6CC] py-0.5 px-1">
                    +{{ article.tags.length - 2 }}
                  </span>
                </div>
              </div>
            </div>

            <!-- Card Action Footer -->
            <div class="px-6 pb-6 pt-3 border-t border-[#F1F5F9] flex items-center justify-between text-[13px] font-bold text-[#1B5FD9]">
              <span class="flex items-center gap-1.5 group-hover:translate-x-1 transition-transform">
                Baca Selengkapnya
                <svg class="w-3.5 h-3.5 stroke-current stroke-[2.2] fill-none" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
              </span>
              <span class="text-[11.5px] text-[#8FA6CC] font-medium flex items-center gap-1">
                <svg class="w-3 h-3 stroke-current stroke-[2] fill-none" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                {{ article.views }}
              </span>
            </div>
          </div>

        </div>

        <!-- 3.D. SMART PAGINATION -->
        <div v-if="totalPages > 1" class="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white border border-[#E2ECF8] rounded-[20px] p-4 sm:p-5 shadow-sm">
          <div class="text-[13.5px] text-[#5A6B8C] font-semibold text-center sm:text-left">
            Menampilkan <b class="text-[#061A3E]">{{ (currentPage - 1) * itemsPerPage + 1 }} - {{ Math.min(currentPage * itemsPerPage, filteredArticles.length) }}</b> dari <b class="text-[#061A3E]">{{ filteredArticles.length }}</b> artikel
          </div>

          <div class="flex items-center gap-1.5">
            <!-- Prev Button -->
            <button 
              @click="goToPage(currentPage - 1)" 
              :disabled="currentPage === 1"
              class="p-2.5 rounded-xl border font-bold text-[13px] flex items-center gap-1 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              :class="currentPage === 1 ? 'border-[#E2ECF8] text-[#8FA6CC]' : 'border-[#E2ECF8] text-[#0A2A5C] hover:border-[#1B5FD9] hover:text-[#1B5FD9] bg-[#F8FAFC] hover:bg-white'"
            >
              <svg class="w-4 h-4 stroke-current stroke-[2] fill-none" viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>
              <span class="hidden sm:inline">Sebelumnya</span>
            </button>

            <!-- Page Numbers -->
            <button 
              v-for="p in totalPages" 
              :key="p"
              @click="goToPage(p)"
              class="w-10 h-10 rounded-xl font-bold text-[13.5px] transition-all cursor-pointer border"
              :class="currentPage === p 
                ? 'bg-[#0A2A5C] text-white border-[#0A2A5C] shadow-sm' 
                : 'bg-[#F8FAFC] text-[#5A6B8C] border-[#E2ECF8] hover:border-[#1B5FD9] hover:text-[#1B5FD9] hover:bg-white'"
            >
              {{ p }}
            </button>

            <!-- Next Button -->
            <button 
              @click="goToPage(currentPage + 1)" 
              :disabled="currentPage === totalPages"
              class="p-2.5 rounded-xl border font-bold text-[13px] flex items-center gap-1 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              :class="currentPage === totalPages ? 'border-[#E2ECF8] text-[#8FA6CC]' : 'border-[#E2ECF8] text-[#0A2A5C] hover:border-[#1B5FD9] hover:text-[#1B5FD9] bg-[#F8FAFC] hover:bg-white'"
            >
              <span class="hidden sm:inline">Selanjutnya</span>
              <svg class="w-4 h-4 stroke-current stroke-[2] fill-none" viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
          </div>
        </div>

      </div>
    </section>


    <!-- ================================================================= -->
    <!-- 5. SECTION CTA PENDAFTARAN MURID BARU (Grounded Hero Student Cutout) -->
    <!-- ================================================================= -->
    <section class="py-[80px] bg-white border-t border-[#E3EAF7]">
      <div class="max-w-[1180px] mx-auto px-5 lg:px-6">
        
        <div class="bg-[radial-gradient(700px_400px_at_85%_100%,rgba(43,124,216,0.45),transparent_65%),linear-gradient(135deg,#0C2C61_0%,#0A2A5C_55%,#061A3E_100%)] text-white rounded-[24px] p-6 sm:p-8 md:px-12 md:pt-12 pb-0 shadow-[0_24px_60px_rgba(10,42,92,0.2)] grid grid-cols-1 lg:grid-cols-12 gap-8 items-end relative overflow-hidden">
          
          <!-- Background Deco -->
          <div class="absolute inset-0 opacity-10 bg-[radial-gradient(#ffffff_1.5px,transparent_1.5px)] [background-size:24px_24px] pointer-events-none"></div>

          <!-- Teks Kiri -->
          <div class="lg:col-span-7 relative z-10 pb-8 md:pb-12">
            <span class="inline-block text-[12px] font-extrabold tracking-[0.16em] text-[#FCD34D] uppercase mb-3">Penerimaan Murid Baru</span>
            <h2 class="text-[clamp(26px,4vw,40px)] font-black tracking-[-0.02em] leading-tight mb-4">
              Amankan kursimu.<br><span class="bg-gradient-to-r from-[#7DB9F5] to-[#FCD34D] bg-clip-text text-transparent">7 rombel</span>, 3 gelombang.
            </h2>
            <p class="text-[#C9D8F2] text-[15.5px] leading-relaxed mb-8 max-w-[500px]">
              SPMB 2027/2028 telah dibuka dengan biaya registrasi hanya <b class="text-white">Rp50.000</b>. Dapatkan kesempatan beasiswa tahfidz dan prestasi akademik/non-akademik.
            </p>

            <!-- Tombol Aksi -->
            <div class="flex flex-wrap items-center gap-4 mb-8">
              <NuxtLink 
                to="/smk/spmb" 
                class="inline-flex items-center gap-2 font-extrabold text-[15px] py-3.5 px-7 rounded-[14px] text-white bg-gradient-to-r from-[#F0B429] to-[#C98A12] shadow-[0_10px_24px_rgba(245,158,11,0.35)] hover:-translate-y-0.5 transition-all duration-150"
              >
                Daftar SPMB 2027/2028
                <svg class="w-4 h-4 stroke-current stroke-[2] fill-none" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
              </NuxtLink>

              <NuxtLink 
                to="/smk/kontak" 
                class="text-[#C9D8F2] hover:text-white font-bold text-[14.5px] underline underline-offset-4 transition-colors"
              >
                atau hubungi panitia
              </NuxtLink>
            </div>

            <!-- Proof Points -->
            <div class="flex flex-wrap items-center gap-5 text-[13px] font-bold text-[#A9BDDD]">
              <span class="inline-flex items-center gap-1.5">
                <svg class="w-4 h-4 text-[#4ADE80] stroke-current stroke-[2.5] fill-none" viewBox="0 0 24 24"><path d="M4.5 12.5l5 5L19.5 7"/></svg>
                Konsultasi jurusan gratis
              </span>
              <span class="inline-flex items-center gap-1.5">
                <svg class="w-4 h-4 text-[#4ADE80] stroke-current stroke-[2.5] fill-none" viewBox="0 0 24 24"><path d="M4.5 12.5l5 5L19.5 7"/></svg>
                Respon &lt; 1×24 jam
              </span>
            </div>
          </div>

          <!-- Visual Kanan: Foto Hero Siswa Cutout Grounded -->
          <div class="lg:col-span-5 relative z-10 flex justify-center lg:justify-end items-end self-end">
            <div class="relative w-full max-w-[380px] sm:max-w-[420px] lg:max-w-none flex justify-center items-end">
              <div class="absolute bottom-0 inset-x-0 h-[280px] bg-[radial-gradient(ellipse_at_bottom,rgba(43,124,216,0.45),transparent_70%)] pointer-events-none"></div>

              <div class="absolute top-6 -left-2 sm:left-4 bg-white/95 backdrop-blur-md text-[#0A2A5C] font-extrabold text-[12px] py-1.5 px-3 rounded-full shadow-[0_8px_20px_rgba(0,0,0,0.3)] border border-[#E3EAF7] flex items-center gap-1.5 z-10 hover:scale-105 transition-transform">
                <span class="w-2 h-2 rounded-full bg-[#10B981] animate-pulse"></span>
                Kuota 7 Rombel
              </div>

              <img 
                src="/asset/SMK/herosmk.webp" 
                alt="Siswa SMK IT Attaqwa 9" 
                class="relative z-0 w-full h-auto max-h-[340px] sm:max-h-[390px] lg:max-h-[440px] object-contain object-bottom block drop-shadow-[0_15px_30px_rgba(0,0,0,0.45)] select-none pointer-events-none"
                loading="lazy"
              />
            </div>
          </div>

        </div>

      </div>
    </section>

  </div>
</template>

<style scoped>
/* Hide scrollbar for category pills on mobile */
.no-scrollbar::-webkit-scrollbar {
  display: none;
}
.no-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
/* Isi artikel dari editor kaya admin (HTML) di modal pembaca */
.konten-isi p { line-height: 1.8; margin-bottom: 1rem; }
.konten-isi h2 { font-size: 1.3em; font-weight: 800; margin: 1.2em 0 .5em; line-height: 1.35; }
.konten-isi ul { list-style: disc; padding-left: 1.5em; margin-bottom: 1rem; }
.konten-isi a { color: #1B5FD9; text-decoration: underline; }
.konten-isi img { max-width: 100%; border-radius: 12px; }
.konten-isi pre { overflow: auto; border-radius: .75rem; background: #101828; padding: 1rem; color: #f8fafc; }
</style>
