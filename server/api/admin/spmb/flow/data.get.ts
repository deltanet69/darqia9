import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'
import { jenjangKeyDariJenjang, kolomLanjutanAda, ringkasRiwayatWa } from '../../../../utils/spmbFlow'
import type { InfoLanjutan } from '../../../../../app/utils/spmbFlowCore'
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
    admin.from('spmb_registrations').select('id, jenjang, jurusan, gelombang, keputusan_tes, student_id, ditempatkan_at, kelas, nis, s_nisn, s_nik, s_tgl').is('deleted_at', null),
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
  const lanjutan = await lanjutanSiswaSpmb(admin, (regs.data || []) as any[], paket)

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
    lanjutan,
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

// Peta lanjutan internal per pendaftaran (migrasi 0193): kandidat siswa aktif
// jenjang lain ber-NISN sama (cadangan NIK+tanggal lahir), keadaan konfirmasi
// admin, tautan yang sudah jadi, dan pendaftaran lama yang terlanjur tertaut
// ke record jenjang asal ('perlu_perbaikan', diperbaiki lewat penempatan).
// Tunggakan jenjang asal hanya peringatan — tagihan tidak digabung.
async function lanjutanSiswaSpmb(admin: any, regs: any[], paket: PaketKeuangan[]): Promise<Record<string, InfoLanjutan>> {
  const hasil: Record<string, InfoLanjutan> = {}
  if (!regs.length) return hasil
  const kolom = await kolomLanjutanAda(admin)
  // Keputusan konfirmasi tersimpan di pendaftaran (toleran 0193 belum jalan).
  const keputusan = new Map<string, { status: string, asalId: string | null }>()
  if (kolom.regLanjutan) {
    const { data } = await admin.from('spmb_registrations')
      .select('id, lanjutan_status, lanjutan_student_id').in('id', regs.map(r => r.id))
    for (const r of data || []) {
      if (r.lanjutan_status) keputusan.set(r.id, { status: r.lanjutan_status, asalId: r.lanjutan_student_id })
    }
  }
  const potong = <T,>(arr: T[]) => Array.from({ length: Math.ceil(arr.length / 150) }, (_, i) => arr.slice(i * 150, i * 150 + 150))
  const ambilSiswa = async (kolomCari: string, nilai: string[]) => {
    const out: any[] = []
    for (const bag of potong([...new Set(nilai.filter(Boolean))])) {
      const { data } = await admin.from('students')
        .select(`id, nis, nisn, nik, birth_date, grade, name, student_status${kolom.siswaAsal ? ', siswa_asal_id' : ''}`)
        .in(kolomCari, bag)
      out.push(...(data || []))
    }
    return out
  }
  const tertaut = await ambilSiswa('id', regs.map(r => r.student_id).filter(Boolean))
  const petaTertaut = new Map(tertaut.map(s => [s.id, s]))
  const belumTertaut = regs.filter(r => !r.student_id)
  const kandidatNisn = await ambilSiswa('nisn', belumTertaut.map(r => String(r.s_nisn || '').replace(/\D/g, '')).filter(v => v.length === 10))
  const kandidatNik = await ambilSiswa('nik', belumTertaut.map(r => String(r.s_nik || '').replace(/\D/g, '')).filter(v => v.length === 16))
  const asalTertaut = await ambilSiswa('id', tertaut.map(s => s.siswa_asal_id).filter(Boolean))
  const petaAsal = new Map(asalTertaut.map(s => [s.id, s]))
  const aktifAsal = (s: any, tujuan: string) =>
    s && s.grade !== tujuan && ['Aktif', ''].includes(String(s.student_status || '').trim())

  const asalPerReg = new Map<string, { asal: any, keadaan: InfoLanjutan['keadaan'], lewat: 'NISN' | 'NIK' }>()
  for (const r of regs) {
    const tujuan = jenjangKeyDariJenjang(String(r.jenjang || ''))
    const s = r.student_id ? petaTertaut.get(r.student_id) : null
    if (s && s.grade !== tujuan) {
      asalPerReg.set(r.id, { asal: s, keadaan: 'perlu_perbaikan', lewat: 'NISN' })
      continue
    }
    if (s?.siswa_asal_id && petaAsal.get(s.siswa_asal_id)) {
      asalPerReg.set(r.id, { asal: petaAsal.get(s.siswa_asal_id), keadaan: 'tertaut', lewat: 'NISN' })
      continue
    }
    if (s) continue
    const nisn = String(r.s_nisn || '').replace(/\D/g, '')
    const nik = String(r.s_nik || '').replace(/\D/g, '')
    const tgl = String(r.s_tgl || '').slice(0, 10)
    let kandidat = nisn.length === 10
      ? kandidatNisn.find(x => String(x.nisn || '').replace(/\D/g, '') === nisn && aktifAsal(x, tujuan))
      : null
    let lewat: 'NISN' | 'NIK' = 'NISN'
    if (!kandidat && nik.length === 16 && tgl) {
      kandidat = kandidatNik.find(x => String(x.nik || '').replace(/\D/g, '') === nik
        && String(x.birth_date || '').slice(0, 10) === tgl && aktifAsal(x, tujuan))
      lewat = 'NIK'
    }
    if (!kandidat) continue
    const kep = keputusan.get(r.id)
    const keadaan = kep?.status === 'tertaut' && kep.asalId === kandidat.id ? 'tertaut'
      : kep?.status === 'bukan' && kep.asalId === kandidat.id ? 'bukan'
        : 'menunggu_konfirmasi'
    asalPerReg.set(r.id, { asal: kandidat, keadaan, lewat })
  }
  if (!asalPerReg.size) return hasil

  // Sisa tagihan jenjang asal (rumus sama modul Keuangan) untuk peringatan.
  const nisAsal = [...new Set([...asalPerReg.values()].map(x => x.asal.nis).filter(Boolean))] as string[]
  const tetap: any[] = []
  const rekap: any[] = []
  for (const bag of potong(nisAsal)) {
    const [t, rk] = await Promise.all([
      admin.from('keuangan_siswa').select('grade, nis, kode, tambahan_1, tambahan_2, tambahan_3, tambahan_akhir').in('nis', bag),
      admin.from('keuangan_rekap').select('grade, nis, tingkat, dibayar, terarah').in('nis', bag)
    ])
    tetap.push(...(t.data || []))
    rekap.push(...(rk.data || []))
  }
  const petaPaket = new Map(paket.map(p => [p.kode, p]))
  for (const [regId, x] of asalPerReg) {
    const t = tetap.find(y => y.grade === x.asal.grade && y.nis === x.asal.nis)
    const h = t
      ? hitungSiswa(petaPaket.get(t.kode), [t.tambahan_1, t.tambahan_2, t.tambahan_3, t.tambahan_akhir],
          rekap.filter(y => y.grade === x.asal.grade && y.nis === x.asal.nis)
            .map(y => ({ nis: y.nis, tingkat: y.tingkat, dibayar: Number(y.dibayar), terarah: !!y.terarah })))
      : null
    hasil[regId] = {
      keadaan: x.keadaan,
      asalId: x.asal.id,
      asalNama: x.asal.name || '',
      asalGrade: x.asal.grade || '',
      asalNis: x.asal.nis || '',
      asalStatus: x.asal.student_status || '',
      lewat: x.lewat,
      ...(h && h.sisa > 0 ? { tunggakanAsal: h.sisa } : {})
    }
  }
  return hasil
}
