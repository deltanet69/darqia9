import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'
import { jenjangKeyDariJenjang, nisSementaraDariId } from '../../../../utils/spmbFlow'

// POST /api/admin/spmb/flow/penempatan
// Langkah terakhir alur SPMB: pendaftar yang LULUS dibuatkan data di tabel
// students sebagai "Calon Siswa" (tanpa kelas/rombel, jadi tidak muncul di
// Manajemen Kelas). Data tetap tercatat supaya Keuangan dan Portal Orang Tua
// terhubung. NIS = NIS sementara dari ID pendaftaran (diganti NIS resmi saat
// tahun ajaran dimulai); jurusan tetap dibaca dari data pendaftaran.
// NIS & student_id ditulis juga ke pendaftaran agar semua panel tetap sinkron.
// Idempoten: menjalankan ulang tidak membuat siswa ganda (kunci NISN).
// Body `kode` (opsional): Kode Keuangan aktif sejenjang. Dipasang ke keuangan_siswa tanpa menimpa kode
// yang sudah ada, lalu tagihan Tingkat 1 (= administrasi Tahap 1) dirilis. Hanya untuk siswa Calon Siswa;
// gagal memasang kode tidak menggagalkan penempatan (kode bisa dipasang belakangan di menu Keuangan).
const NAMA_KELAS = 'SPMB 2027/2028'

