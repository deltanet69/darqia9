// POST /api/admin/siswa/sync-sheets { grade: 'SMP' | 'SMK' } — backup penuh data induk siswa satu jenjang ke Google Spreadsheet
// lewat Apps Script web app (docs/google-apps-script/sync-siswa.gs). Kolom = definisi tunggal
// app/utils/siswaExcel.ts (117 kolom, sama dengan template/ekspor Excel), jadi sheet bisa diimpor balik.
// Calon Siswa SPMB tidak ikut (konsisten dengan daftar + ekspor Data Siswa).
import { gerbangAdminUsers } from '../../../utils/adminUsersGate'
import { HEADER_SISWA, barisSiswaExcel } from '../../../../app/utils/siswaExcel'

const DASAR = 'id, nis, nisn, nik, family_card_number, name, gender, grade, class_id, birth_place, birth_date, religion, address, rt, rw, village, district, city, living_type, transportation, phone, father_name, father_birth_year, father_education, father_job, father_income, father_nik, father_phone, father_email, mother_name, mother_birth_year, mother_education, mother_job, mother_income, mother_nik, mother_phone, mother_email, previous_school, previous_diploma_number, birth_order, siblings_count, weight_kg, height_cm, head_circumference_cm, distance_km, hobby, ambition, entry_date, student_status, active, attendance_pct, entry_year, notes, rfid_cards(uid, active)'
// Kolom migrasi 0163/0164/0179/0180: ikut bila sudah ada di DB (probe lewat
// percobaan select penuh, mundur ke DASAR bila migrasi belum jalan).
const BARU = 'province, postal_code, email, previous_school_npsn, previous_school_address, previous_school_manual, child_status, shirt_size, spmb_major, guardian_source, notification_recipient, previous_school_nsm, previous_school_level, previous_school_status, previous_school_village, previous_school_district, previous_school_city, previous_school_province, previous_school_postal_code, father_relation, father_family_card_number, father_birth_place, father_birth_date, father_address, father_village, father_district, father_city, father_province, father_postal_code, mother_relation, mother_family_card_number, mother_birth_place, mother_birth_date, mother_address, mother_village, mother_district, mother_city, mother_province, mother_postal_code, guardian_name, guardian_relation, guardian_nik, guardian_family_card_number, guardian_birth_place, guardian_birth_date, guardian_email, guardian_phone, guardian_education, guardian_job, guardian_income, guardian_address, guardian_village, guardian_district, guardian_city, guardian_province, guardian_postal_code, spmb_registration_id, documents, status_date, status_reason, transfer_school, transfer_letter_no, raport_ttd_orang_tua'

