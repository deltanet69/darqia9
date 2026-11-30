// POST /api/admin/siswa/sync-sheets { grade: 'SMP' | 'SMK' } — backup penuh data induk siswa satu jenjang ke Google Spreadsheet
// lewat Apps Script web app (docs/google-apps-script/sync-siswa.gs). Kolom = format CSV Export, jadi sheet bisa diimpor balik.
import { gerbangAdminUsers } from '../../../utils/adminUsersGate'

const FULL = 'nis, nisn, nik, family_card_number, name, gender, grade, class_id, birth_place, birth_date, religion, address, rt, rw, village, district, city, living_type, transportation, phone, father_name, father_birth_year, father_education, father_job, father_income, father_nik, father_phone, mother_name, mother_birth_year, mother_education, mother_job, mother_income, mother_nik, mother_phone, previous_school, previous_diploma_number, birth_order, siblings_count, weight_kg, height_cm, head_circumference_cm, distance_km, hobby, ambition, entry_date, student_status, active, attendance_pct, entry_year, notes, rfid_cards(uid, active)'

const KOLOM: [string, (r: any, kelas: any) => unknown][] = [
  ['NIS', r => r.nis], ['NISN', r => r.nisn], ['NIK', r => r.nik], ['NoKK', r => r.family_card_number], ['Nama', r => r.name],
  ['Gender', r => r.gender], ['Jenjang', r => r.grade], ['Kelas', (_, k) => k?.name], ['Jurusan', (_, k) => k?.major],
  ['TempatLahir', r => r.birth_place], ['TanggalLahir', r => r.birth_date], ['Agama', r => r.religion], ['Alamat', r => r.address],
  ['RT', r => r.rt], ['RW', r => r.rw], ['Kelurahan', r => r.village], ['Kecamatan', r => r.district], ['Kota', r => r.city],
  ['JenisTinggal', r => r.living_type], ['Transportasi', r => r.transportation], ['NoHPSiswa', r => r.phone],
  ['NamaAyah', r => r.father_name], ['NIKAyah', r => r.father_nik], ['TahunLahirAyah', r => r.father_birth_year],
  ['PendidikanAyah', r => r.father_education], ['PekerjaanAyah', r => r.father_job], ['PenghasilanAyah', r => r.father_income], ['NoHPAyah', r => r.father_phone],
  ['NamaIbu', r => r.mother_name], ['NIKIbu', r => r.mother_nik], ['TahunLahirIbu', r => r.mother_birth_year],
  ['PendidikanIbu', r => r.mother_education], ['PekerjaanIbu', r => r.mother_job], ['PenghasilanIbu', r => r.mother_income], ['NoHPIbu', r => r.mother_phone],
  ['SekolahAsal', r => r.previous_school], ['NoIjazah', r => r.previous_diploma_number], ['AnakKe', r => r.birth_order], ['JmlSaudara', r => r.siblings_count],
  ['TinggiBadan', r => r.height_cm], ['BeratBadan', r => r.weight_kg], ['LingkarKepala', r => r.head_circumference_cm], ['JarakKM', r => r.distance_km],
  ['Hobi', r => r.hobby], ['CitaCita', r => r.ambition], ['Status', r => r.student_status ?? (r.active ? 'Aktif' : 'Nonaktif')],
  ['RFID_UID', r => r.rfid_cards?.find((c: any) => c.active)?.uid], ['Presensi', r => r.attendance_pct],
  ['TahunAngkatan', r => r.entry_year], ['TanggalMasuk', r => r.entry_date], ['Catatan', r => r.notes]
]

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { supabase: db } = await gerbangAdminUsers(event, 'lihat', 'Data Siswa')
  const grade = (await readBody(event))?.grade
  if (grade !== 'SMP' && grade !== 'SMK') throw createError({ statusCode: 400, statusMessage: 'Jenjang tidak valid.' })

  const { sheetsSiswaUrl, sheetsSiswaSecret } = useRuntimeConfig(event)
  if (!sheetsSiswaUrl || !sheetsSiswaSecret) {
    throw createError({ statusCode: 503, statusMessage: 'Sync Spreadsheet belum disetel (NUXT_SHEETS_SISWA_URL / NUXT_SHEETS_SISWA_SECRET).' })
  }

  const { data: kelas } = await db.from('classes').select('id, name, major')
  const kelasById = new Map((kelas ?? []).map((k: any) => [k.id, k]))

  // Halaman 1000 baris: batas bawaan PostgREST.
  const baris: any[] = []
  for (let dari = 0; ; dari += 1000) {
    const { data, error } = await db.from('students').select(FULL + ', class_id').eq('grade', grade).order('name').order('id').range(dari, dari + 999)
    if (error) throw createError({ statusCode: 500, statusMessage: 'Gagal membaca data siswa: ' + error.message })
    baris.push(...(data ?? []))
    if ((data?.length ?? 0) < 1000) break
  }

  const res = await $fetch<string>(sheetsSiswaUrl, {
    method: 'POST',
    body: JSON.stringify({
      secret: sheetsSiswaSecret,
      sheet: 'Siswa ' + grade,
      headers: KOLOM.map(([h]) => h),
      rows: baris.map(r => KOLOM.map(([, ambil]) => ambil(r, kelasById.get(r.class_id)) ?? ''))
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
