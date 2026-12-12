import { readFile, stat } from 'node:fs/promises'
import { gerbangAdminUsers } from '../../utils/adminUsersGate'

// Monitoring Database (Supabase self-hosted): data ditulis collector di VPS
// tiap 10 detik. Di produksi endpoint membaca file lokal; di dev (file sampel
// basi/tidak ada) endpoint mengambil file yang sama dari VPS lewat HTTPS
// dengan secret key sebagai Bearer (nginx menolak tanpa key yang cocok).
export default defineEventHandler(async (event) => {
  await gerbangAdminUsers(event, 'lihat', 'Monitoring Database')
  const kandidat = [
    process.env.MONITORING_DB_FILE,
    '/srv/darqia/monitoring-db.json',
    'monitoring-db.json'
  ].filter(Boolean) as string[]
  let basi: any = null
  for (const berkas of kandidat) {
    try {
      const info = await stat(berkas)
      const isi = JSON.parse(await readFile(berkas, 'utf8'))
      if (Date.now() - info.mtimeMs <= 60000) return { tersedia: true, ...isi }
      basi = basi || isi
    } catch { /* coba kandidat berikutnya */ }
  }
  const secret = process.env.NUXT_SUPABASE_SECRET_KEY
  if (secret) {
    try {
      const data: any = await $fetch(`https://db.darqiaattaqwa.sch.id/monitoring-db.json?t=${Date.now()}`, {
        headers: { Authorization: `Bearer ${secret}` },
        timeout: 8000
      })
      if (data?.db) return { tersedia: true, ...data }
    } catch { /* VPS tidak terjangkau */ }
  }
  if (basi) return { tersedia: true, ...basi }
  return { tersedia: false }
})
