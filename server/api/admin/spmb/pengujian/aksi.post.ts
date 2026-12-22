import { gerbangSuperadminPengujian, PESAN_SQL_0186, tabelPengujianAda } from '../../../../utils/spmbPengujian'
import { insertWaOutbox } from '../../../../utils/spmbFlow'
import { nomorWa62 } from '../../../../utils/spmbWaTemplate'
import { statusPengujian } from '../../../../../app/utils/spmbPengujianCore'

// POST /api/admin/spmb/pengujian/aksi { id, aksi: 'reset' | 'cabut' | 'ingatkan' }
// Reset: attempt baru, jawaban/skor/catatan attempt lama dibersihkan dari
// baris aktif (statistik hanya menghitung attempt berjalan).
// Ingatkan: WA lewat antrean wa_outbox existing ke nomor guru (teachers.phone),
// dedupe satu kali per hari per assignment; tanpa nomor = error bahasa manusia.
export default defineEventHandler(async (event) => {
  const { supabase, email } = await gerbangSuperadminPengujian(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const b = await readBody(event).catch(() => null) as Record<string, any> | null
  const id = typeof b?.id === 'string' ? b.id : ''
  const aksi = b?.aksi
  if (!id || !['reset', 'cabut', 'ingatkan'].includes(aksi)) throw createError({ statusCode: 400, statusMessage: 'Permintaan tidak valid.' })

  const { data: a, error } = await supabase.from('spmb_pengujian_assignment').select('*').eq('id', id).maybeSingle()
  if (!tabelPengujianAda(error)) throw createError({ statusCode: 409, statusMessage: PESAN_SQL_0186 })
  if (!a) throw createError({ statusCode: 404, statusMessage: 'Assignment tidak ditemukan.' })

  if (aksi === 'cabut') {
    const { error: e } = await supabase.from('spmb_pengujian_assignment').delete().eq('id', id)
    if (e) throw createError({ statusCode: 502, statusMessage: 'Assignment gagal dicabut.' })
    return { ok: true, pesan: `Assignment ${a.guru_nama} dicabut.` }
  }

  if (aksi === 'reset') {
    const { error: e } = await supabase.from('spmb_pengujian_assignment').update({
      attempt: (a.attempt || 1) + 1,
      status: 'belum',
      soal_ids: [],
      urutan_opsi: {},
      jawaban: {},
      tanda: [],
      mulai_at: null,
      selesai_at: null,
      skor: null,
      benar: null,
      total: null,
      catatan_guru: null,
      updated_at: new Date().toISOString()
    }).eq('id', id)
    if (e) throw createError({ statusCode: 502, statusMessage: 'Assignment gagal di-reset.' })
    return { ok: true, pesan: `Assignment ${a.guru_nama} di-reset; guru bisa mengerjakan ulang.` }
  }

  // ingatkan
  if (statusPengujian(a) === 'selesai') throw createError({ statusCode: 400, statusMessage: `${a.guru_nama} sudah selesai menguji, tidak perlu diingatkan.` })
  const { data: guru } = await supabase.from('teachers').select('name, phone').eq('id', a.guru_id).maybeSingle()
  const nomor = nomorWa62(guru?.phone || '')
  if (!nomor) throw createError({ statusCode: 400, statusMessage: `Nomor WA ${a.guru_nama} belum terisi di Data Guru & Staff, jadi pengingat WA tidak bisa dikirim. Isi nomornya dulu, lalu ingatkan lagi.` })
  const batasTeks = new Date(a.batas_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(':', '.')
  const isi = [
    `Assalamu'alaikum Bapak/Ibu ${a.guru_nama}.`,
    '',
    `Pengingat: Bapak/Ibu ditugaskan menguji Bank Soal SPMB ${a.jenjang} (pra-testing sebelum ujian calon siswa).`,
    `Batas selesai: ${batasTeks} WIB.`,
    'Silakan buka Portal Admin > Aplikasi > Tugas Pengujian SPMB, lalu kerjakan seperti calon siswa dan tandai soal yang terasa bermasalah.',
    '',
    'Terima kasih.'
  ].join('\n')
  const hariIni = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
  const { error: e } = await insertWaOutbox(supabase, {
    reg_id: `guru:${a.guru_id}`,
    jenjang: a.jenjang,
    status: 'Pengingat Pengujian Bank Soal',
    tujuan: nomor,
    isi,
    dedupe_key: `pengujian-guru:${a.id}:${hariIni}`,
    fungsi: 'tes',
    template_kunci: 'pengingat_pengujian_guru',
    sumber: 'pengujian-bank-soal',
    dikirim_oleh: email
  })
  if (e && (e as any).code === '23505') return { ok: true, pesan: `${a.guru_nama} sudah diingatkan hari ini; WA tidak dikirim dobel.` }
  if (e) throw createError({ statusCode: 502, statusMessage: 'Pengingat WA gagal masuk antrean. Coba lagi.' })
  return { ok: true, pesan: `Pengingat WA untuk ${a.guru_nama} masuk antrean kirim.` }
})
