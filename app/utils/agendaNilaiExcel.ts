// Template & impor nilai Agenda Mengajar (Tugas, PTS, PAS) lewat Excel.
// Parser murni (tanpa XLSX) agar bisa diuji; baca/tulis file ada di fungsi bawah
// dengan dynamic import xlsx, jadi library hanya dimuat saat tombol diklik.
// Aturan aman: sel kosong = tidak diubah (tidak pernah menghapus nilai),
// nilai wajib bilangan bulat 0-100, file kelas/mapel/semester lain ditolak.

export interface BukuNilaiExcel {
  kelas_nama: string
  mapel_nama: string
  semester: number
  tahun_ajaran: string
  guru_nama: string
}
export interface SiswaNilaiExcel {
  id: string
  nis: string | null
  nisn: string
  name: string
}
export interface NilaiAdaExcel {
  siswa_id: string
  jenis: string
  nomor: number | null
  nilai: string
  nilai_awal?: string | null
}
export type JenisNilaiExcel = 'tugas' | 'pts' | 'pas'
export interface PerubahanNilai {
  siswa_id: string
  nama: string
  jenis: JenisNilaiExcel
  nomor: number | null
  label: string
  lama: string
  baru: string
  nilai_awal: string | null
}
export interface GalatImporNilai {
  baris: number
  pesan: string
}
export interface HasilImporNilai {
  perubahan: PerubahanNilai[]
  sama: number
  kosong: number
  galat: GalatImporNilai[]
  siswaTerbaca: number
  tugasTerbesar: number
}

export const SHEET_NILAI = 'Nilai'
export const TUGAS_MAKS = 20

type Sel = string | number

const bersih = (v: unknown) => String(v ?? '').trim()
const normal = (v: unknown) => bersih(v).toLowerCase().replace(/\s+/g, ' ')
// Kunci identitas: NISN/No. Induk yang diketik Excel sebagai angka bisa kehilangan nol di depan.
const kunciId = (v: unknown) => {
  const teks = typeof v === 'number' && Number.isInteger(v) ? String(v) : bersih(v)
  return teks.replace(/[^0-9a-z]/gi, '').toUpperCase().replace(/^0+(?=\d)/, '')
}
const sanitasiNamaFile = (v: string) => v.replace(/[^0-9a-z]+/gi, '-').replace(/^-+|-+$/g, '') || 'Nilai'

export const namaFileTemplateNilai = (buku: BukuNilaiExcel) =>
  `Nilai-${sanitasiNamaFile(buku.mapel_nama)}-${sanitasiNamaFile(buku.kelas_nama)}-Semester-${buku.semester}.xlsx`

export const jumlahKolomTugas = (nilai: NilaiAdaExcel[], diminta = 5) =>
  Math.min(TUGAS_MAKS, Math.max(5, diminta, ...nilai.filter(n => n.jenis === 'tugas').map(n => n.nomor ?? 0)))

const kunciNilai = (siswaId: string, jenis: string, nomor: number | null) => `${siswaId}:${jenis}:${nomor ?? ''}`

export const aoaTemplateNilai = (
  buku: BukuNilaiExcel,
  siswa: SiswaNilaiExcel[],
  nilai: NilaiAdaExcel[],
  jumlahTugas = 5
): Sel[][] => {
  const kolomTugas = jumlahKolomTugas(nilai, jumlahTugas)
  const ada = new Map(nilai.map(n => [kunciNilai(n.siswa_id, n.jenis, n.nomor), n.nilai]))
  const selNilai = (siswaId: string, jenis: JenisNilaiExcel, nomor: number | null): Sel => {
    const v = ada.get(kunciNilai(siswaId, jenis, nomor))
    const angka = v === undefined || v === '' ? NaN : Number(v)
    return Number.isFinite(angka) ? angka : ''
  }
  return [
    ['Template Nilai Agenda Mengajar'],
    ['Kelas', buku.kelas_nama],
    ['Mata Pelajaran', buku.mapel_nama],
    ['Semester', buku.semester],
    ['Tahun Ajaran', buku.tahun_ajaran],
    ['Guru', buku.guru_nama],
    [],
    ['No', 'NISN', 'No. Induk', 'Nama Siswa',
      ...Array.from({ length: kolomTugas }, (_, i) => `Tugas ${i + 1}`), 'PTS', 'PAS'],
    ...siswa.map((s, i) => [
      i + 1,
      s.nisn || '',
      s.nis || '',
      s.name,
      ...Array.from({ length: kolomTugas }, (_, t) => selNilai(s.id, 'tugas', t + 1)),
      selNilai(s.id, 'pts', null),
      selNilai(s.id, 'pas', null)
    ])
  ]
}

