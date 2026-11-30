// Pemilihan soal untuk Uji Bank Soal (guru/staf mencoba bank soal sebelum dirilis ke siswa).
// Murni TS tanpa Vue/Nuxt: dipakai server (Nitro) dan klien.
export type JenisSoal = 'PG' | 'Isian' | 'Esai' | 'Interaktif'

export const JUMLAH_BAWAAN = { pg: 40, isian: 0, esai: 5, interaktif: 2 }

export interface OpsiUji { acak: boolean, pg: number, isian: number, esai: number, interaktif: number }

const MAKS = 300
const potong = (n: number) => Math.min(MAKS, Math.max(0, Math.trunc(n) || 0))

export function pilihSoalUji<T extends { id: string, type: string, number: number }>(
  soal: T[],
  opsi: OpsiUji,
  acak: () => number = Math.random
): string[] {
  const urut = (a: T, b: T) => a.number - b.number
  const hasil: string[] = []
  const jenis: [JenisSoal, number][] = [['PG', opsi.pg], ['Isian', opsi.isian], ['Esai', opsi.esai], ['Interaktif', opsi.interaktif]]
  for (const [tipe, jumlah] of jenis) {
    const kandidat = soal.filter(s => s.type === tipe).sort(urut)
    const n = Math.min(potong(jumlah), kandidat.length)
    let terpilih = kandidat
    if (opsi.acak) {
      // Fisher–Yates; hasil diurutkan lagi agar soal cerita/media tetap berurutan
      terpilih = [...kandidat]
      for (let i = terpilih.length - 1; i > 0; i--) {
        const j = Math.floor(acak() * (i + 1))
        ;[terpilih[i], terpilih[j]] = [terpilih[j]!, terpilih[i]!]
      }
    }
    hasil.push(...terpilih.slice(0, n).sort(urut).map(s => s.id))
  }
  // Batas total = batas jawaban per permintaan simpan; yang berlebih dipotong dari jenis terakhir.
  return hasil.slice(0, MAKS)
}

