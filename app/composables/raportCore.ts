// Logika murni Raport Siswa (tanpa Vue/Supabase) agar mudah dites: node tests/raport.mjs
// Sumber = buku Agenda Mengajar (agenda_buku/pertemuan/kehadiran/nilai); Tugas berisi ujian harian (0090),
// PTS/PAS berisi hasil CBT (0107) atau isian guru. Rumus nilai = calculateAgendaScore, sama dengan rekap guru.
import { calculateAgendaScore, type AgendaMode } from './useAgendaMengajar.ts'
import { KATEGORI_PER_JENJANG } from './mapelKategori.ts'

export type Ketuntasan = 'Tuntas' | 'Remedial' | 'Belum Dinilai'
export type StatusRapor = 'Siap Cetak' | 'Belum Lengkap' | 'Belum Ada Nilai'

export interface RaportMapel {
  bukuId: string
  mapel: string
  kategori: string
  guru: string
  kkm: number
  mode: AgendaMode
  hadir: number
  pertemuan: number
  kehadiran: number
  tugas: number | null
  jumlahTugas: number
  pts: number | null
  pas: number | null
  nilaiAsli: number | null
  /** Nilai otomatis: katrol dibulatkan (nilai asli bila tingkat kelas tidak dikenali). */
  nilaiOtomatis: number | null
  /** true bila nilai diisi manual di Leger (raport_nilai_manual, 0127). */
  manual: boolean
  /** Mapel jadwal rombel tanpa buku Agenda Mengajar: nilai kosong, tidak bisa diisi manual. */
  tanpaBuku?: boolean
  /** Baris Ujian Praktik SMK (raport_ujian_praktik, 0128): diisi manual di Leger, tanpa buku Agenda. */
  ujianPraktik?: boolean
  /** Nilai raport yang dipakai: manual bila ada, selain itu otomatis. */
  nilai: number | null
  kurang: string
  predikat: string
}

export interface RaportSiswa {
  id: string
  nisn: string
  nis: string
  name: string
  gender: 'L' | 'P'
  classId: string
  className: string
  waliKelas: string
  waliNomor: string
  orangTua: string
  hariEfektif: number
  mapel: RaportMapel[]
  jumlah: number | null
  rataRata: number | null
  peringkat: number | null
  jumlahDiperingkat: number
  ketuntasan: Ketuntasan
  status: StatusRapor
  kehadiranKbm: number | null
  absen: { sakit: number; izin: number; alpa: number }
  ekskul: EkskulSiswa[]
  /** Ket. Naik/Lulus tahun ajaran ini ('' = belum diputuskan). */
  keputusan: string
}

export interface EkskulSiswa { nama: string; nilai: string | null }

export interface InputRaport {
  /** Katrol & KKM per tingkat-semester berlaku bila grade diisi (format Excel sekolah SMP & SMK). */
  grade?: 'SMP' | 'SMK'
  semester?: 1 | 2
  kelas: { id: string; name: string; wali: string; waliNomor?: string }[]
  siswa: { id: string; nisn: string; nis: string | null; name: string; gender: 'L' | 'P'; class_id: string; orangTua?: string }[]
  /** tanpaBuku: mapel dari jadwal rombel yang belum punya buku Agenda Mengajar (kolom kosong, tidak bisa diisi manual). */
  buku: { id: string; kelas_id: string; mapel: string; kategori?: string; kategoriTambahan?: string; guru: string; kkm: number; tanpaBuku?: boolean }[]
  pertemuan: { buku_id: string; pertemuan_ke: number }[]
  kehadiran: { buku_id: string; pertemuan_ke: number; siswa_id: string }[]
  nilai: { buku_id: string; siswa_id: string; jenis: string; nilai: string }[]
  absenHarian: { student_id: string; status: string }[]
  ekskul?: { student_id: string; nama: string; nilai: string | null; urutan?: number }[]
  keputusan?: { student_id: string; keputusan: string }[]
  nilaiManual?: { student_id: string; buku_id: string; nilai: number }[]
  /** Nilai Ujian Praktik SMK semester ini (0128). */
  ujianPraktik?: { student_id: string; nilai: number }[]
}