// Baris DB -> bentuk item yang dibaca barisSiswaExcel (kunci StudentItem).
const keItem = (r: any, kelas: any) => ({
  id: r.id, nis: r.nis ?? '', nisn: r.nisn ?? '', nik: r.nik ?? '', noKk: r.family_card_number ?? '',
  name: r.name ?? '', gender: r.gender, level: r.grade, className: kelas?.name ?? '', major: kelas?.major ?? '',
  birthPlace: r.birth_place ?? '', birthDate: r.birth_date ?? '', religion: r.religion ?? '',
  address: r.address ?? '', rt: r.rt ?? '', rw: r.rw ?? '', village: r.village ?? '', district: r.district ?? '',
  city: r.city ?? '', province: r.province ?? '', postalCode: r.postal_code ?? '', email: r.email ?? '',
  prevSchoolNpsn: r.previous_school_npsn ?? '', prevSchoolAddress: r.previous_school_address ?? '',
  prevSchoolManual: !!r.previous_school_manual, childStatus: r.child_status ?? '', shirtSize: r.shirt_size ?? '',
  spmbMajor: r.spmb_major ?? '', guardianSource: r.guardian_source ?? '', notificationRecipient: r.notification_recipient ?? '',
  prevSchoolNsm: r.previous_school_nsm ?? '', prevSchoolLevel: r.previous_school_level ?? '',
  prevSchoolStatus: r.previous_school_status ?? '', prevSchoolVillage: r.previous_school_village ?? '',
  prevSchoolDistrict: r.previous_school_district ?? '', prevSchoolCity: r.previous_school_city ?? '',
  prevSchoolProvince: r.previous_school_province ?? '', prevSchoolPostalCode: r.previous_school_postal_code ?? '',
  spmbRegistrationId: r.spmb_registration_id ?? '', documents: r.documents ?? null,
  livingType: r.living_type ?? '', transportation: r.transportation ?? '', phone: r.phone ?? '',
  fatherName: r.father_name ?? '', fatherBirthYear: r.father_birth_year ?? '', fatherEducation: r.father_education ?? '',
  fatherJob: r.father_job ?? '', fatherIncome: r.father_income ?? '', fatherNik: r.father_nik ?? '',
  fatherPhone: r.father_phone ?? '', fatherEmail: r.father_email ?? '', fatherRelation: r.father_relation ?? '',
  fatherFamilyCardNumber: r.father_family_card_number ?? '', fatherBirthPlace: r.father_birth_place ?? '',
  fatherBirthDate: r.father_birth_date ?? '', fatherAddress: r.father_address ?? '', fatherVillage: r.father_village ?? '',
  fatherDistrict: r.father_district ?? '', fatherCity: r.father_city ?? '', fatherProvince: r.father_province ?? '',
  fatherPostalCode: r.father_postal_code ?? '',
  motherName: r.mother_name ?? '', motherBirthYear: r.mother_birth_year ?? '', motherEducation: r.mother_education ?? '',
  motherJob: r.mother_job ?? '', motherIncome: r.mother_income ?? '', motherNik: r.mother_nik ?? '',
  motherPhone: r.mother_phone ?? '', motherEmail: r.mother_email ?? '', motherRelation: r.mother_relation ?? '',
  motherFamilyCardNumber: r.mother_family_card_number ?? '', motherBirthPlace: r.mother_birth_place ?? '',
  motherBirthDate: r.mother_birth_date ?? '', motherAddress: r.mother_address ?? '', motherVillage: r.mother_village ?? '',
  motherDistrict: r.mother_district ?? '', motherCity: r.mother_city ?? '', motherProvince: r.mother_province ?? '',
  motherPostalCode: r.mother_postal_code ?? '',
  guardianName: r.guardian_name ?? '', guardianRelation: r.guardian_relation ?? '', guardianNik: r.guardian_nik ?? '',
  guardianFamilyCardNumber: r.guardian_family_card_number ?? '', guardianBirthPlace: r.guardian_birth_place ?? '',
  guardianBirthDate: r.guardian_birth_date ?? '', guardianEmail: r.guardian_email ?? '', guardianPhone: r.guardian_phone ?? '',
  guardianEducation: r.guardian_education ?? '', guardianJob: r.guardian_job ?? '', guardianIncome: r.guardian_income ?? '',
  guardianAddress: r.guardian_address ?? '', guardianVillage: r.guardian_village ?? '', guardianDistrict: r.guardian_district ?? '',
  guardianCity: r.guardian_city ?? '', guardianProvince: r.guardian_province ?? '', guardianPostalCode: r.guardian_postal_code ?? '',
  prevSchool: r.previous_school ?? '', prevDiplomaNo: r.previous_diploma_number ?? '',
  birthOrder: r.birth_order ?? '', siblingsCount: r.siblings_count ?? '', weight: r.weight_kg ?? '',
  height: r.height_cm ?? '', headCircumference: r.head_circumference_cm ?? '', distanceKm: r.distance_km ?? '',
  hobby: r.hobby ?? '', ambition: r.ambition ?? '', entryDate: r.entry_date ?? '',
  rfidUid: r.rfid_cards?.find((c: any) => c.active)?.uid ?? '',
  status: r.student_status ?? (r.active ? 'Aktif' : 'Nonaktif'),
  statusDate: r.status_date ?? '', statusReason: r.status_reason ?? '',
  transferSchool: r.transfer_school ?? '', transferLetterNo: r.transfer_letter_no ?? '',
  raportTtd: r.raport_ttd_orang_tua ?? '',
  attendancePct: r.attendance_pct ?? '', entryYear: r.entry_year ?? '', notes: r.notes ?? ''
})

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { supabase: db } = await gerbangAdminUsers(event, 'lihat', 'Data Siswa', { cakupanSemua: true })
  const grade = (await readBody(event))?.grade
  if (grade !== 'SMP' && grade !== 'SMK') throw createError({ statusCode: 400, statusMessage: 'Jenjang tidak valid.' })

  const { sheetsSiswaUrl, sheetsSiswaSecret } = useRuntimeConfig(event)
  if (!sheetsSiswaUrl || !sheetsSiswaSecret) {
    throw createError({ statusCode: 503, statusMessage: 'Sync Spreadsheet belum disetel (NUXT_SHEETS_SISWA_URL / NUXT_SHEETS_SISWA_SECRET).' })
  }

  const { data: kelas } = await db.from('classes').select('id, name, major')
  const kelasById = new Map((kelas ?? []).map((k: any) => [k.id, k]))

  // Halaman 1000 baris: batas bawaan PostgREST. Select penuh dulu; bila
  // kolom migrasi baru belum ada, ulangi dengan kolom dasar saja.
  const ambilSemua = async (kolom: string) => {
    const baris: any[] = []
    for (let dari = 0; ; dari += 1000) {
      const { data, error } = await db.from('students').select(kolom)
        .eq('grade', grade).neq('student_status', 'Calon Siswa')
        .order('name').order('id').range(dari, dari + 999)
      if (error) return { baris: [] as any[], error }
      baris.push(...(data ?? []))
      if ((data?.length ?? 0) < 1000) break
    }
    return { baris, error: null }
  }
  let hasilAmbil = await ambilSemua(DASAR + ', ' + BARU)
  if (hasilAmbil.error) hasilAmbil = await ambilSemua(DASAR)
  if (hasilAmbil.error) {
    throw createError({ statusCode: 500, statusMessage: 'Gagal membaca data siswa: ' + hasilAmbil.error.message })
  }
  const baris = hasilAmbil.baris

  const res = await $fetch<string>(sheetsSiswaUrl, {
    method: 'POST',
    body: JSON.stringify({
      secret: sheetsSiswaSecret,
      sheet: 'Siswa ' + grade,
      headers: HEADER_SISWA,
      rows: baris.map(r => barisSiswaExcel(keItem(r, kelasById.get(r.class_id))))
    }),
    headers: { 'Content-Type': 'text/plain' }, // text/plain: Apps Script web app menolak preflight CORS-style content type lain
    responseType: 'text',
    timeout: 60000
  }).catch((e: any) => { throw createError({ statusCode: 502, statusMessage: 'Apps Script tidak merespons: ' + (e?.message ?? e) }) })

  let hasil: any
  try { hasil = JSON.parse(res) } catch { hasil = null }
  if (!hasil?.ok) throw createError({ statusCode: 502, statusMessage: 'Apps Script menolak: ' + (hasil?.error ?? 'balasan tidak dikenali (cek URL deploy)') })
  return { ok: true, jumlah: baris.length, sheet: 'Siswa ' + grade }
})
