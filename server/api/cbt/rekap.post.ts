import { argumenSiswa, bacaBodySiswa, rpcSiswa } from '../../utils/cbtSiswa'

// Rekap siswa hanya tanda keikutsertaan: field nilai dibuang di server agar tidak pernah
// sampai ke aplikasi siswa, apa pun yang dikembalikan RPC database.
export default defineEventHandler(async (event) => {
  const b = await bacaBodySiswa(event)
  const data = await rpcSiswa(event, 'cbt_siswa_rekap', argumenSiswa(b), b)
  if (!Array.isArray(data)) return data
  return data.map((row: any) => {
    if (!row || typeof row !== 'object') return row
    const { nilai: _nilai, menunggu: _menunggu, benar: _benar, salah: _salah, skor: _skor, ...bersih } = row
    return bersih
  })
})
