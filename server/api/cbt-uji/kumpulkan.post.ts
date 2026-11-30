import { ringkasUji, type SoalDinilai } from '../../../app/utils/cbtUji'
import { nilaiEsai, type EsaiDinilai } from '../../utils/cbtNilaiEsai'
import { bukaUji, galat, galatDb, gabungJawabanUji, penugasanUji, type KonteksUji, type SesiBaris } from '../../utils/cbtUji'

const kirim = (hasil: any, sesiId: string) => {
  const { soal: _soal, ...ringkasan } = hasil || {}
  return { selesai: true, ...ringkasan, sesiId }
}

// Nilai otomatis di database -> esai dinilai AI -> ringkasan disimpan. Aman diulang: rpc tidak mengubah data,
// dan penyimpanan hanya berlaku bila hasil masih kosong (pemenang pertama yang dipakai).
async function nilaiDanSimpan(event: any, ctx: KonteksUji, sesiId: string) {
  const { data: nilai, error } = await ctx.db.rpc('uji_bank_nilai', { p_sesi: sesiId })
  galatDb(error, 'Penilaian pengujian gagal.')
  const esai = (Array.isArray(nilai?.esai) ? nilai.esai : []) as EsaiDinilai[]
  const skorEsai = esai.length ? await nilaiEsai(esai, useRuntimeConfig(event)) : []
  const { ringkasan, soal } = ringkasUji((nilai?.soal || []) as SoalDinilai[], skorEsai, Number(nilai?.bobot) || 0)
  const { error: e2 } = await ctx.db.from('uji_bank_sesi').update({ hasil: { ...ringkasan, soal } }).eq('id', sesiId).is('hasil', null)
  galatDb(e2)
  const { data: akhir, error: e3 } = await ctx.db.from('uji_bank_sesi').select('hasil').eq('id', sesiId).maybeSingle()
  galatDb(e3)
  return kirim(akhir?.hasil, sesiId)
}

export default defineEventHandler(async (event) => {
  const ctx = await bukaUji(event)
  const p = await penugasanUji(ctx)
  const { data, error } = await ctx.db.from('uji_bank_sesi').select('*').eq('penguji_id', p.id).order('created_at', { ascending: false }).limit(1).maybeSingle()
  galatDb(error)
  const s = data as SesiBaris | null
  if (!s) throw galat(404, 'Atur pengujian terlebih dahulu.')
  if (s.dikumpulkan) return s.hasil ? kirim(s.hasil, s.id) : await nilaiDanSimpan(event, ctx, s.id)

  // Klaim atomik: hanya satu permintaan yang menutup sesi; yang kalah ikut menilai (hasil tersimpan sekali).
  const sekarang = new Date().toISOString()
  const { error: e2 } = await ctx.db.from('uji_bank_sesi')
    .update({ jawaban: gabungJawabanUji(s, ctx.body.jawaban), dikumpulkan: sekarang, mulai_pada: s.mulai_pada ?? sekarang })
    .eq('id', s.id).is('dikumpulkan', null)
  galatDb(e2)
  return await nilaiDanSimpan(event, ctx, s.id)
})
