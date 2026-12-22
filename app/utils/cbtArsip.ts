// Arsip Ujian & Riwayat Susulan (logika murni, tanpa Vue/Supabase, agar bisa diuji).
// Time Table hanya menampilkan jadwal mendatang; arsip menampung semuanya —
// reguler, susulan tambahan, dan susulan per siswa — terorganisir per minggu
// supaya riwayat ujian tidak hilang dari daftar setelah lewat. Arsip murni
// tampilan baca: tidak ada data yang dihapus atau dipindah.

export type JenisArsip = 'reguler' | 'tambahan' | 'susulan'
export type StatusArsip = 'arsip' | 'terjadwal' | 'berlangsung'

export interface DetailArsip {
  label: string
  nilai: string
}

export interface BarisArsip {
  id: string
  jenis: JenisArsip
  mulai: string // ISO
  selesai: string // ISO
  nama: string
  meta: string
  peserta: number
  pesertaLabel: string
  selesaiCount: number | null
  rataRata: number | null
  status: StatusArsip
  examId?: string // ujian asli (untuk tombol Detail), bila baris menunjuk satu ujian
  sesi: number // jumlah sesi reguler pada baris ini (statistik)
  klaim: number // klaim susulan tambahan pada baris ini (statistik)
  menungguEsai: number
  detail: DetailArsip[]
  cari: string // teks pencarian gabungan (huruf kecil)
}

// --- Masukan struktural (sengaja tidak mengimpor tipe komponen) ---

export interface UjianRegulerArsip {
  id: string
  name: string
  subject: string
  classroom: string
  startsAt?: string
  duration: number
  participants: number
  collected: number
  average: number
  status: string
}

export interface SlotArsipSusulanTambahan {
  id: string
  jam: number
  mulai: string
  selesai: string
  supervisorId: string | null
  supervisorName: string | null
  subjects: { id: string, name: string }[]
  jumlahKlaim: number
  jumlahSelesai: number
  jumlahBelumMulai: number
  jumlahMenungguEsai: number
  jumlahTanpaJawaban: number
  rataRata: number | null
}

export interface SesiArsipSusulanTambahan {
  id: string
  nama: string
  grade: string
  slots: SlotArsipSusulanTambahan[]
}

export interface JendelaSusulanArsip {
  examId: string
  namaUjian: string
  mapel: string
  rombel: string
  mulai: string
  selesai: string
  jumlah: number
  namaSiswa: string[]
  ruanganLabel: string
}

// --- Format tanggal/jam WIB (UTC+7 tetap, tidak tergantung zona browser) ---

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const wib = (iso: string) => new Date(Date.parse(iso) + 7 * 3_600_000)
const pad = (n: number) => String(n).padStart(2, '0')