const satuDesimal = (n: number) => Math.round(n * 10) / 10

// Persentase ketidakhadiran dibagi 120 hari efektif per semester (tab Kehadiran, Master Data SMK).
export const HARI_EFEKTIF = 120

const BUKAN_MAPEL: Record<'SMP' | 'SMK', RegExp> = { SMK: /muhad\w*roh/i, SMP: /^\s*(pramuka|ekskul)\s*$/i }

const ROMAWI_TINGKAT: Record<string, number> = { VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12 }

/** Tingkat dari nama rombel: "7.1", "VIII-1", "X TKJ 1", "XII. AK" -> 7..12; null bila tidak dikenali. */
export function tingkatKelas(namaKelas: string): number | null {
  const t = /^\s*(XII|XI|X|IX|VIII|VII|1[0-2]|[7-9])(?![0-9A-Z])/i.exec(namaKelas)?.[1]?.toUpperCase()
  return t ? ROMAWI_TINGKAT[t] ?? Number(t) : null
}

// Ketentuan nilai per tingkat & semester: [KKM, nilai tertinggi, nilai terendah].
// SMP: tabel Ketentuan Nilai di Format Nilai SMP IT BCA; SMK: file nilai mapel SMK.
const KETENTUAN: Record<number, [number, number, number][]> = {
  7: [[75, 85, 72], [76, 85, 73]],
  8: [[77, 88, 74], [78, 91, 75]],
  9: [[79, 95, 76], [80, 95, 77]],
  10: [[75, 85, 72], [77, 85, 74]],
  11: [[80, 88, 77], [82, 91, 79]],
  12: [[85, 95, 82], [87, 95, 84]]
}

/** KKM & batas katrol dari nama rombel ("7.1", "X TKJ 1", "XI. AK"); null bila tingkat tidak dikenali. */
export function ketentuanNilai(namaKelas: string, semester: 1 | 2) {
  const tingkat = tingkatKelas(namaKelas)
  const k = tingkat ? KETENTUAN[tingkat]?.[semester - 1] : undefined
  return k ? { kkm: k[0], tertinggi: k[1], terendah: k[2] } : null
}

/** Rumus katrol Excel: sebar ulang nilai asli rombel ke rentang terendah-tertinggi. Semua sama -> nilai tertinggi. */
export function katrol(asli: number, min: number, max: number, k: { tertinggi: number; terendah: number }): number {
  return max === min ? k.tertinggi : (k.tertinggi - k.terendah) / (max - min) * (asli - min) + k.terendah
}

const kelompok = <T>(daftar: T[], kunci: (x: T) => string) => {
  const peta = new Map<string, T[]>()
  for (const x of daftar) {
    const k = kunci(x)
    const isi = peta.get(k)
    if (isi) isi.push(x)
    else peta.set(k, [x])
  }
  return peta
}

