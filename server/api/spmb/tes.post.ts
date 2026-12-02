import { serverSupabaseServiceRole } from '#supabase/server'
import { ambilGelombang, jendelaTes, bankSoalJenjang, soalSiswa, tokenCocok, klaimSesi, GALAT_SESI_AKTIF, jenjangKeyDariJenjang } from '../../utils/spmbFlow'

// POST /api/spmb/tes { id, token, sesi, jawaban: { [soalId]: 0..3 (indeks pilihan ASLI) } }
// Kirim jawaban tes: token & jendela diperiksa ulang di server, skor dihitung
// di server, hasil tersimpan satu kali per pendaftar.
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const id = typeof b?.id === 'string' ? b.id.trim() : ''
  const jawaban = (b?.jawaban && typeof b.jawaban === 'object' && !Array.isArray(b.jawaban) ? b.jawaban : {}) as Record<string, unknown>
  if (!id || id.length > 40) throw createError({ statusCode: 400, statusMessage: 'Link tes tidak valid.' })

  const admin = await serverSupabaseServiceRole(event)
  const { data: reg } = await admin.from('spmb_registrations')
    .select('id, jenjang, gelombang, token_tes').eq('id', id).maybeSingle()
  if (!reg) throw createError({ statusCode: 404, statusMessage: 'Data pendaftaran tidak ditemukan.' })
  if (!tokenCocok(b?.token, reg.token_tes)) throw createError({ statusCode: 403, statusMessage: 'Token salah.' })

  // Kirim jawaban wajib membawa sesi sendiri; tanpa sesi tidak boleh membuka sesi baru.
  const sesi = typeof b?.sesi === 'string' && b.sesi.length === 36 ? b.sesi : ''
  if (!sesi || !await klaimSesi(admin, id, sesi)) {
    throw createError({ statusCode: 409, statusMessage: GALAT_SESI_AKTIF })
  }

  const { data: sudah } = await admin.from('spmb_tes').select('reg_id').eq('reg_id', id).maybeSingle()
  if (sudah) return { ok: false, keadaan: 'sudah' as const }

  const gel = await ambilGelombang(admin, reg.gelombang || 1)
  const jendela = gel ? jendelaTes(gel) : null
  if (!gel || !jendela) throw createError({ statusCode: 400, statusMessage: 'Jadwal tes belum diatur panitia.' })
  const sekarang = new Date()
  // Soal hanya terbuka saat jam tes sudah mulai.
  if (sekarang < jendela.mulai || sekarang > jendela.tutup) {
    return { ok: false, keadaan: 'di_luar_jendela' as const }
  }
  const bank = await bankSoalJenjang(admin, jenjangKeyDariJenjang(reg.jenjang))
  const soal = bank.length ? await soalSiswa(admin, reg, gel, bank) : []
  if (!soal.length) throw createError({ statusCode: 400, statusMessage: 'Soal belum tersedia.' })

  const benar = soal.filter(q => jawaban[q.id] === q.kunci).length
  const skor = Math.round((benar / soal.length) * 100)
  const baris = { reg_id: id, set_id: null, skor, benar, total: soal.length, jawaban }
  let { error } = await admin.from('spmb_tes').insert({ ...baris, soal })
  // Kolom `soal` (migrasi 0122) belum ada: jawaban siswa tetap harus tersimpan, tanpa salinan soal.
  if (error && (error as { code?: string }).code !== '23505') ({ error } = await admin.from('spmb_tes').insert(baris))
  if (error) {
    if ((error as { code?: string }).code === '23505') return { ok: false, keadaan: 'sudah' as const }
    throw createError({ statusCode: 502, statusMessage: 'Jawaban gagal disimpan. Coba lagi.' })
  }
  return { ok: true, keadaan: 'terkirim' as const, skor, benar, total: soal.length }
})
