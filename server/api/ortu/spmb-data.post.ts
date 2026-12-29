import { wajibSesiOrtu, catatLogOrtu } from '../../utils/ortuSesi'
import { ortuSiswaDariReg } from '../../utils/spmbFlow'
import { KOLOM_LENGKAP, kekuranganSpmb } from '../../../app/utils/spmbLengkap'

// POST /api/ortu/spmb-data — orang tua Calon Siswa melengkapi data SPMB (langkah 1-2 formulir online + dokumen).
// Berkas diunggah langsung dari browser ke bucket spmb-bukti (pola sama dengan formulir online); di sini hanya
// path-nya yang diterima, dicek milik pendaftaran ini dan benar-benar ada. Pendaftaran selalu diambil dari sesi.
const KOLOM_TEKS = ['jurusan', 's_nama', 's_nisn', 's_nik', 's_jk', 's_tempat', 's_tgl', 's_status_anak', 's_agama', 's_ukuran_baju',
  's_sekolah', 's_alsekolah', 'wali_sumber', 'notif_ke', 'o_nama', 'o_hub', 'o_nik', 'o_hp', 'o_email', 'o_tempat', 'o_tgl', 'o_alamat']
const KOLOM_ANGKA = ['s_anak_ke', 's_jml_saudara']
const KOLOM_OBJEK = ['sekolah_asal', 'ayah', 'ibu', 'wali']
const KUNCI_DOKUMEN = ['kk', 'akta', 'ktp_ayah', 'ktp_ibu', 'ktp_wali', 'ijazah', 'foto']

export default defineEventHandler(async (event) => {
  const { db, sesi } = await wajibSesiOrtu(event, { bolehDaftarUlang: true, bolehLengkapi: true })
  const body = await readBody<{ data?: Record<string, unknown>, dokumen?: Record<string, unknown> }>(event)
  const salah = (pesan: string) => createError({ statusCode: 400, statusMessage: pesan })
  const data = body?.data && typeof body.data === 'object' ? body.data : {}
  const { data: r } = await db.from('spmb_registrations').select(`${KOLOM_LENGKAP}, student_id`).eq('student_id', sesi.studentId).is('deleted_at', null).limit(1).maybeSingle()
  if (!r) throw createError({ statusCode: 404, statusMessage: 'Data pendaftaran SPMB tidak ditemukan.' })

  const ubah: Record<string, unknown> = {}
  for (const k of KOLOM_TEKS) {
    if (!(k in data)) continue
    const v = data[k]
    if (v !== null && typeof v !== 'string') throw salah('Format data tidak valid.')
    if (typeof v === 'string' && v.length > 500) throw salah('Isian terlalu panjang.')
    ubah[k] = typeof v === 'string' ? v.trim() || null : null
  }
  for (const k of KOLOM_ANGKA) if (k in data) ubah[k] = Number(data[k]) || null
  for (const k of KOLOM_OBJEK) {
    if (!(k in data)) continue
    const v = data[k]
    if (v !== null && (typeof v !== 'object' || Array.isArray(v) || JSON.stringify(v).length > 4000)) throw salah('Format data tidak valid.')
    ubah[k] = v
  }
  ubah.s_nisn ??= r.s_nisn ?? ''

  // Dokumen baru: path harus di folder dokumen pendaftaran ini dan berkasnya sudah ada di storage.
  const dokumen: Record<string, string> = { ...(r.dokumen || {}) }
  const masuk = body?.dokumen && typeof body.dokumen === 'object' ? body.dokumen : {}
  if (Object.keys(masuk).length) {
    const { data: isi } = await db.storage.from('spmb-bukti').list(`${r.id}/dokumen`, { limit: 1000 })
    const ada = new Set((isi || []).map((f: { name: string }) => `${r.id}/dokumen/${f.name}`))
    for (const [k, p] of Object.entries(masuk)) {
      if (!KUNCI_DOKUMEN.includes(k) || typeof p !== 'string' || !p.startsWith(`${r.id}/dokumen/${k}-`) || !ada.has(p)) throw salah('Berkas dokumen tidak valid. Unggah ulang berkasnya.')
      dokumen[k] = p
    }
  }

  const gabung = { ...r, ...ubah, dokumen }
  const kurang = kekuranganSpmb(gabung)
  if (kurang.length) throw salah(`Data belum lengkap: ${kurang.join(', ')}.`)

  // Siswa dulu: bila NISN bentrok dengan siswa lain, belum ada yang berubah.
  const ayah = gabung.ayah as any
  const { error: eSiswa } = await db.from('students').update({
    nisn: gabung.s_nisn, nik: gabung.s_nik || null, name: gabung.s_nama,
    gender: String(gabung.s_jk || '').toLowerCase().startsWith('p') ? 'P' : 'L',
    birth_place: gabung.s_tempat, birth_date: /^\d{4}-\d{2}-\d{2}/.test(String(gabung.s_tgl || '')) ? String(gabung.s_tgl).slice(0, 10) : null,
    religion: gabung.s_agama, family_card_number: ayah?.no_kk || (gabung.ibu as any)?.no_kk || null
  }).eq('id', sesi.studentId)
  const nisnDipakai = () => createError({ statusCode: 409, statusMessage: `NISN ${gabung.s_nisn} sudah terdaftar atas siswa lain. Periksa kembali NISN, atau hubungi panitia SPMB.` })
  if (eSiswa) throw eSiswa.code === '23505' ? nisnDipakai() : createError({ statusCode: 500, statusMessage: 'Data gagal disimpan. Coba lagi sebentar lagi.' })

  const { error: eReg } = await db.from('spmb_registrations').update({ ...ubah, dokumen }).eq('id', r.id)
  if (eReg) throw eReg.code === '23505' ? nisnDipakai() : createError({ statusCode: 500, statusMessage: 'Data gagal disimpan. Coba lagi sebentar lagi.' })

  // Berkas lama yang terganti tidak lagi dirujuk data: bersihkan agar tidak
  // menumpuk salinan yatim di storage (best-effort, simpan sudah berhasil).
  const usang = Object.entries(masuk)
    .map(([k, p]) => r.dokumen?.[k] && r.dokumen[k] !== p ? r.dokumen[k] : '')
    .filter(Boolean)
  if (usang.length) await db.storage.from('spmb-bukti').remove(usang).catch(() => {})

  const ortu = ortuSiswaDariReg(gabung, sesi.studentId)
  if (ortu.length) await db.from('student_parents').upsert(ortu, { onConflict: 'student_id,relationship' })
  await catatLogOrtu(db, sesi, 'Melengkapi data SPMB', r.id)
  return { ok: true }
})
