import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'
import { jenjangKeyDariJenjang } from '../../../../utils/spmbFlow'

// POST /api/admin/spmb/flow/penempatan
// Langkah terakhir alur SPMB: pendaftar yang LULUS dibuatkan data siswa
// resmi di tabel students, masuk Kelas Khusus "SPMB 2027/2028" per jenjang
// (kelas penampung tahun ajaran 2027/2028; pindah ke rombel asli belakangan
// lewat Manajemen Kelas / tab Penempatan Kelas). NIS memakai pola urut
// yang sama dengan panel lama (SMK 27001xx, SMP 27002xx) dan ditulis juga
// ke pendaftaran, bersama student_id, agar semua panel tetap sinkron.
// Idempoten: menjalankan ulang tidak membuat siswa ganda (kunci NISN).
const NAMA_KELAS = 'SPMB 2027/2028'
const TAHUN_AJARAN = '2027/2028'

export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const regIds = Array.isArray(b?.regIds) ? (b.regIds as unknown[]).filter(x => typeof x === 'string') as string[] : []
  if (!regIds.length) throw createError({ statusCode: 400, statusMessage: 'Pilih minimal satu siswa.' })
  if (regIds.length > 500) throw createError({ statusCode: 400, statusMessage: 'Maksimal 500 siswa sekali proses.' })

  const admin = await serverSupabaseServiceRole(event)
  const { data: regs } = await admin.from('spmb_registrations').select('*').in('id', regIds)

  // Kelas penampung per jenjang: cari atau buat.
  const kelasPerJenjang = new Map<string, string>()
  async function kelasId(jenjang: 'SMP' | 'SMK'): Promise<string> {
    const ada = kelasPerJenjang.get(jenjang)
    if (ada) return ada
    const { data: k } = await admin.from('classes')
      .select('id').eq('name', NAMA_KELAS).eq('grade', jenjang).eq('academic_year', TAHUN_AJARAN).maybeSingle()
    if (k?.id) { kelasPerJenjang.set(jenjang, k.id); return k.id }
    const { data: baru, error } = await admin.from('classes')
      .insert({ name: NAMA_KELAS, grade: jenjang, academic_year: TAHUN_AJARAN, active: true })
      .select('id').single()
    if (error || !baru) throw createError({ statusCode: 502, statusMessage: 'Kelas penampung SPMB gagal dibuat: ' + (error?.message || '') })
    kelasPerJenjang.set(jenjang, baru.id)
    return baru.id
  }

  // NIS urut per jenjang dari gabungan students + pendaftaran yang sudah punya NIS.
  const nisMaks = new Map<string, number>([['SMK', 2700100], ['SMP', 2700200]])
  function catatNis(jenjang: string, nis: string | null) {
    const n = parseInt(String(nis || ''), 10)
    if (Number.isFinite(n) && n > (nisMaks.get(jenjang) || 0)) nisMaks.set(jenjang, n)
  }
  const { data: siswaAda } = await admin.from('students').select('nis, grade')
  for (const s of siswaAda || []) catatNis(String((s as any).grade || ''), (s as any).nis)
  const { data: regAda } = await admin.from('spmb_registrations').select('nis, jenjang')
  for (const s of regAda || []) catatNis(jenjangKeyDariJenjang(String((s as any).jenjang || '')), (s as any).nis)

  const hasil: Array<{ id: string, keadaan: string, nis?: string }> = []
  for (const id of regIds) {
    const r = (regs || []).find((x: any) => x.id === id) as any
    if (!r) { hasil.push({ id, keadaan: 'tidak_ditemukan' }); continue }
    if (r.student_id) { hasil.push({ id, keadaan: 'sudah_ditempatkan', nis: r.nis || undefined }); continue }
    if (r.keputusan_tes !== 'Lulus') { hasil.push({ id, keadaan: 'belum_lulus' }); continue }
    const nisn = String(r.s_nisn || '').trim()
    if (!nisn) { hasil.push({ id, keadaan: 'nisn_kosong' }); continue }
    const jenjang = jenjangKeyDariJenjang(String(r.jenjang || ''))
    const kelas = await kelasId(jenjang)

    // Siswa dengan NISN yang sama sudah ada -> tautkan, jangan buat ganda.
    const { data: lama } = await admin.from('students').select('id, nis').eq('nisn', nisn).maybeSingle()
    let studentId = lama?.id as string | undefined
    let nis = (lama?.nis as string) || String(r.nis || '')
    if (!studentId) {
      if (!nis) {
        const berikut = (nisMaks.get(jenjang) || 0) + 1
        nisMaks.set(jenjang, berikut)
        nis = String(berikut)
      }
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
        class_id: kelas,
        birth_place: r.s_tempat || null,
        birth_date: tgl,
        religion: r.s_agama || 'Islam',
        address: r.o_alamat || null,
        phone: r.s_hp || r.o_hp || null,
        entry_year: 2027,
        student_status: 'Aktif',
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
    hasil.push({ id, keadaan: lama ? 'tertaut_siswa_lama' : 'ditempatkan', nis })
  }
  return { ok: true, hasil }
})
