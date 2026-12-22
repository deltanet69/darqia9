import { guruDariSesi, susunSoalPengujian, soalAttemptPengujian, PESAN_SQL_0186, tabelPengujianAda } from '../../utils/spmbPengujian'
import {
  statusPengujian, bolehMulaiPengujian, sisaDetikPengujian,
  hitungSkorPengujian, saringJawabanPengujian, saringTandaPengujian, soalPublikGuru
} from '../../../app/utils/spmbPengujianCore'

// POST /api/spmb-pengujian/aksi { id, aksi: 'mulai'|'simpan'|'kumpul'|'catatan'|'review', jawaban?, tanda?, catatan? }
// Semua aksi memeriksa assignment milik guru sesi. Soal dikirim TANPA kunci;
// skoring + review kunci hanya sesudah kumpul, hanya untuk guru itu.
export default defineEventHandler(async (event) => {
  const { supabase, guru } = await guruDariSesi(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  if (!guru) throw createError({ statusCode: 403, statusMessage: 'Akun ini belum tertaut ke data guru.' })
  const b = await readBody(event).catch(() => null) as Record<string, any> | null
  const id = typeof b?.id === 'string' ? b.id : ''
  const aksi = b?.aksi
  if (!id || !['mulai', 'simpan', 'kumpul', 'catatan', 'review'].includes(aksi)) {
    throw createError({ statusCode: 400, statusMessage: 'Permintaan tidak valid.' })
  }

  const { data: a, error } = await supabase.from('spmb_pengujian_assignment')
    .select('*').eq('id', id).eq('guru_user_id', guru.user_id).maybeSingle()
  if (!tabelPengujianAda(error)) throw createError({ statusCode: 409, statusMessage: PESAN_SQL_0186 })
  if (!a) throw createError({ statusCode: 404, statusMessage: 'Tugas pengujian tidak ditemukan.' })
  const status = statusPengujian(a)
  const sekarang = new Date().toISOString()

  if (aksi === 'mulai') {
    if (status === 'selesai') throw createError({ statusCode: 400, statusMessage: 'Pengujian ini sudah selesai. Lihat review jawaban, atau minta Superadmin me-reset bila perlu mengulang.' })
    if (!bolehMulaiPengujian(a)) throw createError({ statusCode: 400, statusMessage: 'Batas waktu pengujian sudah lewat, tugas ini tidak bisa dimulai lagi. Hubungi Superadmin bila masih perlu menguji.' })
    let baris = a
    if (!Array.isArray(a.soal_ids) || !a.soal_ids.length) {
      const susun = await susunSoalPengujian(supabase, a)
      const { data: baru, error: e } = await supabase.from('spmb_pengujian_assignment').update({
        status: 'sedang',
        soal_ids: susun.soalIds,
        urutan_opsi: susun.urutanOpsi,
        mulai_at: a.mulai_at || sekarang,
        updated_at: sekarang
      }).eq('id', id).select('*').single()
      if (e) throw createError({ statusCode: 502, statusMessage: 'Pengujian gagal dimulai. Coba lagi.' })
      baris = baru
      return {
        ok: true, soal: susun.publik, jawaban: baris.jawaban || {}, tanda: baris.tanda || [],
        sisa_detik: sisaDetikPengujian(baris), durasi_menit: baris.durasi_menit, mode: baris.mode
      }
    }
    // Lanjutkan attempt yang sama: soal + urutan pilihan dari snapshot.
    const soalBank = await soalAttemptPengujian(supabase, a)
    return {
      ok: true,
      soal: soalBank.map(q => soalPublikGuru(q, (a.urutan_opsi?.[q.id] as number[]) || [0, 1, 2, 3])),
      jawaban: a.jawaban || {}, tanda: a.tanda || [],
      sisa_detik: sisaDetikPengujian(a), durasi_menit: a.durasi_menit, mode: a.mode
    }
  }

  if (aksi === 'simpan') {
    if (status !== 'sedang') throw createError({ statusCode: 400, statusMessage: 'Pengujian tidak sedang berjalan.' })
    const jawaban = saringJawabanPengujian(a.soal_ids || [], b?.jawaban)
    const tanda = saringTandaPengujian(a.soal_ids || [], b?.tanda)
    const { error: e } = await supabase.from('spmb_pengujian_assignment')
      .update({ jawaban, tanda, updated_at: sekarang }).eq('id', id)
    if (e) throw createError({ statusCode: 502, statusMessage: 'Jawaban gagal disimpan.' })
    return { ok: true }
  }

  if (aksi === 'kumpul') {
    if (status === 'selesai') throw createError({ statusCode: 400, statusMessage: 'Pengujian ini sudah dikumpulkan.' })
    if (status !== 'sedang' || !Array.isArray(a.soal_ids) || !a.soal_ids.length) {
      throw createError({ statusCode: 400, statusMessage: 'Pengujian belum dimulai.' })
    }
    const jawaban = saringJawabanPengujian(a.soal_ids, b?.jawaban)
    const tanda = saringTandaPengujian(a.soal_ids, b?.tanda)
    const soalBank = await soalAttemptPengujian(supabase, a)
    const hasil = hitungSkorPengujian(soalBank, jawaban)
    const { error: e } = await supabase.from('spmb_pengujian_assignment').update({
      status: 'selesai', jawaban, tanda,
      skor: hasil.skor, benar: hasil.benar, total: hasil.total,
      selesai_at: sekarang, updated_at: sekarang
    }).eq('id', id).eq('status', 'sedang')
    if (e) throw createError({ statusCode: 502, statusMessage: 'Jawaban gagal dikumpulkan. Coba lagi.' })
    return { ok: true, ...hasil, review: buatReview(a, soalBank, jawaban, tanda) }
  }

  if (aksi === 'catatan') {
    if (status !== 'selesai') throw createError({ statusCode: 400, statusMessage: 'Catatan dikirim sesudah pengujian selesai.' })
    const catatan = typeof b?.catatan === 'string' ? b.catatan.trim().slice(0, 4000) : ''
    const { error: e } = await supabase.from('spmb_pengujian_assignment')
      .update({ catatan_guru: catatan || null, updated_at: sekarang }).eq('id', id)
    if (e) throw createError({ statusCode: 502, statusMessage: 'Catatan gagal disimpan.' })
    return { ok: true, pesan: 'Catatan terkirim ke Superadmin.' }
  }

  // review: hanya sesudah selesai
  if (status !== 'selesai') throw createError({ statusCode: 400, statusMessage: 'Review jawaban tampil sesudah pengujian dikumpulkan.' })
  const soalBank = await soalAttemptPengujian(supabase, a)
  return {
    ok: true, skor: a.skor, benar: a.benar, total: a.total,
    catatan_guru: a.catatan_guru || '',
    review: buatReview(a, soalBank, a.jawaban || {}, a.tanda || [])
  }
})

function buatReview(a: any, soalBank: any[], jawaban: Record<string, number>, tanda: string[]) {
  const ditandai = new Set(tanda)
  return soalBank.map((q, i) => ({
    nomor: i + 1,
    id: q.id,
    mapel: q.mapel || 'Umum',
    pertanyaan: q.pertanyaan,
    opsi: q.opsi,
    kunci: q.kunci,
    jawaban_guru: jawaban[q.id] ?? null,
    benar: jawaban[q.id] === q.kunci,
    ditandai: ditandai.has(q.id)
  }))
}
