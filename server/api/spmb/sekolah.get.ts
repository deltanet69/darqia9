import { cariSekolah, muatSekolah } from '../../utils/spmbReferensi'

// GET /api/spmb/sekolah?q=&untuk=smp|smk — saran sekolah asal formulir SPMB.
// Semua kata pencarian harus cocok dengan nama (atau NPSN/NSM persis); maksimal 15 hasil.
export default defineEventHandler(async (event) => {
  const q = getQuery(event)
  const hasil = cariSekolah(await muatSekolah(), String(q.q || ''), String(q.untuk || ''))
  setResponseHeader(event, 'Cache-Control', 'public, max-age=3600')
  return hasil.map(({ _kata, _padat, _wil, ...s }) => s)
})