export function susunRaport(input: InputRaport): RaportSiswa[] {
  const kelas = new Map(input.kelas.map(k => [k.id, k]))
  // Ekskul yang terjadwal seperti mapel dinilai di kolom Ekskul, bukan mata pelajaran: SMK Muhadoroh, SMP Pramuka & slot "Ekskul".
  const bukuMapel = input.grade ? input.buku.filter(b => !BUKAN_MAPEL[input.grade!].test(b.mapel)) : input.buku
  const bukuPerKelas = kelompok(bukuMapel, b => b.kelas_id)
  const pertemuanPerBuku = kelompok(input.pertemuan, p => p.buku_id)
  const absenKbm = new Set(input.kehadiran.map(a => `${a.buku_id}:${a.siswa_id}:${a.pertemuan_ke}`))
  const nilaiPerSiswaBuku = kelompok(input.nilai, n => `${n.buku_id}:${n.siswa_id}`)
  // Nilai akhir bila PAS sudah ada di buku itu, selain itu nilai sementara (sama dengan Kelas Detail > Nilai).
  const bukuAkhir = new Set(input.nilai.filter(n => n.jenis === 'pas' && n.nilai !== '').map(n => n.buku_id))
  const perSiswa0 = input.siswa.map(st => {
    const mapel = (bukuPerKelas.get(st.class_id) ?? []).map((b): RaportMapel => {
      const pertemuan = pertemuanPerBuku.get(b.id) ?? []
      const nilai = nilaiPerSiswaBuku.get(`${b.id}:${st.id}`) ?? []
      const teks = (jenis: string) => nilai.find(n => n.jenis === jenis)?.nilai ?? ''
      const angka = (jenis: string) => { const v = teks(jenis); return v === '' ? null : Number(v) }
      const mode: AgendaMode = bukuAkhir.has(b.id) ? 'akhir' : 'sementara'
      const h = calculateAgendaScore({
        present: pertemuan.filter(p => !absenKbm.has(`${b.id}:${st.id}:${p.pertemuan_ke}`)).length,
        meetingCount: pertemuan.length,
        tasks: nilai.filter(n => n.jenis === 'tugas' && n.nilai !== '').map(n => Number(n.nilai)),
        pts: angka('pts'),
        pas: angka('pas'),
        mode
      })
      // SMP: Tahfidz & Unggul Bahasa (Keunggulan + tambahan Muatan Lokal) dicetak di Kelompok Muatan Lokal seperti raport Excel.
      const kategori = input.grade === 'SMP' && b.kategoriTambahan === MULOK ? MULOK : b.kategori ?? ''
      return {
        bukuId: b.id, mapel: b.mapel, kategori, guru: b.guru, kkm: b.kkm, mode, tanpaBuku: !!b.tanpaBuku,
        hadir: h.present, pertemuan: h.meetingCount, kehadiran: h.attendanceNormalized,
        tugas: h.taskNormalized, jumlahTugas: h.taskCount, pts: h.pts, pas: h.pas,
        nilaiAsli: h.finalScore, nilaiOtomatis: h.finalScore, manual: false, nilai: h.finalScore, kurang: h.missing, predikat: teks('predikat')
      }
    })
      // SMP: "Seni dan Prakarya" jadi dua baris Seni Budaya & Prakarya bernilai sama, ikut dijumlah dua kali (Leger Excel).
      .flatMap(m => input.grade === 'SMP' && /^seni dan prakarya$/i.test(m.mapel.trim())
        ? [{ ...m, mapel: 'Seni Budaya' }, { ...m, mapel: 'Prakarya' }]
        : [m])
      .sort((a, b) => a.mapel.localeCompare(b.mapel))
    return { st, mapel }
  })

  // Nilai raport = katrol per mapel per rombel (min-max nilai asli rombel), KKM dari tabel tingkat-semester.
  if (input.grade && input.semester) {
    const perBuku = kelompok(perSiswa0.flatMap(x => x.mapel), m => m.bukuId)
    for (const daftar of perBuku.values()) {
      const kelasNama = kelas.get(input.buku.find(b => b.id === daftar[0]!.bukuId)?.kelas_id ?? '')?.name ?? ''
      const k = ketentuanNilai(kelasNama, input.semester)
      if (!k) continue
      const asli = daftar.filter(m => m.nilaiAsli !== null).map(m => m.nilaiAsli!)
      const min = Math.min(...asli)
      const max = Math.max(...asli)
      for (const m of daftar) {
        m.kkm = k.kkm
        m.nilai = m.nilaiOtomatis = m.nilaiAsli === null ? null : Math.round(katrol(m.nilaiAsli, min, max, k))
      }
    }
  }

  // Nilai manual Leger menimpa nilai otomatis (setelah katrol, jadi tidak menggeser katrol siswa lain).
  const manual = new Map((input.nilaiManual ?? []).map(n => [`${n.student_id}:${n.buku_id}`, Number(n.nilai)]))
  if (manual.size) {
    for (const { st, mapel } of perSiswa0) {
      for (const m of mapel) {
        const v = manual.get(`${st.id}:${m.bukuId}`)
        if (v !== undefined) { m.nilai = v; m.manual = true }
      }
    }
  }

  // SMK: baris Ujian Praktik di kelompok II Muatan Kewilayahan, nilainya diisi manual di Leger.
  if (input.grade === 'SMK') {
    const praktik = new Map((input.ujianPraktik ?? []).map(n => [n.student_id, Number(n.nilai)]))
    for (const { st, mapel } of perSiswa0) {
      const kkm = (input.semester && ketentuanNilai(kelas.get(st.class_id)?.name ?? '', input.semester)?.kkm) || 75
      const v = praktik.get(st.id) ?? null
      mapel.push({
        bukuId: UJIAN_PRAKTIK, mapel: 'Ujian Praktik', kategori: 'Muatan Kewilayahan', guru: '', kkm, mode: 'akhir',
        hadir: 0, pertemuan: 0, kehadiran: 0, tugas: null, jumlahTugas: 0, pts: null, pas: null,
        nilaiAsli: null, nilaiOtomatis: null, manual: v !== null, nilai: v, kurang: '', predikat: '', ujianPraktik: true
      })
    }
  }

  const ekskulPerSiswa = kelompok([...(input.ekskul ?? [])].sort((a, b) => (a.urutan ?? 0) - (b.urutan ?? 0)), e => e.student_id)
  const keputusanPerSiswa = new Map((input.keputusan ?? []).map(k => [k.student_id, k.keputusan]))
  const hasil = perSiswa0.map(({ st, mapel }): RaportSiswa => {
    const totalPertemuan = mapel.reduce((n, m) => n + m.pertemuan, 0)
    return {
      id: st.id, nisn: st.nisn, nis: st.nis ?? '', name: st.name, gender: st.gender,
      classId: st.class_id, className: kelas.get(st.class_id)?.name ?? '—', waliKelas: kelas.get(st.class_id)?.wali ?? '',
      waliNomor: kelas.get(st.class_id)?.waliNomor ?? '', orangTua: st.orangTua ?? '',
      hariEfektif: HARI_EFEKTIF,
      mapel,
      jumlah: null,
      rataRata: null,
      peringkat: null,
      jumlahDiperingkat: 0,
      ketuntasan: 'Belum Dinilai',
      status: 'Belum Ada Nilai',
      kehadiranKbm: totalPertemuan ? satuDesimal(mapel.reduce((n, m) => n + m.hadir, 0) / totalPertemuan * 100) : null,
      absen: { sakit: 0, izin: 0, alpa: 0 },
      ekskul: urutkanEkskul((ekskulPerSiswa.get(st.id) ?? []).map(e => ({ nama: e.nama, nilai: e.nilai }))),
      keputusan: keputusanPerSiswa.get(st.id) ?? ''
    }
  })

  hasil.forEach(ringkasNilai)
  const perSiswa = new Map(hasil.map(s => [s.id, s]))
  for (const a of input.absenHarian) {
    const s = perSiswa.get(a.student_id)
    if (s && (a.status === 'sakit' || a.status === 'izin' || a.status === 'alpa')) s.absen[a.status]++
  }

  peringkatRombel(hasil)
  return hasil.sort((a, b) => a.className.localeCompare(b.className) || (a.peringkat ?? 1e9) - (b.peringkat ?? 1e9) || a.name.localeCompare(b.name))
}

