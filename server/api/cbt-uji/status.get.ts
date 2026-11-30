import { galat, galatDb, SUMBER_UJI } from '../../utils/cbtUji'
import { klienService } from '../../utils/cbtSiswa'
import { wajibStaf } from '../../utils/wajibStaf'
import { statusUjiBank } from '../../../app/utils/cbtUji'

// Status uji per bank untuk daftar bank soal: { [bankId]: { penguji, sudah } }. Hanya angka, tanpa data penguji.
export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const source = String(getQuery(event).source || '')
  if (!(SUMBER_UJI as readonly string[]).includes(source)) throw galat(400, 'Sumber bank soal tidak valid.')
  const { data, error } = await klienService(event).from('uji_bank_penguji')
    .select('bank_id, uji_bank_sesi(dikumpulkan)').eq('source', source).limit(5000)
  galatDb(error)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return statusUjiBank((data || []) as any)
})
