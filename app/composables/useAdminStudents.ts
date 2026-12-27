import { computed, onMounted, ref, watch } from 'vue'
import { useAdminGrade } from '~/composables/useAdminGrade'
import { KOLOM_BARU_0163, KOLOM_BARU_0164, kekuranganMaster } from '~/utils/dataMasterSiswa'
import { useRbac } from '~/composables/useRbac'
import { cakupanSiswaDariRbac, rombelWaliIds } from '~/composables/rbacCore'
import {
  JURUSAN_SPMB_KANON, ambilSemuaHalaman, cocokkanImporSiswa, gabungImporSiswa, idHadirImporSiswa,
  uidRfidBentrok, unduhExcelSiswa, type BarisImporSiswa
} from '~/utils/siswaExcel'
import {
  barisRiwayatStatus, bolehUbahStatusSiswa, idNonaktifImporReplace, labelStatusSiswa,
  payloadUbahStatus, validasiUbahStatus, type StatusSiswa, type UbahStatusInput
} from '~/utils/statusSiswa'

export interface StudentItem {
  id: string
  nis: string
  nisn: string
  nik: string
  noKk?: string
  name: string
  gender: 'L' | 'P'
  level: 'SMP' | 'SMK'
  classId?: string
  className: string
  major?: string
  birthPlace: string
  birthDate: string
  religion: string
  address: string
  rt?: string
  rw?: string
  village?: string
  district?: string
  city?: string
  province?: string
  postalCode?: string
  email?: string
  prevSchoolNpsn?: string
  prevSchoolAddress?: string
  prevSchoolManual?: boolean
  childStatus?: string
  shirtSize?: string
  spmbMajor?: string
  guardianSource?: string
  notificationRecipient?: string
  prevSchoolNsm?: string
  prevSchoolLevel?: string
  prevSchoolStatus?: string
  prevSchoolVillage?: string
  prevSchoolDistrict?: string
  prevSchoolCity?: string
  prevSchoolProvince?: string
  prevSchoolPostalCode?: string
  spmbRegistrationId?: string
  documents?: Record<string, string> | null
  masterKurang?: string[]
  livingType?: string
  transportation?: string
  phone?: string
  fatherName: string
  fatherBirthYear?: string
  fatherEducation?: string
  fatherJob?: string
  fatherIncome?: string
  fatherNik?: string
  fatherPhone?: string
  fatherEmail?: string
  fatherRelation?: string
  fatherFamilyCardNumber?: string
  fatherBirthPlace?: string
  fatherBirthDate?: string
  fatherAddress?: string
  fatherVillage?: string
  fatherDistrict?: string
  fatherCity?: string
  fatherProvince?: string
  fatherPostalCode?: string
  motherName: string
  motherBirthYear?: string
  motherEducation?: string
  motherJob?: string
  motherIncome?: string
  motherNik?: string
  motherPhone?: string
  motherEmail?: string
  motherRelation?: string
  motherFamilyCardNumber?: string
  motherBirthPlace?: string
  motherBirthDate?: string
  motherAddress?: string
  motherVillage?: string
  motherDistrict?: string
  motherCity?: string
  motherProvince?: string
  motherPostalCode?: string
  guardianName?: string
  guardianRelation?: string
  guardianNik?: string
  guardianFamilyCardNumber?: string
  guardianBirthPlace?: string
  guardianBirthDate?: string
  guardianEmail?: string
  guardianPhone?: string
  guardianEducation?: string
  guardianJob?: string
  guardianIncome?: string
  guardianAddress?: string
  guardianVillage?: string
  guardianDistrict?: string
  guardianCity?: string
  guardianProvince?: string
  guardianPostalCode?: string
  prevSchool?: string
  prevDiplomaNo?: string
  birthOrder?: number
  siblingsCount?: number
  weight?: number
  height?: number
  headCircumference?: number
  distanceKm?: number
  hobby?: string
  ambition?: string
  entryDate?: string
  rfidUid?: string
  hasRfid: boolean
  status: StatusSiswa
  statusDate?: string
  statusReason?: string
  transferSchool?: string
  transferLetterNo?: string
  raportTtd?: string
  attendancePct: number
  entryYear: string
  notes?: string
}

interface StudentClass {
  id: string
  name: string
  grade: 'SMP' | 'SMK'
  major: string
  homeroomTeacherId?: string | null
}

export interface StudentMutationResult {
  success: boolean
  message: string
  successCount?: number
  failedRows?: string[]
}

export interface RecommendedStudentClass {
  name: string
  major?: string
}

const clean = (value: unknown) => String(value ?? '').trim()
const textOrNull = (value: unknown) => clean(value) || null
const numberOrNull = (value: unknown) => {
  if (value === '' || value === null || value === undefined) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}
const mutationErrorMessage = (prefix: string, cause: any) => {
  const message = cause?.message ?? 'kesalahan tidak diketahui'
  if (cause?.code === 'PGRST204' || message.includes('schema cache')) {
    return 'Skema Data Siswa di Supabase belum diperbarui. Jalankan migrasi SQL terbaru (0031_students_email_ortu.sql), lalu ulangi proses.'
  }
  if (cause?.code === '23505' && message.includes('students_nis_key')) {
    return 'Constraint NIS Supabase masih memakai aturan lama. Jalankan migrasi 0012_students_nis_per_jenjang.sql, lalu ulangi impor.'
  }
  return prefix + message
}

interface StudentSummary {
  total: number, boys: number, girls: number, activeCount: number, rfidCount: number
  nonaktifCount: number, pindahCount: number, lulusCount: number, calonCount: number
}
const EMPTY_SUMMARY: StudentSummary = {
  total: 0, boys: 0, girls: 0, activeCount: 0, rfidCount: 0,
  nonaktifCount: 0, pindahCount: 0, lulusCount: 0, calonCount: 0
}

// Kolom daftar: yang tampil di tabel/kartu + kolom wajib master untuk badge
// Lengkap/Belum lengkap (tetap paginasi ringan). Detail/formulir mengambil baris lengkap.
// Kolom 0164 yang wajib master ikut daftar (badge kelengkapan); sisanya hanya baris lengkap.
const KOLOM_WAJIB_0164 = ['child_status', 'shirt_size', 'father_relation', 'father_family_card_number', 'father_birth_place', 'father_birth_date', 'mother_relation', 'mother_family_card_number', 'mother_birth_place', 'mother_birth_date']
const LIST_COLUMNS = 'id, nis, nisn, nik, family_card_number, name, gender, grade, class_id, birth_place, birth_date, religion, address, rt, rw, village, district, city, living_type, phone, father_name, father_nik, father_birth_year, father_education, father_job, father_income, father_phone, mother_name, mother_nik, mother_birth_year, mother_education, mother_job, mother_income, mother_phone, previous_school, birth_order, siblings_count, student_status, active, attendance_pct, rfid_cards(uid, active)'
const FULL_COLUMNS = 'id, nis, nisn, nik, family_card_number, name, gender, grade, class_id, birth_place, birth_date, religion, address, rt, rw, village, district, city, living_type, transportation, phone, father_name, father_birth_year, father_education, father_job, father_income, father_nik, father_phone, father_email, mother_name, mother_birth_year, mother_education, mother_job, mother_income, mother_nik, mother_phone, mother_email, previous_school, previous_diploma_number, birth_order, siblings_count, weight_kg, height_cm, head_circumference_cm, distance_km, hobby, ambition, entry_date, student_status, active, attendance_pct, entry_year, notes, rfid_cards(uid, active)'
// Migrasi 0163/0164 belum jalan: kolom barunya hanya ikut select/payload bila
// probe membuktikan ada di DB (bertoleransi bertingkat, pola 0163 diperluas).
interface KolomBaruAda { ada0163: boolean, ada0164: boolean, ada0179: boolean, ada0180: boolean }
const KOLOM_BARU_0179 = ['status_date', 'status_reason', 'transfer_school', 'transfer_letter_no']
const kolomSelect = (kolom: string, ada: KolomBaruAda, penuh = false) => kolom
  + (ada.ada0163 ? ', ' + KOLOM_BARU_0163.join(', ') : '')
  + (ada.ada0164 ? ', ' + (penuh ? KOLOM_BARU_0164 : KOLOM_WAJIB_0164).join(', ') : '')
  + (ada.ada0179 ? ', ' + KOLOM_BARU_0179.join(', ') : '')
  + (ada.ada0180 && penuh ? ', raport_ttd_orang_tua' : '')

