import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'
import { ringkasRiwayatWa } from '../../../../utils/spmbFlow'
import { ambilSetinganTahapAwal } from '../../../../utils/spmbTahapAwal'
import { hitungSiswa, type PaketKeuangan } from '../../../../../app/composables/keuanganCore'
import { nominalTahapAwal, statusLunasTahapAwal, type SetinganTahapAwal } from '../../../../../app/utils/spmbTahapAwalCore'

// GET /api/admin/spmb/flow/data
// Satu paket data alur SPMB untuk panel admin (Langkah 2–5):
// gelombang, template WA, bank soal, hasil tes, wawancara, kolom alur
// pendaftaran, ringkasan riwayat WA dari wa_outbox, Kode Keuangan, dan keuangan
// Siswa SPMB (kode + status lunas tahap awal spmb1/setingan, rumus keuangan sama dengan modul Keuangan).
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
    admin.from('spmb_registrations').select('id, jenjang, jurusan, gelombang, keputusan_tes, student_id, ditempatkan_at, kelas, nis').is('deleted_at', null),
    // Riwayat per pendaftar saja; panel Log & Antrean WA punya endpoint
    // sendiri (wa-log) dengan paginasi, tidak lagi dipotong di sini.
    admin.from('wa_outbox').select('reg_id, status, keadaan, terkirim_at, dibuat_at').order('dibuat_at', { ascending: false }).limit(5000),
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

  const riwayat = ringkasRiwayatWa((outbox.data || []) as any[])

  const paket: PaketKeuangan[] = (paketRes.data || []).map((p: any) => ({
    kode: p.kode, nama: p.nama, grade: p.grade, nominal: [p.nominal_1, p.nominal_2, p.nominal_3, p.nominal_akhir], aktif: p.aktif
  }))
  const tahapAwal = await ambilSetinganTahapAwal(admin)
  const keuangan = await keuanganSiswaSpmb(admin, (regs.data || []) as any[], paket, tahapAwal)

  return {
    siap: true,
    gelombang: gel.data || [],
    templates: tpl.data || [],
    sets: setList,
    tes: tesMap,
    wawancara: wawMap,
    alur: alurMap,
    riwayat,
    paket: paket.map(p => ({ kode: p.kode, nama: p.nama, grade: p.grade, aktif: p.aktif })),
    keuangan,
    tahapAwal
  }
})

// Per pendaftaran yang sudah jadi siswa: status siswa, NIS terkini, kode keuangan,
// dan status lunas tahap awal (dibayar Tingkat 1 >= nominal spmb1/setingan,
// bukan menunggu seluruh Tingkat 1 paket lain lunas).
// Kueri per potongan 150 NIS agar URL tetap pendek dan rekap (maks. ~5 baris/siswa) di bawah batas 1000 baris.
async function keuanganSiswaSpmb(admin: any, regs: Array<{ id: string, student_id: string | null, jenjang?: string, jurusan?: string }>, paket: PaketKeuangan[], setingan: SetinganTahapAwal) {
  const hasil: Record<string, { status: string, nis: string, kode: string, tahap1: string, total1: number, sisa1: number }> = {}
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
    const nominal = nominalTahapAwal(setingan, r.jenjang || s.grade, r.jurusan, { kode: t?.kode || null, totalTingkat1: h.per[0]!.total })
    hasil[r.id] = { status: s.student_status || '', nis: s.nis || '', kode: t?.kode || '', tahap1: statusLunasTahapAwal(nominal, t ? h.per[0]!.bayar : h.totalBayar), total1: h.per[0]!.total, sisa1: h.per[0]!.sisa }
  }
  return hasil
}