export function bacaOpsiUji(b: unknown): OpsiUji {
  const o = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>
  const angka = (v: unknown, bawaan: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < MAKS + 1 ? Math.trunc(v) : bawaan
  return {
    acak: typeof o.acak === 'boolean' ? o.acak : true,
    pg: angka(o.pg, JUMLAH_BAWAAN.pg),
    isian: angka(o.isian, JUMLAH_BAWAAN.isian),
    esai: angka(o.esai, JUMLAH_BAWAAN.esai),
    interaktif: angka(o.interaktif, JUMLAH_BAWAAN.interaktif)
  }
}

export interface SoalDinilai { q: string, nomor: number, tipe: string, jawaban: unknown, skor: number | null }
export interface RingkasanUji { total: number, dijawab: number, benar: number, menunggu: number, salah: number, kosong: number, nilai: number }

const kosongJawaban = (j: unknown) => j == null || j === '' || (Array.isArray(j) && j.length === 0)

// Meniru cbt_siswa_hasil: skor esai AI (0..1) dikali bobot; benar = skor >= setengah bobot; skor null = esai belum terinilai (menunggu).
export function ringkasUji(soal: SoalDinilai[], skorEsai: { q: string, skor: number }[], bobot: number): { ringkasan: RingkasanUji, soal: SoalDinilai[] } {
  const peta = new Map(skorEsai.map(e => [e.q, Math.min(1, Math.max(0, Number(e.skor) || 0))]))
  const gabung = soal.map(s => (s.skor === null && peta.has(s.q) ? { ...s, skor: Math.round(bobot * peta.get(s.q)! * 100) / 100 } : s))
  const total = gabung.length
  const dijawab = gabung.filter(s => !kosongJawaban(s.jawaban)).length
  const ambang = Math.round(bobot * 100) / 100 / 2
  const benar = gabung.filter(s => s.skor !== null && s.skor >= ambang).length
  const menunggu = gabung.filter(s => s.skor === null).length
  const jumlah = gabung.reduce((t, s) => t + (s.skor ?? 0), 0)
  return {
    soal: gabung,
    ringkasan: {
      total, dijawab, benar, menunggu,
      salah: Math.max(0, total - benar - menunggu),
      kosong: Math.max(0, total - dijawab),
      nilai: Math.min(100, Math.round(jumlah * 10) / 10)
    }
  }
}

// ---- Sisi portal admin ----
const DOMAIN_SEKOLAH = 'darqiaattaqwa.sch.id'

// Hanya domain sekolah/subdomain sebenarnya; "evildarqia..." tidak lolos.
export const hostProduksi = (host: string) => host === DOMAIN_SEKOLAH || host.endsWith(`.${DOMAIN_SEKOLAH}`)

// Produksi: buka aplikasi CBT dengan tiket masuk. Localhost/staging: halaman uji di aplikasi yang sama.
export const tautanUji = (host: string, id: string, tiket = '') =>
  hostProduksi(host)
    ? `https://cbt.${DOMAIN_SEKOLAH}/?t=${encodeURIComponent(tiket)}&uji=${encodeURIComponent(id)}`
    : `/cbt/uji?uji=${encodeURIComponent(id)}`

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

// WIB = UTC+7 tanpa bergantung zona waktu peramban.
export function tanggalUji(iso: string | null | undefined): string {
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) return '-'
  const w = new Date(d.getTime() + 7 * 3600_000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${w.getUTCDate()} ${BULAN[w.getUTCMonth()]} ${w.getUTCFullYear()}, ${p(w.getUTCHours())}.${p(w.getUTCMinutes())} WIB`
}

export interface SesiLaporan {
  penguji: string
  dikumpulkan: string | null
  acak: boolean
  // Di server berupa objek {pg,isian,esai,interaktif}; angka tetap diterima.
  jumlah: number | Record<string, number>
  pelanggaran: number
  catatan?: string | null
  hasil?: { ringkasan?: Partial<RingkasanUji> } | null
  soal: { nomor: number, tipe: string, teks: string, jawaban: unknown, kunci: unknown, skor: number | null }[]
}

// Server menyimpan hasil datar ({...ringkasan, soal}); klien membaca hasil.ringkasan, soal sudah dikirim terpisah.
export const hasilLaporan = (hasil: Record<string, unknown> | null | undefined) => {
  if (!hasil) return null
  const { soal: _soal, ...ringkasan } = hasil
  return { ringkasan }
}

// Ringkasan per bank untuk daftar bank soal: jumlah penguji dan yang sudah mengumpulkan minimal satu pengujian.
export function statusUjiBank(baris: { bank_id: string, uji_bank_sesi: { dikumpulkan: string | null }[] | null }[]) {
  const hasil: Record<string, { penguji: number, sudah: number }> = {}
  for (const b of baris) {
    const s = (hasil[b.bank_id] ??= { penguji: 0, sudah: 0 })
    s.penguji++
    if ((b.uji_bank_sesi || []).some(x => x.dikumpulkan)) s.sudah++
  }
  return hasil
}

export const jumlahSoal = (s: { jumlah: number | Record<string, number>, soal: unknown[] }): number =>
  s.soal.length || (typeof s.jumlah === 'number' ? s.jumlah : Object.values(s.jumlah || {}).reduce((a, b) => a + (Number(b) || 0), 0))

const teksJawaban = (j: unknown) => (j == null || j === '' || (Array.isArray(j) && !j.length) ? '(kosong)' : Array.isArray(j) ? j.join(', ') : typeof j === 'object' ? JSON.stringify(j) : String(j))

// Teks ringkas untuk dibagikan lewat WhatsApp; soal salah dan kosong saja yang dirinci agar tetap pendek.
export function teksLaporan(judul: string, sesi: SesiLaporan[]): string {
  if (!sesi.length) return ''
  const blok = sesi.map((s) => {
    const r = s.hasil?.ringkasan || {}
    const kepala = `${s.penguji || '-'} - ${tanggalUji(s.dikumpulkan)}\nNilai ${r.nilai ?? 0} (benar ${r.benar ?? 0}, salah ${r.salah ?? 0}, kosong ${r.kosong ?? 0}), pelanggaran ${s.pelanggaran}, ${s.acak ? 'acak' : 'urut'} ${jumlahSoal(s)} soal`
    const bermasalah = s.soal.filter(x => x.skor !== null && x.skor <= 0).map(x =>
      `${x.nomor}. ${x.tipe} salah: ${x.teks.replace(/\s+/g, ' ').slice(0, 80)} | jawaban ${teksJawaban(x.jawaban)} | kunci ${teksJawaban(x.kunci)}`)
    return [kepala, ...bermasalah, s.catatan ? `Catatan: ${s.catatan}` : ''].filter(Boolean).join('\n')
  })
  return `Laporan Uji Bank Soal: ${judul}\n\n${blok.join('\n\n')}`
}
