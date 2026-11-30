import { bukaUji, galat } from '../../utils/cbtUji'

// Tiket magic link agar aplikasi CBT (WebView) bisa masuk dengan akun guru yang sedang login di web.
export default defineEventHandler(async (event) => {
  const ctx = await bukaUji(event)
  if (!ctx.email) throw galat(400, 'Akun tidak memiliki email.')
  const { data, error } = await ctx.db.auth.admin.generateLink({ type: 'magiclink', email: ctx.email })
  const tiket = data?.properties?.hashed_token
  if (error || !tiket) throw galat(502, 'Tiket masuk gagal dibuat.')
  return { tiket }
})
