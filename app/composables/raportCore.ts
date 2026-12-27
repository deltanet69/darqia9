// Logika murni Raport Siswa (tanpa Vue/Supabase) agar mudah dites: node tests/raport.mjs
// Sumber = buku Agenda Mengajar (agenda_buku/pertemuan/kehadiran/nilai); Tugas berisi ujian harian (0090),
// PTS/PAS berisi hasil CBT (0107) atau isian guru. Rumus nilai = calculateAgendaScore, sama dengan rekap guru.
import { calculateAgendaScore, type AgendaMode } from './useAgendaMengajar.ts'
import { BUKAN_MAPEL_SMP, KETENTUAN_SMP, PRAMUKA, TINGKAT_BERIKUT_SMP, kelompokRaporSmp, pecahMapelSmp, perluasMapelSmp } from './raportSmp.ts'
import { BUKAN_MAPEL_SMK, KETENTUAN_SMK, MULOK, MULOK_SMK, MUHADOROH, TINGKAT_BERIKUT_SMK, UJIAN_PRAKTIK, barisMulok, barisUjianPraktik, kelompokRaporSmk, labelUjianPraktik } from './raportSmk.ts'
import { namaTercetakTtd, normalisasiPilihanTtd, type PilihanTtdOrangTua } from '../utils/ttdOrangTua.ts'

export { MUHADOROH, PRAMUKA, UJIAN_PRAKTIK, labelUjianPraktik }

export type Ketuntasan = 'Tuntas' | 'Remedial' | 'Belum Dinilai'
export type StatusRapor = 'Siap Cetak' | 'Belum Lengkap' | 'Belum Ada Nilai'

export interface RaportMapel {
  bukuId: string
  mapel: string
  kategori: string
  /** Kategori tambahan master (data lama; tidak dipakai klasifikasi III/IV SMP). */
  kategoriTambahan?: string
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
  /** true bila manual Leger per buku Agenda (0127) yang menimpa nilai otomatis. */
  manualBuku?: boolean
  /** Baris SMP kelompok III Muatan Unggulan / IV Kelompok Muatan Lokal (perluasMapelSmp). */
  kelompokSmp?: 'unggulan' | 'mulok'
  /** SMP: mapel Muatan Unggulan terjadwal aktif di rombel ini (class_schedules).
   *  false = tidak terjadwal, baris III hilang dari rapor/leger dan tidak
   *  terhitung. Kosong = anggap terjadwal (fixture/pemanggil lama). */
  unggulanTerjadwal?: boolean
  /** Nama item IV SMP (ujian lisan, raport_mulok); kosong = bukan baris ujian lisan. */
  mulokSmp?: string
  /** true bila nilai IV SMP dari isian manual Leger (satu-satunya sumber IV). */
  manualMulok?: boolean
  /** Mapel jadwal rombel tanpa buku Agenda Mengajar: nilai kosong, tidak bisa diisi manual. */
  tanpaBuku?: boolean
  /** Baris Ujian Praktik SMP+SMK (raport_ujian_praktik, 0128): mapel praktik dipilih per rombel di Leger (0178), nilai manual, tanpa buku Agenda. */
  ujianPraktik?: boolean
  /** Baris Mulok SMK (raport_mulok, 0131): diisi manual di Leger, tanpa buku Agenda. */
  mulok?: boolean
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
  /** Nama Orang Tua/Wali yang tercetak di rapor (hasil pilihan TTD, 0180). */
  orangTua: string
  /** Pilihan TTD Orang Tua: ayah (default) | ibu | wali. */
  ttdPilihan: PilihanTtdOrangTua
  ttdNamaAyah: string
  ttdNamaIbu: string
  ttdNamaWali: string
  ttdHubunganWali: string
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
  kelas: { id: string; name: string; wali: string; waliNomor?: string; /** Override KKM rombel (kkm_kelas 0170); null/kosong = ketentuan tingkat-semester. */ kkmOverride?: number | null; /** Override nilai minimum/maksimum katrol rombel (kkm_kelas 0176); null/kosong = bawaan tingkat-semester. */ nilaiMinOverride?: number | null; nilaiMaksOverride?: number | null }[]
  siswa: { id: string; nisn: string; nis: string | null; name: string; gender: 'L' | 'P'; class_id: string; orangTua?: string; ttdPilihan?: string; ttdNamaAyah?: string; ttdNamaIbu?: string; ttdNamaWali?: string; ttdHubunganWali?: string }[]
  /** tanpaBuku: mapel dari jadwal rombel yang belum punya buku Agenda Mengajar (kolom kosong, tidak bisa diisi manual). */
  buku: { id: string; kelas_id: string; mapel: string; kategori?: string; kategoriTambahan?: string; guru: string; kkm: number; tanpaBuku?: boolean; kehadiranMulai?: number; unggulanTerjadwal?: boolean }[]
  pertemuan: { buku_id: string; pertemuan_ke: number; tanggal?: string }[]
  kehadiran: { buku_id: string; pertemuan_ke: number; siswa_id: string; status?: string }[]
  nilai: { buku_id: string; siswa_id: string; jenis: string; nilai: string }[]
  ekskul?: { student_id: string; nama: string; nilai: string | null; urutan?: number }[]
  keputusan?: { student_id: string; keputusan: string }[]
  nilaiManual?: { student_id: string; buku_id: string; nilai: number }[]
  /** Nilai Ujian Praktik SMP+SMK semester ini (0128). */
  ujianPraktik?: { student_id: string; nilai: number }[]
  /** Mapel praktik terpilih per rombel semester ini (0178); nama mapel master. */
  ujianPraktikMapel?: { kelas_id: string; mapel: string }[]
  /** Nilai Mulok SMK semester ini (0131). */
  mulok?: { student_id: string; mulok: string; nilai: number }[]
  /** Nilai ujian lisan IV Kelompok Muatan Lokal SMP semester ini (raport_mulok, 0177). */
  mulokSmp?: { student_id: string; mulok: string; nilai: number }[]
}

const satuDesimal = (n: number) => Math.round(n * 10) / 10