export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const regIds = Array.isArray(b?.regIds) ? (b.regIds as unknown[]).filter(x => typeof x === 'string') as string[] : []
  if (!regIds.length) throw createError({ statusCode: 400, statusMessage: 'Pilih minimal satu siswa.' })
  if (regIds.length > 500) throw createError({ statusCode: 400, statusMessage: 'Maksimal 500 siswa sekali proses.' })
  const kode = typeof b?.kode === 'string' ? b.kode.trim() : ''

  const admin = await serverSupabaseServiceRole(event)
  let paket: { kode: string, grade: string } | null = null
  if (kode) {
    const { data } = await admin.from('keuangan_paket').select('kode, grade, aktif').eq('kode', kode).maybeSingle()
    if (!data?.aktif) throw createError({ statusCode: 400, statusMessage: 'Kode Keuangan tidak ditemukan atau sudah nonaktif.' })
    paket = data
  }
  const { data: regs } = await admin.from('spmb_registrations').select('*').in('id', regIds)

  const hasil: Array<{ id: string, keadaan: string, nis?: string, kode?: 'terpasang' | 'gagal' | 'beda_jenjang' }> = []
  for (const id of regIds) {
    const r = (regs || []).find((x: any) => x.id === id) as any
    if (!r) { hasil.push({ id, keadaan: 'tidak_ditemukan' }); continue }
    if (r.student_id) {
      // Sudah tercatat: kode keuangan tetap bisa dipasang dari Langkah 5 selama masih Calon Siswa.
      let kodeHasil: 'terpasang' | 'gagal' | 'beda_jenjang' | undefined
      if (paket && r.nis) {
        const jenjang = jenjangKeyDariJenjang(String(r.jenjang || ''))
        const { data: s } = await admin.from('students').select('student_status').eq('id', r.student_id).maybeSingle()
        if (s?.student_status === 'Calon Siswa') kodeHasil = paket.grade !== jenjang ? 'beda_jenjang' : await pasangTahap1(admin, jenjang, r.nis, paket.kode)
      }
      hasil.push({ id, keadaan: 'sudah_ditempatkan', nis: r.nis || undefined, kode: kodeHasil })
      continue
    }
    if (r.keputusan_tes !== 'Lulus') { hasil.push({ id, keadaan: 'belum_lulus' }); continue }
    const nisn = String(r.s_nisn || '').trim()
    if (!nisn) { hasil.push({ id, keadaan: 'nisn_kosong' }); continue }
    const jenjang = jenjangKeyDariJenjang(String(r.jenjang || ''))

    // Siswa dengan NISN yang sama sudah ada -> tautkan, jangan buat ganda.
    const { data: lama } = await admin.from('students').select('id, nis, student_status').eq('nisn', nisn).maybeSingle()
    let studentId = lama?.id as string | undefined
    let nis = (lama?.nis as string) || String(r.nis || '')
    if (!studentId) {
      if (!nis) nis = nisSementaraDariId(r.id)
      const gender = String(r.s_jk || '').toLowerCase().startsWith('p') ? 'P' : 'L'
      const tgl = /^\d{4}-\d{2}-\d{2}/.test(String(r.s_tgl || '')) ? String(r.s_tgl).slice(0, 10) : null
      const noKk = (r.ayah as any)?.no_kk || (r.ibu as any)?.no_kk || (r.wali as any)?.no_kk || null
      const { data: baru, error } = await admin.from('students').insert({
        nis,
        nisn,
        nik: r.s_nik || null,
        family_card_number: noKk,
        name: r.s_nama,
        gender,
        grade: jenjang,
        class_id: null,
        birth_place: r.s_tempat || null,
        birth_date: tgl,
        religion: r.s_agama || 'Islam',
        address: r.o_alamat || null,
        phone: r.s_hp || r.o_hp || null,
        entry_year: 2027,
        student_status: 'Calon Siswa',
        active: true
      }).select('id').single()
      if (error || !baru) { hasil.push({ id, keadaan: 'gagal_buat_siswa' }); continue }
      studentId = baru.id

      // Data orang tua/wali ke student_parents (dari blok formulir 0109 bila ada,
      // jika tidak dari kolom penerima notifikasi).
      const ortu: Array<Record<string, unknown>> = []
      const dariBlok = (blok: any, rel: string) => {
        if (blok && typeof blok === 'object' && blok.nama) {
          ortu.push({
            student_id: studentId, relationship: rel, name: String(blok.nama),
            nik: blok.nik || null, phone: blok.wa || null,
            education: blok.pendidikan || null, occupation: blok.pekerjaan || null, income: blok.penghasilan || null
          })
        }
      }
      dariBlok(r.ayah, 'ayah')
      dariBlok(r.ibu, 'ibu')
      dariBlok(r.wali, 'wali')
      if (!ortu.length && r.o_nama) {
        const rel = String(r.o_hub || '').toLowerCase().startsWith('ayah') ? 'ayah'
          : String(r.o_hub || '').toLowerCase().startsWith('ibu') ? 'ibu' : 'wali'
        ortu.push({
          student_id: studentId, relationship: rel, name: String(r.o_nama),
          nik: r.o_nik || null, phone: r.o_hp || null
        })
      }
      if (ortu.length) await admin.from('student_parents').upsert(ortu, { onConflict: 'student_id,relationship' })
    }

    const { error: eUp } = await admin.from('spmb_registrations').update({
      kelas: NAMA_KELAS,
      nis,
      student_id: studentId,
      ditempatkan_at: new Date().toISOString(),
      status: 'Diterima'
    }).eq('id', id)
    if (eUp) { hasil.push({ id, keadaan: 'gagal_sinkron_pendaftaran' }); continue }
    // Siswa lama yang sudah aktif (tertaut lewat NISN) tidak disentuh keuangannya.
    const kodeHasil = !paket || (lama && lama.student_status !== 'Calon Siswa') ? undefined
      : paket.grade !== jenjang ? 'beda_jenjang' as const
        : await pasangTahap1(admin, jenjang, nis, paket.kode)
    hasil.push({ id, keadaan: lama ? 'tertaut_siswa_lama' : 'ditempatkan', nis, kode: kodeHasil })
  }
  return { ok: true, hasil }
})

// ignoreDuplicates: penetapan kode & rilis yang sudah ada tidak ditimpa (idempoten).
async function pasangTahap1(admin: any, grade: string, nis: string, kode: string): Promise<'terpasang' | 'gagal'> {
  const { error: eKode } = await admin.from('keuangan_siswa').upsert({ grade, nis, kode }, { onConflict: 'grade,nis', ignoreDuplicates: true })
  if (eKode) return 'gagal'
  const { error: eRilis } = await admin.from('keuangan_rilis_tagihan').upsert({ grade, nis, tingkat: 0, oleh: 'Panitia SPMB' }, { onConflict: 'grade,nis,tingkat', ignoreDuplicates: true })
  return eRilis ? 'gagal' : 'terpasang'
}