export const useAdminStudents = () => {
  const grade = useAdminGrade()
  const supabase = useSupabaseClient()
  const rbac = useRbac()
  const students = useState<StudentItem[]>('admin-students', () => [])
  const classes = useState<StudentClass[]>('admin-student-classes', () => [])
  const loading = useState('admin-students-loading', () => false)
  const error = useState<string | null>('admin-students-error', () => null)
  const operationMessage = useState<string | null>('admin-students-operation-message', () => null)
  const creatingClasses = ref(false)

  const searchQuery = ref('')
  const selectedClass = ref('all')
  const selectedMajor = ref('all')
  const selectedGender = ref('all')
  // Tab status Data Siswa: default Aktif (operasional), arsip di tab lain.
  const selectedStatus = ref<StatusSiswa | 'all'>('Aktif')
  const selectedRfid = ref('all')
  const page = ref(1)
  const pageSize = ref<20 | 50 | 100>(20)
  const totalStudents = ref(0)
  const summaries = useState<Record<string, StudentSummary | undefined>>('admin-students-summaries', () => ({}))
  const summaryKey = computed(() => grade.value + '|' + cakupanSiswa.value + '|' + rombelSayaJenjangIds.value.join(','))
  const summary = computed(() => summaries.value[summaryKey.value] ?? EMPTY_SUMMARY)
  const detailModalStudent = ref<StudentItem | null>(null)
  const isFormModalOpen = ref(false)
  const formModalMode = ref<'add' | 'edit'>('add')
  const formStudent = ref<Partial<StudentItem>>({})
  const deleteConfirmStudent = ref<StudentItem | null>(null)
  const isImportModalOpen = ref(false)

  const classById = computed(() => new Map(classes.value.map(item => [item.id, item])))

  // Cakupan Data Siswa (26 Des 2026): wali kelas hanya melihat dan
  // mengupdate siswa rombel perwaliannya. Mengikuti setting RBAC peran
  // (panel Hak Akses -> Data Siswa -> Cakupan data); Superadmin semua.
  const cakupanSiswa = computed(() => cakupanSiswaDariRbac({
    adalahSuperadmin: rbac.adalahSuperadmin.value,
    penegakanAktif: rbac.penegakanAktif.value,
    bolehLihatSiswa: rbac.bisaSaya('Data Siswa', 'lihat'),
    cakupan: rbac.cakupanSaya('Data Siswa')
  }))
  const hanyaRombelSaya = computed(() => cakupanSiswa.value === 'rombel-saya')
  const rombelSaya = computed(() => classes.value.filter(item => rombelWaliIds([item], rbac.state.value.subjekSaya).length))
  const rombelSayaIds = computed(() => rombelSaya.value.map(item => item.id))
  const rombelSayaJenjangIds = computed(() => rombelSaya.value.filter(item => item.grade === grade.value).map(item => item.id))
  const siswaDiRombelSaya = (classId?: string | null) => !!classId && rombelSayaIds.value.includes(classId)
  // Untuk halaman detail siswa: bolehkah akun ini melihat siswa kelas ini?
  const cekAksesSiswa = async (classId?: string | null): Promise<boolean> => {
    await rbac.muat()
    if (!classes.value.length) await fetchClasses()
    if (cakupanSiswa.value === 'semua') return true
    return cakupanSiswa.value === 'rombel-saya' && siswaDiRombelSaya(classId)
  }
  const pesanDiLuarRombel = 'Data siswa ini bukan siswa kelas perwalian Anda.'
  const mapRow = (row: any): StudentItem => {
    const cls = classById.value.get(row.class_id)
    return {
      id: row.id, nis: row.nis ?? '', nisn: row.nisn ?? '', nik: row.nik ?? '',
      noKk: row.family_card_number ?? '', name: row.name ?? '', gender: row.gender,
      level: row.grade, classId: row.class_id ?? undefined, className: cls?.name ?? '',
      major: cls?.major ?? '', birthPlace: row.birth_place ?? '', birthDate: row.birth_date ?? '',
      religion: row.religion ?? '', address: row.address ?? '', rt: row.rt ?? '', rw: row.rw ?? '',
      village: row.village ?? '', district: row.district ?? '', city: row.city ?? '',
      province: row.province ?? '', postalCode: row.postal_code ?? '', email: row.email ?? '',
      prevSchoolNpsn: row.previous_school_npsn ?? '', prevSchoolAddress: row.previous_school_address ?? '',
      prevSchoolManual: !!row.previous_school_manual,
      childStatus: row.child_status ?? '', shirtSize: row.shirt_size ?? '', spmbMajor: row.spmb_major ?? '',
      guardianSource: row.guardian_source ?? '', notificationRecipient: row.notification_recipient ?? '',
      prevSchoolNsm: row.previous_school_nsm ?? '', prevSchoolLevel: row.previous_school_level ?? '',
      prevSchoolStatus: row.previous_school_status ?? '', prevSchoolVillage: row.previous_school_village ?? '',
      prevSchoolDistrict: row.previous_school_district ?? '', prevSchoolCity: row.previous_school_city ?? '',
      prevSchoolProvince: row.previous_school_province ?? '', prevSchoolPostalCode: row.previous_school_postal_code ?? '',
      spmbRegistrationId: row.spmb_registration_id ?? '', documents: row.documents ?? null,
      masterKurang: kekuranganMaster(row, { kolomAda: Object.keys(row) }),
      livingType: row.living_type ?? '', transportation: row.transportation ?? '', phone: row.phone ?? '',
      fatherName: row.father_name ?? '', fatherBirthYear: row.father_birth_year ? String(row.father_birth_year) : '',
      fatherEducation: row.father_education ?? '', fatherJob: row.father_job ?? '',
      fatherIncome: row.father_income ?? '', fatherNik: row.father_nik ?? '', fatherPhone: row.father_phone ?? '', fatherEmail: row.father_email ?? '',
      fatherRelation: row.father_relation ?? '', fatherFamilyCardNumber: row.father_family_card_number ?? '', fatherBirthPlace: row.father_birth_place ?? '', fatherBirthDate: row.father_birth_date ?? '', fatherAddress: row.father_address ?? '', fatherVillage: row.father_village ?? '', fatherDistrict: row.father_district ?? '', fatherCity: row.father_city ?? '', fatherProvince: row.father_province ?? '', fatherPostalCode: row.father_postal_code ?? '',
      motherName: row.mother_name ?? '', motherBirthYear: row.mother_birth_year ? String(row.mother_birth_year) : '',
      motherEducation: row.mother_education ?? '', motherJob: row.mother_job ?? '',
      motherIncome: row.mother_income ?? '', motherNik: row.mother_nik ?? '', motherPhone: row.mother_phone ?? '', motherEmail: row.mother_email ?? '',
      motherRelation: row.mother_relation ?? '', motherFamilyCardNumber: row.mother_family_card_number ?? '', motherBirthPlace: row.mother_birth_place ?? '', motherBirthDate: row.mother_birth_date ?? '', motherAddress: row.mother_address ?? '', motherVillage: row.mother_village ?? '', motherDistrict: row.mother_district ?? '', motherCity: row.mother_city ?? '', motherProvince: row.mother_province ?? '', motherPostalCode: row.mother_postal_code ?? '',
      guardianName: row.guardian_name ?? '', guardianRelation: row.guardian_relation ?? '',
      guardianNik: row.guardian_nik ?? '', guardianFamilyCardNumber: row.guardian_family_card_number ?? '',
      guardianBirthPlace: row.guardian_birth_place ?? '', guardianBirthDate: row.guardian_birth_date ?? '',
      guardianEmail: row.guardian_email ?? '', guardianPhone: row.guardian_phone ?? '',
      guardianEducation: row.guardian_education ?? '', guardianJob: row.guardian_job ?? '',
      guardianIncome: row.guardian_income ?? '', guardianAddress: row.guardian_address ?? '',
      guardianVillage: row.guardian_village ?? '', guardianDistrict: row.guardian_district ?? '',
      guardianCity: row.guardian_city ?? '', guardianProvince: row.guardian_province ?? '',
      guardianPostalCode: row.guardian_postal_code ?? '',
      prevSchool: row.previous_school ?? '', prevDiplomaNo: row.previous_diploma_number ?? '',
      birthOrder: row.birth_order ?? undefined, siblingsCount: row.siblings_count ?? undefined,
      weight: row.weight_kg ?? undefined, height: row.height_cm ?? undefined,
      headCircumference: row.head_circumference_cm ?? undefined, distanceKm: row.distance_km ?? undefined,
      hobby: row.hobby ?? '', ambition: row.ambition ?? '', entryDate: row.entry_date ?? '',
      rfidUid: row.rfid_cards?.find((card: any) => card.active)?.uid ?? '',
      hasRfid: Boolean(row.rfid_cards?.some((card: any) => card.active)),
      status: row.student_status ?? (row.active ? 'Aktif' : 'Nonaktif'),
      statusDate: row.status_date ?? '', statusReason: row.status_reason ?? '',
      transferSchool: row.transfer_school ?? '', transferLetterNo: row.transfer_letter_no ?? '',
      raportTtd: row.raport_ttd_orang_tua ?? '',
      attendancePct: Number(row.attendance_pct ?? 0), entryYear: row.entry_year ? String(row.entry_year) : '',
      notes: row.notes ?? ''
    }
  }

  const findClass = (name: unknown, level: 'SMP' | 'SMK') => {
    const target = clean(name).toLocaleLowerCase('id-ID')
    return classes.value.find(item => item.grade === level && item.name.trim().toLocaleLowerCase('id-ID') === target)
  }

  // Kolom migrasi 0163/0164/0179 hanya ikut select/payload bila sudah ada di DB (probe sekali per migrasi).
  let kolomBaruAda: KolomBaruAda | null = null
  const cekKolomBaru = async (): Promise<KolomBaruAda> => {
    if (kolomBaruAda === null) {
      const [a, b, c, d] = await Promise.all([
        supabase.from('students').select(KOLOM_BARU_0163.join(', ')).limit(1),
        supabase.from('students').select(KOLOM_BARU_0164.join(', ')).limit(1),
        supabase.from('students').select(KOLOM_BARU_0179.join(', ')).limit(1),
        supabase.from('students').select('raport_ttd_orang_tua').limit(1)
      ])
      kolomBaruAda = { ada0163: !a.error, ada0164: !b.error, ada0179: !c.error, ada0180: !d.error }
    }
    return kolomBaruAda
  }
  const blokPayload = (data: Partial<StudentItem>, awal: 'father' | 'mother' | 'guardian') => Object.fromEntries(
    [['relation', 'Relation'], ['family_card_number', 'FamilyCardNumber'], ['birth_place', 'BirthPlace'],
     ['birth_date', 'BirthDate'], ['address', 'Address'], ['village', 'Village'], ['district', 'District'],
     ['city', 'City'], ['province', 'Province'], ['postal_code', 'PostalCode']]
      .map(([kolom, camel]) => [`${awal}_${kolom}`, textOrNull((data as any)[awal + camel])])
  )
  const toPayload = (data: Partial<StudentItem>, cls?: StudentClass, ada: KolomBaruAda = { ada0163: false, ada0164: false, ada0179: false, ada0180: false }) => ({
    ...(ada.ada0179 ? {
      status_date: textOrNull(data.statusDate), status_reason: textOrNull(data.statusReason),
      transfer_school: textOrNull(data.transferSchool), transfer_letter_no: textOrNull(data.transferLetterNo)
    } : {}),
    ...(ada.ada0180 && data.raportTtd ? { raport_ttd_orang_tua: data.raportTtd } : {}),
    ...(ada.ada0163 ? {
      province: textOrNull(data.province), postal_code: textOrNull(data.postalCode), email: textOrNull(data.email),
      previous_school_npsn: textOrNull(data.prevSchoolNpsn), previous_school_address: textOrNull(data.prevSchoolAddress),
      previous_school_manual: !!data.prevSchoolManual
    } : {}),
    ...(ada.ada0164 ? {
      child_status: textOrNull(data.childStatus), shirt_size: textOrNull(data.shirtSize),
      spmb_major: textOrNull(data.spmbMajor), guardian_source: textOrNull(data.guardianSource),
      notification_recipient: textOrNull(data.notificationRecipient),
      previous_school_nsm: textOrNull(data.prevSchoolNsm), previous_school_level: textOrNull(data.prevSchoolLevel),
      previous_school_status: textOrNull(data.prevSchoolStatus), previous_school_village: textOrNull(data.prevSchoolVillage),
      previous_school_district: textOrNull(data.prevSchoolDistrict), previous_school_city: textOrNull(data.prevSchoolCity),
      previous_school_province: textOrNull(data.prevSchoolProvince), previous_school_postal_code: textOrNull(data.prevSchoolPostalCode),
      ...blokPayload(data, 'father'), ...blokPayload(data, 'mother'),
      guardian_name: textOrNull(data.guardianName), guardian_relation: textOrNull(data.guardianRelation),
      guardian_nik: textOrNull(data.guardianNik), guardian_email: textOrNull(data.guardianEmail),
      guardian_phone: textOrNull(data.guardianPhone), guardian_education: textOrNull(data.guardianEducation),
      guardian_job: textOrNull(data.guardianJob), guardian_income: textOrNull(data.guardianIncome),
      ...blokPayload(data, 'guardian'),
      // Referensi SPMB/dokumen tidak diedit form: hanya ikut bila memang ada nilainya.
      ...(data.spmbRegistrationId ? { spmb_registration_id: data.spmbRegistrationId } : {}),
      ...(data.documents ? { documents: data.documents } : {})
    } : {}),
    nis: textOrNull(data.nis), nisn: clean(data.nisn), nik: textOrNull(data.nik),
    family_card_number: textOrNull(data.noKk), name: clean(data.name), gender: data.gender ?? 'L',
    grade: data.level ?? grade.value, class_id: cls?.id ?? null, birth_place: textOrNull(data.birthPlace),
    birth_date: textOrNull(data.birthDate), religion: textOrNull(data.religion),
    address: textOrNull(data.address), rt: textOrNull(data.rt), rw: textOrNull(data.rw),
    village: textOrNull(data.village), district: textOrNull(data.district), city: textOrNull(data.city),
    living_type: textOrNull(data.livingType), transportation: textOrNull(data.transportation),
    phone: textOrNull(data.phone), father_name: textOrNull(data.fatherName),
    father_birth_year: Number(String(data.fatherBirthDate || '').slice(0, 4)) || numberOrNull(data.fatherBirthYear), father_education: textOrNull(data.fatherEducation),
    father_job: textOrNull(data.fatherJob), father_income: textOrNull(data.fatherIncome),
    father_nik: textOrNull(data.fatherNik), father_phone: textOrNull(data.fatherPhone), father_email: textOrNull(data.fatherEmail),
    mother_name: textOrNull(data.motherName), mother_birth_year: Number(String(data.motherBirthDate || '').slice(0, 4)) || numberOrNull(data.motherBirthYear),
    mother_education: textOrNull(data.motherEducation), mother_job: textOrNull(data.motherJob),
    mother_income: textOrNull(data.motherIncome), mother_nik: textOrNull(data.motherNik),
    mother_phone: textOrNull(data.motherPhone), mother_email: textOrNull(data.motherEmail), previous_school: textOrNull(data.prevSchool),
    previous_diploma_number: textOrNull(data.prevDiplomaNo), birth_order: numberOrNull(data.birthOrder),
    siblings_count: numberOrNull(data.siblingsCount), weight_kg: numberOrNull(data.weight),
    height_cm: numberOrNull(data.height), head_circumference_cm: numberOrNull(data.headCircumference),
    distance_km: numberOrNull(data.distanceKm), hobby: textOrNull(data.hobby),
    ambition: textOrNull(data.ambition), entry_date: textOrNull(data.entryDate),
    attendance_pct: numberOrNull(data.attendancePct) ?? 0,
    student_status: data.status ?? 'Aktif', entry_year: numberOrNull(data.entryYear),
    notes: textOrNull(data.notes), active: (data.status ?? 'Aktif') === 'Aktif'
  })

  // Ambil id siswa yang punya kartu RFID aktif (dipakai filter RFID dan statistik).
  const fetchActiveRfidIds = async () => {
    // Paginasi: batas bawaan PostgREST 1000 baris per request.
    const rfidResult = await ambilSemuaHalaman<any>((dari, sampai) => supabase.from('rfid_cards')
      .select('student_id').eq('active', true).not('student_id', 'is', null)
      .order('uid').range(dari, sampai))
    if (rfidResult.error) throw rfidResult.error
    return rfidResult.data.map((item: any) => item.student_id).filter(Boolean) as string[]
  }

  // Statistik per jenjang: dihitung sekali lalu di-cache; tidak ikut berjalan saat cari/filter/pindah halaman.
  const fetchSummary = async (level: 'SMP' | 'SMK', rfidIdsPromise: Promise<string[]>): Promise<StudentSummary> => {
    // Cakupan wali: hitungan KPI/tab hanya siswa rombel perwaliannya.
    const idsSaya = rombelSaya.value.filter(item => item.grade === level).map(item => item.id)
    const count = () => {
      let q: any = supabase.from('students').select('id', { count: 'exact', head: true }).eq('grade', level).neq('student_status', 'Calon Siswa')
      if (hanyaRombelSaya.value) q = idsSaya.length ? q.in('class_id', idsSaya) : q.eq('class_id', '00000000-0000-0000-0000-000000000000')
      return q
    }
    const rfidCountPromise = rfidIdsPromise.then(ids => ids.length
      ? count().eq('student_status', 'Aktif').in('id', ids)
      : { count: 0, error: null })
    const calonCount = () => {
      // Calon Siswa tanpa kelas tidak tampil untuk wali (cakupan rombel sendiri).
      let q: any = supabase.from('students').select('id', { count: 'exact', head: true })
        .eq('grade', level).eq('student_status', 'Calon Siswa')
      if (hanyaRombelSaya.value) q = q.eq('class_id', '00000000-0000-0000-0000-000000000000')
      return q
    }
    const [totalResult, boysResult, girlsResult, activeResult, rfidCountResult, nonaktifResult, pindahResult, lulusResult, calonResult] = await Promise.all([
      count(), count().eq('gender', 'L'), count().eq('gender', 'P'), count().eq('student_status', 'Aktif'), rfidCountPromise,
      count().eq('student_status', 'Nonaktif'), count().eq('student_status', 'Pindah'),
      count().eq('student_status', 'Lulus'), calonCount()
    ])
    const failed = totalResult.error || boysResult.error || girlsResult.error || activeResult.error || rfidCountResult.error
      || nonaktifResult.error || pindahResult.error || lulusResult.error || calonResult.error
    if (failed) throw failed
    return {
      total: totalResult.count ?? 0, boys: boysResult.count ?? 0, girls: girlsResult.count ?? 0,
      activeCount: activeResult.count ?? 0, rfidCount: rfidCountResult.count ?? 0,
      nonaktifCount: nonaktifResult.count ?? 0, pindahCount: pindahResult.count ?? 0,
      lulusCount: lulusResult.count ?? 0, calonCount: calonResult.count ?? 0
    }
  }

  const fetchClasses = async () => {
    const classResult = await supabase.from('classes').select('id, name, grade, major, academic_year, homeroom_teacher_id').eq('active', true)
      .order('academic_year', { ascending: false }).order('name')
    if (classResult.error) throw classResult.error
    classes.value = (classResult.data ?? []).map((row: any) => ({
      id: row.id, name: row.name, grade: row.grade, major: row.major ?? '',
      homeroomTeacherId: row.homeroom_teacher_id ?? null
    }))
  }

  let requestVersion = 0
  // refresh = true memaksa kelas dan statistik diambil ulang (setelah tambah/ubah/hapus/impor).
  const load = async (refresh = false) => {
    const version = ++requestVersion
    const level = grade.value
    loading.value = true
    error.value = null
    try {
      await rbac.muat()
      const needClasses = refresh || !classes.value.length
      if (needClasses) await fetchClasses()
      const kunciRingkasan = summaryKey.value
      const needSummary = refresh || !summaries.value[kunciRingkasan]
      let rfidIdsPromise: Promise<string[]> | null = null
      const getRfidIds = () => (rfidIdsPromise ??= fetchActiveRfidIds())
      const summaryPromise = needSummary ? fetchSummary(level, getRfidIds()) : null
      // Tangkap galat lebih awal agar tidak menjadi unhandled rejection bila alur lain keluar duluan.
      summaryPromise?.catch(() => {})
      const finish = async () => {
        if (summaryPromise) {
          const result = await summaryPromise
          if (version === requestVersion) summaries.value = { ...summaries.value, [kunciRingkasan]: result }
        }
      }
      let rfidIds: string[] | null = null
      if (selectedRfid.value !== 'all') rfidIds = await getRfidIds()
      // Calon Siswa SPMB hanya tampil di section Siswa SPMB, bukan di Data Siswa.
      const kolomList = kolomSelect(LIST_COLUMNS, await cekKolomBaru())
      let query: any = supabase.from('students').select(kolomList, { count: 'exact' })
        .eq('grade', level).neq('student_status', 'Calon Siswa').order('name')
      // Cakupan wali ditegakkan di query: siswa kelas lain tidak ikut diunduh.
      if (cakupanSiswa.value === 'tidak-ada') {
        students.value = []; totalStudents.value = 0
        await finish()
        return
      }
      if (hanyaRombelSaya.value) {
        if (!rombelSayaJenjangIds.value.length) {
          students.value = []; totalStudents.value = 0
          await finish()
          return
        }
        query = query.in('class_id', rombelSayaJenjangIds.value)
      }
      const keyword = clean(searchQuery.value).replace(/[,%_()]/g, ' ')
      if (keyword) {
        const pattern = '*' + keyword + '*'
        query = query.or(['name', 'nis', 'nisn', 'nik', 'village', 'father_name', 'mother_name']
          .map(column => column + '.ilike.' + pattern).join(','))
      }
      const emptyResult = async () => {
        if (version !== requestVersion) return
        students.value = []; totalStudents.value = 0
        await finish()
      }
      if (selectedClass.value !== 'all') {
        const cls = findClass(selectedClass.value, level)
        if (!cls || (hanyaRombelSaya.value && !siswaDiRombelSaya(cls.id))) return await emptyResult()
        query = query.eq('class_id', cls.id)
      }
      if (selectedMajor.value !== 'all') {
        const classIds = classes.value.filter(item => item.grade === level && item.major === selectedMajor.value
          && (!hanyaRombelSaya.value || siswaDiRombelSaya(item.id))).map(item => item.id)
        if (!classIds.length) return await emptyResult()
        query = query.in('class_id', classIds)
      }
      if (selectedGender.value !== 'all') query = query.eq('gender', selectedGender.value)
      if (selectedStatus.value !== 'all') query = query.eq('student_status', selectedStatus.value)
      if (rfidIds) {
        if (selectedRfid.value === 'yes') {
          if (!rfidIds.length) return await emptyResult()
          query = query.in('id', rfidIds)
        } else if (rfidIds.length) {
          query = query.not('id', 'in', '(' + rfidIds.join(',') + ')')
        }
      }
      const [studentResult] = await Promise.all([
        query.range((page.value - 1) * pageSize.value, page.value * pageSize.value - 1),
        finish()
      ])
      if (studentResult.error) throw studentResult.error
      if (version !== requestVersion) return
      students.value = (studentResult.data ?? []).map(mapRow)
      totalStudents.value = studentResult.count ?? 0
    } catch (cause: any) {
      if (version !== requestVersion) return
      students.value = []
      totalStudents.value = 0
      error.value = 'Data siswa gagal dimuat dari Supabase: ' + (cause?.message ?? 'kesalahan tidak diketahui')
    } finally {
      if (version === requestVersion) loading.value = false
    }
  }

  const currentGradeStudents = computed(() => students.value)
  const classOptions = computed(() => Array.from(new Set(classes.value
    .filter(item => item.grade === grade.value && (!hanyaRombelSaya.value || siswaDiRombelSaya(item.id)))
    .map(item => item.name))))
  const majorOptions = computed(() => grade.value === 'SMP' ? [] : Array.from(new Set(classes.value
    .filter(item => item.grade === 'SMK' && item.major && (!hanyaRombelSaya.value || siswaDiRombelSaya(item.id)))
    .map(item => item.major))))
  // Jurusan per nama kelas, agar form edit menurunkan jurusan dari rombel terpilih.
  const classMajors = computed(() => Object.fromEntries(classes.value.filter(c => c.major).map(c => [c.name, c.major])))
  const filteredStudents = computed(() => students.value)
  const totalPages = computed(() => Math.max(1, Math.ceil(totalStudents.value / pageSize.value)))
  const pageStart = computed(() => totalStudents.value ? (page.value - 1) * pageSize.value + 1 : 0)
  const pageEnd = computed(() => Math.min(page.value * pageSize.value, totalStudents.value))
  const stats = computed(() => {
    const active = summary.value.activeCount
    const rfidCount = summary.value.rfidCount
    return {
      total: summary.value.total, boys: summary.value.boys, girls: summary.value.girls, rfidCount,
      rfidPct: active ? Math.round(rfidCount / active * 100) : 0,
      activeCount: active, totalClasses: classOptions.value.length,
      nonaktifCount: summary.value.nonaktifCount, pindahCount: summary.value.pindahCount,
      lulusCount: summary.value.lulusCount, calonCount: summary.value.calonCount
    }
  })

  // Baris lengkap (semua kolom detail) diambil per siswa saat dibutuhkan, bukan di daftar.
  const fetchFullStudent = async (id: string) => {
    let result = await supabase.from('students').select(kolomSelect(FULL_COLUMNS, await cekKolomBaru(), true)).eq('id', id).maybeSingle()
    if (result.error) result = await supabase.from('students').select(FULL_COLUMNS).eq('id', id).maybeSingle()
    return result.error || !result.data ? null : mapRow(result.data)
  }
  const viewDetail = async (item: StudentItem) => {
    if (hanyaRombelSaya.value && !siswaDiRombelSaya(item.classId)) { error.value = pesanDiLuarRombel; return }
    detailModalStudent.value = await fetchFullStudent(item.id) ?? item
  }
  const closeDetail = () => { detailModalStudent.value = null }
  const openAddModal = () => {
    if (hanyaRombelSaya.value) { error.value = 'Wali kelas tidak menambah siswa baru. Hubungi Admin TU.'; return }
    formModalMode.value = 'add'
    formStudent.value = {
      level: grade.value, gender: 'L', religion: 'Islam', status: 'Aktif',
      attendancePct: 100, hasRfid: false, entryYear: String(new Date().getFullYear())
    }
    isFormModalOpen.value = true
  }
  const openEditModal = async (item: StudentItem) => {
    await rbac.muat()
    if (!classes.value.length) await fetchClasses()
    if (hanyaRombelSaya.value && !siswaDiRombelSaya(item.classId)) { error.value = pesanDiLuarRombel; return }
    const full = await fetchFullStudent(item.id) ?? item
    if (hanyaRombelSaya.value && !siswaDiRombelSaya(full.classId)) { error.value = pesanDiLuarRombel; return }
    formModalMode.value = 'edit'
    formStudent.value = { ...full } // salinan datar: structuredClone gagal pada objek reaktif Vue
    isFormModalOpen.value = true
  }
  const openEditById = async (id: string) => {
    if (!classes.value.length) await fetchClasses()
    const full = await fetchFullStudent(id)
    if (!full) {
      error.value = 'Data siswa tidak ditemukan.'
      return
    }
    await openEditModal(full)
  }
  const closeFormModal = () => { isFormModalOpen.value = false; formStudent.value = {} }
  // Hanya nama yang wajib; NISN boleh kosong (calon impor TU) tetapi bila diisi harus
  // tepat 10 digit. NIS dan kelas boleh kosong (data induk belum lengkap).
  const validate = (data: Partial<StudentItem>) => {
    const level = data.level ?? grade.value
    if (!clean(data.name)) return { message: 'Nama lengkap wajib diisi.' }
    if (clean(data.nisn) && !/^\d{10}$/.test(clean(data.nisn))) return { message: 'NISN harus tepat 10 digit.' }
    if (!clean(data.className)) return { cls: undefined }
    const cls = findClass(data.className, level)
    if (!cls) return { message: 'Kelas "' + data.className + '" tidak ditemukan pada jenjang ' + level + '.' }
    return { cls }
  }

  const syncRfid = async (studentId: string, uid: unknown) => {
    const normalizedUid = clean(uid)
    if (!normalizedUid) {
      return supabase.from('rfid_cards').update({ active: false }).eq('student_id', studentId)
    }
    return supabase.from('rfid_cards').upsert({
      uid: normalizedUid,
      student_id: studentId,
      teacher_id: null,
      active: true
    }, { onConflict: 'uid' })
  }

  // Backup ke Google Spreadsheet (server/api/admin/siswa/sync-sheets.post.ts). Auto-sync ditunda 3 dtk supaya
  // rentetan simpan/import jadi satu kiriman; kegagalan auto-sync tidak mengganggu simpan, hanya muncul di sheetsError.
  const syncingSheets = ref(false)
  const sheetsError = ref<string | null>(null)
  const syncSheets = async (target?: 'SMP' | 'SMK'): Promise<StudentMutationResult> => {
    if (hanyaRombelSaya.value) {
      return { success: false, message: 'Sync Spreadsheet hanya untuk pengelola data siswa.' }
    }
    const level = target ?? grade.value
    syncingSheets.value = true
    try {
      const res = await $fetch<{ jumlah: number }>('/api/admin/siswa/sync-sheets', { method: 'POST', body: { grade: level } })
      sheetsError.value = null
      return { success: true, message: res.jumlah + ' siswa ' + level + ' tersinkron ke Google Spreadsheet.' }
    } catch (e: any) {
      sheetsError.value = e?.data?.statusMessage ?? e?.message ?? 'Sync Spreadsheet gagal.'
      return { success: false, message: sheetsError.value as string }
    } finally {
      syncingSheets.value = false
    }
  }
  let syncTimer: ReturnType<typeof setTimeout> | null = null
  const syncSheetsLater = () => {
    if (hanyaRombelSaya.value) return
    const level = grade.value
    if (syncTimer) clearTimeout(syncTimer)
    syncTimer = setTimeout(() => { void syncSheets(level) }, 3000)
  }

  const saveStudent = async (data: Partial<StudentItem>): Promise<StudentMutationResult> => {
    error.value = null
    await rbac.muat()
    if (!classes.value.length) await fetchClasses()
    if (hanyaRombelSaya.value && formModalMode.value === 'add') {
      error.value = 'Wali kelas tidak menambah siswa baru. Hubungi Admin TU.'
      return { success: false, message: error.value }
    }
    const checked = validate(data)
    if (checked.message) {
      error.value = checked.message
      return { success: false, message: error.value }
    }
    // Baris asal dari database: pagar cakupan wali + perubahan status tidak
    // percaya isi form (UI bisa dibobol, jalur simpan ini yang menolak).
    let statusAsal: string | undefined
    if (formModalMode.value === 'edit' && data.id) {
      const asal = await supabase.from('students').select('class_id, student_status').eq('id', data.id).maybeSingle()
      if (asal.error || !asal.data) {
        error.value = 'Data siswa tidak ditemukan.'
        return { success: false, message: error.value }
      }
      statusAsal = asal.data.student_status ?? undefined
      if (hanyaRombelSaya.value) {
        if (!siswaDiRombelSaya(asal.data.class_id)) {
          error.value = pesanDiLuarRombel
          return { success: false, message: error.value }
        }
        if (!checked.cls || checked.cls.id !== asal.data.class_id) {
          error.value = 'Kelas siswa terkunci untuk wali kelas. Pindah rombel lewat Admin TU.'
          return { success: false, message: error.value }
        }
      }
      if (data.status && statusAsal && data.status !== statusAsal && !bolehUbahStatus.value) {
        error.value = 'Hanya Superadmin dan Admin TU yang boleh mengubah status siswa.'
        return { success: false, message: error.value }
      }
    }
    const payload = toPayload(data, checked.cls, await cekKolomBaru())
    const result = formModalMode.value === 'add'
      ? await supabase.from('students').insert(payload).select('id').single()
      : await supabase.from('students').update(payload).eq('id', data.id).select('id').single()
    if (result.error) {
      error.value = mutationErrorMessage('Data siswa gagal disimpan: ', result.error)
      return { success: false, message: error.value }
    }
    // Status berubah lewat form edit: catat riwayat yang sama seperti aksi
    // Ubah Status (sesudah 0179), supaya tidak ada jalur tanpa jejak.
    const statusLamaForm = formModalMode.value === 'edit' ? (statusAsal ?? formStudent.value.status) : undefined
    if (statusLamaForm && data.status && data.status !== statusLamaForm) {
      await catatRiwayatStatus(result.data.id, statusLamaForm, {
        statusBaru: data.status, tanggalEfektif: new Date().toISOString().slice(0, 10),
        alasan: 'Diubah lewat form edit data siswa'
      })
    }
    const rfidResult = await syncRfid(result.data.id, data.rfidUid)
    if (rfidResult.error) {
      error.value = 'Data siswa tersimpan, tetapi RFID gagal disinkronkan: ' + rfidResult.error.message
      return { success: false, message: error.value }
    }
    await load(true)
    syncSheetsLater()
    closeFormModal()
    operationMessage.value = 'Data ' + data.name + ' berhasil disimpan' + (checked.cls ? ' dan tersambung ke kelas ' + checked.cls.name : '') + '.'
    return { success: true, message: operationMessage.value }
  }

  // ===== Status & arsip siswa (0179) =====
  // Hanya Superadmin + Admin TU (staff_adm) yang boleh mengubah status;
  // tombol disembunyikan untuk peran lain dan jalur simpan menolak di sini.
  const bolehUbahStatus = computed(() => bolehUbahStatusSiswa({
    adalahSuperadmin: rbac.adalahSuperadmin.value,
    kunciPeran: rbac.peranSaya.value?.kunci,
    penegakanAktif: rbac.penegakanAktif.value
  }))
  const statusModalStudent = ref<StudentItem | null>(null)
  const openStatusModal = (item: StudentItem) => { statusModalStudent.value = item }
  const closeStatusModal = () => { statusModalStudent.value = null }

  // Tulis baris riwayat bila tabel 0179 sudah ada. Mengembalikan false bila
  // migrasi belum jalan / ditolak RLS — pemanggil wajib jujur ke pengguna,
  // tidak mengklaim keterangan tersimpan.
  const catatRiwayatStatus = async (studentId: string, statusLama: string, input: UbahStatusInput): Promise<boolean> => {
    const ada = await cekKolomBaru()
    if (!ada.ada0179) return false
    const { data: sesi } = await supabase.auth.getSession()
    const hasil = await supabase.from('student_status_history')
      .insert(barisRiwayatStatus(studentId, statusLama, input, sesi?.session?.user?.id ?? null))
    return !hasil.error
  }

  const ubahStatusSiswa = async (item: StudentItem, input: UbahStatusInput): Promise<StudentMutationResult> => {
    if (!bolehUbahStatus.value) {
      return { success: false, message: 'Hanya Superadmin dan Admin TU yang boleh mengubah status siswa.' }
    }
    const tidakValid = validasiUbahStatus(item.status, input)
    if (tidakValid) return { success: false, message: tidakValid }
    const ada = await cekKolomBaru()
    const result = await supabase.from('students')
      .update(payloadUbahStatus(input, ada.ada0179)).eq('id', item.id)
    if (result.error) {
      error.value = 'Status siswa gagal diubah: ' + result.error.message
      return { success: false, message: error.value }
    }
    const riwayatTersimpan = await catatRiwayatStatus(item.id, item.status, input)
    closeStatusModal()
    await load(true)
    syncSheetsLater()
    operationMessage.value = item.name + ' sekarang berstatus ' + labelStatusSiswa(input.statusBaru) + '.'
      + (ada.ada0179 && riwayatTersimpan ? ' Keterangan dan riwayat tersimpan di arsip.'
        : ' Keterangan/riwayat belum tersimpan karena migrasi 0179 belum dijalankan.')
    return { success: true, message: operationMessage.value }
  }

  // Timeline riwayat untuk detail siswa. Tabel belum ada (0179 belum jalan)
  // -> adaTabel false, halaman menampilkan status saat ini saja tanpa error.
  const fetchStatusHistory = async (studentId: string): Promise<{ adaTabel: boolean, rows: any[] }> => {
    const ada = await cekKolomBaru()
    if (!ada.ada0179) return { adaTabel: false, rows: [] }
    const result = await supabase.from('student_status_history')
      .select('id, status_lama, status_baru, tanggal_efektif, alasan, sekolah_tujuan, nomor_surat, created_at')
      .eq('student_id', studentId).order('created_at', { ascending: false })
    if (result.error) return { adaTabel: false, rows: [] }
    return { adaTabel: true, rows: result.data ?? [] }
  }

  // Jalur lama "Nonaktifkan" dilebur ke Ubah Status: satu perilaku saja.
  const confirmDelete = (item: StudentItem) => { openStatusModal(item) }
  const cancelDelete = () => { deleteConfirmStudent.value = null; closeStatusModal() }
  const executeDelete = async (): Promise<StudentMutationResult> => {
    const item = deleteConfirmStudent.value ?? statusModalStudent.value
    if (!item) return { success: false, message: 'Siswa tidak ditemukan.' }
    const hasil = await ubahStatusSiswa(item, {
      statusBaru: 'Nonaktif', tanggalEfektif: new Date().toISOString().slice(0, 10),
      alasan: 'Dinonaktifkan dari Data Siswa'
    })
    if (hasil.success) deleteConfirmStudent.value = null
    return hasil
  }

  // Impor Excel/CSV (26 Des 2026): semantik merge — hanya sel terisi yang
  // diterapkan, sel kosong/kolom absen tidak menghapus data lama (termasuk
  // RFID). Pencocokan siswa lama: NIS dulu (sejenjang; NIS sama = siswa
  // sama, NISN baru memperbarui baris/id yang sama agar relasi nilai tidak
  // berpindah), baru NISN bila NIS kosong/tidak ketemu; NIS vs NISN menunjuk
  // siswa berbeda = baris ditolak. Mode replace tetap menonaktifkan siswa
  // lama yang tidak ada di file (kecuali arsip Pindah/Lulus + Calon), mode
  // append hanya menambah. Jalur ini hanya menulis students, classes,
  // rfid_cards, student_status_history — tidak menyentuh tabel nilai.
  const importStudents = async (barisImpor: BarisImporSiswa[], mode: 'append' | 'replace' = 'append'): Promise<StudentMutationResult> => {
    error.value = null
    await rbac.muat()
    if (hanyaRombelSaya.value || cakupanSiswa.value === 'tidak-ada') {
      return { success: false, message: 'Import massal hanya untuk pengelola data siswa.', successCount: 0, failedRows: [] }
    }
    if (!classes.value.length) await fetchClasses()
    const ada = await cekKolomBaru()
    const failedRows: string[] = []
    const payloads: Record<string, any>[] = []
    // Cocok lewat NIS tetapi NISN berubah: di-update per id lama, BUKAN
    // upsert onConflict nisn (itu membuat baris baru / menabrak unik NIS dan
    // meninggalkan baris lama berisi nilai sebagai Nonaktif).
    const payloadsGantiNisn: Array<{ id: string, nisn: string, payload: Record<string, any> }> = []
    const rfidPerNisn = new Map<string, string>()
    const statusBerubah: Array<{ nisn: string, lama: string, input: UbahStatusInput }> = []
    const seenNisn = new Set<string>()
    const seenNis = new Set<string>()
    const seenExistingId = new Set<string>()
    // Nama rombel SMK = Kelas + Jurusan bila jurusan belum termasuk di nama kelas.
    const siap = barisImpor.filter(b => b.status === 'siap' && b.data).map((b) => {
      const data = { ...b.data } as Record<string, any>
      const kelas = clean(data.className)
      const jurusan = clean(data.major)
      if (grade.value === 'SMK' && kelas && jurusan && !kelas.toLocaleLowerCase('id-ID').includes(jurusan.toLocaleLowerCase('id-ID'))) {
        data.className = kelas + ' ' + jurusan
      }
      return { ...b, data }
    })
    // NISN unik lintas jenjang di database: cek semua jenjang agar impor tidak menimpa/menabrak siswa jenjang lain.
    // Paginasi wajib: tanpa range, PostgREST memotong di 1000 baris dan
    // pencocokan buta terhadap siswa di luar potongan itu.
    const [allResult, nikResult] = await Promise.all([
      ambilSemuaHalaman<any>((dari, sampai) => supabase.from('students')
        .select('id, nis, nisn, grade, student_status').order('id').range(dari, sampai)),
      ambilSemuaHalaman<any>((dari, sampai) => supabase.from('students')
        .select('nik, nisn').not('nik', 'is', null).order('id').range(dari, sampai))
    ])
    if (allResult.error) {
      return { success: false, message: 'Data siswa yang sudah ada gagal diperiksa: ' + (allResult.error as any).message }
    }
    const otherGradeNisn = new Set((allResult.data ?? []).filter((item: any) => item.grade !== grade.value).map((item: any) => clean(item.nisn)))
    // NIS hanya unik per jenjang (0012): pencocokan NIS dibatasi siswa
    // sejenjang ini; NISN unik lintas jenjang dicek lewat otherGradeNisn.
    const existingStudents = (allResult.data ?? []).filter((item: any) => item.grade === grade.value)
    if (nikResult.error) {
      return { success: false, message: 'NIK siswa yang sudah ada gagal diperiksa: ' + (nikResult.error as any).message }
    }
    const nikOwner = new Map((nikResult.data ?? []).map((item: any) => [clean(item.nik), clean(item.nisn)]))
    const seenNik = new Set<string>()
    const nikDikosongkan: string[] = []
    // Baris lengkap siswa lama yang akan diperbarui: dasar merge agar kolom
    // yang tidak ada di file tetap utuh.
    const lamaById = new Map<string, StudentItem>()
    if (mode === 'replace') {
      // Baris lengkap diambil per id hasil cocok NIS/NISN, agar siswa yang
      // NISN-nya berubah tetap ter-merge dari baris lamanya sendiri.
      const idLama = idHadirImporSiswa(siap.map(b => ({ nis: b.data.nis, nisn: b.data.nisn })), existingStudents)
      for (let i = 0; i < idLama.length; i += 500) {
        const hasil = await supabase.from('students')
          .select(kolomSelect(FULL_COLUMNS, ada, true)).eq('grade', grade.value)
          .in('id', idLama.slice(i, i + 500))
        if (hasil.error) {
          return { success: false, message: 'Data siswa lama gagal dibaca untuk merge impor: ' + hasil.error.message }
        }
        for (const row of hasil.data ?? []) lamaById.set((row as any).id, mapRow(row))
      }
    }
    // Rombel dibuat otomatis dari kolom Kelas + Jurusan; baris tanpa kelas tetap masuk tanpa rombel.
    const missingClasses = siap
      .filter(b => clean(b.data.className) && !findClass(b.data.className, grade.value))
      .map(b => ({ name: clean(b.data.className), major: clean(b.data.major) }))
    if (missingClasses.length) {
      const created = await createRecommendedClasses(missingClasses)
      if (!created.success) return { success: false, message: 'Impor dibatalkan. ' + created.message, successCount: 0, failedRows: [] }
    }
    for (const b of siap) {
      const item = b.data
      const label = 'Baris ' + b.baris + (item.name ? ' (' + item.name + ')' : '')
      const normalizedNis = clean(item.nis)
      const normalizedNisn = clean(item.nisn)
      // Patokan NIS dulu, baru NISN (cocokkanImporSiswa). Konflik NIS vs
      // NISN = tolak baris + laporkan, jangan menebak siswa mana yang benar.
      const cocok = cocokkanImporSiswa({ nis: normalizedNis, nisn: normalizedNisn }, existingStudents, otherGradeNisn)
      if (cocok.jenis === 'konflik') {
        failedRows.push(label + ': NIS ' + item.nis + ' milik siswa NISN ' + clean(cocok.siswaNis.nisn)
          + ', tetapi NISN ' + item.nisn + ' milik siswa lain (NIS ' + (clean(cocok.siswaNisn.nis) || '-') + '). Baris ditolak, periksa NIS/NISN-nya.')
        continue
      }
      if (cocok.jenis === 'nisn-jenjang-lain') {
        failedRows.push(label + ': NISN ' + item.nisn + ' sudah terdaftar di jenjang ' + (grade.value === 'SMP' ? 'SMK' : 'SMP') + '.')
        continue
      }
      const existing = cocok.jenis === 'cocok' ? cocok.siswa : undefined
      if (seenNisn.has(normalizedNisn) || (normalizedNis && seenNis.has(normalizedNis))
        || (existing && seenExistingId.has(existing.id))) {
        failedRows.push(label + ': NIS/NISN ganda di dalam file pada jenjang ' + grade.value + '.')
        continue
      }
      if (mode === 'append' && existing) {
        failedRows.push(label + ': siswa sudah terdaftar pada jenjang ' + grade.value
          + ' (cocok lewat ' + (cocok.jenis === 'cocok' ? cocok.lewat : '-') + '), mode Tambah Baru hanya untuk siswa baru. Gunakan Perbarui untuk mengubah data/NISN.')
        continue
      }
      if (existing?.student_status === 'Calon Siswa') {
        failedRows.push(label + ': siswa ini Calon Siswa SPMB, kelola lewat Manajemen SPMB.')
        continue
      }
      // Perubahan status lewat impor tunduk izin Ubah Status + wajib
      // TanggalStatus dan AlasanStatus (riwayat arsip).
      const statusLama = clean(existing?.student_status) || 'Aktif'
      let pendingStatus: { nisn: string, lama: string, input: UbahStatusInput } | null = null
      const statusBaru = b.hadir.includes('status') ? clean(item.status) : ''
      if (statusBaru && statusBaru !== statusLama) {
        if (!bolehUbahStatus.value) {
          failedRows.push(label + ': mengubah status hanya boleh Superadmin/Admin TU.')
          continue
        }
        if (!clean(item.statusDate) || !clean(item.statusReason)) {
          failedRows.push(label + ': perubahan status wajib mengisi TanggalStatus dan AlasanStatus.')
          continue
        }
        // Siswa baru langsung berstatus dari file: tidak ada riwayat
        // perubahan dari status lama yang tidak pernah ada.
        pendingStatus = existing ? {
          nisn: normalizedNisn, lama: statusLama,
          input: {
            statusBaru: statusBaru as StatusSiswa, tanggalEfektif: clean(item.statusDate),
            alasan: clean(item.statusReason), sekolahTujuan: clean(item.transferSchool),
            nomorSurat: clean(item.transferLetterNo)
          }
        } : null
      }
      const lama = existing ? lamaById.get(existing.id) : undefined
      if (mode === 'replace' && existing && !lama) {
        // Tanpa baris lama, merge akan menulis null ke kolom yang tidak ada
        // di file. Tolak barisnya daripada menghapus data lama.
        failedRows.push(label + ': data siswa lama gagal dibaca untuk merge, baris dilewati agar data lama tidak terhapus.')
        continue
      }
      const hadir = [...b.hadir]
      const nik = clean(item.nik)
      // NIK milik siswa yang sama (NISN lama sebelum berubah) bukan bentrok.
      const nisnLamaCocok = existing ? clean(existing.nisn) : ''
      const nikBentrok = nik && (seenNik.has(nik)
        || (nikOwner.has(nik) && nikOwner.get(nik) !== normalizedNisn && nikOwner.get(nik) !== nisnLamaCocok))
      if (nikBentrok) {
        nikDikosongkan.push(label)
        const idx = hadir.indexOf('nik')
        if (idx >= 0) hadir.splice(idx, 1)
      } else if (nik) seenNik.add(nik)
      const gabungan: Record<string, any> = lama
        ? gabungImporSiswa(lama as unknown as Record<string, unknown>, item, hadir)
        : {
            ...item, level: grade.value,
            religion: clean(item.religion) || 'Islam',
            status: statusBaru || 'Aktif',
            attendancePct: item.attendancePct ?? 0,
            entryYear: clean(item.entryYear)
          }
      const cls = clean(gabungan.className) ? findClass(gabungan.className, grade.value) : undefined
      if (clean(gabungan.className) && !cls) {
        failedRows.push(label + ': kelas "' + gabungan.className + '" gagal dibuat.')
        continue
      }
      // Jurusan menempel ke rombel, bukan ke siswa: Jurusan di file tanpa
      // Kelas (atau beda dari jurusan rombel tujuan) tidak punya tempat
      // tersimpan. Tolak barisnya daripada mengabaikan diam-diam.
      if (hadir.includes('major') && clean(item.major)) {
        if (!cls) {
          failedRows.push(label + ': Jurusan "' + clean(item.major) + '" tanpa Kelas tidak bisa diterapkan, isi kolom Kelas rombelnya.')
          continue
        }
        const kanonJurusan = (v: unknown) => JURUSAN_SPMB_KANON[clean(v).toLowerCase()] || clean(v).toLocaleLowerCase('id-ID')
        if (grade.value === 'SMP') {
          failedRows.push(label + ': Jurusan "' + clean(item.major) + '" tidak berlaku untuk SMP, kosongkan kolom Jurusan.')
          continue
        }
        if (clean(cls.major) && kanonJurusan(cls.major) !== kanonJurusan(item.major)) {
          failedRows.push(label + ': Jurusan "' + clean(item.major) + '" tidak cocok dengan jurusan rombel "' + cls.name + '" (' + cls.major + '). Periksa Kelas/Jurusan-nya.')
          continue
        }
      }
      seenNisn.add(normalizedNisn)
      if (pendingStatus) statusBerubah.push(pendingStatus)
      if (normalizedNis) seenNis.add(normalizedNis)
      if (existing) seenExistingId.add(existing.id)
      if (hadir.includes('rfidUid') && clean(item.rfidUid)) rfidPerNisn.set(normalizedNisn, clean(item.rfidUid))
      const payload = toPayload({ ...gabungan, level: grade.value, nik: nikBentrok && !lama ? '' : gabungan.nik }, cls, ada)
      if (existing && cocok.jenis === 'cocok' && cocok.nisnBerubah) {
        payloadsGantiNisn.push({ id: existing.id, nisn: normalizedNisn, payload })
      } else {
        payloads.push(payload)
      }
    }
    if (!payloads.length && !payloadsGantiNisn.length) {
      const message = failedRows.join(' ') || 'Tidak ada baris valid untuk diimpor.'
      return { success: false, message, successCount: 0, failedRows }
    }
    const idByNisn = new Map<string, string>()
    let tersimpan = 0
    // Simpan per chunk; chunk yang ditolak database diulang per baris agar
    // satu baris rusak tidak menggagalkan seluruh file dan baris penyebabnya
    // dilaporkan persis.
    const simpanChunk = async (chunk: Record<string, any>[]): Promise<void> => {
      const result = mode === 'replace'
        ? await supabase.from('students').upsert(chunk, { onConflict: 'nisn' }).select('id, nisn')
        : await supabase.from('students').insert(chunk).select('id, nisn')
      if (!result.error) {
        for (const row of result.data ?? []) idByNisn.set(clean((row as any).nisn), (row as any).id)
        tersimpan += chunk.length
        return
      }
      if (chunk.length > 1) {
        for (const satu of chunk) await simpanChunk([satu])
        return
      }
      failedRows.push('NISN ' + clean(chunk[0]?.nisn) + ' (' + clean(chunk[0]?.name) + ') gagal disimpan: '
        + mutationErrorMessage('', result.error))
    }
    for (let i = 0; i < payloads.length; i += 100) {
      await simpanChunk(payloads.slice(i, i + 100))
    }
    // NISN berubah pada siswa yang sama (cocok NIS): update baris lama per
    // id. Id tidak berubah, jadi nilai/kehadiran/keuangan tetap menempel.
    for (const ganti of payloadsGantiNisn) {
      const hasil = await supabase.from('students').update(ganti.payload).eq('id', ganti.id).select('id, nisn')
      if (hasil.error) {
        failedRows.push('NISN ' + ganti.nisn + ' gagal memperbarui siswa lama: ' + hasil.error.message)
        continue
      }
      idByNisn.set(ganti.nisn, ganti.id)
      tersimpan++
    }
    if (!tersimpan) {
      // Tidak ada yang tersimpan: jangan lanjut ke penonaktifan replace.
      const message = failedRows.join(' ') || 'Tidak ada baris valid untuk diimpor.'
      return { success: false, message, successCount: 0, failedRows }
    }
    // RFID hanya disentuh bila kolomnya hadir dan terisi di file. UID ganda
    // di file / sudah milik siswa atau guru lain ditolak per baris: upsert
    // onConflict uid akan mencabut kartu pemilik lama diam-diam.
    if (rfidPerNisn.size) {
      const uids = [...new Set(rfidPerNisn.values())]
      const pemilikUid = new Map<string, { studentId: string | null, teacherId: string | null }>()
      let cekRfidGagal = false
      for (let i = 0; i < uids.length; i += 500) {
        const hasil = await supabase.from('rfid_cards')
          .select('uid, student_id, teacher_id').in('uid', uids.slice(i, i + 500))
        if (hasil.error) {
          // Tanpa cek kepemilikan, memasang kartu bisa mencabut milik orang
          // lain: lewati semua RFID pada impor ini.
          failedRows.push('Kepemilikan kartu RFID gagal diperiksa, kartu tidak dipasang: ' + hasil.error.message)
          cekRfidGagal = true
          break
        }
        for (const row of hasil.data ?? []) {
          pemilikUid.set(clean((row as any).uid), {
            studentId: (row as any).student_id ?? null, teacherId: (row as any).teacher_id ?? null
          })
        }
      }
      const bentrok = uidRfidBentrok(rfidPerNisn, pemilikUid, idByNisn)
      for (const [nisn, uid] of cekRfidGagal ? [] : rfidPerNisn) {
        const id = idByNisn.get(nisn)
        if (!id) continue
        if (bentrok.has(nisn)) { failedRows.push('RFID NISN ' + nisn + ': ' + bentrok.get(nisn)); continue }
        const rfidResult = await syncRfid(id, uid)
        if (rfidResult.error) failedRows.push('RFID NISN ' + nisn + ' gagal: ' + rfidResult.error.message)
      }
    }
    // Riwayat perubahan status; penanda jujur bila migrasi 0179 belum jalan.
    let riwayatBelumTersimpan = 0
    for (const ubah of statusBerubah) {
      const id = idByNisn.get(ubah.nisn)
      if (!id) continue
      if (!(await catatRiwayatStatus(id, ubah.lama, ubah.input))) riwayatBelumTersimpan++
    }
    if (mode === 'replace') {
      // Siswa yang barisnya ada di file (termasuk yang ditolak validasi,
      // hadir lewat NIS maupun NISN) tidak ikut dinonaktifkan; yang
      // dinonaktifkan hanya yang absen total. NISN berubah tidak lagi
      // membuat baris lama terlihat absen.
      // Identitas baris gagal validasi pun hadir (b.nis/b.nisn dari parser):
      // siswa yang ada di file tetapi barisnya ditolak tidak dinonaktifkan.
      const retained = barisImpor.map(b => clean(b.nisn)).filter(Boolean)
      const idHadir = idHadirImporSiswa(barisImpor.map(b => ({ nis: b.nis, nisn: b.nisn })), existingStudents)
      // Arsip Pindah/Lulus (dan Calon SPMB) tidak tertimpa jadi Nonaktif.
      const staleIds = idNonaktifImporReplace(existingStudents, retained, idHadir)
      if (staleIds.length && !bolehUbahStatus.value) {
        // Penonaktifan massal adalah perubahan status: tunduk izin yang sama.
        failedRows.push(staleIds.length + ' siswa lama tidak ada di file tetapi tidak dinonaktifkan: '
          + 'mengubah status hanya boleh Superadmin/Admin TU.')
      } else if (staleIds.length) {
        const inputNonaktif: UbahStatusInput = {
          statusBaru: 'Nonaktif', tanggalEfektif: new Date().toISOString().slice(0, 10),
          alasan: 'Tidak ada di file impor Perbarui (Replace) Data Master Siswa'
        }
        const staleResult = await supabase.from('students')
          .update(payloadUbahStatus(inputNonaktif, ada.ada0179)).in('id', staleIds)
        if (staleResult.error) {
          failedRows.push('Data lama gagal dinonaktifkan: ' + staleResult.error.message)
        } else {
          const statusLamaPerId = new Map(existingStudents.map((x: any) => [x.id, clean(x.student_status) || 'Aktif']))
          for (const id of staleIds) {
            if (!(await catatRiwayatStatus(id, statusLamaPerId.get(id) ?? 'Aktif', inputNonaktif))) riwayatBelumTersimpan++
          }
        }
      }
    }
    await load(true)
    syncSheetsLater()
    closeImportModal()
    operationMessage.value = tersimpan + ' siswa berhasil diimpor.'
      + (nikDikosongkan.length ? ' NIK dari file tidak diterapkan karena ganda pada ' + nikDikosongkan.length + ' siswa (NIK lama tetap): ' + nikDikosongkan.join(', ') + '.' : '')
      + (riwayatBelumTersimpan ? ' Keterangan/riwayat status ' + riwayatBelumTersimpan + ' siswa belum tersimpan karena migrasi 0179 belum dijalankan.' : '')
      + (failedRows.length ? ' ' + failedRows.length + ' baris ditolak: ' + failedRows.join(' ') : '')
    return { success: true, message: operationMessage.value, successCount: tersimpan, failedRows }
  }

  const createRecommendedClasses = async (recommendations: RecommendedStudentClass[]): Promise<StudentMutationResult> => {
    if (hanyaRombelSaya.value) return { success: false, message: 'Wali kelas tidak membuat rombel baru.' }
    if (creatingClasses.value) return { success: false, message: 'Pembuatan kelas sedang diproses.' }
    const uniqueClasses = Array.from(new Map(
      recommendations
        .map(item => ({ name: clean(item.name), major: clean(item.major) }))
        .filter(item => item.name)
        .map(item => [item.name.toLocaleLowerCase('id-ID'), item])
    ).values())
    if (!uniqueClasses.length) return { success: false, message: 'Tidak ada rekomendasi kelas yang dapat dibuat.' }

    creatingClasses.value = true
    try {
      const payloads = uniqueClasses.map(item => ({
        name: item.name,
        grade: grade.value,
        major: item.major || null,
        academic_year: '2026/2027',
        active: true,
        updated_at: new Date().toISOString()
      }))
      const result = await supabase
        .from('classes')
        .upsert(payloads, { onConflict: 'name,grade,academic_year' })
        .select('id')
      if (result.error) {
        return { success: false, message: 'Kelas rekomendasi gagal dibuat: ' + result.error.message }
      }
      await load(true)
      operationMessage.value = uniqueClasses.length + ' kelas rekomendasi berhasil dibuat. Data siswa siap diimpor.'
      return { success: true, message: operationMessage.value, successCount: uniqueClasses.length }
    } catch (cause: any) {
      return { success: false, message: 'Kelas rekomendasi gagal dibuat: ' + (cause?.message ?? 'koneksi bermasalah') }
    } finally {
      creatingClasses.value = false
    }
  }

  const updateStudentClass = async (studentId: string, targetClassName: string): Promise<StudentMutationResult> => {
    if (hanyaRombelSaya.value) return { success: false, message: 'Pindah rombel lewat Admin TU.' }
    const student = students.value.find(item => item.id === studentId)
    if (!student) return { success: false, message: 'Siswa tidak ditemukan.' }
    const cls = findClass(targetClassName, student.level)
    if (!cls) return { success: false, message: 'Kelas tujuan tidak ditemukan.' }
    const result = await supabase.from('students').update({ class_id: cls.id }).eq('id', studentId)
    if (result.error) return { success: false, message: 'Siswa gagal dipindahkan: ' + result.error.message }
    await load()
    syncSheetsLater()
    return { success: true, message: student.name + ' berhasil dipindahkan ke ' + cls.name + '.' }
  }
  const deactivateStudent = async (studentId: string) => {
    const student = students.value.find(item => item.id === studentId)
    if (!student) return { success: false, message: 'Siswa tidak ditemukan.' }
    deleteConfirmStudent.value = student
    return executeDelete()
  }

  const resetFilters = () => {
    searchQuery.value = ''; selectedClass.value = 'all'; selectedMajor.value = 'all'
    selectedGender.value = 'all'; selectedStatus.value = 'Aktif'; selectedRfid.value = 'all'
  }
  const openImportModal = () => {
    if (hanyaRombelSaya.value) { error.value = 'Import massal hanya untuk pengelola data siswa.'; return }
    isImportModalOpen.value = true
  }
  const closeImportModal = () => { isImportModalOpen.value = false }
  const downloadTemplate = async (targetGrade?: 'SMP' | 'SMK') => {
    if (hanyaRombelSaya.value) { error.value = 'Template impor hanya untuk pengelola data siswa.'; return }
    const level = targetGrade ?? grade.value
    const cls = classes.value.find(item => item.grade === level)
    await unduhExcelSiswa('template-import-siswa-' + level.toLowerCase() + '.xlsx', level, [{
      nis: '0000001', nisn: '0000000001', name: 'SISWA CONTOH', gender: 'L', level,
      className: cls?.name ?? 'NAMA KELAS SESUAI SISTEM', major: cls?.major ?? '',
      birthPlace: 'BEKASI', birthDate: '2012-01-01', religion: 'Islam',
      address: 'Alamat contoh', city: 'Kab. Bekasi', province: 'Jawa Barat',
      livingType: 'Bersama orang tua', fatherName: 'AYAH CONTOH', motherName: 'IBU CONTOH',
      prevSchool: 'SEKOLAH CONTOH', status: 'Aktif', attendancePct: 100,
      entryYear: String(new Date().getFullYear())
    }])
  }
  // Ekspor Excel 117 kolom (definisi tunggal utils/siswaExcel), tanpa Calon
  // Siswa. Wali kelas hanya mengekspor siswa rombel perwaliannya.
  const exportStudentsExcel = async (targetGrade?: 'SMP' | 'SMK') => {
    await rbac.muat()
    if (!classes.value.length) await fetchClasses()
    const level = targetGrade ?? grade.value
    const ada = await cekKolomBaru()
    const ambilHalaman = async (kolom: string) => {
      const baris: any[] = []
      for (let dari = 0; ; dari += 1000) {
        let query: any = supabase.from('students').select(kolom)
          .eq('grade', level).neq('student_status', 'Calon Siswa').order('name').order('id')
        if (hanyaRombelSaya.value) {
          const ids = rombelSaya.value.filter(item => item.grade === level).map(item => item.id)
          if (!ids.length) return { data: [], error: null }
          query = query.in('class_id', ids)
        }
        const hasil = await query.range(dari, dari + 999)
        if (hasil.error) return hasil
        baris.push(...(hasil.data ?? []))
        if ((hasil.data?.length ?? 0) < 1000) break
      }
      return { data: baris, error: null }
    }
    let result = await ambilHalaman(kolomSelect(FULL_COLUMNS, ada, true))
    if (result.error) result = await ambilHalaman(FULL_COLUMNS)
    if (result.error) {
      error.value = 'Ekspor data siswa gagal: ' + result.error.message
      return
    }
    const items = (result.data ?? []).map(mapRow)
    await unduhExcelSiswa(
      'data-induk-siswa-' + level.toLowerCase() + '-'
      + new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date()) + '.xlsx',
      level, items as unknown as Array<Record<string, any>>)
  }

  const goToPage = (target: number) => {
    const next = Math.min(Math.max(1, target), totalPages.value)
    if (next === page.value) return
    page.value = next
    void load()
  }
  let filterTimer: ReturnType<typeof setTimeout> | null = null
  const queueLoad = (delay = 0) => {
    if (filterTimer) clearTimeout(filterTimer)
    filterTimer = setTimeout(() => { void load() }, delay)
  }
  // Filter kelas/jurusan jenjang lama tidak berlaku di jenjang baru (kelas tidak ketemu -> daftar kosong).
  watch(grade, () => { selectedClass.value = 'all'; selectedMajor.value = 'all' })
  watch([grade, selectedClass, selectedMajor, selectedGender, selectedStatus, selectedRfid], () => {
    page.value = 1
    queueLoad()
  })
  watch(searchQuery, () => {
    page.value = 1
    queueLoad(300)
  })
  watch(pageSize, () => {
    page.value = 1
    queueLoad()
  })

  onMounted(() => { void load() })
  return {
    grade, students, classes, currentGradeStudents, filteredStudents, classOptions, majorOptions, classMajors, searchQuery,
    selectedClass, selectedMajor, selectedGender, selectedStatus, selectedRfid, detailModalStudent,
    isFormModalOpen, isImportModalOpen, formModalMode, formStudent, deleteConfirmStudent, stats,
    page, pageSize, totalStudents, totalPages, pageStart, pageEnd, goToPage,
    loading, error, operationMessage, creatingClasses, load, viewDetail, closeDetail, openAddModal, openEditModal,
    closeFormModal, openEditById, openImportModal, closeImportModal, importStudents, downloadTemplate,
    exportStudentsExcel, cakupanSiswa, hanyaRombelSaya, rombelSaya, siswaDiRombelSaya, cekAksesSiswa, createRecommendedClasses, saveStudent, confirmDelete, cancelDelete, executeDelete, updateStudentClass,
    bolehUbahStatus, statusModalStudent, openStatusModal, closeStatusModal, ubahStatusSiswa, fetchStatusHistory,
    deactivateStudent, resetFilters, syncSheets, syncingSheets, sheetsError
  }
}
