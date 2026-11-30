// useAbsensiData — lapisan data REAL halaman Absensi Siswa (Admin Portal V2).
//
// Satu sumber kebenaran, sama dengan modul lain:
//   classes     → rombel (sama dengan Manajemen Kelas & Setup Absensi)
//   students    → siswa per rombel
//   attendance  → presensi harian (tap RFID / input manual)
//   rfid_cards  → pemetaan kartu RFID ke siswa
//
// Prinsip query ringan (standar performa Darqia):
// - Kolom seperlunya saja, tidak ada select *.
// - Satu query per tabel per jenjang, di-cache di useState — tidak ada
//   query per kelas / per siswa (anti N+1).
// - Presensi hari ini dimuat sekali untuk kedua jenjang lalu disaring
//   di klien memakai peta siswa yang sudah ada.
// - Realtime: subscription postgres_changes pada tabel attendance —
//   baris baru langsung digabung ke state tanpa refetch penuh.
//   Cadangan: muat ulang presensi hari ini tiap 60 detik (1 query ringan)
//   selama halaman dibuka, berjaga-jaga bila Realtime belum aktif di DB.
import type { PresensiRecord, RombelPresensi, TrendDay, TapBucket, RecentTap } from '~/components/adminV2/absensi/absensiV2Data'

export interface AbsensiKelasRingkas { id: string; name: string; major: string; room: string; wali: string }
export interface AbsensiSiswaRingkas { id: string; nis: string; name: string; gender: 'L' | 'P'; classId: string; className: string }
export interface BarisPresensi { id: string; student_id: string; time_in: string | null; time_out: string | null; status: string; source: string | null; notes: string | null }

type JenjangKecil = 'smp' | 'smk'
type JenjangBesar = 'SMP' | 'SMK'

const STATUS_KE_UI: Record<string, PresensiRecord['status']> = {
  tepat_waktu: 'Hadir', terlambat: 'Terlambat', izin: 'Izin', sakit: 'Sakit', alpa: 'Alpa'
}
export const STATUS_PRESENSI_KE_DB: Record<string, string> = {
  Hadir: 'tepat_waktu', Terlambat: 'terlambat', Izin: 'izin', Sakit: 'sakit', Alpa: 'alpa'
}

export const tanggalWib = (d: Date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)

const jamDariTs = (ts: string | null): string => {
  if (!ts) return ''
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return String(ts).slice(0, 5)
  return new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hour12: false }).format(d).replace(/\./g, ':')
}

const menitDariJam = (jam: string): number => {
  const [j, m] = jam.split(':').map(Number)
  return (j || 0) * 60 + (m || 0)
}

// Ambil semua baris dengan paginasi range 1000 (batas default PostgREST)
// agar hasil tidak pernah terpotong diam-diam.
export const ambilSemua = async (buatQuery: (dari: number, sampai: number) => PromiseLike<{ data: any[] | null; error: any }>): Promise<any[]> => {
  const hasil: any[] = []
  for (let dari = 0; ; dari += 1000) {
    const { data, error } = await buatQuery(dari, dari + 999)
    if (error) throw error
    const baris = data || []
    hasil.push(...baris)
    if (baris.length < 1000) break
  }
  return hasil
}

