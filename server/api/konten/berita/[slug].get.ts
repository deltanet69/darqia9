import { serverSupabaseServiceRole } from '#supabase/server'
import { keBentukPublik, normalisasiJenjang, sudahTayang, type BarisKonten } from '../../../../app/utils/kontenBerita'

// GET /api/konten/berita/:slug?jenjang=smp|smk — detail satu artikel yang
// sudah tayang untuk halaman detail publik /berita/[slug].
//
// Tayangan: setiap artikel dibuka, penghitung REAL `tayangan_asli` naik 1 —
// angka inilah yang dilihat Admin Portal (keBentukAdmin membaca kolom ini).
// Angka `views` yang tampil ke publik TIDAK diubah di sini: ia berisi angka
// tampilan publik (termasuk angka awal/seed) sesuai keputusan pemilik —
// website publik terlihat ramai, admin tetap memegang angka sebenarnya.
// Bila migrasi 0099 belum jalan (kolom belum ada), penghitungan dilewati
// diam-diam agar halaman detail publik tidak pernah error karenanya.
export default defineEventHandler(async (event) => {
  const slug = String(getRouterParam(event, 'slug') || '')
  const jenjang = normalisasiJenjang(getQuery(event).jenjang)
  if (!jenjang || !slug) {
    throw createError({ statusCode: 400, statusMessage: 'Parameter jenjang dan slug wajib ada.' })
  }

  let db: any
  try {
    db = serverSupabaseServiceRole(event)
  } catch {
    throw createError({ statusCode: 503, statusMessage: 'Layanan berita belum tersedia.' })
  }

  const { data, error } = await db
    .from('website_articles')
    .select('id, jenjang, judul, subjudul, slug, kategori, status, tanggal_terbit, tanggal_jadwal, penulis, penulis_peran, ringkasan, isi_html, gambar_url, featured, tags, kutipan_teks, kutipan_penulis, views, created_at')
    .eq('jenjang', jenjang.toUpperCase())
    .eq('slug', slug)
    .is('deleted_at', null)
    .maybeSingle()

  if (error) {
    console.error('[konten/berita detail] gagal memuat:', error.message)
    throw createError({ statusCode: 503, statusMessage: 'Berita gagal dimuat.' })
  }
  const baris = data as BarisKonten | null
  if (!baris || !sudahTayang(baris.status, baris.tanggal_jadwal)) {
    throw createError({ statusCode: 404, statusMessage: 'Berita tidak ditemukan.' })
  }

  // Naikkan tayangan REAL (untuk Admin Portal). Kegagalan diabaikan:
  // kolom tayangan_asli mungkin belum ada sebelum migrasi 0099 dijalankan.
  try {
    const { data: t } = await db
      .from('website_articles')
      .select('tayangan_asli')
      .eq('id', baris.id)
      .maybeSingle()
    if (t && typeof t.tayangan_asli === 'number') {
      await db
        .from('website_articles')
        .update({ tayangan_asli: t.tayangan_asli + 1 })
        .eq('id', baris.id)
    }
  } catch {
    // abaikan — penghitungan real mulai bekerja setelah migrasi 0099
  }

  return { berita: keBentukPublik(baris) }
})