// Persentase ketidakhadiran dibagi 120 hari efektif per semester (tab Kehadiran, Master Data SMK).
export const HARI_EFEKTIF = 120

const BUKAN_MAPEL: Record<'SMP' | 'SMK', RegExp> = { SMP: BUKAN_MAPEL_SMP, SMK: BUKAN_MAPEL_SMK }

const ROMAWI_TINGKAT: Record<string, number> = { VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12 }

/** Tingkat dari nama rombel: "7.1", "VIII-1", "X TKJ 1", "XII. AK" -> 7..12; null bila tidak dikenali. */
export function tingkatKelas(namaKelas: string): number | null {
  const t = /^\s*(XII|XI|X|IX|VIII|VII|1[0-2]|[7-9])(?![0-9A-Z])/i.exec(namaKelas)?.[1]?.toUpperCase()
  return t ? ROMAWI_TINGKAT[t] ?? Number(t) : null
}

// Ketentuan nilai per tingkat & semester [KKM, nilai tertinggi, nilai terendah]: data di raportSmp.ts & raportSmk.ts.
const KETENTUAN = { ...KETENTUAN_SMP, ...KETENTUAN_SMK }

/** KKM & batas katrol dari nama rombel ("7.1", "X TKJ 1", "XI. AK"); null bila tingkat tidak dikenali. */
export function ketentuanNilai(namaKelas: string, semester: 1 | 2) {
  const tingkat = tingkatKelas(namaKelas)
  const k = tingkat ? KETENTUAN[tingkat]?.[semester - 1] : undefined
  return k ? { kkm: k[0], tertinggi: k[1], terendah: k[2] } : null
}

/** KKM efektif satu rombel: override per rombel (0170) ?? ketentuan tingkat-semester raport ?? KKM mapel.
 *  Satu resolver untuk Agenda/Kelas Detail/raport-leger; CBT tetap subjects.kkm.
 *  Rentang katrol diatur terpisah lewat rentangKatrol (override min/maks rombel, 0176). */
export function kkmEfektif(override: number | null | undefined, namaKelas: string, semester: 1 | 2 | undefined, fallback: number): number {
  if (override !== null && override !== undefined) return override
  return (semester ? ketentuanNilai(namaKelas, semester)?.kkm : undefined) ?? fallback
}

/** Warna leger: hijau hanya nilai mencapai KKM efektif rombel (override ikut),
 *  merah di bawah KKM. Bukan nilai terendah ketentuan tingkat (17 Des 2026:
 *  KKM 85 tapi nilai 73 tampil hijau karena ambangnya terendah 72). */
export function mencapaiKkm(nilai: number | null | undefined, kkm: number): boolean {
  return nilai !== null && nilai !== undefined && nilai >= kkm
}

/** Nilai KKM dari input kartu Agenda: v-model input type=number memberi number
 *  (bukan string) sesudah diketik, jadi jangan panggil .trim() langsung â€”
 *  itu yang membunuh klik Simpan KKM tanpa pesan (17 Des 2026). null = tidak valid. */
export function nilaiKkmDariInput(input: unknown): number | null {
  const teks = String(input ?? '').trim()
  if (!teks) return null
  const v = Number(teks)
  return Number.isInteger(v) && v >= 0 && v <= 100 ? v : null
}

/** Pesan gagal simpan KKM rombel: hanya tabel kkm_kelas yang benar-benar belum ada
 *  (42P01/PGRST205) yang diarahkan ke migrasi 0170; error lain (RLS, jaringan)
 *  tampil apa adanya agar tidak salah tuduh. */
export function pesanGalatSimpanKkm(error: { code?: string, message?: string } | null | undefined): string {
  const pesan = error?.message || 'penyebab tidak diketahui'
  const tabelBelumAda = error?.code === '42P01' || error?.code === 'PGRST205'
    || /relation .*kkm_kelas.* does not exist|could not find the table .*kkm_kelas/i.test(pesan)
  return tabelBelumAda
    ? 'KKM belum bisa diubah: jalankan migrasi 0170_kkm_kelas.sql di Supabase SQL Editor.'
    : 'KKM gagal disimpan: ' + pesan
}

/** Pesan gagal simpan Pengaturan Rapor & Leger (0176): kolom/tabel baru yang
 *  belum ada diarahkan ke migrasi 0176; error lain tampil apa adanya. */
