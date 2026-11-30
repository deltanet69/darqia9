import { bukaUji, penugasanUji, sesiAktifUji } from '../../utils/cbtUji'

// Penguji adalah guru/staf: kode di layar cukup diketik ulang di klien. Kunci karena 3 pelanggaran tidak dibuka dari server.
export default defineEventHandler(async (event) => {
  const ctx = await bukaUji(event)
  const s = await sesiAktifUji(ctx, (await penugasanUji(ctx)).id)
  if (s && s.pelanggaran >= 3) return { ok: false, terkunci: true }
  return { ok: true }
})
