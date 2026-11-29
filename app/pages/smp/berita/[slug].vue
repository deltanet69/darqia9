<script setup lang="ts">
// Halaman detail berita & artikel SMP (utuh, bukan popup).
// Data dari endpoint publik yang sama dengan Admin Portal:
// GET /api/konten/berita/[slug]?jenjang=smp (membuka halaman ini juga
// menaikkan tayangan REAL untuk Admin Portal di server).
import { petakanArtikelPublik, type ArtikelPublik } from '~/composables/useBeritaPublik'

definePageMeta({ layout: 'smp', headerSolid: true })

const route = useRoute()
const slug = String(route.params.slug || '')

const { data: detail } = await useFetch<{ berita?: any }>(`/api/konten/berita/${encodeURIComponent(slug)}`, {
  query: { jenjang: 'smp' }
})
if (!detail.value?.berita) {
  throw createError({ statusCode: 404, statusMessage: 'Berita tidak ditemukan.' })
}
const artikel = petakanArtikelPublik(detail.value.berita, 'smp')

const { data: daftar } = await useFetch<{ berita?: any[] }>('/api/konten/berita', {
  query: { jenjang: 'smp' },
  default: () => ({ berita: [] as any[] })
})
const terkait: ArtikelPublik[] = (daftar.value?.berita || [])
  .map((b: any) => petakanArtikelPublik(b, 'smp'))
  .filter((a: ArtikelPublik) => a.slug !== slug)
  .slice(0, 3)

useHead({
  title: `${artikel.title} — SMP IT Bina Cendekia Assalam`,
  meta: [{ name: 'description', content: artikel.summary || artikel.title }]
})
</script>

<template>
  <BeritaDetailPublik jenjang="smp" :artikel="artikel" :terkait="terkait" />
</template>
