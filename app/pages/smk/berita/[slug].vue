<script setup lang="ts">
// Halaman detail berita & artikel SMK (utuh, bukan popup).
// Data dari endpoint publik yang sama dengan Admin Portal:
// GET /api/konten/berita/[slug]?jenjang=smk (membuka halaman ini juga
// menaikkan tayangan REAL untuk Admin Portal di server).
import { petakanArtikelPublik, type ArtikelPublik } from '~/composables/useBeritaPublik'

definePageMeta({ layout: 'smk', headerSolid: true })

const route = useRoute()
const slug = String(route.params.slug || '')

const { data: detail } = await useFetch<{ berita?: any }>(`/api/konten/berita/${encodeURIComponent(slug)}`, {
  query: { jenjang: 'smk' }
})
if (!detail.value?.berita) {
  throw createError({ statusCode: 404, statusMessage: 'Berita tidak ditemukan.' })
}
const artikel = petakanArtikelPublik(detail.value.berita, 'smk')

const { data: daftar } = await useFetch<{ berita?: any[] }>('/api/konten/berita', {
  query: { jenjang: 'smk' },
  default: () => ({ berita: [] as any[] })
})
const terkait: ArtikelPublik[] = (daftar.value?.berita || [])
  .map((b: any) => petakanArtikelPublik(b, 'smk'))
  .filter((a: ArtikelPublik) => a.slug !== slug)
  .slice(0, 3)

useHead({
  title: `${artikel.title} — SMK IT Attaqwa 9`,
  meta: [{ name: 'description', content: artikel.summary || artikel.title }]
})
</script>

<template>
  <BeritaDetailPublik jenjang="smk" :artikel="artikel" :terkait="terkait" />
</template>