export function pesanGalatSimpanPengaturanRapor(error: { code?: string, message?: string } | null | undefined): string {
  const pesan = error?.message || 'penyebab tidak diketahui'
  // Nama tabel/kolom saja tidak cukup: pesan RLS juga menyebut nama tabelnya.
  const belumMigrasi = error?.code === '42P01' || error?.code === 'PGRST205' || error?.code === '42703' || error?.code === 'PGRST204'
    || /(relation|table|column)[^']*(raport_pengaturan|nilai_min|nilai_maks)[^']*does not exist|could not find[^']*(raport_pengaturan|nilai_min|nilai_maks)/i.test(pesan)
  return belumMigrasi
    ? 'Pengaturan belum bisa disimpan: jalankan migrasi 0176_pengaturan_rapor_leger.sql di Supabase SQL Editor.'
    : 'Pengaturan gagal disimpan: ' + pesan
}

/** Rentang katrol efektif satu rombel: override nilai minimum/maksimum rombel
 *  (0176, keduanya harus sah dan minimum < maksimum) menang atas bawaan
 *  ketentuan tingkat-semester; override tidak lengkap/tidak sah = bawaan.
 *  null bila tingkat tidak dikenali dan tidak ada override sah. */
export function rentangKatrol(
  namaKelas: string, semester: 1 | 2,
  nilaiMinOverride?: number | null, nilaiMaksOverride?: number | null
): { terendah: number; tertinggi: number } | null {
  const sah = (v: number | null | undefined): v is number =>
    v !== null && v !== undefined && Number.isInteger(v) && v >= 0 && v <= 100
  if (sah(nilaiMinOverride) && sah(nilaiMaksOverride) && nilaiMinOverride < nilaiMaksOverride) {
    return { terendah: nilaiMinOverride, tertinggi: nilaiMaksOverride }
  }
  const k = ketentuanNilai(namaKelas, semester)
  return k ? { terendah: k.terendah, tertinggi: k.tertinggi } : null
}

/** Validasi isian Pengaturan Rapor & Leger per rombel: KKM/min/maks bilangan
 *  bulat 0-100 dan minimum < maksimum (galat = simpan diblokir); KKM di luar
 *  rentang min-maks hanya peringatan konfirmasi, bukan blokir mutlak. */
export function validasiKetentuanRombel(kkm: unknown, nilaiMin: unknown, nilaiMaks: unknown): { galat: string; peringatan: string } {
  const k = nilaiKkmDariInput(kkm)
  const min = nilaiKkmDariInput(nilaiMin)
  const maks = nilaiKkmDariInput(nilaiMaks)
  if (k === null || min === null || maks === null) {
    return { galat: 'KKM, nilai minimum, dan nilai maksimum wajib bilangan bulat 0 sampai 100.', peringatan: '' }
  }
  if (min >= maks) {
    return { galat: `Nilai minimum (${min}) harus lebih kecil dari nilai maksimum (${maks}).`, peringatan: '' }
  }
  return {
    galat: '',
    peringatan: k < min || k > maks
      ? `KKM ${k} berada di luar rentang nilai ${min}-${maks}. ${k > maks ? 'Tidak ada siswa yang bisa mencapai KKM (semua tampil remedial).' : 'Semua nilai katrol akan mencapai KKM.'} Tetap simpan?`
      : ''
  }
}

const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

/** Tanggal ISO (YYYY-MM-DD dari kolom date) -> format Indonesia panjang,
 *  mis. "2026-12-19" -> "19 Desember 2026". Kosong/tidak sah -> ''. */
const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']

/** Tanggal ISO -> "Senin, 8 Desember 2026" (hari dihitung UTC agar tidak geser zona). */
export function hariTanggalIndonesia(iso: string | null | undefined): string {
  const cocok = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? '').trim())
  if (!cocok) return ''
  const [tahun, bulan, hari] = [Number(cocok[1]), Number(cocok[2]), Number(cocok[3])]
  const d = new Date(Date.UTC(tahun, bulan - 1, hari))
  if (d.getUTCFullYear() !== tahun || d.getUTCMonth() !== bulan - 1 || d.getUTCDate() !== hari) return ''
  return `${NAMA_HARI[d.getUTCDay()]}, ${hari} ${NAMA_BULAN[bulan - 1]} ${tahun}`
}

export function tanggalIndonesia(iso: string | null | undefined): string {
  const cocok = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? '').trim())
  if (!cocok) return ''
  const [tahun, bulan, hari] = [Number(cocok[1]), Number(cocok[2]), Number(cocok[3])]
  const d = new Date(Date.UTC(tahun, bulan - 1, hari))
  if (d.getUTCFullYear() !== tahun || d.getUTCMonth() !== bulan - 1 || d.getUTCDate() !== hari) return ''
  return `${hari} ${NAMA_BULAN[bulan - 1]} ${tahun}`
}

/** Rumus katrol Excel: sebar ulang nilai asli rombel ke rentang terendah-tertinggi. Semua sama -> nilai tertinggi. */
export function katrol(asli: number, min: number, max: number, k: { tertinggi: number; terendah: number }): number {
  return max === min ? k.tertinggi : (k.tertinggi - k.terendah) / (max - min) * (asli - min) + k.terendah
}

