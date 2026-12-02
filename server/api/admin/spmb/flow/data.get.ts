import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'
import { jenjangKeyDariJenjang, ringkasRiwayatWa } from '../../../../utils/spmbFlow'
import { hitungSiswa, statusTahap1, type PaketKeuangan } from '../../../../../app/composables/keuanganCore'

// GET /api/admin/spmb/flow/data
// Satu paket data alur SPMB untuk panel admin (Langkah 2–5):
// gelombang, template WA, bank soal, hasil tes, wawancara, kolom alur
// pendaftaran, ringkasan riwayat WA dari wa_outbox, Kode Keuangan, dan keuangan
// Siswa SPMB (kode + status Tahap 1, rumus sama dengan modul Keuangan).
export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const admin = await serverSupabaseServiceRole(event)

  const cek = await admin.from('spmb_gelombang').select('gelombang').limit(1)
  if (cek.error) {
    // Migrasi 0110 belum dijalankan: UI menampilkan petunjuk, bukan error.
    return { siap: false, pesan: 'Tabel alur SPMB belum ada. Jalankan migrasi 0110_spmb_alur_tes.sql di Supabase terlebih dahulu.' }
  }

  const [gel, tpl, sets, soal, tes, waw, regs, outbox, paketRes] = await Promise.all([
    admin.from('spmb_gelombang').select('*').order('gelombang'),
    admin.from('spmb_wa_templates').select('*').order('nama'),
    admin.from('spmb_set_soal').select('*').order('created_at'),
    admin.from('spmb_soal').select('*').order('urutan'),
    admin.from('spmb_tes').select('reg_id, set_id, skor, benar, total, submitted_at'),
    admin.from('spmb_wawancara').select('reg_id, status, skor, skor_quran, skor_siswa, catatan, updated_at'),
    admin.from('spmb_registrations').select('id, jenjang, gelombang, keputusan_tes, student_id, ditempatkan_at, kelas, nis').is('deleted_at', null),
    admin.from('wa_outbox').select('reg_id, jenjang, status, keadaan, tujuan, galat, terkirim_at, dibuat_at').order('dibuat_at', { ascending: false }).limit(5000),
    admin.from('keuangan_paket').select('kode, nama, grade, nominal_1, nominal_2, nominal_3, nominal_akhir, aktif').order('kode')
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

  const paket: PaketKeuangan[] = (paketRes.data || []).map((p: any) => ({
    kode: p.kode, nama: p.nama, grade: p.grade, nominal: [p.nominal_1, p.nominal_2, p.nominal_3, p.nominal_akhir], aktif: p.aktif
  }))
  const keuangan = await keuanganSiswaSpmb(admin, (regs.data || []) as any[], paket)

  return {
    siap: true,
    gelombang: gel.data || [],
    templates: tpl.data || [],
    sets: setList,
    tes: tesMap,
    wawancara: wawMap,
    alur: alurMap,
    riwayat,
    antrean,
    paket: paket.map(p => ({ kode: p.kode, nama: p.nama, grade: p.grade, aktif: p.aktif })),
    keuangan
  }
})

// Per pendaftaran yang sudah jadi siswa: status siswa, NIS terkini, kode keuangan, dan status Tahap 1.
// Kueri per potongan 150 NIS agar URL tetap pendek dan rekap (maks. ~5 baris/siswa) di bawah batas 1000 baris.
async function keuanganSiswaSpmb(admin: any, regs: Array<{ id: string, student_id: string | null }>, paket: PaketKeuangan[]) {
  const hasil: Record<string, { status: string, nis: string, kode: string, tahap1: string }> = {}
  const ids = regs.map(r => r.student_id).filter(Boolean) as string[]
  if (!ids.length) return hasil
  const potong = <T>(arr: T[]) => Array.from({ length: Math.ceil(arr.length / 150) }, (_, i) => arr.slice(i * 150, i * 150 + 150))
  const siswa: any[] = []
  for (const bag of potong(ids)) siswa.push(...((await admin.from('students').select('id, nis, grade, student_status').in('id', bag)).data || []))
  const nisList = [...new Set(siswa.map(s => s.nis).filter(Boolean))] as string[]
  const tetap: any[] = []
  const rekap: any[] = []
  for (const bag of potong(nisList)) {
    const [t, r] = await Promise.all([
      admin.from('keuangan_siswa').select('grade, nis, kode, tambahan_1, tambahan_2, tambahan_3, tambahan_akhir').in('nis', bag),
      admin.from('keuangan_rekap').select('grade, nis, tingkat, dibayar, terarah').in('nis', bag)
    ])
    tetap.push(...(t.data || []))
    rekap.push(...(r.data || []))
  }
  const petaSiswa = new Map(siswa.map(s => [s.id, s]))
  const petaPaket = new Map(paket.map(p => [p.kode, p]))
  for (const r of regs) {
    const s = r.student_id ? petaSiswa.get(r.student_id) : null
    if (!s) continue
    const t = tetap.find(x => x.grade === s.grade && x.nis === s.nis)
    const h = hitungSiswa(t ? petaPaket.get(t.kode) : undefined, t ? [t.tambahan_1, t.tambahan_2, t.tambahan_3, t.tambahan_akhir] : [0, 0, 0, 0],
      rekap.filter(x => x.grade === s.grade && x.nis === s.nis).map(x => ({ nis: x.nis, tingkat: x.tingkat, dibayar: Number(x.dibayar), terarah: !!x.terarah })))
    hasil[r.id] = { status: s.student_status || '', nis: s.nis || '', kode: t?.kode || '', tahap1: t ? statusTahap1(h.per[0]) : '' }
  }
  return hasil
}
