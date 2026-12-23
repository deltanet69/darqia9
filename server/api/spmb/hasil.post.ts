import { serverSupabaseServiceRole } from '#supabase/server'
import { ambilGelombang, jenjangKeyDariJenjang, fmtJadwalTes } from '../../utils/spmbFlow'
import { daftarBerkas, jadwalKartu, sudahBayar } from '../../../app/utils/spmbFlowCore'

// POST /api/spmb/hasil { id, nisn }
// Orang tua melihat perkembangan & hasil tes anaknya: nomor pendaftaran +
// NISN anak sebagai verifikasi (keduanya hanya diketahui keluarga pendaftar).
// Keputusan HANYA tampil setelah panitia menayangkan hasil gelombang
// itu (publikasi); sebelum itu halaman menampilkan "masih diproses". Skor tidak pernah tampil.
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  // Normalisasi: nomor pendaftaran tidak peka huruf besar/kecil, NISN
  // hanya digitnya (spasi/titik/strip dari copy-paste dibuang).
  const id = typeof b?.id === 'string' ? b.id.trim().toUpperCase() : ''
  const nisn = typeof b?.nisn === 'string' ? b.nisn.replace(/\D/g, '') : ''
  if (!id || !/^\d{10}$/.test(nisn)) throw createError({ statusCode: 400, statusMessage: 'Isi nomor pendaftaran dan NISN anak (10 digit angka).' })

  const admin = await serverSupabaseServiceRole(event)
  const { data: reg, error: galatDb } = await admin.from('spmb_registrations')
    .select('id, s_nama, s_nisn, jenjang, jurusan, gelombang, status, keputusan_tes, kelas, nis, student_id, dokumen, token_tes')
    .eq('id', id).maybeSingle()
  // Galat database BUKAN "data tidak ditemukan" — dulu keduanya ditelan
  // jadi 404 yang sama, ortu mengira NISN-nya salah padahal server
  // yang sedang bermasalah (insiden 23 Des 2026).
  if (galatDb) {
    console.error('[spmb/hasil] galat database', id, galatDb.message)
    throw createError({ statusCode: 503, statusMessage: 'Server sedang sibuk. Silakan coba lagi beberapa saat.' })
  }
  if (!reg || String(reg.s_nisn || '').replace(/\D/g, '') !== nisn) {
    console.warn('[spmb/hasil] verifikasi gagal', id, reg ? 'nisn-tidak-cocok' : 'pendaftaran-tidak-ada')
    throw createError({ statusCode: 404, statusMessage: 'Data tidak ditemukan. Periksa kembali nomor pendaftaran dan NISN anak.' })
  }

  // Empat query pendukung jalan paralel, bukan berurutan.
  const [gel, { data: tes }, { data: waw }, { count: waHasil }] = await Promise.all([
    ambilGelombang(admin, reg.gelombang || 1),
    admin.from('spmb_tes').select('submitted_at').eq('reg_id', id).maybeSingle(),
    admin.from('spmb_wawancara').select('status').eq('reg_id', id).maybeSingle(),
    // Hasil terbuka bila gelombang ditayangkan ATAU panitia sudah mengabari keputusan anak ini lewat WA hasil.
    admin.from('wa_outbox').select('reg_id', { count: 'exact', head: true }).eq('reg_id', id).ilike('status', 'Hasil%')
  ])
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
    // Semua skor (tes, baca Qur'an, wawancara) rahasia manajemen sekolah: tidak pernah dikirim ke orang tua.
    tes: tes ? { sudah: true, waktu: tes.submitted_at } : { sudah: false, waktu: null },
    wawancara: {
      status: waw?.status || 'Belum Dijadwalkan',
      tanggal: gel?.wawancara_tgl || null
    },
    publikasi,
    keputusan: publikasi ? reg.keputusan_tes : null,
    penempatan: reg.student_id
      ? { kelas: reg.kelas || 'SPMB 2027/2028', nis: reg.nis || null }
      : null
  }
})