// Aturan ketidakhadiran rapor/leger/rekap kehadiran (SATU sumber, jangan
// diduplikasi): S/I/A hanya dari buku mapel aktif. Buku Kelompok Muatan
// Lokal (bukan mapel aktif, input hanya Leger) dan buku III Muatan
// Unggulan yang tidak terjadwal di rombel itu dibuang; Pramuka/Ekskul/
// Muhadoroh terjadwal perilaku lamanya dipertahankan. Buku tanpa metadata
// (fixture lama) tetap dihitung seperti semula.
export const KUNCI_ABSEN = { S: 'sakit', I: 'izin', A: 'alpa' } as const
export type StatusAbsen = keyof typeof KUNCI_ABSEN
export const BERAT_ABSEN: Record<StatusAbsen, number> = { I: 1, S: 2, A: 3 }
export const bukuAbsenDibuangDari = (buku: InputRaport['buku']): Set<string> => new Set(buku
  .filter(b => (b.kategori === MULOK && !/^\s*(pramuka|ekskul)\s*$/i.test(b.mapel) && !/muhad\w*roh/i.test(b.mapel))
    || (b.kategori === 'Muatan Keunggulan' && b.unggulanTerjadwal === false))
  .map(b => b.id))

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
  // Kelompok Muatan Lokal (SMP IV + SMK Mulok) bukan mapel aktif: buku
  // Agenda lamanya tidak masuk nilai/pertemuan rapor; baris IV/Mulok
  // disintetiskan dari isian manual Leger (perluasMapelSmp / barisMulok).
  const bukuMapel = input.grade
    ? input.buku.filter(b => !BUKAN_MAPEL[input.grade!].test(b.mapel) && b.kategori !== MULOK)
    : input.buku
  const bukuPerKelas = kelompok(bukuMapel, b => b.kelas_id)
  const pertemuanPerBuku = kelompok(input.pertemuan, p => p.buku_id)
  const absenKbm = new Set(input.kehadiran.map(a => `${a.buku_id}:${a.siswa_id}:${a.pertemuan_ke}`))
  const nilaiPerSiswaBuku = kelompok(input.nilai, n => `${n.buku_id}:${n.siswa_id}`)
  // Nilai akhir bila PAS sudah ada di buku itu, selain itu nilai sementara (sama dengan Kelas Detail > Nilai).
  const bukuAkhir = new Set(input.nilai.filter(n => n.jenis === 'pas' && n.nilai !== '').map(n => n.buku_id))
  const perSiswa0 = input.siswa.map(st => {
    const mapel = (bukuPerKelas.get(st.class_id) ?? []).map((b): RaportMapel => {
      const pertemuan = (pertemuanPerBuku.get(b.id) ?? []).filter(p => p.pertemuan_ke >= Math.max(1, b.kehadiranMulai ?? 1))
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
      const kategori = b.kategori ?? ''
      return {
        bukuId: b.id, mapel: b.mapel, kategori, kategoriTambahan: b.kategoriTambahan ?? '', guru: b.guru, kkm: b.kkm, mode, tanpaBuku: !!b.tanpaBuku, unggulanTerjadwal: b.unggulanTerjadwal,
        hadir: h.present, pertemuan: h.meetingCount, kehadiran: h.attendanceNormalized,
        tugas: h.taskNormalized, jumlahTugas: h.taskCount, pts: h.pts, pas: h.pas,
        nilaiAsli: h.finalScore, nilaiOtomatis: h.finalScore, manual: false, nilai: h.finalScore, kurang: h.missing, predikat: teks('predikat')
      }
    })
      .flatMap(m => input.grade === 'SMP' ? pecahMapelSmp(m) : [m])
      .sort((a, b) => a.mapel.localeCompare(b.mapel))
    return { st, mapel }
  })

  // Nilai raport = katrol per mapel per rombel (min-max nilai asli rombel), KKM dari tabel tingkat-semester.
  if (input.grade && input.semester) {
    const perBuku = kelompok(perSiswa0.flatMap(x => x.mapel), m => m.bukuId)
    for (const daftar of perBuku.values()) {
      const rombel = kelas.get(input.buku.find(b => b.id === daftar[0]!.bukuId)?.kelas_id ?? '')
      // Rentang katrol: override min/maks rombel (0176) bila ada, selain itu bawaan tingkat-semester.
      const k = rentangKatrol(rombel?.name ?? '', input.semester, rombel?.nilaiMinOverride, rombel?.nilaiMaksOverride)
      const asli = daftar.filter(m => m.nilaiAsli !== null).map(m => m.nilaiAsli!)
      const min = Math.min(...asli)
      const max = Math.max(...asli)
      for (const m of daftar) {
        m.kkm = kkmEfektif(rombel?.kkmOverride, rombel?.name ?? '', input.semester, m.kkm)
        if (k) m.nilai = m.nilaiOtomatis = m.nilaiAsli === null ? null : Math.round(katrol(m.nilaiAsli, min, max, k))
      }
    }
  }

  // Nilai manual Leger menimpa nilai otomatis (setelah katrol, jadi tidak menggeser katrol siswa lain).
  const manual = new Map((input.nilaiManual ?? []).map(n => [`${n.student_id}:${n.buku_id}`, Number(n.nilai)]))
  if (manual.size) {
    for (const { st, mapel } of perSiswa0) {
      for (const m of mapel) {
        const v = manual.get(`${st.id}:${m.bukuId}`)
        if (v !== undefined) { m.nilai = v; m.manual = true; m.manualBuku = true }
      }
    }
  }

  // SMP: III Muatan Unggulan dari Agenda (hanya terjadwal) + IV Kelompok
  // Muatan Lokal 5 baris manual Leger saja, tanpa fallback Agenda.
  // Sebelum ringkasan agar semua baris terhitung masing-masing di
  // jumlah/rata-rata/ranking/remedial/status.
  if (input.grade === 'SMP') {
    const lisan = kelompok(input.mulokSmp ?? [], n => n.student_id)
    for (const x of perSiswa0) {
      const kkm = kkmEfektif(kelas.get(x.st.class_id)?.kkmOverride, kelas.get(x.st.class_id)?.name ?? '', input.semester, 75)
      x.mapel = perluasMapelSmp(x.mapel, new Map((lisan.get(x.st.id) ?? []).map(n => [n.mulok, Number(n.nilai)])), kkm)
    }
  }

  // SMP+SMK: satu Ujian Praktik di II Muatan Kewilayahan, mapel praktik
  // dipilih per rombel di Leger (0178), nilai manual per siswa. Label
  // "Ujian Praktik (<Mapel>)"; belum dipilih label polos, nilai tetap bisa
  // diisi. SMK sekalian Mulok (IV Muatan Lokal) manual.
  if (input.grade) {
    const praktik = new Map((input.ujianPraktik ?? []).map(n => [n.student_id, Number(n.nilai)]))
    const mapelPraktik = new Map((input.ujianPraktikMapel ?? []).map(n => [n.kelas_id, n.mapel]))
    const mulok = new Map((input.mulok ?? []).map(n => [`${n.student_id}:${n.mulok}`, Number(n.nilai)]))
    for (const { st, mapel } of perSiswa0) {
      const kkm = kkmEfektif(kelas.get(st.class_id)?.kkmOverride, kelas.get(st.class_id)?.name ?? '', input.semester, 75)
      mapel.push(barisUjianPraktik(kkm, praktik.get(st.id) ?? null, mapelPraktik.get(st.class_id)))
      if (input.grade === 'SMK') mapel.push(...MULOK_SMK.map(n => barisMulok(n, kkm, mulok.get(`${st.id}:${n}`) ?? null)))
    }
  }

  const ekskulPerSiswa = kelompok([...(input.ekskul ?? [])].sort((a, b) => (a.urutan ?? 0) - (b.urutan ?? 0)), e => e.student_id)
  const keputusanPerSiswa = new Map((input.keputusan ?? []).map(k => [k.student_id, k.keputusan]))
  const hasil = perSiswa0.map(({ st, mapel }): RaportSiswa => {
    const totalPertemuan = mapel.reduce((n, m) => n + m.pertemuan, 0)
    return {
      id: st.id, nisn: st.nisn, nis: st.nis ?? '', name: st.name, gender: st.gender,
      classId: st.class_id, className: kelas.get(st.class_id)?.name ?? '—', waliKelas: kelas.get(st.class_id)?.wali ?? '',
      waliNomor: kelas.get(st.class_id)?.waliNomor ?? '',
      // TTD Orang Tua (0180): nama tercetak mengikuti pilihan admin;
      // nama pilihan kosong jatuh ayah -> ibu -> wali. Tanpa data TTD
      // (pemanggil lama/tes) pakai orangTua apa adanya.
      orangTua: (st.ttdNamaAyah || st.ttdNamaIbu || st.ttdNamaWali)
        ? namaTercetakTtd({ ayah: st.ttdNamaAyah, ibu: st.ttdNamaIbu, wali: st.ttdNamaWali }, normalisasiPilihanTtd(st.ttdPilihan)).nama
        : st.orangTua ?? '',
      ttdPilihan: normalisasiPilihanTtd(st.ttdPilihan),
      ttdNamaAyah: st.ttdNamaAyah ?? '', ttdNamaIbu: st.ttdNamaIbu ?? '',
      ttdNamaWali: st.ttdNamaWali ?? '', ttdHubunganWali: st.ttdHubunganWali ?? '',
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
      ekskul: (daftar => input.grade ? urutkanEkskul(daftar, input.grade) : daftar)((ekskulPerSiswa.get(st.id) ?? []).map(e => ({ nama: e.nama, nilai: e.nilai }))),
      keputusan: keputusanPerSiswa.get(st.id) ?? ''
    }
  })

  hasil.forEach(ringkasNilai)
  // Ketidakhadiran leger & rapor: HARI UNIK dari tanggal pertemuan Agenda
  // Guru. Satu tanggal = satu hari, walau ditandai S/I/A di beberapa mapel;
  // status bentrok di tanggal yang sama diambil paling berat Alpa > Sakit >
  // Izin. Pertemuan tanpa tanggal dihitung per tanda seperti semula.
  const perSiswa = new Map(hasil.map(s => [s.id, s]))
  const kunciAbsen = KUNCI_ABSEN
  const beratAbsen = BERAT_ABSEN
  const tanggalPertemuan = new Map(input.pertemuan
    .filter(p => p.tanggal)
    .map(p => [`${p.buku_id}:${p.pertemuan_ke}`, String(p.tanggal).slice(0, 10)]))
  const bukuAbsenDibuang = bukuAbsenDibuangDari(input.buku)
  const hariAbsen = new Map<string, keyof typeof kunciAbsen>()
  for (const a of input.kehadiran) {
    const status = a.status as keyof typeof kunciAbsen
    if (!perSiswa.has(a.siswa_id) || !kunciAbsen[status] || bukuAbsenDibuang.has(a.buku_id)) continue
    const tanggal = tanggalPertemuan.get(`${a.buku_id}:${a.pertemuan_ke}`)
    const kunciHari = tanggal ? `${a.siswa_id}:${tanggal}` : `${a.siswa_id}:${a.buku_id}:${a.pertemuan_ke}`
    const lama = hariAbsen.get(kunciHari)
    if (!lama || beratAbsen[status] > beratAbsen[lama]) hariAbsen.set(kunciHari, status)
  }
  for (const [kunciHari, status] of hariAbsen) {
    const s = perSiswa.get(kunciHari.split(':')[0]!)
    if (s) s.absen[kunciAbsen[status]]++
  }

  peringkatRombel(hasil)
  return hasil.sort((a, b) => a.className.localeCompare(b.className) || (a.peringkat ?? 1e9) - (b.peringkat ?? 1e9) || a.name.localeCompare(b.name))
}

