import { serverSupabaseServiceRole } from '#supabase/server'
import { ambilGelombang, jenjangKeyDariJenjang, fmtJadwalTes } from '../../utils/spmbFlow'

// POST /api/spmb/hasil { id, nisn }
// Orang tua melihat perkembangan & hasil tes anaknya: nomor pendaftaran +
// NISN anak sebagai verifikasi (keduanya hanya diketahui keluarga pendaftar).
// Skor & keputusan HANYA tampil setelah panitia menayangkan hasil gelombang
// itu (publikasi); sebelum itu halaman menampilkan "masih diproses".
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const id = typeof b?.id === 'string' ? b.id.trim() : ''
  const nisn = typeof b?.nisn === 'string' ? b.nisn.trim() : ''
  if (!id || !nisn) throw createError({ statusCode: 400, statusMessage: 'Isi nomor pendaftaran dan NISN anak.' })

  const admin = await serverSupabaseServiceRole(event)
  const { data: reg } = await admin.from('spmb_registrations')
    .select('id, s_nama, s_nisn, jenjang, jurusan, gelombang, status, keputusan_tes, kelas, nis, student_id')
    .eq('id', id).maybeSingle()
  if (!reg || String(reg.s_nisn || '').trim() !== nisn) {
    throw createError({ statusCode: 404, statusMessage: 'Data tidak ditemukan. Periksa kembali nomor pendaftaran dan NISN anak.' })
  }

  const gel = await ambilGelombang(admin, reg.gelombang || 1)
  const { data: tes } = await admin.from('spmb_tes').select('skor, submitted_at').eq('reg_id', id).maybeSingle()
  const { data: waw } = await admin.from('spmb_wawancara').select('status, skor').eq('reg_id', id).maybeSingle()
  const publikasi = gel?.publikasi === true

  return {
    ok: true,
    nama: reg.s_nama,
    jenjang: jenjangKeyDariJenjang(reg.jenjang),
    jurusan: reg.jurusan || null,
    gelombangLabel: gel?.label || `Gelombang ${reg.gelombang || 1}`,
    status: reg.status,
    jadwalTes: fmtJadwalTes(gel?.tes_at || null),
    tes: tes
      ? { sudah: true, waktu: tes.submitted_at, skor: publikasi ? tes.skor : null }
      : { sudah: false, waktu: null, skor: null },
    wawancara: {
      status: waw?.status || 'Belum Dijadwalkan',
      skor: publikasi ? (waw?.skor ?? null) : null,
      tanggal: gel?.wawancara_tgl || null
    },
    publikasi,
    keputusan: publikasi ? reg.keputusan_tes : null,
    penempatan: reg.student_id
      ? { kelas: reg.kelas || 'SPMB 2027/2028', nis: reg.nis || null }
      : null
  }
})
