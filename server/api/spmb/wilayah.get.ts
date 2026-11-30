import { muatWilayah } from '../../utils/spmbReferensi'

// GET /api/spmb/wilayah — dropdown berjenjang alamat formulir SPMB.
//   (tanpa query)                         -> daftar provinsi
//   ?provinsi=                            -> daftar kabupaten/kota
//   ?provinsi=&kabupaten_kota=            -> daftar kecamatan
//   ?provinsi=&kabupaten_kota=&kecamatan= -> daftar desa/kelurahan + kode pos
export default defineEventHandler(async (event) => {
  const q = getQuery(event)
  const prov = String(q.provinsi || '')
  const kab = String(q.kabupaten_kota || '')
  const kec = String(q.kecamatan || '')
  const rows = await muatWilayah()
  setResponseHeader(event, 'Cache-Control', 'public, max-age=86400')

  const unik = (arr: string[]) => [...new Set(arr)]
  if (!prov) return unik(rows.map(r => r.provinsi))
  const diProv = rows.filter(r => r.provinsi === prov)
  if (!kab) return unik(diProv.map(r => r.kabupaten_kota))
  const diKab = diProv.filter(r => r.kabupaten_kota === kab)
  if (!kec) return unik(diKab.map(r => r.kecamatan))
  return diKab.filter(r => r.kecamatan === kec).map(r => ({ nama: r.desa_kelurahan, kode_pos: r.kode_pos }))
})