/** Hitung ulang Jumlah, Rata-rata, ketuntasan & status dari nilai mapel (dipakai juga setelah ubah nilai manual). */
export function ringkasNilai(s: RaportSiswa): void {
  const dinilai = s.mapel.filter(m => m.nilai !== null)
  const jumlah = dinilai.reduce((n, m) => n + m.nilai!, 0)
  s.jumlah = dinilai.length ? jumlah : null
  s.rataRata = dinilai.length ? Math.round(jumlah / dinilai.length * 100) / 100 : null
  s.ketuntasan = !dinilai.length ? 'Belum Dinilai' : dinilai.some(m => m.nilai! < m.kkm) ? 'Remedial' : 'Tuntas'
  s.status = !dinilai.length ? 'Belum Ada Nilai' : s.mapel.every(m => (m.ujianPraktik && m.nilai === null) || (m.nilai !== null && (m.manual || (m.mode === 'akhir' && m.kurang === '')))) ? 'Siap Cetak' : 'Belum Lengkap'
}


export interface RingkasanStatusSiswa {
  mapelLengkap: number; mapelTotal: number
  belumAdaNilai: string[]
  komponenKurang: { mapel: string; komponen: string }[]
  mulokTerisi: number; mulokTotal: number; mulokKosong: string[]
  remedial: { mapel: string; nilai: number; kkm: number }[]
  ekskulWajib: string; ekskulWajibTerisi: boolean
  ttdTerisi: boolean; ttdLabel: string
  kehadiranKbm: number | null
  kurangItem: number
  dikejar: string[]
  lengkap: boolean
  baris: string[]
}

/** Ringkasan detail status rapor PER SISWA untuk Daftar Raport: wali/guru
 * langsung melihat kekurangan anaknya tanpa membuka rapor satu-satu.
 * Murni dari data RaportSiswa yang sudah dimuat, tanpa query tambahan.
 * Definisi status/ketuntasan TIDAK berubah: kelengkapan mapel mengikuti
 * ringkasNilai (manual Leger lengkap; otomatis lengkap bila mode akhir dan
 * kurang=''; ujian praktik kosong dikecualikan). Ekskul/TTD hanya verifikasi. */