export const useAbsensiData = () => {
  const client = useSupabaseClient()

  const kelasPerJenjang = useState<Record<JenjangKecil, AbsensiKelasRingkas[]>>('absensi-data-kelas', () => ({ smp: [], smk: [] }))
  const siswaPerJenjang = useState<Record<JenjangKecil, AbsensiSiswaRingkas[]>>('absensi-data-siswa', () => ({ smp: [], smk: [] }))
  const presensiHariIni = useState<Record<string, BarisPresensi>>('absensi-data-presensi', () => ({}))
  const rfidPerSiswa = useState<Record<string, string>>('absensi-data-rfid', () => ({}))
  const riwayatPerJenjang = useState<Record<JenjangKecil, Record<string, { hadir: number; terlambat: number; izin: number; sakit: number; alpa: number }>>>('absensi-data-riwayat', () => ({ smp: {}, smk: {} }))
  const selesai = useState<Record<string, boolean>>('absensi-data-selesai', () => ({}))
  const galat = useState<string>('absensi-data-galat', () => '')

  const muatPresensiHariIni = async () => {
    // Soft delete (migrasi 0105): baris bertanda deleted_at diabaikan.
    // Bila kolom belum ada, query pertama gagal -> ulangi tanpa filter.
    let baris: any[]
    try {
      baris = await ambilSemua((dari, sampai) => client
        .from('attendance')
        .select('id, student_id, time_in, time_out, status, source, notes, deleted_at')
        .eq('attendance_date', tanggalWib())
        .is('deleted_at', null)
        .range(dari, sampai))
    } catch {
      baris = await ambilSemua((dari, sampai) => client
        .from('attendance')
        .select('id, student_id, time_in, time_out, status, source, notes')
        .eq('attendance_date', tanggalWib())
        .range(dari, sampai))
    }
    const peta: Record<string, BarisPresensi> = {}
    for (const b of baris) peta[b.student_id] = b as BarisPresensi
    presensiHariIni.value = peta
  }

  // ===== Soft delete untuk pengujian (Log Presensi -> Sampah Uji) =====
  const sampahHariIni = useState<any[]>('absensi-data-sampah', () => [])
  const muatSampah = async (j: JenjangKecil) => {
    try {
      const { data, error } = await client
        .from('attendance')
        .select('id, student_id, time_in, status, deleted_at')
        .eq('attendance_date', tanggalWib())
        .not('deleted_at', 'is', null)
        .order('deleted_at', { ascending: false })
        .limit(200)
      if (error) throw error
      const petaSiswa = new Map(siswaPerJenjang.value[j].map(x => [x.id, x]))
      sampahHariIni.value = (data || [])
        .filter((b: any) => petaSiswa.has(b.student_id))
        .map((b: any) => ({
          barisId: b.id,
          studentId: b.student_id,
          nama: petaSiswa.get(b.student_id)?.name || '-',
          kelas: (() => { const sw = petaSiswa.get(b.student_id); const k = kelasPerJenjang.value[j].find(x => x.id === sw?.class_id); return k?.name || '-' })(),
          status: b.status,
          timeIn: b.time_in ? jamDariTs(b.time_in) : null
        }))
    } catch {
      sampahHariIni.value = []
    }
  }
  const hapusLunak = async (studentId: string) => {
    const baris = presensiHariIni.value[studentId]
    if (!baris?.id) throw new Error('Baris presensi tidak ditemukan.')
    const { error } = await client.from('attendance').update({ deleted_at: new Date().toISOString() }).eq('id', baris.id)
    if (error) throw error
    const salin = { ...presensiHariIni.value }
    delete salin[studentId]
    presensiHariIni.value = salin
  }
  const pulihkan = async (barisId: string) => {
    const { error } = await client.from('attendance').update({ deleted_at: null }).eq('id', barisId)
    if (error) throw error
    await muatPresensiHariIni()
  }

  // Riwayat 30 hari: SATU query attendance (3 kolom) per jenjang, diagregat
  // per tanggal di klien. Dari agregat ini diturunkan tren 7 hari (grafik)
  // dan rekap harian/mingguan/bulanan (Overview) — tanpa query tambahan.
  const muatRiwayat = async (j: JenjangKecil) => {
    const idSiswa = new Set(siswaPerJenjang.value[j].map(s => s.id))
    const awal = new Date()
    awal.setDate(awal.getDate() - 29)
    let baris: any[]
    try {
      baris = await ambilSemua((dari, sampai) => client
        .from('attendance')
        .select('student_id, attendance_date, status, deleted_at')
        .gte('attendance_date', tanggalWib(awal))
        .lte('attendance_date', tanggalWib())
        .is('deleted_at', null)
        .range(dari, sampai))
    } catch {
      baris = await ambilSemua((dari, sampai) => client
        .from('attendance')
        .select('student_id, attendance_date, status')
        .gte('attendance_date', tanggalWib(awal))
        .lte('attendance_date', tanggalWib())
        .range(dari, sampai))
    }
    const perTanggal: Record<string, { hadir: number; terlambat: number; izin: number; sakit: number; alpa: number }> = {}
    for (const b of baris) {
      if (!idSiswa.has(b.student_id)) continue
      const kunci = String(b.attendance_date)
      const agg = perTanggal[kunci] || (perTanggal[kunci] = { hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpa: 0 })
      if (b.status === 'tepat_waktu') agg.hadir++
      else if (b.status === 'terlambat') agg.terlambat++
      else if (b.status === 'izin') agg.izin++
      else if (b.status === 'sakit') agg.sakit++
      else if (b.status === 'alpa') agg.alpa++
    }
    riwayatPerJenjang.value[j] = perTanggal
  }

  const tren = (j: JenjangKecil): TrendDay[] => {
    const totalSiswa = siswaPerJenjang.value[j].length
    const namaHari = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
    const namaHariPenuh = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
    const namaBulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
    const hasil: TrendDay[] = []
    for (let i = 6; i >= 0; i--) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      const tgl = tanggalWib(d)
      const agg = riwayatPerJenjang.value[j][tgl] || { hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpa: 0 }
      const pct = totalSiswa ? Math.round(((agg.hadir + agg.terlambat) / totalSiswa) * 1000) / 10 : 0
      const lokal = new Date(`${tgl}T12:00:00`)
      hasil.push({
        dayLabel: namaHari[lokal.getDay()],
        dateFull: `${namaHariPenuh[lokal.getDay()]}, ${lokal.getDate()} ${namaBulan[lokal.getMonth()]}${i === 0 ? ' (Hari Ini)' : ''}`,
        hadirPct: pct,
        smpPct: pct,
        smkPct: pct,
        hadir: agg.hadir,
        terlambat: agg.terlambat,
        izinSakit: agg.izin + agg.sakit,
        alpa: agg.alpa
      })
    }
    return hasil
  }

  // Rekap periode Overview: harian (hari ini), mingguan (7 hari terakhir),
  // bulanan (30 hari terakhir). Persen kehadiran dihitung per siswa-hari
  // pada hari yang memiliki catatan presensi (hariAktif).
  const rekap = (j: JenjangKecil, periode: 'harian' | 'mingguan' | 'bulanan') => {
    const totalSiswa = siswaPerJenjang.value[j].length
    const jumlahHari = periode === 'harian' ? 1 : periode === 'mingguan' ? 7 : 30
    const total = { hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpa: 0 }
    let hariAktif = 0
    for (let i = jumlahHari - 1; i >= 0; i--) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      const agg = riwayatPerJenjang.value[j][tanggalWib(d)]
      if (!agg) continue
      hariAktif++
      total.hadir += agg.hadir
      total.terlambat += agg.terlambat
      total.izin += agg.izin
      total.sakit += agg.sakit
      total.alpa += agg.alpa
    }
    const tercatat = total.hadir + total.terlambat + total.izin + total.sakit + total.alpa
    const pct = totalSiswa && hariAktif ? Math.round(((total.hadir + total.terlambat) / (totalSiswa * hariAktif)) * 100) : 0
    return { ...total, tercatat, totalSiswa, hariAktif, pct }
  }

  const muat = async (j: JenjangKecil) => {
    if (selesai.value[j]) return
    void muatAmbang()
    const grade = j.toUpperCase() as JenjangBesar
    try {
      const [kelasRows, siswaRows] = await Promise.all([
        client.from('classes').select('id, name, major, room, teachers(name)').eq('active', true).eq('grade', grade).order('name'),
        ambilSemua((dari, sampai) => client.from('students').select('id, nis, name, gender, class_id').eq('active', true).eq('grade', grade).order('name').range(dari, sampai))
      ])
      if (kelasRows.error) throw kelasRows.error
      const kelas: AbsensiKelasRingkas[] = (kelasRows.data || []).map((k: any) => ({
        id: k.id, name: k.name, major: k.major || '', room: k.room || 'Ruang Belajar', wali: k.teachers?.name || '-'
      }))
      const namaKelas = new Map(kelas.map(k => [k.id, k.name]))
      kelasPerJenjang.value[j] = kelas
      siswaPerJenjang.value[j] = siswaRows.map((s: any) => ({
        id: s.id, nis: s.nis || '', name: s.name, gender: (s.gender === 'P' ? 'P' : 'L') as 'L' | 'P',
        classId: s.class_id || '', className: namaKelas.get(s.class_id) || ''
      }))
      if (!selesai.value['global']) {
        const [presensiRes] = await Promise.allSettled([muatPresensiHariIni()])
        if (presensiRes.status === 'rejected') throw presensiRes.reason
        const { data: rfidRows } = await client.from('rfid_cards').select('uid, student_id').eq('active', true).not('student_id', 'is', null)
        const petaRfid: Record<string, string> = {}
        for (const r of rfidRows || []) if (r.student_id) petaRfid[r.student_id] = r.uid
        rfidPerSiswa.value = petaRfid
        selesai.value['global'] = true
      }
      await muatRiwayat(j)
      selesai.value[j] = true
      galat.value = ''
    } catch (e: any) {
      galat.value = e?.message || 'Gagal memuat data absensi dari database.'
    }
  }

  // Gabung satu baris presensi (dari Realtime) ke state tanpa refetch.
  const gabungBarisPresensi = (b: BarisPresensi) => {
    if (!b?.student_id) return
    presensiHariIni.value = { ...presensiHariIni.value, [b.student_id]: b }
  }

  const langgananRealtime = () => {
    const channel = client
      .channel('absensi-admin-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance' }, (payload: any) => {
        const baris = (payload.new || payload.old) as BarisPresensi
        if (!baris?.student_id) return
        if (payload.eventType === 'DELETE') {
          const salin = { ...presensiHariIni.value }
          delete salin[baris.student_id]
          presensiHariIni.value = salin
        } else {
          gabungBarisPresensi(baris)
        }
      })
      .subscribe()
    return () => { client.removeChannel(channel) }
  }

  // Records presensi HARI INI untuk satu jenjang: hanya siswa yang sudah
  // tercatat di tabel attendance. Siswa yang belum tercatat tidak dibuatkan
  // baris rekaan — halaman menampilkan keadaan kosong apa adanya.
  const records = (j: JenjangKecil): PresensiRecord[] => {
    const hasil: PresensiRecord[] = []
    for (const s of siswaPerJenjang.value[j]) {
      const p = presensiHariIni.value[s.id]
      if (!p) continue
      const statusUi = STATUS_KE_UI[p.status]
      if (!statusUi) continue
      const jamMasuk = jamDariTs(p.time_in)
      hasil.push({
        id: s.id,
        nis: s.nis,
        nisn: '',
        name: s.name,
        gender: s.gender,
        className: s.className,
        major: '',
        level: j,
        hasRfid: !!rfidPerSiswa.value[s.id],
        rfidUid: rfidPerSiswa.value[s.id] || '',
        timeIn: jamMasuk,
        timeOut: jamDariTs(p.time_out),
        lateMinutes: statusUi === 'Terlambat' && jamMasuk ? Math.max(0, menitDariJam(jamMasuk) - (6 * 60 + 45)) : 0,
        status: statusUi,
        gate: p.source || '',
        date: tanggalWib(),
        note: p.notes || undefined,
        father: '',
        fphone: ''
      })
    }
    return hasil.sort((a, b) => (b.timeIn || '').localeCompare(a.timeIn || '') || a.name.localeCompare(b.name))
  }

  const rombel = (j: JenjangKecil): RombelPresensi[] => {
    const hitungSiswa = new Map<string, number>()
    for (const s of siswaPerJenjang.value[j]) hitungSiswa.set(s.className, (hitungSiswa.get(s.className) ?? 0) + 1)
    const recs = records(j)
    return kelasPerJenjang.value[j].map((k) => {
      const milik = recs.filter(r => r.className === k.name)
      const hadir = milik.filter(r => r.status === 'Hadir').length
      const terlambat = milik.filter(r => r.status === 'Terlambat').length
      const total = hitungSiswa.get(k.name) ?? 0
      return {
        name: k.name,
        level: j,
        room: k.room,
        wali: k.wali,
        totalSiswa: total,
        hadirCount: hadir,
        terlambatCount: terlambat,
        izinCount: milik.filter(r => r.status === 'Izin').length,
        sakitCount: milik.filter(r => r.status === 'Sakit').length,
        alpaCount: milik.filter(r => r.status === 'Alpa').length,
        attPct: total ? Math.round(((hadir + terlambat) / total) * 100) : 0,
        gradeAvg: 0
      } as RombelPresensi
    })
  }

  const tapsTerbaru = (j: JenjangKecil, maks = 3): RecentTap[] => {
    return records(j)
      .filter(r => r.timeIn)
      .slice(0, maks)
      .map(r => ({
        id: r.id,
        name: r.name,
        classroom: r.className,
        rfid: r.rfidUid || '-',
        time: `${r.timeIn} WIB`,
        status: (r.status === 'Terlambat' ? 'Terlambat' : 'Tepat Waktu') as RecentTap['status'],
        gate: r.gate || 'Gate Utama'
      }))
  }

  // Ambang jam SISWA dari absensi_pengaturan (Setup Absensi) — dipakai
  // bucket grafik & label ketentuan. Bawaan 06:45 / 07:00.
  const ambangSiswa = useState<{ tepat: number; toleransi: number }>('absensi-data-ambang', () => ({ tepat: 6 * 60 + 45, toleransi: 7 * 60 }))
  const fmtMenit = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
  const muatAmbang = async () => {
    try {
      const { data, error } = await client.from('absensi_pengaturan').select('siswa_tepat_max, siswa_toleransi_max').eq('id', 1).maybeSingle()
      if (!error && data) {
        const keMenit = (t: any, b: number) => {
          const mm = String(t || '').match(/^(\d{1,2}):(\d{2})$/)
          return mm ? Number(mm[1]) * 60 + Number(mm[2]) : b
        }
        ambangSiswa.value = {
          tepat: keMenit(data.siswa_tepat_max, 6 * 60 + 45),
          toleransi: keMenit(data.siswa_toleransi_max, 7 * 60)
        }
      }
    } catch { /* tabel belum ada: pakai bawaan */ }
  }

  const bucketsTap = (j: JenjangKecil): TapBucket[] => {
    const recs = records(j).filter(r => r.timeIn)
    const hitung = (pred: (m: number) => boolean) => recs.filter(r => pred(menitDariJam(r.timeIn))).length
    const { tepat, toleransi } = ambangSiswa.value
    const tengah = Math.max(0, tepat - 15)
    return [
      { slot: `${fmtMenit(Math.max(0, tengah - 30))}–${fmtMenit(tengah)}`, label: 'Lebih Awal', count: hitung(m => m <= tengah), status: 'ok' },
      { slot: `${fmtMenit(tengah + 1)}–${fmtMenit(tepat)}`, label: 'Tepat Waktu', count: hitung(m => m > tengah && m <= tepat), status: 'ok' },
      { slot: `${fmtMenit(tepat + 1)}–${fmtMenit(toleransi)}`, label: 'Terlambat', count: hitung(m => m > tepat && m <= toleransi), status: 'late' },
      { slot: `> ${fmtMenit(toleransi)}`, label: 'Alpa / Lewat Batas', count: hitung(m => m > toleransi), status: 'alpa' }
    ]
  }

  // Simpan koreksi manual admin ke tabel attendance (baris yang sudah ada).
  const simpanKoreksi = async (studentId: string, payload: { status: PresensiRecord['status']; timeIn: string; note: string }) => {
    const baris = presensiHariIni.value[studentId]
    if (!baris?.id) throw new Error('Baris presensi tidak ditemukan di database.')
    const statusDb = STATUS_PRESENSI_KE_DB[payload.status]
    const perbarui: Record<string, any> = { status: statusDb, notes: payload.note || null }
    if (payload.timeIn) perbarui.time_in = `${tanggalWib()}T${payload.timeIn}:00+07:00`
    const { data, error } = await client.from('attendance').update(perbarui).eq('id', baris.id).select('id, student_id, time_in, time_out, status, source, notes').single()
    if (error) throw error
    gabungBarisPresensi(data as BarisPresensi)
    return data
  }

  return {
    kelasPerJenjang, siswaPerJenjang, presensiHariIni, riwayatPerJenjang, selesai, galat,
    muat, muatPresensiHariIni, langgananRealtime, records, rombel, tapsTerbaru, bucketsTap, ambangSiswa, fmtMenit, simpanKoreksi, hapusLunak, muatSampah, sampahHariIni, pulihkan,
    totalSiswa: (j: JenjangKecil) => siswaPerJenjang.value[j].length,
    tren, rekap
  }
}
