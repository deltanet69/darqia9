import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'
import { jenjangKeyDariJenjang, ringkasRiwayatWa } from '../../../../utils/spmbFlow'

// GET /api/admin/spmb/flow/data
// Satu paket data alur SPMB untuk panel admin (Langkah 2–5):
// gelombang, template WA, bank soal, hasil tes, wawancara, kolom alur
// pendaftaran, dan ringkasan riwayat WA dari wa_outbox.
export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const admin = await serverSupabaseServiceRole(event)

  const cek = await admin.from('spmb_gelombang').select('gelombang').limit(1)
  if (cek.error) {
    // Migrasi 0110 belum dijalankan: UI menampilkan petunjuk, bukan error.
    return { siap: false, pesan: 'Tabel alur SPMB belum ada. Jalankan migrasi 0110_spmb_alur_tes.sql di Supabase terlebih dahulu.' }
  }

  const [gel, tpl, sets, soal, tes, waw, regs, outbox] = await Promise.all([
    admin.from('spmb_gelombang').select('*').order('gelombang'),
    admin.from('spmb_wa_templates').select('*').order('nama'),
    admin.from('spmb_set_soal').select('*').order('created_at'),
    admin.from('spmb_soal').select('*').order('urutan'),
    admin.from('spmb_tes').select('reg_id, set_id, skor, benar, total, submitted_at'),
    admin.from('spmb_wawancara').select('reg_id, status, skor, catatan, updated_at'),
    admin.from('spmb_registrations').select('id, jenjang, gelombang, keputusan_tes, student_id, ditempatkan_at, kelas, nis').is('deleted_at', null),
    admin.from('wa_outbox').select('reg_id, jenjang, status, keadaan, tujuan, galat, terkirim_at, dibuat_at').order('dibuat_at', { ascending: false }).limit(5000)
  ])

  const setList = (sets.data || []).map((s: any) => ({
    ...s,
    soal: (soal.data || []).filter((q: any) => q.set_id === s.id)
  }))

  const tesMap: Record<string, unknown> = {}
  for (const t of tes.data || []) tesMap[(t as any).reg_id] = t
  const wawMap: Record<string, unknown> = {}
  for (const x of waw.data || []) wawMap[(x as any).reg_id] = x
  const alurMap: Record<string, unknown> = {}
  for (const r of regs.data || []) alurMap[(r as any).id] = r

  const outboxRows = (outbox.data || []) as any[]
  const riwayat = ringkasRiwayatWa(outboxRows)

  // Antrean WA terakhir per jenjang (panel antrean Langkah 2).
  const antrean: Record<'SMP' | 'SMK', unknown[]> = { SMP: [], SMK: [] }
  for (const o of outboxRows) {
    const r = alurMap[o.reg_id] as { jenjang?: string } | undefined
    const daftar = antrean[jenjangKeyDariJenjang(r?.jenjang || o.jenjang)]
    if (daftar.length < 40) daftar.push({ reg_id: o.reg_id, status: o.status, keadaan: o.keadaan, tujuan: o.tujuan, galat: o.galat, terkirim_at: o.terkirim_at, dibuat_at: o.dibuat_at })
  }

  return {
    siap: true,
    gelombang: gel.data || [],
    templates: tpl.data || [],
    sets: setList,
    tes: tesMap,
    wawancara: wawMap,
    alur: alurMap,
    riwayat,
    antrean
  }
})
