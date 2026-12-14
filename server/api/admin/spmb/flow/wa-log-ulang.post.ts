import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'
import { insertWaOutbox } from '../../../../utils/spmbFlow'
import { nomorWa62 } from '../../../../utils/spmbWaTemplate'
import { fungsiWaDariLabel } from '../../../../../app/utils/spmbFlowCore'

// POST /api/admin/spmb/flow/wa-log-ulang { id }
// Kirim ulang satu baris log WA yang gagal: baris BARU masuk antrean
// (sumber 'kirim-ulang', ulang_dari menunjuk baris gagalnya), catatan lama
// tidak ditimpa. Akses portal tidak boleh disalin (berisi kata sandi lama):
// arahkan ke Langkah 5 yang membuat kata sandi baru.
export default defineEventHandler(async (event) => {
  const claims = await wajibStaf(event)
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const id = Number(b?.id)
  if (!Number.isInteger(id) || id <= 0) throw createError({ statusCode: 400, statusMessage: 'ID log WA wajib diisi.' })

  const admin = await serverSupabaseServiceRole(event)
  const kolomDasar = 'id, reg_id, jenjang, status, tujuan, isi, keadaan, lampiran'
  let res = await admin.from('wa_outbox')
    .select(`${kolomDasar}, fungsi, template_kunci, batch_id`).eq('id', id).maybeSingle()
  if (res.error) res = await admin.from('wa_outbox').select(kolomDasar).eq('id', id).maybeSingle()
  const lama = res.data as any
  if (!lama) throw createError({ statusCode: 404, statusMessage: 'Baris log WA tidak ditemukan.' })
  if (lama.keadaan !== 'gagal') {
    throw createError({ statusCode: 400, statusMessage: 'Hanya pesan yang gagal yang bisa dikirim ulang dari log.' })
  }
  const petakan = fungsiWaDariLabel(lama.status, lama.template_kunci)
  const fungsi = lama.fungsi || petakan.fungsi
  if (fungsi === 'akses') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Akses portal tidak dikirim ulang dari log (kata sandi lama tidak disalin). Kirim ulang lewat Langkah 5 — kata sandi dibuat baru di sana.'
    })
  }
  if (!nomorWa62(lama.tujuan || '')) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Nomor tujuan pada log ini tidak valid. Perbaiki nomor WA wali di data pendaftar, lalu kirim ulang dari tombol asalnya.'
    })
  }

  const { error } = await insertWaOutbox(admin, {
    reg_id: lama.reg_id,
    jenjang: lama.jenjang,
    status: lama.status,
    tujuan: nomorWa62(lama.tujuan),
    isi: lama.isi,
    dedupe_key: `ulang:${lama.id}:${Date.now()}`,
    ...(lama.lampiran ? { lampiran: lama.lampiran } : {}),
    fungsi,
    template_kunci: lama.template_kunci || petakan.templateKunci,
    sumber: 'kirim-ulang',
    batch_id: null,
    dikirim_oleh: claims?.email || claims?.user_metadata?.name || null,
    ulang_dari: lama.id
  })
  if (error) throw createError({ statusCode: 502, statusMessage: 'Kirim ulang gagal dimasukkan ke antrean. Coba lagi.' })
  return {
    ok: true,
    pesan: `Pesan "${lama.status}" masuk antrean kirim ulang — terkirim bergiliran jeda 15–30 detik pukul 06.00–21.00 WIB.`
  }
})
