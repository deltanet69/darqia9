import { catatLogOrtu, muatBarisMaster, wajibSesiOrtu } from '../../utils/ortuSesi'
import { FIELD_WAJIB_MASTER, tinggalDenganOrtu, validasiMasterForm } from '../../../app/utils/dataMasterSiswa'

// POST /api/ortu/master-data — orang tua menyimpan data master siswa lengkap.
// Siswa SELALU dari sesi; body hanya isian form (field asing diabaikan util validasi).
// Ditolak 422 + daftar kekurangan bila masih ada field wajib kosong/tidak valid.
export default defineEventHandler(async (event) => {
  const { db, sesi } = await wajibSesiOrtu(event, { bolehLengkapiMaster: true, bolehDaftarUlang: true })
  const body = await readBody(event).catch(() => null)
  const { siswa, kolomAda } = await muatBarisMaster(db, sesi.studentId)
  if (!siswa) throw createError({ statusCode: 404, statusMessage: 'Data siswa tidak ditemukan.' })

  const { nilai, wali, kurang } = validasiMasterForm(body, { kolomAda })
  // Draft: simpan isian yang sudah valid sebagai patch parsial ke master
  // (tidak ada NIK/No. KK yang disimpan di browser). Gerbang tetap tertutup
  // sampai kiriman final lengkap.
  if ((body as any)?.draft === true) {
    const labelKeField = new Map(FIELD_WAJIB_MASTER.map(([f, l]) => [l, f]))
    const tidakValid = new Set(kurang.map(l => labelKeField.get(l)).filter(Boolean))
    const patch = Object.fromEntries(Object.entries(nilai).filter(([k, v]) => v !== null && !tidakValid.has(k)))
    if (Object.keys(patch).length) await db.from('students').update(patch).eq('id', sesi.studentId)
    return { ok: true, draft: true, kurang }
  }
  if (kurang.length) {
    throw createError({
      statusCode: 422,
      statusMessage: `Data belum lengkap: ${kurang.join(', ')}.`,
      data: { kode: 'DATA_MASTER_BELUM_LENGKAP', kurang }
    })
  }

  const { error } = await db.from('students').update(nilai).eq('id', sesi.studentId)
  if (error) {
    throw error.code === '23505'
      ? createError({ statusCode: 409, statusMessage: 'NISN sudah terdaftar atas siswa lain. Periksa kembali NISN, atau hubungi Tata Usaha.' })
      : createError({ statusCode: 500, statusMessage: 'Data gagal disimpan. Coba lagi sebentar lagi.' })
  }

  // student_parents diselaraskan: ayah/ibu dari isian form; wali bila wajib
  // (tidak tinggal dengan orang tua) atau memang diisi.
  const ortu: Array<Record<string, unknown>> = [
    {
      student_id: sesi.studentId, relationship: 'ayah', name: nilai.father_name, nik: nilai.father_nik,
      phone: nilai.father_phone, education: nilai.father_education, occupation: nilai.father_job, income: nilai.father_income
    },
    {
      student_id: sesi.studentId, relationship: 'ibu', name: nilai.mother_name, nik: nilai.mother_nik,
      phone: nilai.mother_phone, education: nilai.mother_education, occupation: nilai.mother_job, income: nilai.mother_income
    }
  ]
  if (!tinggalDenganOrtu(nilai.living_type) || wali.nama) {
    ortu.push({
      student_id: sesi.studentId, relationship: 'wali', name: wali.nama, nik: wali.nik || null, phone: wali.phone || null,
      education: nilai.guardian_education || null, occupation: nilai.guardian_job || null, income: nilai.guardian_income || null
    })
  }
  await db.from('student_parents').upsert(ortu, { onConflict: 'student_id,relationship' })

  await catatLogOrtu(db, sesi, 'melengkapi data master siswa')
  return { ok: true }
})