export function ringkasanStatusSiswa(s: RaportSiswa, grade: 'SMP' | 'SMK'): RingkasanStatusSiswa {
  const adalahMulok = (m: RaportMapel) => m.kelompokSmp === 'mulok' || m.mulok === true
  const mapel = s.mapel.filter(m => !adalahMulok(m) && !m.ujianPraktik)
  const mulok = s.mapel.filter(adalahMulok)
  const lengkapMapel = (m: RaportMapel) => m.nilai !== null && (m.manual || (m.mode === 'akhir' && m.kurang === ''))
  // Nilai akhir kosong bila komponen belum lengkap (keputusan manajemen
  // 27 Des 2026): mapel belum lengkap disebut beserta SEMUA komponen yang
  // kurang (m.kurang), bukan hanya masuk daftar belum ada nilai.
  const komponenKurang = mapel.filter(m => !lengkapMapel(m) && !m.manual && m.kurang !== '')
    .map(m => ({ mapel: m.mapel, komponen: m.kurang }))
  const belumAdaNilai = mapel.filter(m => m.nilai === null && m.kurang === '').map(m => m.mapel)
  const mulokKosong = mulok.filter(m => m.nilai === null).map(m => m.mulokSmp || m.mapel)
  const remedial = s.mapel.filter(m => m.nilai !== null && m.nilai < m.kkm)
    .map(m => ({ mapel: m.mulokSmp || m.mapel, nilai: m.nilai!, kkm: m.kkm }))
  const wajib = EKSKUL_WAJIB[grade]
  const ekskulWajibTerisi = s.ekskul.some(e => samaNama(e.nama, wajib) && !!e.nilai)
  const ttd = namaTercetakTtd({ ayah: s.ttdNamaAyah, ibu: s.ttdNamaIbu, wali: s.ttdNamaWali }, s.ttdPilihan)
  const kurangItem = belumAdaNilai.length + komponenKurang.length + mulokKosong.length
  const guruDikejar = [...new Set(mapel.filter(m => !lengkapMapel(m)).map(m => m.guru ? `guru ${m.mapel} (${m.guru})` : `guru ${m.mapel}`))]
  const dikejar = [...guruDikejar, ...(mulokKosong.length ? ['input Mulok di Leger Rombel'] : [])]
  const lengkap = kurangItem === 0 && remedial.length === 0
  const labelMulok = grade === 'SMP' ? 'Muatan Lokal IV' : 'Muatan Lokal'
  const baris = lengkap
    ? [`Nilai mapel ${mapel.length}/${mapel.length} lengkap · ${labelMulok} ${mulok.length}/${mulok.length} terisi · tidak ada remedial. Semua lengkap.`]
    : [
        `Nilai mapel ${mapel.filter(lengkapMapel).length} dari ${mapel.length} lengkap`
          + (belumAdaNilai.length ? ` — belum ada nilai: ${belumAdaNilai.join(', ')}` : '')
          + (komponenKurang.length ? ` — komponen kosong: ${komponenKurang.map(k => `${k.mapel} (${k.komponen})`).join(', ')}` : ''),
        `${labelMulok} ${mulok.length - mulokKosong.length} dari ${mulok.length} terisi`
          + (mulokKosong.length ? ` — kosong: ${mulokKosong.join(', ')} (input di Leger Rombel)` : ''),
        ...(remedial.length ? [`Remedial: ${remedial.map(r => `${r.mapel} ${r.nilai} (KKM ${r.kkm})`).join(', ')}`] : []),
        ...(dikejar.length ? [`Yang harus dikejar: ${dikejar.join('; ')}`] : [])
      ]
  return {
    mapelLengkap: mapel.filter(lengkapMapel).length, mapelTotal: mapel.length,
    belumAdaNilai, komponenKurang,
    mulokTerisi: mulok.length - mulokKosong.length, mulokTotal: mulok.length, mulokKosong,
    remedial, ekskulWajib: wajib, ekskulWajibTerisi,
    ttdTerisi: !!ttd.nama, ttdLabel: ttd.nama ? `${s.ttdPilihan}: ${ttd.nama}` : 'kosong',
    kehadiranKbm: s.kehadiranKbm, kurangItem, dikejar, lengkap, baris
  }
}

/**
 * Peringkat ordinal UNIK per rombel (1..N, tidak ada peringkat double).
 * Urutan: Jumlah desc -> rata-rata desc -> jumlah mapel tuntas (>= KKM) desc ->
 * nilai mapel tertinggi desc -> kehadiran KBM desc -> nama A-Z -> NIS -> id (stabil antar reload).
 * Siswa tanpa nilai di bawah yang bernilai, peringkatnya tetap unik.
 */
export function peringkatRombel(siswa: RaportSiswa[]): void {
  const tuntas = (s: RaportSiswa) => s.mapel.filter(m => m.nilai !== null && m.nilai >= m.kkm).length
  const tertinggi = (s: RaportSiswa) => Math.max(-1, ...s.mapel.map(m => m.nilai ?? -1))
  for (const anggota of kelompok(siswa, s => s.classId).values()) {
    anggota.sort((a, b) =>
      (b.jumlah ?? -1) - (a.jumlah ?? -1) ||
      (b.rataRata ?? -1) - (a.rataRata ?? -1) ||
      tuntas(b) - tuntas(a) ||
      tertinggi(b) - tertinggi(a) ||
      (b.kehadiranKbm ?? -1) - (a.kehadiranKbm ?? -1) ||
      a.name.localeCompare(b.name) ||
      a.nis.localeCompare(b.nis) ||
      a.id.localeCompare(b.id))
    anggota.forEach((s, i) => { s.peringkat = i + 1; s.jumlahDiperingkat = anggota.length })
  }
}

/** Urutan baris tab Daftar Raport: abjad nama A-Z per rombel, bukan peringkat.
 * Kolom Peringkat tetap angka peringkatRombel per siswa. Mengembalikan salinan
 * terurut; urutan sumber (Leger Rombel + cetak leger) tidak diubah. */
