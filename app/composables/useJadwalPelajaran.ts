// Jadwal Pelajaran (Akademik) — satu-satunya penulis tabel class_schedules.
// Data induk dibaca apa adanya: kelas (classes), mapel (subjects, termasuk KKM),
// guru (teachers). Pola jam & istirahat per jenjang disimpan di jadwal_settings
// (migrasi 0020); status sesi harian dibaca dari teaching_sessions yang ditulis
// tombol Mulai/Selesai Mengajar guru di halaman Jadwal Mengajar.

export interface IstirahatSetelan { setelah: number; durasi: number; label: string }
export interface JadwalSetelan { mulai: string; durasiJP: number; jumlahJam: number; istirahat: IstirahatSetelan[] }
export interface SlotJam { jenis: 'jam' | 'istirahat'; ke?: number; label?: string; mulai: string; selesai: string }

export interface JadwalKelas {
  id: string; name: string; grade: 'SMP' | 'SMK'; major: string; academicYear: string
  tingkat: string; waliKelas: string; jumlahSiswa: number
}
export interface JadwalMapel { id: string; name: string; code: string; kkm: number; hoursPerWeek: number; warna: string }
export interface JadwalGuru { id: string; name: string; unit: string }
export interface JadwalEntri {
  id: string; classId: string; subjectId: string; subjectCode?: string; teacherId: string
  day: number; startsAt: string; endsAt: string; room: string; notes: string
  mulaiKe: number | null; selesaiKe: number | null
}
export interface SesiHariIni { status: 'belum' | 'berlangsung' | 'selesai' | 'tidak_hadir'; startedAt: string | null; endedAt: string | null }
export interface BentrokHasil { guru: JadwalEntri | null; kelas: JadwalEntri | null; ruangan: JadwalEntri | null }

