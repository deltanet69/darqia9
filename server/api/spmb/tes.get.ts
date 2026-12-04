import { serverSupabaseServiceRole } from '#supabase/server'
import { ambilGelombang, jendelaTes, bankSoalJenjang, soalSiswa, tokenCocok, klaimSesi, GALAT_SESI_AKTIF, jenjangKeyDariJenjang, fmtJadwalTes } from '../../utils/spmbFlow'
import { sidik, acakan, kocok } from '../../../app/utils/cbtAcak'
import { kelompokMapel } from '../../../app/utils/spmbFlowCore'

// GET /api/spmb/tes?id=<no-pendaftaran>   headers: x-token-tes, x-sesi-tes
// Gerbang halaman tes publik. Tanpa token yang cocok (token ada di kartu tes)
// hanya 'butuh_token' yang dikembalikan. Dengan token: login dibuka 10 menit
// sebelum jadwal ('menunggu'), soal baru dikirim saat jam tes sudah mulai dan
// sebelum durasi habis. Soal dikirim TANPA kunci, per section mapel; urutan soal (dalam mapel) & pilihan diacak
// per siswa (deterministik dari nomor pendaftaran); penilaian di tes.post.
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const id = String(getQuery(event).id || '').trim()
  if (!id || id.length > 40) throw createError({ statusCode: 400, statusMessage: 'Link tes tidak valid.' })
  const token = getHeader(event, 'x-token-tes') || ''

  const admin = await serverSupabaseServiceRole(event)
  const { data: reg } = await admin.from('spmb_registrations')
    .select('id, s_nama, jenjang, gelombang, token_tes').eq('id', id).maybeSingle()
  if (!reg) throw createError({ statusCode: 404, statusMessage: 'Data pendaftaran tidak ditemukan.' })
  if (!token) return { keadaan: 'butuh_token' as const }
  if (!tokenCocok(token, reg.token_tes)) throw createError({ statusCode: 403, statusMessage: 'Token salah. Periksa token pada kartu tes.' })

  const key = jenjangKeyDariJenjang(reg.jenjang)
  const dasar = { id: reg.id, nama: reg.s_nama, jenjang: key }
  const { data: sudah } = await admin.from('spmb_tes').select('reg_id').eq('reg_id', id).maybeSingle()
  if (sudah) return { ...dasar, keadaan: 'sudah' as const }

  const gel = await ambilGelombang(admin, reg.gelombang || 1)
  const jendela = gel ? jendelaTes(gel) : null
  if (!gel || !jendela) return { ...dasar, keadaan: 'belum_diatur' as const }

  const sekarang = new Date()
  const jadwal = fmtJadwalTes(gel.tes_at)
  if (sekarang < jendela.buka) return { ...dasar, keadaan: 'belum_dibuka' as const, jadwal }
  if (sekarang > jendela.tutup) return { ...dasar, keadaan: 'berakhir' as const, jadwal }

  // Jendela login terbuka: hanya satu sesi aktif. Percobaan login kedua ditolak di perangkat yang mencoba;
  // sesi yang sedang tes tidak terganggu.
  const sesi = await klaimSesi(admin, reg.id, getHeader(event, 'x-sesi-tes') || null)
  if (!sesi) throw createError({ statusCode: 409, statusMessage: GALAT_SESI_AKTIF })
  if (sekarang < jendela.mulai) {
    return { ...dasar, keadaan: 'menunggu' as const, sesi, jadwal, mulaiDetik: Math.ceil((jendela.mulai.getTime() - sekarang.getTime()) / 1000) }
  }

  const bank = await bankSoalJenjang(admin, key)
  if (!bank.length) return { ...dasar, keadaan: 'belum_diatur' as const }
  const rnd = acakan(sidik(`${reg.id}|tes-spmb`))
  const dipilih = await soalSiswa(admin, reg, gel, bank)
  // Urutan diacak di dalam section mapel saja; section tetap berurutan (Matematika, Bahasa Indonesia, ...).
  const soal = kelompokMapel(dipilih).flatMap(([mapel, daftar]) => (gel.acak_soal === false ? daftar : kocok(daftar, rnd)).map((q) => {
    const urut = gel.acak_soal === false ? [0, 1, 2, 3] : kocok([0, 1, 2, 3], rnd)
    return { id: q.id, mapel, pertanyaan: q.pertanyaan, opsi: urut.map(i => q.opsi[i]), urut }
  }))
  return {
    ...dasar,
    keadaan: 'bisa' as const,
    sesi,
    soal,
    sisaDetik: Math.max(0, Math.floor((jendela.tutup.getTime() - sekarang.getTime()) / 1000)),
    jadwal
  }
})
