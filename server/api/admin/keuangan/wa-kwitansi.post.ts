import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../utils/wajibStaf'
import { kirimWaOpenwa } from '../../../utils/openwa'
import { nomorWa62 } from '../../../utils/spmbWaTemplate'

// Kirim PDF kwitansi pembayaran ke WA wali lewat gateway OpenWA yang sama dengan notifikasi SPMB.
// PDF dibuat di browser; nomor tujuan selalu diambil dari Data Induk, bukan dari browser.
const BATAS_PDF = 8 * 1024 * 1024 // base64 kwitansi satu lembar jauh di bawah ini

export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const body = await readBody<{ id?: string, pdf?: string }>(event)
  const id = String(body?.id || '').trim()
  const pdf = String(body?.pdf || '')
  if (!id) throw createError({ statusCode: 400, statusMessage: 'ID pembayaran wajib diisi.' })
  if (!pdf || pdf.length > BATAS_PDF || !pdf.startsWith('JVBER')) { // "%PDF" dalam base64
    throw createError({ statusCode: 400, statusMessage: 'File PDF kwitansi tidak valid.' })
  }

  const admin = await serverSupabaseServiceRole(event)
  const { data: b } = await admin.from('keuangan_pembayaran').select('nis, grade, no_kwitansi, nominal').eq('id', id).is('dihapus_pada', null).maybeSingle()
  if (!b) throw createError({ statusCode: 404, statusMessage: 'Pembayaran tidak ditemukan.' })
  const { data: s } = await admin.from('students').select('id, name, father_phone, mother_phone, phone').eq('grade', b.grade).eq('nis', b.nis).maybeSingle()
  let hp = s?.father_phone || s?.mother_phone || ''
  // Siswa SPMB: nomor ortu ada di student_parents (ayah → ibu → wali), bukan di kolom siswa.
  if (!hp && s?.id) {
    const { data: o } = await admin.from('student_parents').select('phone').eq('student_id', s.id).not('phone', 'is', null).order('relationship').limit(1)
    hp = o?.[0]?.phone || ''
  }
  hp ||= s?.phone || ''
  const nomor = nomorWa62(hp)
  if (!nomor) return { ok: false, keadaan: 'nomor_tidak_valid', pesan: `Nomor WA wali (${hp || 'kosong'}) tidak valid.` }

  const caption = `Assalamu'alaikum. Berikut kwitansi pembayaran ${s?.name || 'ananda'} (NIS ${b.nis}), No. ${b.no_kwitansi}, sebesar Rp ${Number(b.nominal).toLocaleString('id-ID')}. Terima kasih.`
  const nama = `Kwitansi-${String(b.no_kwitansi).replace(/[^\w-]+/g, '-')}.pdf`
  // Kirim ulang sengaja diizinkan (kunci unik per klik); klik ganda dicegah tombol di browser.
  const hasil = await kirimWaOpenwa(event, nomor, caption, `kwitansi:${id}:${Date.now()}`, { base64: pdf, filename: nama, mimetype: 'application/pdf' })
  return { ...hasil, tujuan: nomor }
})
