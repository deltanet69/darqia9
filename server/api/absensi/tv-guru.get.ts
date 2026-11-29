import { defineEventHandler, getQuery } from 'h3'
import { serverSupabaseServiceRole } from '#supabase/server'

// Data TV Absensi GURU (halaman publik /absensi/guru, absen.*.sch.id/guru):
// daftar guru aktif dari tabel teachers + presensi HARI INI dari tabel
// attendance (teacher_id) — sumber yang sama dengan Absensi Guru admin.
const STATUS_TV: Record<string, string> = {
  tepat_waktu: 'tepat', terlambat: 'terlambat', alpa: 'alpa', izin: 'izin', sakit: 'sakit'
}

export default defineEventHandler(async (event) => {
  const q = getQuery(event)
  const supabase = serverSupabaseServiceRole(event)

  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
  const parts = Object.fromEntries(fmt.formatToParts(new Date()).map(p => [p.type, p.value]))
  const tanggal = `${parts.year}-${parts.month}-${parts.day}`
  const menitWib = (Number(parts.hour) % 24) * 60 + Number(parts.minute)
  const jamDariTs = (ts: string | null) => {
    if (!ts) return null
    const d = new Date(ts)
    if (Number.isNaN(d.getTime())) return null
    return new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hour12: false }).format(d).replace(/\./g, ':')
  }

  let query = supabase.from('teachers').select('id, name, nip, grade, position').eq('active', true).order('name')
  const jenjang = String(q.jenjang || '').toUpperCase()
  if (jenjang === 'SMP' || jenjang === 'SMK') query = query.eq('grade', jenjang)
  const { data: guruRows } = await query
  const guru = guruRows || []

  const { data: presRows } = await supabase
    .from('attendance')
    .select('teacher_id, time_in, time_out, status')
    .eq('attendance_date', tanggal)
    .not('teacher_id', 'is', null)
    .limit(5000)
  const petaPres = new Map<string, any>()
  for (const r of presRows || []) petaPres.set(r.teacher_id, r)

  const lewatBatasAlpa = menitWib > 7 * 60
  return {
    tanggal,
    teachers: guru.map(g => {
      const pres = petaPres.get(g.id)
      const status = pres ? (STATUS_TV[pres.status] || 'menunggu') : (lewatBatasAlpa ? 'alpa' : 'menunggu')
      return {
        id: g.id,
        name: g.name,
        nip: g.nip || '',
        grade: g.grade || '',
        position: g.position || 'Guru',
        masuk: jamDariTs(pres?.time_in ?? null),
        keluar: jamDariTs(pres?.time_out ?? null),
        status
      }
    })
  }
})
