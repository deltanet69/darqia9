// Logika murni Raport Siswa (tanpa Vue/Supabase) agar mudah dites: node tests/raport.mjs
// Sumber = buku Agenda Mengajar (agenda_buku/pertemuan/kehadiran/nilai); Tugas berisi ujian harian (0090),
// PTS/PAS berisi hasil CBT (0107) atau isian guru. Rumus nilai = calculateAgendaScore, sama dengan rekap guru.
import { calculateAgendaScore, type AgendaMode } from './useAgendaMengajar.ts'

export type Ketuntasan = 'Tuntas' | 'Remedial' | 'Belum Dinilai'
export type StatusRapor = 'Siap Cetak' | 'Belum Lengkap' | 'Belum Ada Nilai'

export interface RaportMapel {
  bukuId: string
  mapel: string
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
  mapel: RaportMapel[]
  rataRata: number | null
  peringkat: number | null
  jumlahDiperingkat: number
  ketuntasan: Ketuntasan
  status: StatusRapor
  kehadiranKbm: number | null
  absen: { sakit: number; izin: number; alpa: number }
}

export interface InputRaport {
  kelas: { id: string; name: string; wali: string }[]
  siswa: { id: string; nisn: string; nis: string | null; name: string; gender: 'L' | 'P'; class_id: string }[]
  buku: { id: string; kelas_id: string; mapel: string; guru: string; kkm: number }[]
  pertemuan: { buku_id: string; pertemuan_ke: number }[]
  kehadiran: { buku_id: string; pertemuan_ke: number; siswa_id: string }[]
  nilai: { buku_id: string; siswa_id: string; jenis: string; nilai: string }[]
  absenHarian: { student_id: string; status: string }[]
}

const satuDesimal = (n: number) => Math.round(n * 10) / 10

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
  const bukuPerKelas = kelompok(input.buku, b => b.kelas_id)
  const pertemuanPerBuku = kelompok(input.pertemuan, p => p.buku_id)
  const absenKbm = new Set(input.kehadiran.map(a => `${a.buku_id}:${a.siswa_id}:${a.pertemuan_ke}`))
  const nilaiPerSiswaBuku = kelompok(input.nilai, n => `${n.buku_id}:${n.siswa_id}`)
  // Nilai akhir bila PAS sudah ada di buku itu, selain itu nilai sementara (sama dengan Kelas Detail > Nilai).
  const bukuAkhir = new Set(input.nilai.filter(n => n.jenis === 'pas' && n.nilai !== '').map(n => n.buku_id))

  const hasil = input.siswa.map((st): RaportSiswa => {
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
      return {
        bukuId: b.id, mapel: b.mapel, guru: b.guru, kkm: b.kkm, mode,
        hadir: h.present, pertemuan: h.meetingCount, kehadiran: h.attendanceNormalized,
        tugas: h.taskNormalized, jumlahTugas: h.taskCount, pts: h.pts, pas: h.pas,
        nilai: h.finalScore, kurang: h.missing, predikat: teks('predikat')
      }
    }).sort((a, b) => a.mapel.localeCompare(b.mapel))

    const dinilai = mapel.filter(m => m.nilai !== null)
    const totalPertemuan = mapel.reduce((n, m) => n + m.pertemuan, 0)
    return {
      id: st.id, nisn: st.nisn, nis: st.nis ?? '', name: st.name, gender: st.gender,
      classId: st.class_id, className: kelas.get(st.class_id)?.name ?? '—', waliKelas: kelas.get(st.class_id)?.wali ?? '',
      mapel,
      rataRata: dinilai.length ? satuDesimal(dinilai.reduce((n, m) => n + m.nilai!, 0) / dinilai.length) : null,
      peringkat: null,
      jumlahDiperingkat: 0,
      ketuntasan: !dinilai.length ? 'Belum Dinilai' : dinilai.some(m => m.nilai! < m.kkm) ? 'Remedial' : 'Tuntas',
      status: !dinilai.length ? 'Belum Ada Nilai' : mapel.every(m => m.mode === 'akhir' && m.nilai !== null) ? 'Siap Cetak' : 'Belum Lengkap',
      kehadiranKbm: totalPertemuan ? satuDesimal(mapel.reduce((n, m) => n + m.hadir, 0) / totalPertemuan * 100) : null,
      absen: { sakit: 0, izin: 0, alpa: 0 }
    }
  })

  const perSiswa = new Map(hasil.map(s => [s.id, s]))
  for (const a of input.absenHarian) {
    const s = perSiswa.get(a.student_id)
    if (s && (a.status === 'sakit' || a.status === 'izin' || a.status === 'alpa')) s.absen[a.status]++
  }

  // Peringkat per rombel dari rata-rata; nilai sama = peringkat sama (1, 1, 3).
  for (const anggota of kelompok(hasil.filter(s => s.rataRata !== null), s => s.classId).values()) {
    anggota.sort((a, b) => b.rataRata! - a.rataRata!)
    anggota.forEach((s, i) => {
      s.peringkat = i > 0 && anggota[i - 1]!.rataRata === s.rataRata ? anggota[i - 1]!.peringkat : i + 1
      s.jumlahDiperingkat = anggota.length
    })
  }

  return hasil.sort((a, b) => a.className.localeCompare(b.className) || (a.peringkat ?? 1e9) - (b.peringkat ?? 1e9) || a.name.localeCompare(b.name))
}

// Rentang tanggal semester: Ganjil = Juli-Desember tahun pertama, Genap = Januari-Juni tahun kedua (sama dengan 0090).
export function rentangSemester(tahunAjaran: string, semester: 1 | 2): { dari: string; sampai: string } {
  const awal = Number(tahunAjaran.slice(0, 4))
  return semester === 1
    ? { dari: `${awal}-07-01`, sampai: `${awal}-12-31` }
    : { dari: `${awal + 1}-01-01`, sampai: `${awal + 1}-06-30` }
}
