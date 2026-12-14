import { muatBarisMaster, wajibSesiOrtu } from '../../utils/ortuSesi'
import { KOLOM_LENGKAP, ortuDari } from '../../../app/utils/spmbLengkap'
import { kekuranganMaster, selaraskanMasterDariSpmb, tinggalDenganOrtu } from '../../../app/utils/dataMasterSiswa'
import type { MasterDataOrtu } from '../../../app/types/ortu'

// GET /api/ortu/master-data — isian form Lengkapi Data Master milik siswa di sesi.
// Nilai form = data master; yang kosong di-prefill dari pendaftaran SPMB (sekalian
// disimpan sebagai patch isi-kosong, master yang sudah ada tidak ditimpa).
// Beda isi field pokok dikembalikan sebagai konflik untuk ditampilkan, bukan ditimpa.
export default defineEventHandler(async (event): Promise<MasterDataOrtu> => {
  const { db, sesi } = await wajibSesiOrtu(event, { bolehLengkapiMaster: true, bolehDaftarUlang: true })
  const { siswa, kolomAda } = await muatBarisMaster(db, sesi.studentId)
  if (!siswa) throw createError({ statusCode: 404, statusMessage: 'Data siswa tidak ditemukan.' })

  const [{ data: reg }, { data: waliDb }, { data: kelas }] = await Promise.all([
    db.from('spmb_registrations').select(`${KOLOM_LENGKAP}, s_hp, s_email`).eq('student_id', sesi.studentId).is('deleted_at', null).limit(1).maybeSingle(),
    db.from('student_parents').select('name, nik, phone').eq('student_id', sesi.studentId).eq('relationship', 'wali').maybeSingle(),
    siswa.class_id
      ? db.from('classes').select('name').eq('id', siswa.class_id).maybeSingle()
      : Promise.resolve({ data: null })
  ])

  let konflik: MasterDataOrtu['konflik'] = []
  const sumber: Record<string, 'spmb' | 'sekolah'> = {}
  const form: Record<string, unknown> = { ...siswa }
  if (reg) {
    const hasil = selaraskanMasterDariSpmb(siswa, reg, { kolomAda })
    konflik = hasil.konflik
    if (Object.keys(hasil.patch).length) {
      const { error } = await db.from('students').update(hasil.patch).eq('id', sesi.studentId)
      // Gagal simpan patch tidak menggagalkan form: nilai prefill tetap ditampilkan,
      // orang tua menyimpannya lewat POST.
      if (!error) Object.assign(form, hasil.patch)
      else for (const [k, v] of Object.entries(hasil.patch)) if (form[k] == null || form[k] === '') form[k] = v
    }
    for (const k of Object.keys(hasil.patch)) sumber[k] = 'spmb'
    // Saran tinggal dengan dari SPMB (tidak disimpan sebelum orang tua mengirim form).
    if (!form.living_type) {
      form.living_type = reg.wali_sumber === 'lain' ? 'Wali' : 'Bersama orang tua'
      sumber.living_type = 'spmb'
    }
  }
  for (const k of Object.keys(form)) {
    if (!sumber[k] && form[k] !== null && form[k] !== undefined && form[k] !== '') sumber[k] = 'sekolah'
  }

  const waliSpmb = reg ? ortuDari(reg, 'wali') : null
  // guardian_* master (0164) sumber utama; student_parents/SPMB pengisi kosong.
  // Patch selaras di atas sudah mengisi guardian_* kosong dari SPMB bila kolom ada.
  const wali = {
    wali_nama: form.guardian_name || waliDb?.name || waliSpmb?.nama || '',
    wali_hubungan: form.guardian_relation || waliSpmb?.hubungan || (waliDb ? 'Wali' : ''),
    wali_nik: form.guardian_nik || waliDb?.nik || waliSpmb?.nik || '',
    wali_phone: form.guardian_phone || waliDb?.phone || waliSpmb?.wa || '',
    wali_email: form.guardian_email || waliSpmb?.email || '',
    wali_alamat: form.guardian_address || waliSpmb?.alamat || ''
  }
  // Alias wali_* -> guardian_* agar form portal menampilkan nilai yang sama.
  for (const [g, w] of [['guardian_name', 'wali_nama'], ['guardian_relation', 'wali_hubungan'],
    ['guardian_nik', 'wali_nik'], ['guardian_phone', 'wali_phone'],
    ['guardian_email', 'wali_email'], ['guardian_address', 'wali_alamat']] as const) {
    if (!form[g] && wali[w]) form[g] = wali[w]
  }
  if (waliSpmb && !waliDb) for (const k of Object.keys(wali)) if (wali[k as keyof typeof wali]) sumber[k] = 'spmb'

  const nilaiForm = { ...form, ...wali }
  const kurang = kekuranganMaster(nilaiForm, {
    kolomAda,
    wali: tinggalDenganOrtu(nilaiForm.living_type) ? undefined : { name: wali.wali_nama, nik: wali.wali_nik, phone: wali.wali_phone }
  })
  return {
    siswa: {
      nama: sesi.nama, nis: sesi.nis, jenjang: sesi.grade,
      kelas: kelas?.name || '', status: siswa.student_status || 'Aktif'
    },
    form: nilaiForm,
    sumber,
    kurang,
    konflik,
    kolomBaruAda: kolomAda.includes('province') && kolomAda.includes('postal_code'),
    kolom0164Ada: kolomAda.includes('child_status')
  }
})
