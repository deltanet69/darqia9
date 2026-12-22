import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'
import { antrikanWaFlow, renderTemplateFlow, type BarisGelombang, type BarisRegFlow } from '../../../../utils/spmbFlow'
import { fungsiWaDariLabel } from '../../../../../app/utils/spmbFlowCore'
import { KUNCI_TPL_LUNAS, KUNCI_TPL_PENGINGAT, KUNCI_TPL_TAGIHAN, setinganTahapAwalLengkap } from '../../../../../app/utils/spmbTahapAwalCore'
import { ambilSetinganTahapAwal, konteksTahapAwal, variabelTahapAwal } from '../../../../utils/spmbTahapAwal'

// POST /api/admin/spmb/flow/wa-broadcast
// Kirim satu template WA (buatan admin / sistem) ke banyak pendaftar sekaligus.
// Pesan masuk antrean wa_outbox; worker mengirimnya satu per satu dengan
// jeda acak anti-ban. Tag {nama_wali} dkk. diisi dari data tiap pendaftar.
export default defineEventHandler(async (event) => {
  const claims = await wajibStaf(event)
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const regIds = Array.isArray(b?.regIds) ? (b.regIds as unknown[]).filter(x => typeof x === 'string') as string[] : []
  if (!regIds.length) throw createError({ statusCode: 400, statusMessage: 'Pilih minimal satu penerima.' })
  if (regIds.length > 500) throw createError({ statusCode: 400, statusMessage: 'Maksimal 500 penerima sekali kirim.' })

  const admin = await serverSupabaseServiceRole(event)
  let tplQ = admin.from('spmb_wa_templates').select('*')
  tplQ = typeof b?.templateId === 'string' && b.templateId
    ? tplQ.eq('id', b.templateId)
    : tplQ.eq('kunci', String(b?.kunci || ''))
  const { data: tpl } = await tplQ.maybeSingle()
  if (!tpl) throw createError({ statusCode: 404, statusMessage: 'Template tidak ditemukan. Jalankan migrasi 0110 bila template sistem belum ada.' })

  // Kata sandi dibuat per orang tua saat kirim akses (Langkah 5), jadi template ini tidak boleh disiarkan massal.
  if ((tpl as { kunci?: string | null }).kunci === 'akses_portal' || (tpl as { kunci?: string | null }).kunci === KUNCI_TPL_LUNAS) {
    throw createError({ statusCode: 400, statusMessage: 'Template Akses Portal / Lunas Tahap Awal dikirim lewat tombol Kirim Akses via WA di Langkah 5, bukan lewat kirim massal.' })
  }

  const { data: regs } = await admin.from('spmb_registrations')
    .select('id, jenjang, jurusan, s_nama, o_nama, o_hp, status, gelombang, keputusan_tes, student_id, ditempatkan_at')
    .in('id', regIds)
  const { data: gels } = await admin.from('spmb_gelombang').select('*')
  const gelMap = new Map<number, BarisGelombang>((gels || []).map((g: any) => [g.gelombang, g]))

  const { data: tesRows } = await admin.from('spmb_tes').select('reg_id, skor').in('reg_id', regIds)
  const skorMap = new Map<string, number>((tesRows || []).map((t: any) => [t.reg_id, t.skor]))

  // Variabel Pembayaran Tahap Awal diisi dari setingan + keuangan tiap calon.
  // Template tagihan/pengingat ditahan bila setingan belum lengkap agar tidak
  // ada pesan berisi nominal/cara bayar kosong yang terkirim ke wali.
  const setingan = await ambilSetinganTahapAwal(admin)
  const kunciTpl = (tpl as { kunci?: string | null }).kunci
  if ((kunciTpl === KUNCI_TPL_TAGIHAN || kunciTpl === KUNCI_TPL_PENGINGAT) && !setinganTahapAwalLengkap(setingan).lengkap) {
    throw createError({ statusCode: 400, statusMessage: 'Setingan Pembayaran Tahap Awal belum lengkap. Lengkapi nominal dan cara pembayaran di Notifikasi WA → Setingan Tahap Awal dulu.' })
  }
  const konteks = await konteksTahapAwal(admin, (regs || []) as any[], setingan)

  const batch = Date.now().toString(36)
  const kunciLabel = (tpl as any).kunci || (tpl as any).id
  const hasil = { diantrikan: 0, sudahAntre: 0, tanpaNomor: 0, gagal: 0, tidakDitemukan: 0 }
  for (const id of regIds) {
    const r = (regs || []).find((x: any) => x.id === id) as BarisRegFlow | undefined
    if (!r) { hasil.tidakDitemukan++; continue }
    const isi = renderTemplateFlow((tpl as any).isi, r, gelMap.get(r.gelombang || 1) || null, { skor: skorMap.get(r.id) ?? null, variabel: variabelTahapAwal(konteks[r.id]) })
    // Lampiran gambar mengikuti template-nya:
    // - Bukti Pendaftaran: PNG bukti (PDF cadangan pendaftar lama).
    // - Kirim Link Tes: PNG kartu tes yang baru dirender browser admin sebelum kirim,
    //   agar orang tua punya NISN + token + QR tanpa harus mencari-cari. Bila kartu
    //   gagal dibuat, pesan tetap terkirim sebagai teks + link seperti sebelumnya.
    let lampiran: string | null = null
    if ((tpl as any).kunci === 'bukti_pendaftaran') {
      const { data: ada } = await admin.storage.from('spmb-bukti').list(r.id, { search: 'bukti-pendaftaran' })
      if (ada?.some((f: any) => f.name === 'bukti-pendaftaran.png')) lampiran = `${r.id}/bukti-pendaftaran.png`
      else if (ada?.some((f: any) => f.name === 'bukti-pendaftaran.pdf')) lampiran = `${r.id}/bukti-pendaftaran.pdf`
    } else if ((tpl as any).kunci === 'linktes') {
      // Tanpa cek list storage per penerima (N panggilan berurutan saat kirim massal):
      // path kartu tetap, worker yang mengunduh dan jatuh ke teks saja bila berkas tidak ada.
      lampiran = `${r.id}/kartu-tes.png`
    }
    const petakan = fungsiWaDariLabel((tpl as any).nama, kunciLabel)
    const keadaan = await antrikanWaFlow(admin, r, (tpl as any).nama, isi, `${r.id}:bc:${kunciLabel}:${batch}`, lampiran, {
      fungsi: petakan.fungsi, templateKunci: petakan.templateKunci, sumber: 'admin',
      batchId: `bc-${batch}`, dikirimOleh: claims?.email || claims?.user_metadata?.name || null
    })
    if (keadaan === 'antre') hasil.diantrikan++
    else if (keadaan === 'sudah_antre') hasil.sudahAntre++
    else if (keadaan === 'tanpa_nomor') hasil.tanpaNomor++
    else hasil.gagal++
  }
  return { ok: true, ...hasil }
})
