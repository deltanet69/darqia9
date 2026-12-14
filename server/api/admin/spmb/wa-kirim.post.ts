import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../utils/wajibStaf'
import { antrikanWaFlow, type BarisRegFlow } from '../../../utils/spmbFlow'
import { nomorWa62, renderWaSpmb, type BarisSpmb } from '../../../utils/spmbWaTemplate'
import { dalamJamKirim, slugWa } from '../../../../app/utils/spmbFlowCore'

// POST /api/admin/spmb/wa-kirim { id, ulang? }
// Notifikasi WhatsApp status pendaftaran ke nomor WA wali, lewat SATU
// antrean wa_outbox yang sama dengan notifikasi SPMB lain (worker mengirim
// bergiliran jeda 15-30 detik pukul 06.00-21.00 WIB) dan tercatat di
// Log & Antrean WA Langkah 2. Dua pemicu:
// - otomatis (ubah status): dedupe per pendaftaran+status+nomor, status yang
//   sama tidak dikirim dua kali ke nomor yang sama;
// - manual (tombol Kirim WA, ulang=true): kirim ulang, baris log baru.
export default defineEventHandler(async (event) => {
  const claims = await wajibStaf(event)
  const body = await readBody<{ id?: string, ulang?: boolean }>(event).catch(() => null)
  const id = String(body?.id || '').trim()
  if (!id) throw createError({ statusCode: 400, statusMessage: 'ID pendaftaran wajib diisi.' })
  const ulang = body?.ulang === true

  const admin = await serverSupabaseServiceRole(event)
  const { data, error } = await admin.from('spmb_registrations').select('*').eq('id', id).single()
  if (error || !data) throw createError({ statusCode: 404, statusMessage: 'Data pendaftaran tidak ditemukan di database.' })

  const r = data as BarisSpmb & { o_hp: string }
  const nomor = nomorWa62(r.o_hp)
  const dedupe = ulang
    ? `${r.id}:status:${slugWa(r.status)}:${nomor || 'tanpa-nomor'}:ulang:${Date.now()}`
    : `${r.id}:status:${slugWa(r.status)}:${nomor || 'tanpa-nomor'}`
  const keadaan = await antrikanWaFlow(
    admin,
    r as unknown as BarisRegFlow,
    r.status,
    renderWaSpmb(r),
    dedupe,
    null,
    {
      fungsi: 'status',
      templateKunci: `status:${slugWa(r.status)}`,
      sumber: ulang ? 'manual' : 'otomatis',
      dikirimOleh: claims?.email || claims?.user_metadata?.name || null
    }
  )

  if (keadaan === 'tanpa_nomor') {
    return {
      ok: false,
      keadaan: 'nomor_tidak_valid',
      pesan: `Nomor WA wali (${r.o_hp || 'kosong'}) tidak valid. Kegagalan ini tercatat di Log WA Langkah 2 — perbaiki nomornya lalu kirim ulang.`,
      tujuan: r.o_hp || ''
    }
  }
  if (keadaan === 'sudah_antre') {
    // Dedupe kena: laporkan keadaan baris yang sudah ada apa adanya.
    const { data: ada } = await admin.from('wa_outbox').select('keadaan').eq('dedupe_key', dedupe).maybeSingle()
    const k = (ada as { keadaan?: string } | null)?.keadaan
    if (k === 'terkirim') {
      return { ok: true, keadaan: 'sudah_terkirim', pesan: `Notifikasi status "${r.status}" untuk wali ${r.s_nama} sudah pernah terkirim ke nomor ini. Pakai tombol Kirim WA bila memang mau kirim ulang.`, tujuan: nomor }
    }
    if (k === 'gagal') {
      return { ok: false, keadaan: 'sudah_gagal', pesan: `Notifikasi status "${r.status}" untuk wali ${r.s_nama} pernah gagal terkirim. Kirim ulang lewat tombol Kirim WA atau dari Log WA Langkah 2.`, tujuan: nomor }
    }
    return { ok: true, keadaan: 'sudah_antre', pesan: `Notifikasi status "${r.status}" untuk wali ${r.s_nama} sudah ada di antrean WA dan akan terkirim bergiliran.`, tujuan: nomor }
  }
  if (keadaan !== 'antre') {
    return { ok: false, keadaan, pesan: 'Notifikasi WA gagal dimasukkan ke antrean. Coba lagi; bila berulang periksa worker WA.', tujuan: nomor }
  }
  const jadwal = dalamJamKirim()
    ? 'terkirim bergiliran satu per satu (jeda 15–30 detik, pukul 06.00–21.00 WIB)'
    : 'menunggu jam kirim 06.00–21.00 WIB, lalu terkirim bergiliran (jeda 15–30 detik)'
  return {
    ok: true,
    keadaan: 'antre',
    pesan: `Notifikasi WA status "${r.status}" masuk antrean untuk wali ${r.s_nama} — ${jadwal}. Pantau di Log & Antrean WA Langkah 2.`,
    tujuan: nomor
  }
})
