import type { ExamItem } from '../components/adminV2/cbt/cbtV2Data'
import { kunciKelas } from './cbtKelas'

export interface ExamSubjectGroup {
  key: string
  subject: string
  duration: number
  sameExamName: string | null
  sameSoalLabel: string | null
  exams: ExamItem[]
}

export interface ExamTimeSlotGroup {
  key: string
  mulai: string
  selesai: string
  startMs: number
  endMs: number
  totalSesi: number
  mapels: ExamSubjectGroup[]
}

export interface ExamDaySchedule {
  key: string
  label: string
  chip: {
    nama: string
    tgl: string
    bln: string
    rentang: string
  }
  uniqueSubjects: number
  totalSesi: number
  slots: ExamTimeSlotGroup[]
  exams: ExamItem[]
}

const parsedStartMs = (s?: string): number | null => {
  if (!s) return null
  const ms = Date.parse(s)
  return Number.isFinite(ms) ? ms : null
}

const localDateKey = (d: Date) => {
  const offset = d.getTimezoneOffset() * 60_000
  return new Date(d.getTime() - offset).toISOString().slice(0, 10)
}

export const formatJamTitik = (d: Date) =>
  `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`

export const formatSoalLabel = (e: ExamItem) =>
  e.questionCount != null ? `${e.questionCount} soal terpasang`
    : e.questionIds ? `${e.questionIds.length} soal terpasang` : 'Seluruh bank soal'

export const classNaturalCompare = (a: string, b: string): number => {
  const ka = kunciKelas(a) || a
  const kb = kunciKelas(b) || b
  return ka.localeCompare(kb, 'id-ID', { numeric: true, sensitivity: 'base' })
}

export const slotGapMinutes = (prev: ExamTimeSlotGroup, next: ExamTimeSlotGroup): number | null => {
  if (!prev.endMs || !next.startMs) return null
  if (next.startMs < prev.endMs) return null
  return Math.round((next.startMs - prev.endMs) / 60_000)
}

const uniformValue = <T>(items: T[], get: (item: T) => string): string | null => {
  if (!items.length) return null
  const first = get(items[0]!)
  return items.every(item => get(item) === first) ? first : null
}

/**
 * Mengelompokkan daftar ujian menjadi struktur Hari -> Slot Jam -> Mata Pelajaran -> Daftar Rombel.
 * Mengurangi pengulangan jam dan nama mapel saat banyak rombel mengikuti ujian serentak.
 */
export const buildTimetableDays = (exams: ExamItem[]): ExamDaySchedule[] => {
  if (!exams.length) return []

  const sorted = [...exams].sort((a, b) => {
    const ta = parsedStartMs(a.startsAt) ?? Number.MAX_SAFE_INTEGER
    const tb = parsedStartMs(b.startsAt) ?? Number.MAX_SAFE_INTEGER
    return ta !== tb ? ta - tb : classNaturalCompare(a.classroom, b.classroom)
  })

  const dayBuckets = new Map<string, { label: string; date: Date | null; exams: ExamItem[] }>()
  for (const e of sorted) {
    const ms = parsedStartMs(e.startsAt)
    const key = ms !== null ? localDateKey(new Date(ms)) : 'belum-terjadwal'
    let bucket = dayBuckets.get(key)
    if (!bucket) {
      const date = ms !== null ? new Date(ms) : null
      const label = date
        ? new Intl.DateTimeFormat('id-ID', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        }).format(date)
        : 'Jadwal Belum Ditentukan'
      bucket = { label, date, exams: [] }
      dayBuckets.set(key, bucket)
    }
    bucket.exams.push(e)
  }

  const orderedEntries = [...dayBuckets.entries()].sort(([ka], [kb]) => {
    if (ka === 'belum-terjadwal') return 1
    if (kb === 'belum-terjadwal') return -1
    return ka.localeCompare(kb)
  })

  const hasil: ExamDaySchedule[] = []
  for (const [key, bucket] of orderedEntries) {
    const slotMap = new Map<string, ExamTimeSlotGroup>()
    for (const e of bucket.exams) {
      const parsed = parsedStartMs(e.startsAt)
      const startMs = parsed ?? 0
      const endMs = parsed !== null ? parsed + e.duration * 60_000 : 0
      const mulai = parsed !== null ? formatJamTitik(new Date(startMs)) : '-'
      const selesai = parsed !== null ? formatJamTitik(new Date(endMs)) : '-'
      const slotKey = `${mulai}-${selesai}`
      let slot = slotMap.get(slotKey)
      if (!slot) {
        slot = { key: slotKey, mulai, selesai, startMs, endMs, totalSesi: 0, mapels: [] }
        slotMap.set(slotKey, slot)
      }
      slot.totalSesi++
      const mapelKey = `${e.subjectId || e.subject}::${e.duration}`
      let mapel = slot.mapels.find(m => m.key === mapelKey)
      if (!mapel) {
        mapel = {
          key: mapelKey,
          subject: e.subject,
          duration: e.duration,
          sameExamName: null,
          sameSoalLabel: null,
          exams: []
        }
        slot.mapels.push(mapel)
      }
      mapel.exams.push(e)
    }

    const slots = [...slotMap.values()].sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs)
    for (const slot of slots) {
      slot.mapels.sort((a, b) => a.subject.localeCompare(b.subject, 'id-ID'))
      for (const mapel of slot.mapels) {
        mapel.exams.sort((a, b) => classNaturalCompare(a.classroom, b.classroom))
        mapel.sameExamName = uniformValue(mapel.exams, item => item.name)
        mapel.sameSoalLabel = uniformValue(mapel.exams, formatSoalLabel)
      }
    }

    const firstSlot = slots[0]!
    const lastEndSlot = slots.reduce((latest, s) => (s.endMs > latest.endMs ? s : latest), firstSlot)
    const uniqueSubjects = new Set(bucket.exams.map(e => e.subjectId || e.subject)).size

    hasil.push({
      key,
      label: bucket.label,
      chip: bucket.date
        ? {
            nama: new Intl.DateTimeFormat('id-ID', { weekday: 'short' }).format(bucket.date).replace('.', ''),
            tgl: String(bucket.date.getDate()),
            bln: new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(bucket.date).replace('.', ''),
            rentang: `${firstSlot.mulai}–${lastEndSlot.selesai}`
          }
        : {
            nama: '—',
            tgl: '—',
            bln: '',
            rentang: 'Belum dijadwalkan'
          },
      uniqueSubjects,
      totalSesi: bucket.exams.length,
      slots,
      exams: bucket.exams
    })
  }

  return hasil
}