export function kunciTanggalWib(iso: string): string {
  const d = wib(iso)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

export function labelTanggalWib(iso: string): string {
  const d = wib(iso)
  return `${d.getUTCDate()} ${BULAN[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

export function labelHariTanggalWib(iso: string): string {
  return `${HARI[wib(iso).getUTCDay()]}, ${labelTanggalWib(iso)}`
}

export function labelJamWib(iso: string): string {
  const d = wib(iso)
  return `${pad(d.getUTCHours())}.${pad(d.getUTCMinutes())}`
}

export function labelRentangJamWib(mulai: string, selesai: string): string {
  return kunciTanggalWib(mulai) === kunciTanggalWib(selesai)
    ? `${labelJamWib(mulai)}–${labelJamWib(selesai)}`
    : `${labelJamWib(mulai)} – ${labelTanggalWib(selesai)} ${labelJamWib(selesai)}`
}

export const fmtAngkaArsip = (n: number | null | undefined): string =>
  n == null || !Number.isFinite(n) ? '—' : (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','))

const statusDariJendela = (mulai: string, selesai: string, sekarang: number): StatusArsip => {
  if (Date.parse(selesai) <= sekarang) return 'arsip'
  return Date.parse(mulai) <= sekarang ? 'berlangsung' : 'terjadwal'
}

// --- Pembuat baris per jenis ---

// Reguler: diringkas per tanggal dari daftar ujian yang sudah dimuat halaman
// (tanpa query tambahan). Satu baris = satu hari ujian.
export function barisArsipReguler(ujian: UjianRegulerArsip[], sekarang = Date.now()): BarisArsip[] {
  const perTanggal = new Map<string, UjianRegulerArsip[]>()
  for (const u of ujian) {
    if (!u.startsAt || !Number.isFinite(Date.parse(u.startsAt))) continue
    const kunci = kunciTanggalWib(u.startsAt)
    const ada = perTanggal.get(kunci)
    if (ada) ada.push(u)
    else perTanggal.set(kunci, [u])
  }
  const hasil: BarisArsip[] = []
  for (const [kunci, daftar] of perTanggal) {
    const terurut = [...daftar].sort((a, b) => (a.startsAt ?? '').localeCompare(b.startsAt ?? ''))
    const mulai = terurut[0]!.startsAt!
    const selesaiMs = Math.max(...terurut.map(u => Date.parse(u.startsAt!) + Math.max(0, u.duration) * 60_000))
    const selesai = new Date(selesaiMs).toISOString()
    const mapel = [...new Set(terurut.map(u => u.subject).filter(Boolean))]
    const rombel = [...new Set(terurut.map(u => u.classroom).filter(Boolean))]
    const namaUjian = [...new Set(terurut.map(u => u.name).filter(Boolean))]
    const rata = terurut.map(u => u.average).filter(n => Number.isFinite(n) && n > 0)
    const nama = namaUjian.length === 1 ? namaUjian[0]! : `Ujian Reguler — ${HARI[wib(mulai).getUTCDay()]}`
    hasil.push({
      id: `reguler-${kunci}`,
      jenis: 'reguler',
      mulai,
      selesai,
      nama,
      meta: `${mapel.length} mapel · ${rombel.length} rombel · ${terurut.length} sesi`,
      peserta: rombel.length,
      pesertaLabel: 'rombel',
      selesaiCount: terurut.filter(u => u.status === 'Selesai').length,
      rataRata: rata.length ? rata.reduce((a, b) => a + b, 0) / rata.length : null,
      status: statusDariJendela(mulai, selesai, sekarang),
      examId: terurut.length === 1 ? terurut[0]!.id : undefined,
      sesi: terurut.length,
      klaim: 0,
      menungguEsai: 0,
      detail: [
        { label: 'Sesi ujian', nilai: `${terurut.length} sesi` },
        { label: 'Mata pelajaran', nilai: mapel.join(', ') || '—' },
        { label: 'Rombel', nilai: `${rombel.length} rombel` },
        { label: 'Terkumpul', nilai: `${terurut.reduce((a, u) => a + (u.collected || 0), 0)} dari ${terurut.reduce((a, u) => a + (u.participants || 0), 0)} peserta` }
      ],
      cari: `${nama} ${mapel.join(' ')} ${rombel.join(' ')} ${labelTanggalWib(mulai)}`.toLowerCase()
    })
  }
  return hasil
}

// Susulan Tambahan: satu baris per slot jam, termasuk slot kosong 0 klaim
// dan slot yang sudah lewat (itulah yang hilang dari Time Table).
export function barisArsipTambahan(sesi: SesiArsipSusulanTambahan[], sekarang = Date.now()): BarisArsip[] {
  const hasil: BarisArsip[] = []
  for (const se of sesi) {
    for (const slot of se.slots) {
      if (!Number.isFinite(Date.parse(slot.mulai)) || !Number.isFinite(Date.parse(slot.selesai))) continue
      const mapel = slot.subjects.map(x => x.name)
      const nama = `${se.nama} — Jam ${slot.jam}`
      hasil.push({
        id: `tambahan-${slot.id}`,
        jenis: 'tambahan',
        mulai: slot.mulai,
        selesai: slot.selesai,
        nama,
        meta: `${mapel.join(' · ') || 'Mapel belum ditentukan'}${slot.supervisorName ? ` · Pengawas standby ${slot.supervisorName}` : ''}`,
        peserta: slot.jumlahKlaim,
        pesertaLabel: 'klaim',
        selesaiCount: slot.jumlahSelesai,
        rataRata: slot.rataRata,
        status: statusDariJendela(slot.mulai, slot.selesai, sekarang),
        sesi: 0,
        klaim: slot.jumlahKlaim,
        menungguEsai: slot.jumlahMenungguEsai,
        detail: [
          { label: 'Klaim / selesai', nilai: `${slot.jumlahKlaim} / ${slot.jumlahSelesai}` },
          { label: 'Belum mulai', nilai: `${slot.jumlahBelumMulai} siswa` },
          { label: 'Menunggu skor esai', nilai: `${slot.jumlahMenungguEsai} siswa` },
          { label: 'Tanpa jawaban', nilai: `${slot.jumlahTanpaJawaban} siswa` },
          { label: 'Mata pelajaran', nilai: mapel.join(', ') || '—' },
          { label: 'Pengawas standby', nilai: slot.supervisorName ?? 'Belum ditentukan' }
        ],
        cari: `${nama} ${mapel.join(' ')} ${slot.supervisorName ?? ''} ${labelTanggalWib(slot.mulai)}`.toLowerCase()
      })
    }
  }
  return hasil
}

// Susulan per siswa: satu baris per jendela susulan satu ujian/rombel.
export function barisArsipSusulan(jendela: JendelaSusulanArsip[], sekarang = Date.now()): BarisArsip[] {
  return jendela
    .filter(j => Number.isFinite(Date.parse(j.mulai)) && Number.isFinite(Date.parse(j.selesai)))
    .map(j => {
      const nama = `Susulan ${j.mapel || j.namaUjian}${j.rombel ? ` — ${j.rombel}` : ''}`
      return {
        id: `susulan-${j.examId}-${j.mulai}-${j.selesai}`,
        jenis: 'susulan' as const,
        mulai: j.mulai,
        selesai: j.selesai,
        nama,
        meta: `${j.namaUjian}${j.ruanganLabel ? ` · ${j.ruanganLabel}` : ''}`,
        peserta: j.jumlah,
        pesertaLabel: 'siswa',
        selesaiCount: null,
        rataRata: null,
        status: statusDariJendela(j.mulai, j.selesai, sekarang),
        examId: j.examId,
        sesi: 0,
        klaim: 0,
        menungguEsai: 0,
        detail: [
          { label: 'Siswa terjadwal', nilai: `${j.jumlah} siswa` },
          { label: 'Ujian asli', nilai: j.namaUjian },
          { label: 'Rombel', nilai: j.rombel || '—' },
          { label: 'Ruang / pengawas', nilai: j.ruanganLabel || '—' }
        ],
        cari: `${nama} ${j.namaUjian} ${j.namaSiswa.join(' ')} ${labelTanggalWib(j.mulai)}`.toLowerCase()
      }
    })
}

// --- Filter, pengelompokan minggu, statistik, ekspor ---

export function saringArsip(baris: BarisArsip[], jenis: JenisArsip | 'semua', kata: string): BarisArsip[] {
  const q = kata.trim().toLowerCase()
  return baris.filter(b => (jenis === 'semua' || b.jenis === jenis) && (!q || b.cari.includes(q)))
}

export interface GrupMingguArsip {
  kunci: string
  label: string // "Minggu ke-2"
  meta: string // rentang tanggal + jumlah baris
  baris: BarisArsip[]
}

// Senin (WIB) dari tanggal baris, sebagai ms tengah malam WIB.
const seninWibMs = (iso: string): number => {
  const d = wib(iso)
  const tengahMalam = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
  const geser = (d.getUTCDay() + 6) % 7 // Senin = 0
  return tengahMalam - geser * 86_400_000
}

// Minggu ke-1 = minggu ujian terawal yang ada di arsip; berikutnya berurutan.
export function kelompokMingguArsip(baris: BarisArsip[], urut: 'baru' | 'lama' = 'baru'): GrupMingguArsip[] {
  if (!baris.length) return []
  const seninTerawal = Math.min(...baris.map(b => seninWibMs(b.mulai)))
  const perMinggu = new Map<number, BarisArsip[]>()
  for (const b of baris) {
    const minggu = Math.floor((seninWibMs(b.mulai) - seninTerawal) / (7 * 86_400_000)) + 1
    const ada = perMinggu.get(minggu)
    if (ada) ada.push(b)
    else perMinggu.set(minggu, [b])
  }
  const arah = urut === 'baru' ? -1 : 1
  return [...perMinggu.entries()]
    .sort((a, b) => (a[0] - b[0]) * arah)
    .map(([minggu, daftar]) => {
      const terurut = [...daftar].sort((a, b) => a.mulai.localeCompare(b.mulai) * arah || a.nama.localeCompare(b.nama, 'id-ID'))
      const awal = daftar.reduce((m, b) => (b.mulai < m ? b.mulai : m), daftar[0]!.mulai)
      const akhir = daftar.reduce((m, b) => (b.selesai > m ? b.selesai : m), daftar[0]!.selesai)
      const rentang = kunciTanggalWib(awal) === kunciTanggalWib(akhir)
        ? labelTanggalWib(awal)
        : `${labelTanggalWib(awal)} – ${labelTanggalWib(akhir)}`
      return {
        kunci: `minggu-${minggu}`,
        label: `Minggu ke-${minggu}`,
        meta: `${rentang} · ${daftar.length} catatan`,
        baris: terurut
      }
    })
}

export interface RingkasanArsip {
  sesiReguler: number
  klaimTambahan: number
  selesaiTambahan: number
  menungguEsai: number
}

export function ringkasArsip(baris: BarisArsip[]): RingkasanArsip {
  return {
    sesiReguler: baris.reduce((a, b) => a + b.sesi, 0),
    klaimTambahan: baris.reduce((a, b) => a + b.klaim, 0),
    selesaiTambahan: baris.filter(b => b.jenis === 'tambahan').reduce((a, b) => a + (b.selesaiCount ?? 0), 0),
    menungguEsai: baris.reduce((a, b) => a + b.menungguEsai, 0)
  }
}

const LABEL_JENIS: Record<JenisArsip, string> = {
  reguler: 'Reguler',
  tambahan: 'Ujian Susulan Tambahan',
  susulan: 'Ujian Susulan'
}
const LABEL_STATUS: Record<StatusArsip, string> = {
  arsip: 'Arsip · Selesai',
  terjadwal: 'Terjadwal',
  berlangsung: 'Sedang Berlangsung'
}
export const labelJenisArsip = (jenis: JenisArsip) => LABEL_JENIS[jenis]
export const labelStatusArsip = (status: StatusArsip) => LABEL_STATUS[status]

export function csvArsip(baris: BarisArsip[]): string {
  const sel = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`
  const kepala = ['Tanggal', 'Jam (WIB)', 'Jenis', 'Nama', 'Keterangan', 'Peserta', 'Selesai', 'Rata-rata', 'Status']
  const isi = [...baris]
    .sort((a, b) => a.mulai.localeCompare(b.mulai))
    .map(b => [
      labelTanggalWib(b.mulai),
      labelRentangJamWib(b.mulai, b.selesai),
      LABEL_JENIS[b.jenis],
      b.nama,
      b.meta,
      `${b.peserta} ${b.pesertaLabel}`,
      b.selesaiCount ?? '',
      b.rataRata == null ? '' : fmtAngkaArsip(b.rataRata),
      LABEL_STATUS[b.status]
    ].map(sel).join(','))
  return [kepala.map(sel).join(','), ...isi].join('\r\n')
}
