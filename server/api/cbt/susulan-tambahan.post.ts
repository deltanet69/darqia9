import { argumenSiswa, bacaBodySiswa, rpcSiswa } from '../../utils/cbtSiswa'

// Slot Ujian Susulan Tambahan untuk siswa ini (0157): 1 RPC kecil, hanya slot
// jenjangnya + status ujian siswa itu sendiri per mapel panitia. Sebelum 0157
// jalan, kembalikan kosong agar jadwal siswa tetap normal.
export default defineEventHandler(async (event) => {
  const b = await bacaBodySiswa(event)
  try {
    return await rpcSiswa(event, 'cbt_siswa_susulan_tambahan', argumenSiswa(b), b)
  } catch (e: any) {
    if (e?.statusCode === 503) return []
    throw e
  }
})
