export interface ClassRombel {
  id: string
  name: string
  level: 'SMP' | 'SMK'
  gradeLevel: 'X' | 'XI' | 'XII' | 'VII' | 'VIII' | 'IX'
  major: string
  room: string
  capacity: number
  studentsCount: number
  boys: number
  girls: number
  teacher: string
  teacherNip: string
  teacherPhone: string
  teacherEmail: string
  attendance: number
  average: number
  status: 'Aktif' | 'Nonaktif'
}

export interface ClassScheduleItem {
  id: string
  time: string
  session: number
  subject: string
  teacher: string
  room: string
  guru: 'Hadir' | 'Tidak Hadir' | 'Menunggu'
  isCurrentPeriod: boolean
}

export interface ClassStudentItem {
  id: string
  nisn: string
  nis: string
  name: string
  gender: 'L' | 'P'
  className: string
  phone: string
  parentName: string
  parentPhone: string
  fatherName: string
  fatherPhone: string
  motherName: string
  motherPhone: string
  hasRfid: boolean
  status: 'Aktif' | 'Mutasi' | 'Lulus'
  attendancePct: number
}

export interface ClassAttendanceDaily {
  studentId: string
  name: string
  nisn: string
  gender: 'L' | 'P'
  status: 'Hadir' | 'Sakit' | 'Izin' | 'Alpa'
  time: string
  note?: string
}

export interface ClassExamItem {
  id: string
  code: string
  category: 'UH' | 'PTS' | 'PAS'
  title: string
  subject: string
  startsAt: string
  endsAt: string
  date: string
  time: string
  room: string
  supervisor: string
  status: 'Terjadwal' | 'Berlangsung' | 'Selesai'
}

export interface KelasFilter {
  q: string
  tingkat: string
  jurusan: string
  sort: string
  view: 'grid' | 'table'
  page: number
}

export const getTingkatLabel = (name: string, level: 'SMP' | 'SMK'): string => {
  if (level === 'SMK') {
    if (name.startsWith('X ')) return 'Tingkat X'
    if (name.startsWith('XI ')) return 'Tingkat XI'
    if (name.startsWith('XII ')) return 'Tingkat XII'
  } else {
    if (name.startsWith('VII')) return 'Tingkat VII'
    if (name.startsWith('VIII')) return 'Tingkat VIII'
    if (name.startsWith('IX')) return 'Tingkat IX'
  }
  return 'Reguler'
}

export const getInitials = (name: string): string => {
  const parts = name.replace(/^(H\.|Hj\.|Drs\.|Dra\.|Ust\.|Ustzh\.)\s*/i, '').trim().split(/\s+/)
  const first = parts[0]
  if (!first) return 'WK'
  if (parts.length === 1) return first.substring(0, 2).toUpperCase()
  return (first[0] + (parts[1]?.[0] || '')).toUpperCase()
}

export const getAvatarColor = (name: string): string => {
  const gradients = [
    'from-[#1B5FD9] to-[#0A2A5C]',
    'from-[#059669] to-[#064E3B]',
    'from-[#7C3AED] to-[#4C1D95]',
    'from-[#D97706] to-[#78350F]',
    'from-[#0284C7] to-[#0C4A6E]',
    'from-[#E11D48] to-[#881337]'
  ]
  let sum = 0
  for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i)
  return gradients[sum % gradients.length] || gradients[0]!
}