export const aoaPetunjukNilai = (buku: BukuNilaiExcel): Sel[][] => [
  ['Petunjuk Template Nilai Agenda Mengajar'],
  [],
  [`Template ini untuk kelas ${buku.kelas_nama}, mata pelajaran ${buku.mapel_nama}, semester ${buku.semester} tahun ajaran ${buku.tahun_ajaran}.`],
  ['1. Isi nilai pada kolom Tugas, PTS, dan PAS. Nilai yang sudah ada di aplikasi sudah terisi.'],
  ['2. Nilai wajib bilangan bulat 0 sampai 100.'],
  ['3. Sel kosong berarti tidak diubah. Mengosongkan sel tidak menghapus nilai di aplikasi.'],
  ['4. Jangan mengubah NISN dan No. Induk, keduanya dipakai mencocokkan siswa. Urutan baris boleh berubah.'],
  ['5. Boleh menambah kolom Tugas 6, Tugas 7, dan seterusnya sampai Tugas 20.'],
  ['6. Jangan mengubah baris Kelas, Mata Pelajaran, Semester, dan Tahun Ajaran.'],
  ['7. Sesudah diisi, unggah file ini lewat tombol Impor Nilai Excel di Agenda Mengajar, periksa pratinjaunya, lalu simpan.']
]

// Nilai sel Excel: kosong/- = tidak diubah, bilangan bulat 0-100 = nilai, selain itu galat.
const bacaNilaiSel = (v: unknown): { kosong: true } | { kosong: false, nilai: number } | { galat: string } => {
  if (v === null || v === undefined) return { kosong: true }
  if (typeof v === 'number') {
    if (!Number.isInteger(v)) return { galat: `nilai ${v} bukan bilangan bulat` }
    if (v < 0 || v > 100) return { galat: `nilai ${v} di luar rentang 0-100` }
    return { kosong: false, nilai: v }
  }
  const teks = bersih(v)
  if (!teks || teks === '-') return { kosong: true }
  if (!/^\d+$/.test(teks)) return { galat: `nilai "${teks}" bukan bilangan bulat 0-100` }
  const angka = Number(teks)
  if (angka > 100) return { galat: `nilai ${angka} di luar rentang 0-100` }
  return { kosong: false, nilai: angka }
}

