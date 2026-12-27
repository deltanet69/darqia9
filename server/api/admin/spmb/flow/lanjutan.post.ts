import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'
import { cariSiswaAsalLanjutan, kolomLanjutanAda } from '../../../../utils/spmbFlow'

// POST /api/admin/spmb/flow/lanjutan { regId, keputusan: 'tertaut' | 'bukan' }
// Konfirmasi admin untuk kandidat lanjutan internal (NISN/NIK sama dengan
// siswa aktif jenjang lain, mis. SMP IT BCA -> SMK). Keputusan disimpan di
// pendaftaran (migrasi 0193) dan dipakai penempatan: 'tertaut' = buat record
// Calon Siswa jenjang tujuan yang tertaut ke record asal; 'bukan' = record
// baru tanpa tautan, tanda tetap terbaca TU di Langkah 4/5 (NISN dobel antar
// jenjang disengaja, bukan kesalahan). Endpoint ini tidak membuat siswa dan
// tidak mengirim WA apa pun.
export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const regId = typeof b?.regId === 'string' ? b.regId : ''
  const keputusan = b?.keputusan === 'tertaut' || b?.keputusan === 'bukan' ? b.keputusan : ''
  if (!regId || !keputusan) throw createError({ statusCode: 400, statusMessage: 'Pendaftar dan keputusan wajib diisi.' })

  const admin = await serverSupabaseServiceRole(event)
  const kolom = await kolomLanjutanAda(admin)
  if (!kolom.regLanjutan) {
    throw createError({ statusCode: 503, statusMessage: 'Fitur lanjutan internal belum siap. Jalankan migrasi 0193_spmb_lanjutan_smp_smk.sql terlebih dahulu.' })
  }
  const { data: r } = await admin.from('spmb_registrations')
    .select('id, jenjang, s_nama, s_nisn, s_nik, s_tgl, student_id')
    .eq('id', regId).maybeSingle()
  if (!r) throw createError({ statusCode: 404, statusMessage: 'Pendaftar tidak ditemukan.' })
  if (r.student_id) throw createError({ statusCode: 409, statusMessage: 'Pendaftar sudah tercatat sebagai siswa; konfirmasi lanjutan tidak diperlukan.' })

  const kandidat = await cariSiswaAsalLanjutan(admin, r)
  if (!kandidat) throw createError({ statusCode: 409, statusMessage: 'Tidak ada siswa jenjang lain yang cocok dengan NISN/NIK pendaftar ini.' })

  const { error } = await admin.from('spmb_registrations').update({
    lanjutan_student_id: kandidat.id,
    lanjutan_status: keputusan,
    lanjutan_dicatat_at: new Date().toISOString()
  }).eq('id', regId)
  if (error) throw createError({ statusCode: 502, statusMessage: 'Keputusan lanjutan gagal disimpan: ' + error.message })
  return { ok: true, keputusan, asal: { id: kandidat.id, nis: kandidat.nis, grade: kandidat.grade, nama: kandidat.name } }
})
