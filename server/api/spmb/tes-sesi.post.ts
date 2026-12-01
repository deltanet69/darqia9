import { serverSupabaseServiceRole } from '#supabase/server'
import { klaimSesi, tokenCocok } from '../../utils/spmbFlow'

// POST /api/spmb/tes-sesi { id, token, sesi } — detak sesi tes (perpanjang kepemilikan sesi).
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const id = typeof b?.id === 'string' ? b.id.trim() : ''
  if (!id || id.length > 40 || typeof b?.sesi !== 'string' || b.sesi.length !== 36) throw createError({ statusCode: 400, statusMessage: 'Permintaan tidak valid.' })
  const admin = await serverSupabaseServiceRole(event)
  const { data: reg } = await admin.from('spmb_registrations').select('token_tes').eq('id', id).maybeSingle()
  if (!reg || !tokenCocok(b.token, reg.token_tes)) throw createError({ statusCode: 403, statusMessage: 'Token salah.' })
  if (!await klaimSesi(admin, id, b.sesi)) throw createError({ statusCode: 409, statusMessage: 'Sesi tidak aktif.' })
  return { ok: true }
})
