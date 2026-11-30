// Konten profil SPMB (brosur + persyaratan) per jenjang. Tabel dari migrasi 0108.
export const BUCKET_BROSUR = 'spmb-brosur'
export const MAKS_BROSUR = 10 * 1024 * 1024
export const TIPE_BROSUR = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']

export type Syarat = { judul: string; keterangan: string }

export const galatTabelSpmbKonten = (error: any) =>
  /website_spmb_konten/i.test(String(error?.message || '')) && (error?.code === '42P01' || error?.code === 'PGRST205')

export const galatMigrasiSpmbKonten = () => createError({
  statusCode: 503,
  statusMessage: 'Tabel konten SPMB belum ada. Jalankan migrasi 0108_website_spmb_konten.sql di Supabase terlebih dahulu.'
})

export const bentukSpmbKonten = (supabase: any, row: any) => ({
  brosur: row?.brosur_path
    ? { url: supabase.storage.from(BUCKET_BROSUR).getPublicUrl(row.brosur_path).data.publicUrl, nama: row.brosur_nama || 'Brosur SPMB' }
    : null,
  persyaratan: Array.isArray(row?.persyaratan) ? (row.persyaratan as Syarat[]) : null
})