export const parseNilaiExcel = (
  aoa: unknown[][],
  buku: BukuNilaiExcel,
  siswa: SiswaNilaiExcel[],
  nilaiAda: NilaiAdaExcel[]
): HasilImporNilai => {
  const barisHeader = aoa.findIndex(row => {
    const sel = row.map(normal)
    return sel.includes('nisn') && sel.some(c => c.startsWith('nama'))
  })
  if (barisHeader === -1) {
    throw new Error('Baris judul tabel (NISN, Nama Siswa, Tugas, PTS, PAS) tidak ditemukan. Gunakan template resmi dari tombol Unduh Template Nilai.')
  }

  // Metadata di atas tabel wajib cocok dengan buku yang sedang dibuka.
  const meta = new Map<string, string>()
  for (const row of aoa.slice(0, barisHeader)) {
    const label = normal(row[0])
    if (label && bersih(row[1])) meta.set(label, bersih(row[1]))
  }
  const metaKelas = meta.get('kelas') || ''
  const metaMapel = meta.get('mata pelajaran') || meta.get('mapel') || ''
  const metaSemester = Number.parseInt(meta.get('semester') || '', 10)
  const metaTahun = meta.get('tahun ajaran') || ''
  if (normal(metaKelas) !== normal(buku.kelas_nama)
    || normal(metaMapel) !== normal(buku.mapel_nama)
    || metaSemester !== buku.semester
    || (metaTahun && normal(metaTahun) !== normal(buku.tahun_ajaran))) {
    throw new Error(
      `File ini untuk ${metaKelas || '?'} · ${metaMapel || '?'} · Semester ${Number.isNaN(metaSemester) ? '?' : metaSemester}`
      + `${metaTahun ? ` · ${metaTahun}` : ''}, sedangkan buku yang dibuka ${buku.kelas_nama} · ${buku.mapel_nama}`
      + ` · Semester ${buku.semester} · ${buku.tahun_ajaran}. Impor dibatalkan, tidak ada nilai yang diubah.`
    )
  }

  const header = (aoa[barisHeader] || []).map(normal)
  const kolom = (nama: string[]) => header.findIndex(c => nama.includes(c))
  const kolNisn = kolom(['nisn'])
  const kolInduk = kolom(['no. induk', 'no induk', 'nis', 'no. induk siswa'])
  const kolNama = header.findIndex(c => c.startsWith('nama'))
  const kolNilai: Array<{ index: number, jenis: JenisNilaiExcel, nomor: number | null, label: string }> = []
  const galat: GalatImporNilai[] = []
  const tugasTerlihat = new Set<number>()
  header.forEach((c, index) => {
    const tugas = c.match(/^tugas\s*(\d+)$/)
    if (tugas) {
      const nomor = Number(tugas[1])
      if (nomor < 1 || nomor > TUGAS_MAKS) {
        galat.push({ baris: barisHeader + 1, pesan: `Kolom Tugas ${nomor} di luar batas Tugas 1-${TUGAS_MAKS}, kolom diabaikan.` })
      } else if (tugasTerlihat.has(nomor)) {
        galat.push({ baris: barisHeader + 1, pesan: `Kolom Tugas ${nomor} ganda, kolom kedua diabaikan.` })
      } else {
        tugasTerlihat.add(nomor)
        kolNilai.push({ index, jenis: 'tugas', nomor, label: `Tugas ${nomor}` })
      }
    } else if (c === 'pts' || c === 'pas') {
      kolNilai.push({ index, jenis: c, nomor: null, label: c.toUpperCase() })
    }
  })
  if (!kolNilai.length) throw new Error('Kolom Tugas, PTS, atau PAS tidak ditemukan di file ini. Gunakan template resmi.')

  const perNisn = new Map(siswa.filter(s => kunciId(s.nisn)).map(s => [kunciId(s.nisn), s]))
  const perInduk = new Map(siswa.filter(s => kunciId(s.nis)).map(s => [kunciId(s.nis), s]))
  const ada = new Map(nilaiAda.map(n => [kunciNilai(n.siswa_id, n.jenis, n.nomor), n]))

  const perubahan: PerubahanNilai[] = []
  const siswaTerlihat = new Set<string>()
  let sama = 0
  let kosong = 0
  let siswaTerbaca = 0

  aoa.slice(barisHeader + 1).forEach((row, i) => {
    const baris = barisHeader + i + 2
    const nisn = kolNisn >= 0 ? kunciId(row[kolNisn]) : ''
    const induk = kolInduk >= 0 ? kunciId(row[kolInduk]) : ''
    const namaSel = kolNama >= 0 ? bersih(row[kolNama]) : ''
    const adaIsiNilai = kolNilai.some(k => bersih(row[k.index]) !== '')
    if (!nisn && !induk && !namaSel && !adaIsiNilai) return

    const murid = (nisn && perNisn.get(nisn)) || (induk && perInduk.get(induk)) || null
    if (!murid) {
      galat.push({ baris, pesan: `Siswa ${namaSel || nisn || induk || '(tanpa identitas)'} tidak ditemukan di kelas ${buku.kelas_nama}, baris dilewati.` })
      return
    }
    if (siswaTerlihat.has(murid.id)) {
      galat.push({ baris, pesan: `Siswa ${murid.name} muncul lebih dari sekali, baris ganda dilewati.` })
      return
    }
    siswaTerlihat.add(murid.id)
    siswaTerbaca++

    for (const k of kolNilai) {
      const hasil = bacaNilaiSel(row[k.index])
      if ('galat' in hasil) {
        galat.push({ baris, pesan: `${murid.name} · ${k.label}: ${hasil.galat}, sel dilewati.` })
        continue
      }
      if (hasil.kosong) { kosong++; continue }
      const lamaRow = ada.get(kunciNilai(murid.id, k.jenis, k.nomor))
      const lama = lamaRow?.nilai ?? ''
      if (lama !== '' && Number(lama) === hasil.nilai) { sama++; continue }
      perubahan.push({
        siswa_id: murid.id,
        nama: murid.name,
        jenis: k.jenis,
        nomor: k.nomor,
        label: k.label,
        lama,
        baru: String(hasil.nilai),
        nilai_awal: lamaRow?.nilai_awal ?? null
      })
    }
  })

  return {
    perubahan,
    sama,
    kosong,
    galat,
    siswaTerbaca,
    tugasTerbesar: Math.max(0, ...tugasTerlihat)
  }
}

export async function bacaExcelNilai(
  file: File,
  buku: BukuNilaiExcel,
  siswa: SiswaNilaiExcel[],
  nilaiAda: NilaiAdaExcel[]
): Promise<HasilImporNilai> {
  if (!file.name.toLowerCase().endsWith('.xlsx')) throw new Error('Gunakan file Excel berformat .xlsx dari template.')
  const XLSX = await import('xlsx')
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
  const sheet = wb.Sheets[SHEET_NILAI] || wb.Sheets[wb.SheetNames[0] || '']
  if (!sheet) throw new Error('File Excel ini kosong. Gunakan template resmi dari tombol Unduh Template Nilai.')
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' })
  return parseNilaiExcel(aoa, buku, siswa, nilaiAda)
}

export async function unduhTemplateNilai(
  buku: BukuNilaiExcel,
  siswa: SiswaNilaiExcel[],
  nilai: NilaiAdaExcel[],
  jumlahTugas = 5
) {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  const kolomTugas = jumlahKolomTugas(nilai, jumlahTugas)
  const ws = XLSX.utils.aoa_to_sheet(aoaTemplateNilai(buku, siswa, nilai, jumlahTugas))
  ws['!cols'] = [6, 16, 16, 36, ...Array.from({ length: kolomTugas }, () => 10), 10, 10].map(wch => ({ wch }))
  XLSX.utils.book_append_sheet(wb, ws, SHEET_NILAI)
  const petunjuk = XLSX.utils.aoa_to_sheet(aoaPetunjukNilai(buku))
  petunjuk['!cols'] = [{ wch: 110 }]
  XLSX.utils.book_append_sheet(wb, petunjuk, 'Petunjuk')
  XLSX.writeFile(wb, namaFileTemplateNilai(buku))
}