/** Hitung ulang Jumlah, Rata-rata, ketuntasan & status dari nilai mapel (dipakai juga setelah ubah nilai manual). */
/** Id kolom Ujian Praktik di leger/raport (bukan buku Agenda). */
export const UJIAN_PRAKTIK = 'ujian-praktik'

export function ringkasNilai(s: RaportSiswa): void {
  const dinilai = s.mapel.filter(m => m.nilai !== null)
  const jumlah = dinilai.reduce((n, m) => n + m.nilai!, 0)
  s.jumlah = dinilai.length ? jumlah : null
  s.rataRata = dinilai.length ? Math.round(jumlah / dinilai.length * 100) / 100 : null
  s.ketuntasan = !dinilai.length ? 'Belum Dinilai' : dinilai.some(m => m.nilai! < m.kkm) ? 'Remedial' : 'Tuntas'
  s.status = !dinilai.length ? 'Belum Ada Nilai' : s.mapel.every(m => (m.ujianPraktik && m.nilai === null) || (m.nilai !== null && (m.manual || m.mode === 'akhir'))) ? 'Siap Cetak' : 'Belum Lengkap'
}

/** Peringkat per rombel dari Jumlah nilai (sama dengan Legger Excel); nilai sama = peringkat sama (1, 1, 3). */
export function peringkatRombel(siswa: RaportSiswa[]): void {
  for (const s of siswa) { s.peringkat = null; s.jumlahDiperingkat = 0 }
  for (const anggota of kelompok(siswa.filter(s => s.jumlah !== null), s => s.classId).values()) {
    anggota.sort((a, b) => b.jumlah! - a.jumlah!)
    anggota.forEach((s, i) => {
      s.peringkat = i > 0 && anggota[i - 1]!.jumlah === s.jumlah ? anggota[i - 1]!.peringkat : i + 1
      s.jumlahDiperingkat = anggota.length
    })
  }
}