export function urutAbjadDaftarRaport(siswa: RaportSiswa[]): RaportSiswa[] {
  return [...siswa].sort((a, b) =>
    a.className.localeCompare(b.className) ||
    a.name.localeCompare(b.name) ||
    a.nis.localeCompare(b.nis) ||
    a.id.localeCompare(b.id))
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

// ---- Rekap Kehadiran per siswa (tab Rekap Kehadiran) ----
// Rincian tanda S/I/A Agenda Guru per siswa dengan aturan PERSIS rapor:
// hari unik per tanggal pertemuan, bentrok Alpa > Sakit > Izin, pertemuan
// tanpa tanggal dihitung per tanda, buku Mulok non-aktif & III tak
// terjadwal dibuang (bukuAbsenDibuangDari), persen dari HARI_EFEKTIF.
// Angka hari/persen di sini harus sama dengan s.absen rapor/leger.
export interface TandaAbsen { status: StatusAbsen; mapel: string; guru: string; pertemuanKe: number; tanggal: string | null }
export interface HariAbsen {
  /** ISO YYYY-MM-DD; null = tanggal pertemuan belum diisi guru. */
  tanggal: string | null
  /** Status yang dihitung untuk hari ini (pemenang bentrok). */
  status: StatusAbsen
  /** Semua tanda mentah hari itu, tidak ada yang disembunyikan. */
  tanda: TandaAbsen[]
  /** Ada lebih dari satu status berbeda di hari yang sama. */
  bentrok: boolean
}
export interface RekapKehadiranSiswa {
  hari: { sakit: number; izin: number; alpa: number }
  persen: { sakit: number; izin: number; alpa: number }
  /** Rincian per tanggal, terbaru dulu; tanpa tanggal di akhir. */
  rincian: HariAbsen[]
  /** Hitungan tanda mentah per mata pelajaran. */
  perMapel: { mapel: string; sakit: number; izin: number; alpa: number }[]
  bersih: boolean
}

export function rekapKehadiran(
  input: Pick<InputRaport, 'buku' | 'pertemuan' | 'kehadiran'>,
  siswaIds: string[]
): Record<string, RekapKehadiranSiswa> {
  const dibuang = bukuAbsenDibuangDari(input.buku)
  const bukuPerId = new Map(input.buku.map(b => [b.id, b]))
  const tanggalPertemuan = new Map(input.pertemuan
    .filter(p => p.tanggal)
    .map(p => [`${p.buku_id}:${p.pertemuan_ke}`, String(p.tanggal).slice(0, 10)]))
  const dicari = new Set(siswaIds)
  const tandaPerSiswa = new Map<string, TandaAbsen[]>()
  for (const a of input.kehadiran) {
    const status = a.status as StatusAbsen
    if (!dicari.has(a.siswa_id) || !KUNCI_ABSEN[status] || dibuang.has(a.buku_id)) continue
    const buku = bukuPerId.get(a.buku_id)
    const tanda: TandaAbsen = {
      status,
      mapel: buku?.mapel ?? '—',
      guru: buku?.guru ?? '',
      pertemuanKe: a.pertemuan_ke,
      tanggal: tanggalPertemuan.get(`${a.buku_id}:${a.pertemuan_ke}`) ?? null
    }
    const daftar = tandaPerSiswa.get(a.siswa_id) ?? []
    daftar.push(tanda)
    tandaPerSiswa.set(a.siswa_id, daftar)
  }
  const hasil: Record<string, RekapKehadiranSiswa> = {}
  for (const id of siswaIds) {
    const semua = tandaPerSiswa.get(id) ?? []
    const perTanggal = new Map<string, TandaAbsen[]>()
    const tanpaTanggal: TandaAbsen[] = []
    for (const t of semua) {
      if (!t.tanggal) { tanpaTanggal.push(t); continue }
      const daftar = perTanggal.get(t.tanggal) ?? []
      daftar.push(t)
      perTanggal.set(t.tanggal, daftar)
    }
    const buatHari = (tanggal: string | null, tanda: TandaAbsen[]): HariAbsen => {
      const urut = [...tanda].sort((x, y) => BERAT_ABSEN[y.status] - BERAT_ABSEN[x.status] || x.mapel.localeCompare(y.mapel))
      return { tanggal, status: urut[0]!.status, tanda: urut, bentrok: new Set(tanda.map(t => t.status)).size > 1 }
    }
    const rincian = [
      ...[...perTanggal.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([tanggal, tanda]) => buatHari(tanggal, tanda)),
      ...tanpaTanggal.sort((x, y) => x.mapel.localeCompare(y.mapel) || x.pertemuanKe - y.pertemuanKe).map(t => buatHari(null, [t]))
    ]
    const hari = { sakit: 0, izin: 0, alpa: 0 }
    for (const h of rincian) hari[KUNCI_ABSEN[h.status]]++
    const perMapelPeta = new Map<string, { mapel: string; sakit: number; izin: number; alpa: number }>()
    for (const t of semua) {
      const baris = perMapelPeta.get(t.mapel) ?? { mapel: t.mapel, sakit: 0, izin: 0, alpa: 0 }
      baris[KUNCI_ABSEN[t.status]]++
      perMapelPeta.set(t.mapel, baris)
    }
    hasil[id] = {
      hari,
      persen: {
        sakit: persenHari(hari.sakit, HARI_EFEKTIF) ?? 0,
        izin: persenHari(hari.izin, HARI_EFEKTIF) ?? 0,
        alpa: persenHari(hari.alpa, HARI_EFEKTIF) ?? 0
      },
      rincian,
      perMapel: [...perMapelPeta.values()].sort((a, b) => (b.alpa - a.alpa) || (b.sakit - a.sakit) || (b.izin - a.izin) || a.mapel.localeCompare(b.mapel)),
      bersih: semua.length === 0
    }
  }
  return hasil
}

export type FilterRekapKehadiran = 'semua' | 'alpa' | 'sakit' | 'izin'
export type UrutRekapKehadiran = 'nama' | 'alpa' | 'sakit' | 'izin'

/** Saring + urut daftar kartu Rekap Kehadiran (murni, untuk UI & tes). */
export function saringRekapKehadiran<T extends { name: string; rekap: RekapKehadiranSiswa }>(
  daftar: T[], filter: FilterRekapKehadiran, cari: string, urut: UrutRekapKehadiran
): T[] {
  const q = cari.trim().toLowerCase()
  const tersaring = daftar.filter(x =>
    (filter === 'semua' || x.rekap.hari[filter] > 0)
    && (!q || x.name.toLowerCase().includes(q)))
  return tersaring.sort((a, b) => urut === 'nama'
    ? a.name.localeCompare(b.name)
    : b.rekap.hari[urut] - a.rekap.hari[urut] || a.name.localeCompare(b.name))
}

export interface BarisRapor { no: string; nama: string; m: RaportMapel | null }
export interface KelompokRapor { judul: string; baris: BarisRapor[] }

/** Mapel dikelompokkan per muatan sesuai aturan jenjang (raportSmp.ts / raportSmk.ts). */
export const kelompokRapor = (semua: RaportMapel[], grade: 'SMP' | 'SMK'): KelompokRapor[] =>
  grade === 'SMP' ? kelompokRaporSmp(semua) : kelompokRaporSmk(semua)

// ---- Nilai Ekstrakurikuler (tabel nilai_ekskul, migrasi 0125) ----

/** Ekskul wajib per jenjang: SMP hanya Pramuka, SMK hanya Muhadoroh (kolom tetap leger & baris pertama Pengembangan Diri). */
export const EKSKUL_WAJIB: Record<'SMP' | 'SMK', string> = { SMK: MUHADOROH, SMP: PRAMUKA }
// Ekskul pilihan dari tab Leger/Legger Excel (sama untuk SMP & SMK); nama lain tetap boleh diketik manual.
const EKSKUL_PILIHAN = ['Paskibra', 'Marawis', 'Hadroh', 'Voli', 'Futsal', 'Basket', 'Seni Musik', 'Taekwondo']
/** Saran nama ekskul di form per jenjang: ekskul wajib jenjang itu + ekskul pilihan. */
export const daftarEkskul = (grade: 'SMP' | 'SMK') => [EKSKUL_WAJIB[grade], ...EKSKUL_PILIHAN]
export const NILAI_EKSKUL = ['A', 'B', 'C', 'D'] as const
const KET_EKSKUL: Record<string, string> = { A: 'Sangat Baik', B: 'Baik', C: 'Cukup', D: 'Kurang' }
export const keteranganEkskul = (nilai: string | null | undefined): string => (nilai && KET_EKSKUL[nilai]) || '-'

const samaNama = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const ekskulWajib = (nama: string, grade: 'SMP' | 'SMK') => samaNama(nama, EKSKUL_WAJIB[grade])

/** Ekskul wajib jenjang selalu di urutan pertama; sisanya mengikuti urutan input. */
export const urutkanEkskul = <T extends { nama: string }>(daftar: T[], grade: 'SMP' | 'SMK'): T[] =>
  [...daftar.filter(e => ekskulWajib(e.nama, grade)), ...daftar.filter(e => !ekskulWajib(e.nama, grade))]

/** Baris tabel Pengembangan Diri di raport: ekskul wajib jenjang selalu ada, minimal 4 baris (kosong = '-'). */
export function barisEkskulRapor(ekskul: EkskulSiswa[], grade: 'SMP' | 'SMK'): Array<EkskulSiswa | null> {
  const wajib = EKSKUL_WAJIB[grade]
  const isi: EkskulSiswa[] = !ekskul.some(e => samaNama(e.nama, wajib))
    ? [{ nama: wajib, nilai: null }, ...ekskul]
    : urutkanEkskul(ekskul, grade)
  return [...isi, ...Array<null>(Math.max(0, 4 - isi.length)).fill(null)]
}

/** Isian form ekskul -> baris simpan: nama dirapikan, baris kosong & ekskul wajib tanpa nilai dibuang, nama ganda ditolak. */
export function rapikanEkskul(isian: EkskulSiswa[], grade: 'SMP' | 'SMK'): { baris: EkskulSiswa[]; galat: string } {
  const baris = isian
    .map(e => ({ nama: e.nama.trim().replace(/\s+/g, ' '), nilai: e.nilai || null }))
    .filter(e => e.nama && !(ekskulWajib(e.nama, grade) && !e.nilai))
  const ganda = baris.find((e, i) => baris.findIndex(x => samaNama(x.nama, e.nama)) !== i)
  // SMP tidak punya Muhadoroh (ekskul wajib SMP hanya Pramuka).
  const muhadorohSmp = grade === 'SMP' && baris.some(e => samaNama(e.nama, MUHADOROH))
  return {
    baris,
    galat: ganda ? `Ekskul "${ganda.nama}" tercatat dua kali.` : muhadorohSmp ? 'Muhadoroh hanya untuk SMK; ekskul wajib SMP adalah Pramuka.' : ''
  }
}

// ---- Leger & keputusan kenaikan kelas (tabel raport_keputusan, migrasi 0126) ----

// Tingkat berikutnya untuk kalimat "naik ke kelas ..." (data di raportSmp.ts & raportSmk.ts); null = tingkat akhir (lulus).
const TINGKAT_BERIKUT: Record<number, string | null> = { ...TINGKAT_BERIKUT_SMP, ...TINGKAT_BERIKUT_SMK }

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

/** Kolom mapel leger rombel: urutan kelompok muatan raport. nama = label tampil
 *  (SMP III/IV persis daftar user); kunci memakai kelompok SMP + nama master
 *  (m.mapel) + bukuId agar dua kolom Unggul Bahasa/Tahfidz SMP tidak tabrakan
 *  dan pencocokan nilai/manual tidak berubah saat label tampil beda.
 *  kelompok = judul kelompok raport kolom ini (sub-header leger). */
export const kolomLeger = (siswa: RaportSiswa[], grade: 'SMP' | 'SMK') =>
  siswa.length
    ? kelompokRapor(siswa[0]!.mapel, grade).flatMap(g => g.baris.filter(b => b.m).map(b => ({
        kunci: b.m!.kelompokSmp ? `${b.m!.kelompokSmp}:${b.m!.bukuId}:${b.m!.mapel}` : `${b.m!.bukuId}:${b.m!.mapel}`, bukuId: b.m!.bukuId, mapel: b.m!.mapel, nama: b.nama, kkm: b.m!.kkm,
        tanpaBuku: !!b.m!.tanpaBuku, ujianPraktik: !!b.m!.ujianPraktik, mulok: !!b.m!.mulok,
        kelompok: g.judul, kelompokSmp: b.m!.kelompokSmp, mulokSmp: b.m!.mulokSmp
      })))
    : []
