import { wajibSesiOrtu } from '../../utils/ortuSesi'
import { KOLOM_LENGKAP, kekuranganSpmb, ortuDari } from '../../../app/utils/spmbLengkap'

// GET /api/ortu/spmb-data — data pendaftaran SPMB milik siswa di sesi, dalam bentuk isian formulir SPMB online,
// untuk halaman Lengkapi Data. Dokumen hanya dikirim kuncinya (sudah diunggah atau belum), bukan path-nya.
export default defineEventHandler(async (event) => {
  const { db, sesi } = await wajibSesiOrtu(event, { bolehDaftarUlang: true, bolehLengkapi: true })
  const { data: r } = await db.from('spmb_registrations').select(KOLOM_LENGKAP).eq('student_id', sesi.studentId).is('deleted_at', null).limit(1).maybeSingle()
  if (!r) throw createError({ statusCode: 404, statusMessage: 'Data pendaftaran SPMB tidak ditemukan.' })
  const sek = r.sekolah_asal && typeof r.sekolah_asal === 'object' ? r.sekolah_asal : (r.s_sekolah ? { manual: true, nama: r.s_sekolah, alamat_jalan: r.s_alsekolah } : null)
  const teks = (v: unknown) => (v === null || v === undefined ? undefined : String(v))
  return {
    id: r.id as string,
    kurang: kekuranganSpmb(r),
    dokumenAda: Object.keys(r.dokumen || {}).filter(k => r.dokumen[k]),
    form: {
      jurusan: r.jurusan, s_nama: r.s_nama, s_nisn: r.s_nisn, s_nik: r.s_nik, s_jk: r.s_jk, s_tempat: r.s_tempat,
      s_tgl: r.s_tgl ? String(r.s_tgl).slice(0, 10) : null, s_status_anak: r.s_status_anak,
      s_anak_ke: teks(r.s_anak_ke), s_jml_saudara: teks(r.s_jml_saudara), s_agama: r.s_agama, s_ukuran_baju: r.s_ukuran_baju,
      sekolah: sek, ayah: ortuDari(r, 'ayah'), ibu: ortuDari(r, 'ibu'), wali: r.wali_sumber === 'lain' ? ortuDari(r, 'wali') : null,
      wali_sumber: r.wali_sumber, notif_ke: r.notif_ke
    }
  }
})