export const HARI_NAMA = ['', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']

export const setelanBawaan = (): JadwalSetelan => ({
  mulai: '07:00',
  durasiJP: 45,
  jumlahJam: 8,
  istirahat: [
    { setelah: 4, durasi: 20, label: 'Istirahat' },
    { setelah: 6, durasi: 40, label: 'Istirahat & Shalat' }
  ]
})

export const menitDariJam = (jam: string): number => {
  const [a, b] = String(jam).slice(0, 5).split(':').map(Number)
  return (a || 0) * 60 + (b || 0)
}
export const jamDariMenit = (menit: number): string =>
  `${String(Math.floor(menit / 60)).padStart(2, '0')}:${String(menit % 60).padStart(2, '0')}`

// Susun slot jam pelajaran + jeda istirahat dari setelan.
export const bangunSlotJam = (setelan: JadwalSetelan): SlotJam[] => {
  const slot: SlotJam[] = []
  let t = menitDariJam(setelan.mulai)
  for (let ke = 1; ke <= setelan.jumlahJam; ke++) {
    const m0 = t; t += setelan.durasiJP
    slot.push({ jenis: 'jam', ke, mulai: jamDariMenit(m0), selesai: jamDariMenit(t) })
    const jeda = setelan.istirahat.find(i => i.setelah === ke)
    if (jeda && ke < setelan.jumlahJam) {
      const j0 = t; t += jeda.durasi
      slot.push({ jenis: 'istirahat', label: jeda.label, mulai: jamDariMenit(j0), selesai: jamDariMenit(t) })
    }
  }
  return slot
}

// Jam ke- (rentang) -> waktu mulai/selesai menurut pola.
export const waktuDariJamKe = (slots: SlotJam[], mulaiKe: number, selesaiKe: number): { startsAt: string; endsAt: string } | null => {
  const a = slots.find(s => s.ke === mulaiKe)
  const b = slots.find(s => s.ke === selesaiKe)
  if (!a || !b) return null
  return { startsAt: a.mulai, endsAt: b.selesai }
}

// Waktu tersimpan -> rentang jam ke- yang tumpang tindih dengan jam aslinya.
// Jam mapel bebas diset manual (tidak harus persis pola), jadi pemetaan ini
// hanya untuk penempatan grid: jadwal yang seluruhnya di luar pola ditempel
// ke jam terdekat (sebelum pola -> jam pertama, sesudah pola -> jam terakhir).
export const jamKeDariWaktu = (slots: SlotJam[], startsAt: string, endsAt: string): { mulaiKe: number; selesaiKe: number } | null => {
  const jam = slots.filter(s => s.jenis === 'jam' && s.ke)
  if (!jam.length) return null
  const mulai = menitDariJam(startsAt)
  const selesai = menitDariJam(endsAt)
  const a = jam.find(s => menitDariJam(s.selesai) > mulai)
  const b = [...jam].reverse().find(s => menitDariJam(s.mulai) < selesai)
  const mulaiKe = a?.ke ?? jam[jam.length - 1].ke!
  const selesaiKe = Math.max(mulaiKe, b?.ke ?? jam[0].ke!)
  return { mulaiKe, selesaiKe }
}

export const rentangTumpangTindih = (aMulai: string, aSelesai: string, bMulai: string, bSelesai: string): boolean =>
  menitDariJam(aMulai) < menitDariJam(bSelesai) && menitDariJam(bMulai) < menitDariJam(aSelesai)

// Durasi asli satu jadwal dalam menit (jam manual apa adanya).
export const durasiMenitEntri = (j: { startsAt: string; endsAt: string }): number =>
  Math.max(0, menitDariJam(j.endsAt) - menitDariJam(j.startsAt))

// Beban JP dari durasi menit dibagi durasi 1 JP jenjang; jeda istirahat yang
// terlewati rentang jadwal tidak ikut dihitung. Minimal 1 JP.
export const jpDariDurasi = (j: { startsAt: string; endsAt: string }, durasiJP: number, slots: SlotJam[] = []): number => {
  let menit = durasiMenitEntri(j)
  for (const s of slots) {
    if (s.jenis !== 'istirahat') continue
    const tumpang = Math.min(menitDariJam(j.endsAt), menitDariJam(s.selesai)) - Math.max(menitDariJam(j.startsAt), menitDariJam(s.mulai))
    if (tumpang > 0) menit -= tumpang
  }
  return Math.max(1, Math.round(menit / Math.max(20, durasiJP)))
}

// Mesin anti-bentrok: guru yang sama, kelas yang sama, atau ruangan yang sama
// pada hari yang sama dengan rentang waktu tumpang tindih.
export const cariBentrok = (
  daftar: JadwalEntri[],
  kandidat: { classId: string; teacherId: string; subjectId?: string; subjectCode?: string; day: number; startsAt: string; endsAt: string; room: string },
  abaikanId?: string
): BentrokHasil => {
  const hasil: BentrokHasil = { guru: null, kelas: null, ruangan: null }
  const ruang = (kandidat.room || '').trim().toLowerCase()
  for (const j of daftar) {
    if (j.id === abaikanId || j.day !== kandidat.day) continue
    if (!rentangTumpangTindih(kandidat.startsAt, kandidat.endsAt, j.startsAt, j.endsAt)) continue
    // Jadwal tanpa guru (belum di-assign) tidak bisa bentrok guru. Kelas gabungan/paralel (guru yang sama, mapel yang sama,
    // jam persis sama di beberapa kelas, mis. PJOK atau Yanbu'a) bukan bentrok guru maupun ruangan (satu pelajaran, satu ruang).
    // Pengecualian sempit SMP: Unggul Tahfidz (TAQA, III) dan Unggul Tahfidz Qur'an (TAQ4, IV) satu keluarga halaqah —
    // beberapa kelas memang terjadwal TAQ4 sementara kelas paralelnya TAQA, guru dan jam persis sama.
    // Guru yang sama dengan mapel lain, atau jam yang hanya sebagian sama, tetap bentrok.
    const guruSama = !!kandidat.teacherId && j.teacherId === kandidat.teacherId
    const keluargaTahfidz = [kandidat.subjectCode, j.subjectCode]
      .every(kode => kode === 'TAQA' || kode === 'TAQ4')
    const gabungan = guruSama && j.startsAt === kandidat.startsAt && j.endsAt === kandidat.endsAt
      && ((!!kandidat.subjectId && j.subjectId === kandidat.subjectId) || keluargaTahfidz)
    if (guruSama && !gabungan && !hasil.guru) hasil.guru = j
    // Satu kelas, satu jam: tidak boleh ada dua jadwal (dua guru) yang beririsan.
    if (j.classId === kandidat.classId && !hasil.kelas) hasil.kelas = j
    if (ruang && !gabungan && (j.room || '').trim().toLowerCase() === ruang && j.classId !== kandidat.classId && !hasil.ruangan) hasil.ruangan = j
  }
  return hasil
}

// Rincian bentrok untuk satu kumpulan entri: tiap pasangan jadwal yang bentrok dicatat SEKALI per jenis
// (A vs B dan B vs A dianggap sama). Pembanding diambil dari seluruh daftar, jadi bentrok guru/ruangan
// dengan kelas lain ikut terdeteksi.
export interface RincianBentrok { kunci: string; jenis: 'kelas' | 'guru' | 'ruangan'; a: JadwalEntri; b: JadwalEntri }
export const rincianBentrok = (semua: JadwalEntri[], fokus: JadwalEntri[]): RincianBentrok[] => {
  const hasil = new Map<string, RincianBentrok>()
  for (const j of fokus) {
    const b = cariBentrok(semua, { classId: j.classId, teacherId: j.teacherId, subjectId: j.subjectId, subjectCode: j.subjectCode, day: j.day, startsAt: j.startsAt, endsAt: j.endsAt, room: j.room }, j.id)
    for (const jenis of ['kelas', 'guru', 'ruangan'] as const) {
      const lawan = b[jenis]
      if (!lawan) continue
      const kunci = `${jenis}|${[j.id, lawan.id].sort().join('|')}`
      if (!hasil.has(kunci)) hasil.set(kunci, { kunci, jenis, a: j, b: lawan })
    }
  }
  return [...hasil.values()].sort((x, y) => x.a.day - y.a.day || x.a.startsAt.localeCompare(y.a.startsAt))
}

// Tingkat/angkatan dibaca dari awalan nama kelas resmi ("X TKJ 1", "VII A").
export const tingkatDariNamaKelas = (nama: string): string => {
  const teks = String(nama).trim().toUpperCase()
  const cocok = teks.match(/^(XII|XI|IX|VIII|VII|X)(?=[\s-]|$)/)
  if (cocok) return cocok[1]
  // Penamaan angka, mis. "7.1" atau "8 A" (tingkat 7-12).
  const angka = teks.match(/^(\d{1,2})(?=[\s.\-]|$)/)
  return angka ? ({ 7: 'VII', 8: 'VIII', 9: 'IX', 10: 'X', 11: 'XI', 12: 'XII' } as Record<number, string>)[Number(angka[1])] ?? '' : ''
}

const PALET_MAPEL = ['#2563EB', '#0F766E', '#B45309', '#7C3AED', '#C2410C', '#047857', '#BE185D', '#334155', '#9333EA', '#0369A1']
export const warnaMapel = (nama: string): string => {
  let h = 0
  for (let i = 0; i < nama.length; i++) h = (h * 31 + nama.charCodeAt(i)) >>> 0
  return PALET_MAPEL[h % PALET_MAPEL.length]
}

// Jam pelajaran yang sedang berlangsung pada pukul tertentu (untuk penanda).
export const jamBerlangsung = (slots: SlotJam[], pukul: string): SlotJam | null => {
  const t = menitDariJam(pukul)
  return slots.find(s => menitDariJam(s.mulai) <= t && t < menitDariJam(s.selesai)) ?? null
}

// Jumlah kejadian satu hari-dalam-seminggu di rentang tanggal (untuk rekap).
export const hitungKejadian = (dayOfWeek: number, dari: string, sampai: string): number => {
  const awal = new Date(`${dari}T00:00:00`)
  const akhir = new Date(`${sampai}T00:00:00`)
  if (Number.isNaN(awal.getTime()) || Number.isNaN(akhir.getTime()) || akhir < awal) return 0
  let jumlah = 0
  const kursor = new Date(awal)
  while (kursor <= akhir) {
    const jsDay = kursor.getDay() // 0 Minggu .. 6 Sabtu
    const dow = jsDay === 0 ? 7 : jsDay
    if (dow === dayOfWeek) jumlah++
    kursor.setDate(kursor.getDate() + 1)
  }
  return jumlah
}

export interface EntriInput {
  classId: string; subjectId: string; teacherId: string
  day: number; startsAt: string; endsAt: string; room: string; notes: string
}

export const useJadwalPelajaran = () => {
  const client = useSupabaseClient()
  const rbac = useRbac()
  // CRUD jadwal pelajaran khusus Superadmin; peran lain hanya melihat.
  const wajibSuperadmin = () => {
    if (!rbac.adalahSuperadmin.value) throw new Error('Hanya Superadmin yang dapat mengubah jadwal pelajaran.')
  }
  const kelasList = useState<JadwalKelas[]>('jadwal-kelas', () => [])
  const mapelList = useState<JadwalMapel[]>('jadwal-mapel', () => [])
  const guruList = useState<JadwalGuru[]>('jadwal-guru', () => [])
  const entriList = useState<JadwalEntri[]>('jadwal-entri', () => [])
  const sesiMap = useState<Record<string, SesiHariIni>>('jadwal-sesi-hari-ini', () => ({}))
  const setelanDb = useState<JadwalSetelan>('jadwal-setelan', () => setelanBawaan())
  const setelanTersimpan = useState<boolean>('jadwal-setelan-tersimpan', () => false)
  // Salinan data per jenjang: ganti jenjang langsung tampil dari salinan, lalu disegarkan di latar belakang.
  const salinan = useState<Record<string, { kelas: JadwalKelas[], mapel: JadwalMapel[], entri: JadwalEntri[], setelan: JadwalSetelan, tersimpan: boolean, sesi: Record<string, SesiHariIni> } | undefined>>('jadwal-salinan', () => ({}))
  const jenjangAktif = useState<string>('jadwal-jenjang-aktif', () => '')
  const loading = useState('jadwal-loading', () => false)
  const error = useState<string | null>('jadwal-error', () => null)

  const tanggalHariIni = (): string => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  const petakanEntri = (rows: any[], slots: SlotJam[], mapel: JadwalMapel[] = []): JadwalEntri[] => (rows ?? []).map((row: any) => {
    const peta = jamKeDariWaktu(slots, row.starts_at, row.ends_at)
    return {
      id: row.id,
      classId: row.class_id,
      subjectId: row.subject_id,
      subjectCode: mapel.find(m => m.id === row.subject_id)?.code ?? '',
      teacherId: row.teacher_id ?? '',
      day: row.day_of_week,
      startsAt: String(row.starts_at).slice(0, 5),
      endsAt: String(row.ends_at).slice(0, 5),
      room: row.room ?? '',
      notes: row.notes ?? '',
      mulaiKe: peta?.mulaiKe ?? null,
      selesaiKe: peta?.selesaiKe ?? null
    }
  })

  const muatJadwal = async (grade: 'SMP' | 'SMK', classIds: string[], slots: SlotJam[], mapel: JadwalMapel[] = mapelList.value) => {
    const simpanEntriKe = (entri: JadwalEntri[]) => {
      if (jenjangAktif.value !== grade) return // jenjang sudah berganti: jangan menimpa tampilan
      entriList.value = entri
      const ada = salinan.value[grade]
      if (ada) ada.entri = entri
    }
    if (!classIds.length) { simpanEntriKe([]); return }
    const { data, error: err } = await client
      .from('class_schedules')
      .select('id, class_id, subject_id, teacher_id, day_of_week, starts_at, ends_at, room, notes')
      .eq('active', true)
      .in('class_id', classIds)
      .order('day_of_week')
    if (err) {
      // Kolom notes belum ada (migrasi 0020 belum jalan): baca tanpa notes.
      if (String(err.message).includes('notes')) {
        const ulang = await client
          .from('class_schedules')
          .select('id, class_id, subject_id, teacher_id, day_of_week, starts_at, ends_at, room')
          .eq('active', true)
          .in('class_id', classIds)
          .order('day_of_week')
        if (!ulang.error) { simpanEntriKe(petakanEntri(ulang.data ?? [], slots, mapel)); return }
      }
      throw err
    }
    simpanEntriKe(petakanEntri(data ?? [], slots, mapel))
  }

  const muatSesiHariIni = async () => {
    const { data, error: err } = await client
      .from('teaching_sessions')
      .select('schedule_id, status, started_at, ended_at')
      .eq('session_date', tanggalHariIni())
    if (err) { sesiMap.value = {}; return } // tabel belum ada / kosong: tanpa penanda
    const fmt = (v: string | null) => v ? new Date(v).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':') : null
    const peta: Record<string, SesiHariIni> = {}
    for (const row of data ?? []) {
      peta[row.schedule_id] = { status: row.status, startedAt: fmt(row.started_at), endedAt: fmt(row.ended_at) }
    }
    sesiMap.value = peta
  }

  const load = async (grade: 'SMP' | 'SMK') => {
    jenjangAktif.value = grade
    const tersalin = salinan.value[grade]
    if (tersalin) {
      kelasList.value = tersalin.kelas
      mapelList.value = tersalin.mapel
      entriList.value = tersalin.entri
      setelanDb.value = tersalin.setelan
      setelanTersimpan.value = tersalin.tersimpan
      sesiMap.value = tersalin.sesi
    }
    loading.value = !tersalin // sudah ada salinan: tanpa penanda memuat, segarkan diam-diam
    error.value = null
    try {
      const [kelasRes, mapelRes, guruRes, setelanRes] = await Promise.all([
        client.from('classes').select('id, name, grade, major, academic_year, teachers(name)').eq('active', true).eq('grade', grade).order('name'),
        client.from('subjects').select('id, name, code, kkm, hours_per_week').eq('active', true).eq('grade', grade).order('name'),
        // Master guru jarang berubah: diambil sekali lalu dipakai ulang dari state bersama.
        guruList.value.length ? Promise.resolve({ data: null, error: null }) : client.from('teachers').select('id, name, grade').eq('active', true).order('name'),
        client.from('jadwal_settings').select('config').eq('jenjang', grade).maybeSingle()
      ])
      if (kelasRes.error) throw kelasRes.error
      if (mapelRes.error) throw mapelRes.error
      if (guruRes.error) throw guruRes.error
      if (jenjangAktif.value !== grade) return // jenjang sudah berganti selama memuat

      if (!setelanRes.error && setelanRes.data?.config) {
        const cfg = setelanRes.data.config as JadwalSetelan
        setelanDb.value = { ...setelanBawaan(), ...cfg, istirahat: Array.isArray(cfg.istirahat) ? cfg.istirahat : setelanBawaan().istirahat }
        setelanTersimpan.value = true
      } else {
        setelanDb.value = setelanBawaan()
        setelanTersimpan.value = false
      }
      const slots = bangunSlotJam(setelanDb.value)

      const mapelTerpetakan: JadwalMapel[] = (mapelRes.data ?? []).map((row: any) => ({
        id: row.id, name: row.name, code: row.code ?? '', kkm: row.kkm, hoursPerWeek: row.hours_per_week, warna: warnaMapel(row.name)
      }))
      const kelasRows = kelasRes.data ?? []
      const hitungSiswa = new Map<string, number>()
      // Hitungan siswa, jadwal, dan sesi hari ini saling lepas: jalan paralel.
      const [siswaRes] = await Promise.all([
        kelasRows.length
          ? client.from('students').select('class_id').eq('active', true).in('class_id', kelasRows.map((k: any) => k.id))
          : Promise.resolve({ data: null }),
        muatJadwal(grade, kelasRows.map((k: any) => k.id), slots, mapelTerpetakan),
        muatSesiHariIni()
      ])
      if (jenjangAktif.value !== grade) return
      for (const s of siswaRes.data ?? []) hitungSiswa.set(s.class_id, (hitungSiswa.get(s.class_id) ?? 0) + 1)
      kelasList.value = kelasRows.map((row: any) => ({
        id: row.id,
        name: row.name,
        grade: row.grade,
        major: row.major ?? '',
        academicYear: row.academic_year,
        tingkat: tingkatDariNamaKelas(row.name),
        waliKelas: (row as any).teachers?.name ?? '',
        jumlahSiswa: hitungSiswa.get(row.id) ?? 0
      }))
      mapelList.value = mapelTerpetakan
      // Seluruh master guru aktif: guru jenjang lain boleh mengajar di sini (mis. guru SMK mengajar di SMP).
      // Guru jenjang ini + Yayasan diurutkan lebih dulu.
      const relevan = (unit: string) => unit === grade || unit === 'Yayasan' ? 0 : 1
      const guruMaster: JadwalGuru[] = guruRes.data
        ? guruRes.data.map((row: any) => ({ id: row.id, name: row.name, unit: row.grade }))
        : guruList.value
      guruList.value = [...guruMaster]
        .sort((a: JadwalGuru, b: JadwalGuru) => relevan(a.unit) - relevan(b.unit) || a.name.localeCompare(b.name, 'id'))
      if (jenjangAktif.value === grade) {
        salinan.value[grade] = {
          kelas: kelasList.value, mapel: mapelList.value, entri: entriList.value,
          setelan: setelanDb.value, tersimpan: setelanTersimpan.value, sesi: sesiMap.value
        }
      }
    } catch (e: any) {
      if (jenjangAktif.value === grade) error.value = e?.message ?? 'Gagal memuat data jadwal.'
    } finally {
      if (jenjangAktif.value === grade) loading.value = false
    }
  }

  const simpanEntri = async (grade: 'SMP' | 'SMK', input: EntriInput, id?: string) => {
    wajibSuperadmin()
    const slots = bangunSlotJam(setelanDb.value)
    // Jam mulai/selesai diset manual oleh admin, bebas dari pola jam jenjang.
    const startsAt = String(input.startsAt).slice(0, 5)
    const endsAt = String(input.endsAt).slice(0, 5)
    if (!startsAt || !endsAt || menitDariJam(endsAt) <= menitDariJam(startsAt)) {
      throw new Error('Jam selesai harus setelah jam mulai.')
    }
    const bentrok = cariBentrok(entriList.value, {
      classId: input.classId, teacherId: input.teacherId, subjectId: input.subjectId,
      subjectCode: mapelList.value.find(m => m.id === input.subjectId)?.code ?? '', day: input.day,
      startsAt, endsAt, room: input.room
    }, id)
    if (bentrok.guru || bentrok.kelas || bentrok.ruangan) {
      throw new Error('Jadwal bentrok terdeteksi — periksa kembali pilihan guru, kelas, dan ruangan.')
    }
    const payload: Record<string, any> = {
      class_id: input.classId, subject_id: input.subjectId, teacher_id: input.teacherId || null,
      day_of_week: input.day, starts_at: startsAt, ends_at: endsAt,
      room: input.room || null
    }
    const kirim = async (denganNotes: boolean) => {
      const p = { ...payload }
      if (denganNotes) p.notes = input.notes || null
      return id
        ? client.from('class_schedules').update(p).eq('id', id)
        : client.from('class_schedules').insert(p)
    }
    let hasil = await kirim(true)
    if (hasil.error && String(hasil.error.message).includes('notes')) hasil = await kirim(false)
    if (hasil.error) {
      if ((hasil.error as any).code === '23505') throw new Error('Kelas ini sudah memiliki jadwal pada hari dan jam mulai yang sama.')
      throw hasil.error
    }
    await muatJadwal(grade, kelasList.value.map(k => k.id), slots)
  }

  const hapusEntri = async (grade: 'SMP' | 'SMK', id: string) => {
    wajibSuperadmin()
    const { error: err } = await client.from('class_schedules').delete().eq('id', id)
    if (err) throw err
    await muatJadwal(grade, kelasList.value.map(k => k.id), bangunSlotJam(setelanDb.value))
  }

  const simpanSetelan = async (grade: 'SMP' | 'SMK', setelan: JadwalSetelan) => {
    wajibSuperadmin()
    const { error: err } = await client
      .from('jadwal_settings')
      .upsert({ jenjang: grade, config: setelan, updated_at: new Date().toISOString() }, { onConflict: 'jenjang' })
    if (err) {
      if (String(err.message).includes('jadwal_settings')) {
        throw new Error('Tabel pengaturan belum tersedia. Jalankan migrasi 0020_jadwal_pelajaran.sql di Supabase terlebih dahulu.')
      }
      throw err
    }
    setelanDb.value = setelan
    setelanTersimpan.value = true
    const ada = salinan.value[grade]
    if (ada) { ada.setelan = setelan; ada.tersimpan = true }
    await muatJadwal(grade, kelasList.value.map(k => k.id), bangunSlotJam(setelan))
  }

  return {
    kelasList, mapelList, guruList, entriList, sesiMap,
    setelanDb, setelanTersimpan, loading, error,
    load, simpanEntri, hapusEntri, simpanSetelan, muatSesiHariIni, tanggalHariIni
  }
}
