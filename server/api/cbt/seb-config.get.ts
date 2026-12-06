import { sajikanConfigSeb } from '../../utils/sebConfig'

// Tautan lama berbasis query (?ruang= / ?kelas=) tetap dilayani untuk unduhan manual.
// QR memakai rute berkas .seb tanpa query (seb-config/[jenis]/[file].get.ts) lewat skema sebs://.
export default defineEventHandler(async (event) => {
  const q = getQuery(event)
  const kelas = q.kelas !== undefined
  return sajikanConfigSeb(event, kelas, String((kelas ? q.kelas : q.ruang) ?? ''))
})
