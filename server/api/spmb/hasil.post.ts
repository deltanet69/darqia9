import { serverSupabaseServiceRole } from '#supabase/server'
import { ambilGelombang, jenjangKeyDariJenjang, fmtJadwalTes } from '../../utils/spmbFlow'
import { batasLulusTes, daftarBerkas, jadwalKartu, sudahBayar } from '../../../app/utils/spmbFlowCore'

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
    .select('id, s_nama, s_nisn, jenjang, jurusan, gelombang, status, keputusan_tes, kelas, nis, student_id, dokumen, token_tes')
    .eq('id', id).maybeSingle()
  if (!reg || String(reg.s_nisn || '').trim() !== nisn) {
    throw createError({ statusCode: 404, statusMessage: 'Data tidak ditemukan. Periksa kembali nomor pendaftaran dan NISN anak.' })
  }

  const gel = await ambilGelombang(admin, reg.gelombang || 1)
  const { data: tes } = await admin.from('spmb_tes').select('skor, submitted_at').eq('reg_id', id).maybeSingle()
  const { data: waw } = await admin.from('spmb_wawancara').select('status, skor').eq('reg_id', id).maybeSingle()
  // Hasil terbuka bila gelombang ditayangkan ATAU panitia sudah mengabari keputusan anak ini lewat WA hasil.
  const { count: waHasil } = await admin.from('wa_outbox').select('reg_id', { count: 'exact', head: true }).eq('reg_id', id).ilike('status', 'Hasil%')
  const publikasi = gel?.publikasi === true || (waHasil || 0) > 0

  // Kartu tes: jadwal pasti + ruang dari gelombang anak. Foto lewat URL bertanda tangan 1 jam
  // (bucket privat), hanya dikirim setelah NISN cocok — path aslinya tidak ikut.
  const jadwal = jadwalKartu(gel?.tes_at, gel?.durasi_menit || 60)
  const fotoPath = (reg.dokumen as Record<string, string> | null)?.foto
  const foto = jadwal && fotoPath
    ? (await admin.storage.from('spmb-bukti').createSignedUrl(fotoPath, 3600)).data?.signedUrl || ''
    : ''

  return {
    ok: true,
    nama: reg.s_nama,
    jenjang: jenjangKeyDariJenjang(reg.jenjang),
    jurusan: reg.jurusan || null,
    gelombangLabel: gel?.label || `Gelombang ${reg.gelombang || 1}`,
    status: reg.status,
    sudahBayar: sudahBayar(reg.status),
    // Hanya label + ada/belum; path file dokumen tidak pernah dikirim ke publik.
    berkas: daftarBerkas(reg.dokumen as Record<string, string> | null),
    jadwalTes: fmtJadwalTes(gel?.tes_at || null),
    kartu: jadwal
      ? { id: reg.id, nama: reg.s_nama, nisn: reg.s_nisn, jenjang: jenjangKeyDariJenjang(reg.jenjang), jurusan: reg.jurusan || '', gelombang: reg.gelombang || 1, jadwal, ruang: gel?.ruang_tes || '', token: reg.token_tes || '', foto }
      : null,
    tes: tes
      // Skor tes selalu terlihat: anak sudah melihatnya sendiri saat selesai tes.
      ? { sudah: true, waktu: tes.submitted_at, skor: tes.skor, lulus: tes.skor >= batasLulusTes(gel?.kkm) }
      : { sudah: false, waktu: null, skor: null, lulus: false },
    wawancara: {
      status: waw?.status || 'Belum Dijadwalkan',
      skor: publikasi ? (waw?.skor ?? null) : null,
      tanggal: gel?.wawancara_tgl || null
    },
    publikasi,
    batasTes: batasLulusTes(gel?.kkm),
    keputusan: publikasi ? reg.keputusan_tes : null,
    penempatan: reg.student_id
      ? { kelas: reg.kelas || 'SPMB 2027/2028', nis: reg.nis || null }
      : null
  }
})
