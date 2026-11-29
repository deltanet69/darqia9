import { defineEventHandler, readBody, createError } from 'h3'
import { serverSupabaseServiceRole } from '#supabase/server'

// Tap RFID gerbang sekolah -> tersimpan ke tabel attendance (sumber tunggal
// presensi; dibaca Portal Ortu, Admin Portal, dan TV Absensi).
// Alur: uid kartu -> rfid_cards -> siswa/guru -> baris attendance hari ini.
// Tap pertama hari itu = time_in; tap berikutnya (sudah ada time_in dan
// belum ada time_out) = time_out. Status mengikuti aturan sekolah:
// <= 06:45 tepat_waktu, 06:46-07:00 terlambat, > 07:00 alpa (jam WIB).
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { rfid_uid, card_id, timestamp, student_id, nis, sumber } = body || {}

  const supabase = serverSupabaseServiceRole(event)

  // Gerbang pengaturan (Setup Absensi -> absensi_pengaturan, migrasi 0101):
  // fitur mati = semua tap ditolak. Switch NFC hanya untuk SISWA
  // (sumber 'nfc-siswa'); NFC guru (sumber 'nfc') OTOMATIS AKTIF dan
  // digerbang geofence di halaman guru. Tabel belum ada -> fitur aktif,
  // NFC siswa nonaktif (aman).
  let aturRow: any = null
  try {
    const { data: atur } = await supabase
      .from('absensi_pengaturan')
      .select('fitur_aktif, nfc_siswa_aktif, siswa_tepat_max, siswa_toleransi_max, guru_tepat_max, guru_toleransi_max')
      .eq('id', 1)
      .maybeSingle()
    aturRow = atur
    if (atur && atur.fitur_aktif === false) {
      throw createError({ statusCode: 403, statusMessage: 'Fitur absensi sedang dinonaktifkan dari Setup Absensi.' })
    }
    if (sumber === 'nfc-siswa' && (!atur || atur.nfc_siswa_aktif !== true)) {
      throw createError({ statusCode: 403, statusMessage: 'Absensi NFC siswa belum diaktifkan di Setup Absensi.' })
    }
  } catch (e: any) {
    if (e?.statusCode) throw e
    // tabel belum ada / gagal baca: lanjut dengan bawaan di atas
  }

  // NIS -> student_id (untuk absensi NFC guru mode manual & demo)
  let studentIdBody: string | null = student_id || null
  if (!studentIdBody && nis) {
    const { data: byNis } = await supabase.from('students').select('id').eq('nis', String(nis).trim()).eq('active', true).maybeSingle()
    if (!byNis) throw createError({ statusCode: 404, statusMessage: 'Siswa dengan NIS tersebut tidak ditemukan.' })
    studentIdBody = byNis.id
  }

  // UID dari reader/NFC dinormalisasi; cocokkan tanpa peka huruf (kartu lama dari form siswa bisa huruf kecil).
  const cardUid = String(rfid_uid || card_id || '').replace(/[^0-9a-zA-Z]/g, '').toUpperCase()
  if (!cardUid && !studentIdBody) {
    throw createError({
      statusCode: 400,
      statusMessage: 'RFID UID atau ID Siswa wajib disertakan untuk absensi tap.'
    })
  }

  // Resolusi pemilik kartu / siswa
  let siswaId: string | null = studentIdBody
  let guruId: string | null = null
  if (cardUid) {
    const { data: kartu, error: errKartu } = await supabase
      .from('rfid_cards')
      .select('student_id, teacher_id')
      .ilike('uid', cardUid)
      .eq('active', true)
      .maybeSingle()
    if (errKartu) throw createError({ statusCode: 500, statusMessage: 'Gagal membaca data kartu RFID.' })
    if (!kartu) {
      // Fallback: UID yang diisi lewat form Data Induk Guru tersimpan di
      // kolom teachers.rfid_uid (bukan rfid_cards) — hormati juga jalur itu.
      const { data: guruByUid } = await supabase
        .from('teachers')
        .select('id')
        .ilike('rfid_uid', cardUid)
        .eq('active', true)
        .maybeSingle()
      if (!guruByUid) throw createError({ statusCode: 404, statusMessage: 'Kartu RFID tidak terdaftar / tidak aktif.' })
      guruId = guruByUid.id
    } else {
      siswaId = kartu.student_id || null
      guruId = kartu.teacher_id || null
    }
    if (!siswaId && !guruId) throw createError({ statusCode: 422, statusMessage: 'Kartu RFID belum terhubung ke siswa/guru.' })
  }

  // Waktu WIB dari timestamp perangkat (atau sekarang)
  const now = timestamp ? new Date(timestamp) : new Date()
  if (Number.isNaN(now.getTime())) throw createError({ statusCode: 400, statusMessage: 'Format timestamp tidak valid.' })
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
  const parts = Object.fromEntries(fmt.formatToParts(now).map(p => [p.type, p.value]))
  const tanggal = `${parts.year}-${parts.month}-${parts.day}`
  const menitWib = (Number(parts.hour) % 24) * 60 + Number(parts.minute)

  // Ambang jam dari Setup Absensi (absensi_pengaturan) — terpisah siswa &
  // guru, global (tidak terikat jenjang). Bawaan: tepat s/d 06:45,
  // terlambat s/d 07:00, lewat itu alpa.
  const keMenit = (teks: any, bawaanMenit: number) => {
    const m = String(teks || '').match(/^(\d{1,2}):(\d{2})$/)
    return m ? Number(m[1]) * 60 + Number(m[2]) : bawaanMenit
  }
  const TEPAT_MAX = guruId ? keMenit(aturRow?.guru_tepat_max, 405) : keMenit(aturRow?.siswa_tepat_max, 405)
  const TOL_MAX = guruId ? keMenit(aturRow?.guru_toleransi_max, 420) : keMenit(aturRow?.siswa_toleransi_max, 420)
  const status = menitWib <= TEPAT_MAX ? 'tepat_waktu' : menitWib <= TOL_MAX ? 'terlambat' : 'alpa'

  // Baris hari ini untuk pemilik ini (siswa atau guru). Baris yang sudah
  // di-soft-delete (pengujian) DIPULIHKAN oleh tap baru, bukan diduplikat.
  let query = supabase.from('attendance').select('id, time_in, time_out, status, deleted_at').eq('attendance_date', tanggal)
  query = siswaId ? query.eq('student_id', siswaId) : query.eq('teacher_id', guruId as string)
  let hasilAda = await query.maybeSingle()
  if (hasilAda.error) {
    let q2 = supabase.from('attendance').select('id, time_in, time_out, status').eq('attendance_date', tanggal)
    q2 = siswaId ? q2.eq('student_id', siswaId) : q2.eq('teacher_id', guruId as string)
    hasilAda = await q2.maybeSingle() as any
  }
  const sudahAda: any = hasilAda.data

  let mode: 'masuk' | 'pulang' | 'ulang' = 'masuk'
  // Status hari itu ditentukan tap masuk; tap pulang/ulang tidak mengubahnya.
  let statusHari = status
  if (sudahAda?.deleted_at) {
    const { error } = await supabase.from('attendance').update({
      deleted_at: null, time_in: now.toISOString(), time_out: null, status,
      source: sumber === 'nfc' ? 'nfc' : 'rfid'
    }).eq('id', sudahAda.id)
    if (error) throw createError({ statusCode: 500, statusMessage: 'Gagal memulihkan presensi.' })
  } else if (sudahAda?.time_in && !sudahAda.time_out && now.getTime() - new Date(sudahAda.time_in).getTime() < 30 * 60 * 1000) {
    // Tap ulang < 30 menit setelah masuk = kartu ketempel dua kali, bukan pulang.
    mode = 'ulang'
    statusHari = sudahAda.status || status
  } else if (sudahAda?.time_in && !sudahAda.time_out) {
    mode = 'pulang'
    statusHari = sudahAda.status || status
    const { error } = await supabase.from('attendance').update({ time_out: now.toISOString() }).eq('id', sudahAda.id)
    if (error) throw createError({ statusCode: 500, statusMessage: 'Gagal menyimpan jam pulang.' })
  } else if (!sudahAda) {
    const { error } = await supabase.from('attendance').insert({
      student_id: siswaId,
      teacher_id: guruId,
      attendance_date: tanggal,
      time_in: now.toISOString(),
      status,
      source: sumber === 'nfc' ? 'nfc' : 'rfid'
    })
    if (error) throw createError({ statusCode: 500, statusMessage: 'Gagal menyimpan presensi masuk.' })
  } else {
    // Masuk & pulang sudah lengkap (atau baris izin/sakit tanpa jam): tidak ada yang ditulis.
    mode = 'ulang'
    statusHari = sudahAda.status || status
  }

  // Nama + kelas untuk respons perangkat / TV
  let nama: string | null = null
  let kelas: string | null = null
  if (siswaId) {
    const { data: siswa } = await supabase.from('students').select('name, class_id').eq('id', siswaId).maybeSingle()
    nama = siswa?.name || null
    if (siswa?.class_id) {
      const { data: kls } = await supabase.from('classes').select('name').eq('id', siswa.class_id).maybeSingle()
      kelas = kls?.name || null
    }
  } else if (guruId) {
    const { data: guru } = await supabase.from('teachers').select('name').eq('id', guruId).maybeSingle()
    nama = guru?.name || null
  }

  const pad = (n: number) => String(n).padStart(2, '0')
  return {
    status: 'success',
    message: mode === 'masuk' ? 'Tap RFID masuk tercatat' : mode === 'pulang' ? 'Tap RFID pulang tercatat' : 'Sudah tercatat hari ini — tap ulang diabaikan',
    data: {
      rfid_uid: cardUid || null,
      student_id: siswaId,
      teacher_id: guruId,
      nama,
      kelas,
      jam: `${pad(Math.floor(menitWib / 60))}:${pad(menitWib % 60)}`,
      status: statusHari,
      mode,
      tanggal
    }
  }
})