// Rentang tanggal semester: Ganjil = Juli-Desember tahun pertama, Genap = Januari-Juni tahun kedua (sama dengan 0090).
export function rentangSemester(tahunAjaran: string, semester: 1 | 2): { dari: string; sampai: string } {
  const awal = Number(tahunAjaran.slice(0, 4))
  return semester === 1
    ? { dari: `${awal}-07-01`, sampai: `${awal}-12-31` }
    : { dari: `${awal + 1}-01-01`, sampai: `${awal + 1}-06-30` }
}

// ---- Dokumen raport cetak (format Buku Laporan Hasil Asesmen sekolah) ----

const SATUAN = ['Nol', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan']

/** Nilai 0-100 dalam kata, mis. 82 -> "Delapan Puluh Dua" (kolom Huruf). */
export function terbilangNilai(nilai: number): string {
  const n = Math.round(nilai)
  if (n < 10) return SATUAN[n] ?? ''
  if (n === 10) return 'Sepuluh'
  if (n === 11) return 'Sebelas'
  if (n < 20) return `${SATUAN[n - 10]} Belas`
  if (n < 100) return `${SATUAN[Math.floor(n / 10)]} Puluh${n % 10 ? ` ${SATUAN[n % 10]}` : ''}`
  return n === 100 ? 'Seratus' : String(n)
}

// shortcut: batas selisih dari contoh PDF sekolah (selisih 1 = tebakan), ganti bila sekolah punya aturan resmi.
/** Deskripsi Kemajuan Belajar dari selisih nilai bulat terhadap KKM. */
export function deskripsiKemajuan(nilai: number, kkm: number): string {
  const s = Math.round(nilai) - kkm
  if (s < 0) return 'Belum Tuntas'
  if (s === 0) return 'Tuntas'
  if (s < 4) return 'Tuntas dan Tercapai'
  return s === 4 ? 'Terlampaui' : 'Terlampaui Baik Sekali'
}

/** Persentase hari tidak hadir dari hari efektif; null bila hari efektif belum diketahui. */
export const persenHari = (hari: number, hariEfektif: number): number | null =>
  hariEfektif > 0 ? Math.min(100, Math.round(hari / hariEfektif * 100)) : null

export interface BarisRapor { no: string; nama: string; m: RaportMapel | null }
export interface KelompokRapor { judul: string; baris: BarisRapor[] }

const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI']
const MULOK = 'Kelompok Muatan Lokal'

// Urutan mapel SMK sesuai tab Mata Pelajaran / Legger Master Data SMK (semua tingkat & jurusan).
// Mulok dicocokkan per kata kunci; mapel yang tidak ada di daftar menyusul dengan urutan semula.
const URUTAN_MAPEL_SMK = [
  'Pendidikan Agama Islam dan Budi Pekerti', 'Pendidikan Pancasila', 'Bahasa Indonesia',
  'Pendidikan Jasmani, Olahraga, dan Kesehatan', 'Sejarah Indonesia', 'Kewirausahaan', 'Seni dan Prakarya',
  'Matematika', 'Bahasa Inggris', 'Projek IPAS', 'Ujian Praktik',
  'Gambar Teknik Otomotif', 'Sistem Komputer', 'Akuntansi Dasar', 'Pemeliharaan Mesin Sepeda Motor',
  'Administrasi Infrastruktur Jaringan', 'Praktikum Akuntansi Perusahaan Jasa dan Dagang',
  'Teknologi Jaringan Berbasis Luas', 'Praktikum Akuntansi Perusahaan Jasa, Dagang dan Manufaktur',
  'Teknologi Dasar Otomotif', 'Komputer dan Jaringan Dasar', 'Ekonomi Bisnis', 'Pemeliharaan Sasis Sepeda Motor',
  'Akuntansi Keuangan', 'Administrasi Sistem Jaringan', 'Pekerjaan Dasar Teknik Otomotif', 'Dasar - dasar Kejuruan',
  'Administrasi Umum', 'Pemeliharaan Kelistrikan Sepeda Motor', 'Administrasi Pajak', 'Teknologi Layanan Jaringan',
  'Perbankan Dasar', 'Praktikum Akuntansi Lembaga/Instansi Pemerintah', 'Pengelolaan Bengkel Sepeda Motor',
  'Spreadsheet', 'Komputer Akuntansi', 'Etika Profesi',
  'Tahsin', 'Tahfidz', 'Unggul Bahasa', 'Praktik Ibadah'
].map(n => n.toLowerCase().replace(/[^a-z0-9]/g, ''))

// Urutan mapel SMP sesuai tab Data Guru / Leger raport SMP IT BCA.
const URUTAN_MAPEL_SMP = [
  'Pendidikan Agama Islam', 'Pendidikan Pancasila', 'Bahasa Indonesia', 'Bahasa Inggris', 'Matematika',
  'Seni Budaya', 'Prakarya', 'Ilmu Pengetahuan Alam', 'Ilmu Pengetahuan Sosial', 'Pendidikan Jasmani',
  'Teknologi Informasi dan Komunikasi', 'ICT',
  'Ubudiyah', 'Tahsin', 'Tahfidz', 'Unggul Office', 'Unggul Bahasa'
].map(n => n.toLowerCase().replace(/[^a-z0-9]/g, ''))

const rankMapel = (nama: string, urutan: string[]) => {
  const k = nama.toLowerCase().replace(/[^a-z0-9]/g, '')
  const i = urutan.indexOf(k)
  const j = i >= 0 ? i : urutan.findIndex(u => k.includes(u))
  return j >= 0 ? j : urutan.length
}

const urutkanMapel = (semua: RaportMapel[], grade: 'SMP' | 'SMK') => {
  const urutan = grade === 'SMK' ? URUTAN_MAPEL_SMK : URUTAN_MAPEL_SMP
  return [...semua].sort((a, b) => rankMapel(a.mapel, urutan) - rankMapel(b.mapel, urutan))
}

// SMP (raport Excel SMP IT BCA): judul "I. MUATAN NASIONAL", III selalu ada ("-" bila rombel tanpa mapel unggulan),
// IV Kelompok Muatan Lokal bernomor biasa, lalu baris "Mulok***)" bernomor tanpa nilai.
function kelompokRaporSmp(mapel: RaportMapel[]): KelompokRapor[] {
  const KEUNGGULAN = 'Muatan Keunggulan'
  const dasar = KATEGORI_PER_JENJANG.SMP.filter(k => k !== MULOK) as string[]
  const lain = [...new Set(mapel.map(m => m.kategori))].filter(k => k !== MULOK && !dasar.includes(k))
  let no = 0
  const hasil = [...dasar, ...lain, MULOK]
    .map(k => ({ k, isi: mapel.filter(m => m.kategori === k) }))
    .filter(g => g.isi.length || g.k === KEUNGGULAN)
    .map((g, i): KelompokRapor => ({
      judul: `${ROMAWI[i]}. ${g.k === KEUNGGULAN ? 'MUATAN UNGGULAN' : g.k.toUpperCase()}`,
      baris: g.isi.length ? g.isi.map(m => ({ no: String(++no), nama: m.mapel, m })) : [{ no: '', nama: '-', m: null }]
    }))
  hasil[hasil.length - 1]!.baris.push({ no: String(++no), nama: 'Mulok***)', m: null })
  return hasil
}

/** Mapel dikelompokkan per muatan sesuai jenjang; SMK: Mulok jadi satu nomor dengan butir a, b, c di kelompok terakhir. */
export function kelompokRapor(semua: RaportMapel[], grade: 'SMP' | 'SMK'): KelompokRapor[] {
  const mapel = urutkanMapel(semua, grade)
  if (grade === 'SMP') return mapel.length ? kelompokRaporSmp(mapel) : []
  const urut: string[] = KATEGORI_PER_JENJANG[grade].filter(k => k !== MULOK)
  const lain = [...new Set(mapel.map(m => m.kategori))].filter(k => k !== MULOK && !urut.includes(k))
  let no = 0
  const hasil = [...urut, ...lain]
    .map(k => ({ k, isi: mapel.filter(m => m.kategori === k) }))
    .filter(g => g.isi.length)
    .map((g, i): KelompokRapor => ({
      judul: `${ROMAWI[i]} ${g.k.toUpperCase()}`,
      baris: g.isi.map(m => ({ no: String(++no), nama: m.mapel, m }))
    }))
  const mulok = mapel.filter(m => m.kategori === MULOK)
  if (mulok.length) {
    if (!hasil.length) hasil.push({ judul: `I ${MULOK.toUpperCase()}`, baris: [] })
    hasil[hasil.length - 1]!.baris.push(
      { no: String(++no), nama: 'Mulok***)', m: null },
      ...mulok.map((m, i) => ({ no: '', nama: `${String.fromCharCode(97 + i)}. ${m.mapel}`, m }))
    )
  }
  return hasil
}

// ---- Nilai Ekstrakurikuler (tabel nilai_ekskul, migrasi 0125) ----

export const MUHADOROH = 'Muhadoroh'
export const PRAMUKA = 'Pramuka'
/** Ekskul wajib per jenjang: kolom tetap di leger & baris pertama Pengembangan Diri (SMK Muhadoroh, SMP Pramuka). */
export const EKSKUL_WAJIB: Record<'SMP' | 'SMK', string> = { SMK: MUHADOROH, SMP: PRAMUKA }
// Daftar ekskul dari Master Data SMK (tab Legger); nama lain tetap boleh diketik manual.
export const DAFTAR_EKSKUL = [MUHADOROH, 'Paskibra', 'Marawis', 'Hadroh', 'Voli', 'Futsal', 'Basket', 'Seni Musik', 'Taekwondo']
export const NILAI_EKSKUL = ['A', 'B', 'C', 'D'] as const
const KET_EKSKUL: Record<string, string> = { A: 'Sangat Baik', B: 'Baik', C: 'Cukup', D: 'Kurang' }
export const keteranganEkskul = (nilai: string | null | undefined): string => (nilai && KET_EKSKUL[nilai]) || '-'

const samaNama = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const ekskulWajib = (nama: string) => samaNama(nama, MUHADOROH) || samaNama(nama, PRAMUKA)

/** Ekskul wajib (Muhadoroh/Pramuka) selalu di urutan pertama; sisanya mengikuti urutan input. */
export const urutkanEkskul = <T extends { nama: string }>(daftar: T[]): T[] =>
  [...daftar.filter(e => ekskulWajib(e.nama)), ...daftar.filter(e => !ekskulWajib(e.nama))]

/** Baris tabel Pengembangan Diri di raport: ekskul wajib jenjang selalu ada, minimal 4 baris (kosong = '-'). */
export function barisEkskulRapor(ekskul: EkskulSiswa[], grade: 'SMP' | 'SMK'): Array<EkskulSiswa | null> {
  const wajib = EKSKUL_WAJIB[grade]
  const isi: EkskulSiswa[] = !ekskul.some(e => samaNama(e.nama, wajib))
    ? [{ nama: wajib, nilai: null }, ...ekskul]
    : urutkanEkskul(ekskul)
  return [...isi, ...Array<null>(Math.max(0, 4 - isi.length)).fill(null)]
}

/** Isian form ekskul -> baris simpan: nama dirapikan, baris tanpa nama dibuang, nama ganda ditolak. */
export function rapikanEkskul(isian: EkskulSiswa[]): { baris: EkskulSiswa[]; galat: string } {
  const baris = isian
    .map(e => ({ nama: e.nama.trim().replace(/\s+/g, ' '), nilai: e.nilai || null }))
    .filter(e => e.nama && !(ekskulWajib(e.nama) && !e.nilai))
  const ganda = baris.find((e, i) => baris.findIndex(x => samaNama(x.nama, e.nama)) !== i)
  return { baris, galat: ganda ? `Ekskul "${ganda.nama}" tercatat dua kali.` : '' }
}

// ---- Leger & keputusan kenaikan kelas (tabel raport_keputusan, migrasi 0126) ----

// Tingkat berikutnya untuk kalimat "naik ke kelas ..." (Leger Excel: SMP "8 (Delapan)", SMK "XI (Sebelas)"); 9 & 12 = lulus.
const TINGKAT_BERIKUT: Record<number, string | null> = {
  7: '8 (Delapan)', 8: '9 (Sembilan)', 9: null, 10: 'XI (Sebelas)', 11: 'XII (Dua Belas)', 12: null
}

/** Pilihan Ket. Naik/Lulus: tingkat akhir (9, XII) lulus/tidak lulus, selain itu kenaikan kelas. */
export function opsiKeputusan(namaKelas: string): string[] {
  const t = tingkatKelas(namaKelas)
  return t && TINGKAT_BERIKUT[t] === null ? ['Lulus', 'Tidak Lulus'] : ['Naik Kelas', 'Naik Bersyarat', 'Tidak Naik Kelas']
}

/** Isi kolom Keputusan di raport (format PDF contoh sekolah); '' bila belum diputuskan. */
export function kalimatKeputusan(keputusan: string, namaKelas: string): string {
  const t = tingkatKelas(namaKelas)
  const berikut = t ? TINGKAT_BERIKUT[t] : null
  const isi: Record<string, string> = {
    'Naik Kelas': berikut ? `naik ke kelas ${berikut}` : 'naik kelas',
    'Naik Bersyarat': 'naik bersyarat',
    'Tidak Naik Kelas': 'tidak naik kelas',
    'Lulus': 'lulus',
    'Tidak Lulus': 'tidak lulus'
  }
  return isi[keputusan] ? `Berdasarkan hasil rapat kenaikan kelas, dan pencapaian nilai KKM, peserta didik dinyatakan ${isi[keputusan]}` : ''
}

/** Ekskul leger (tab Legger Excel): kolom ekskul wajib (SMK Muhadoroh, SMP Pramuka), sisanya Ekskul Pilihan 1, 2, ... */
export function pisahEkskul(ekskul: EkskulSiswa[], grade: 'SMP' | 'SMK') {
  const wajib = ekskul.find(e => samaNama(e.nama, EKSKUL_WAJIB[grade]))
  return { wajib: wajib?.nilai ?? null, pilihan: ekskul.filter(e => e !== wajib) }
}

/** Jumlah kolom Ekskul Pilihan = ekskul pilihan terbanyak di rombel (minimal 1). */
export const jumlahEkskulPilihan = (siswa: RaportSiswa[], grade: 'SMP' | 'SMK') =>
  Math.max(1, ...siswa.map(s => pisahEkskul(s.ekskul, grade).pilihan.length))

/** Kolom mapel leger rombel: urutan kelompok muatan raport, Mulok dengan awalan a., b., c. */
export const kolomLeger = (siswa: RaportSiswa[], grade: 'SMP' | 'SMK') =>
  siswa.length
    ? kelompokRapor(siswa[0]!.mapel, grade).flatMap(g => g.baris.filter(b => b.m).map(b => ({ kunci: `${b.m!.bukuId}:${b.nama}`, bukuId: b.m!.bukuId, nama: b.nama, kkm: b.m!.kkm, tanpaBuku: !!b.m!.tanpaBuku, ujianPraktik: !!b.m!.ujianPraktik })))
    : []
