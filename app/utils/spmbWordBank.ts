import { bagiBlokSoal, documentXml, fields, linesFromXml } from './cbtWordBank.ts'
import { mapelSpmb } from './spmbFlowCore.ts'

// Impor/ekspor Bank Soal SPMB lewat .docx (PG 4 pilihan, kunci A-D), memakai penulisan
// kolom yang sama dengan template Bank Soal CBT: NO / PERTANYAAN / PILIHAN_A..D / KUNCI, ditambah MATA_PELAJARAN
// (opsional; kosong = mapel yang dipilih saat impor).
export const MAKS_SOAL_DOCX = 300
export interface SoalSpmb { pertanyaan: string, opsi: string[], kunci: number, mapel?: string | null }

export async function bacaSoalSpmb(file: File): Promise<{ soal: SoalSpmb[], galat: string[] }> {
  if (!file.name.toLowerCase().endsWith('.docx')) throw new Error('Gunakan berkas Word berformat .docx.')
  const blok = bagiBlokSoal(linesFromXml(await documentXml(file)))
  if (!blok.length) throw new Error('Tidak ada soal. Unduh template Word dan ikuti formatnya.')
  if (blok.length > MAKS_SOAL_DOCX) throw new Error(`Maksimal ${MAKS_SOAL_DOCX} soal per berkas (berkas ini ${blok.length} soal).`)
  const soal: SoalSpmb[] = []
  const galat: string[] = []
  blok.forEach((b, i) => {
    const f = fields(b.lines)
    const no = f.NO || String(i + 1)
    const opsi = ['A', 'B', 'C', 'D'].map(h => f[`PILIHAN${h}`] || '')
    const kunci = 'ABCD'.indexOf((f.KUNCI || '').trim().toUpperCase())
    const mapel = mapelSpmb(f.MATAPELAJARAN)
    if (f.MATAPELAJARAN && !mapel) galat.push(`Soal ${no}: MATA_PELAJARAN "${f.MATAPELAJARAN}" tidak dikenal (Matematika, Bahasa Indonesia, Bahasa Inggris, atau TPA).`)
    else if (!f.PERTANYAAN) galat.push(`Soal ${no}: PERTANYAAN kosong.`)
    else if (opsi.some(o => !o)) galat.push(`Soal ${no}: PILIHAN_A sampai PILIHAN_D wajib diisi.`)
    else if (kunci < 0 || (f.KUNCI || '').trim().length !== 1) galat.push(`Soal ${no}: KUNCI harus satu huruf A, B, C, atau D.`)
    else soal.push({ pertanyaan: f.PERTANYAAN, opsi, kunci, ...(mapel && { mapel }) })
  })
  return { soal, galat }
}

const crcTabel = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc32 = (b: Uint8Array) => { let c = ~0; for (const x of b) c = crcTabel[(c ^ x) & 255]! ^ (c >>> 8); return ~c >>> 0 }
const esc = (t: string) => t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!))

// .docx = zip tanpa kompresi (metode 0) berisi tiga berkas minimal; satu baris = satu paragraf.
export function buatDocx(baris: string[]): Blob {
  const te = new TextEncoder()
  const berkas: Array<[string, string]> = [
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${baris.map(b => `<w:p><w:r><w:t xml:space="preserve">${esc(b)}</w:t></w:r></w:p>`).join('')}</w:body></w:document>`]
  ]
  const bagian: Uint8Array[] = []
  const pusat: Uint8Array[] = []
  let offset = 0
  for (const [nama, isi] of berkas) {
    const n = te.encode(nama)
    const d = te.encode(isi)
    const kepala = (tanda: number, ukuranKepala: number) => {
      const v = new DataView(new ArrayBuffer(ukuranKepala))
      v.setUint32(0, tanda, true)
      return v
    }
    const lokal = kepala(0x04034b50, 30)
    lokal.setUint16(4, 20, true); lokal.setUint16(6, 0x0800, true) // UTF-8
    lokal.setUint32(14, crc32(d), true); lokal.setUint32(18, d.length, true); lokal.setUint32(22, d.length, true); lokal.setUint16(26, n.length, true)
    const dir = kepala(0x02014b50, 46)
    dir.setUint16(4, 20, true); dir.setUint16(6, 20, true); dir.setUint16(8, 0x0800, true)
    dir.setUint32(16, crc32(d), true); dir.setUint32(20, d.length, true); dir.setUint32(24, d.length, true); dir.setUint16(28, n.length, true); dir.setUint32(42, offset, true)
    bagian.push(new Uint8Array(lokal.buffer), n, d)
    pusat.push(new Uint8Array(dir.buffer), n)
    offset += 30 + n.length + d.length
  }
  const ukuranPusat = pusat.reduce((a, b) => a + b.length, 0)
  const akhir = new DataView(new ArrayBuffer(22))
  akhir.setUint32(0, 0x06054b50, true); akhir.setUint16(8, berkas.length, true); akhir.setUint16(10, berkas.length, true)
  akhir.setUint32(12, ukuranPusat, true); akhir.setUint32(16, offset, true)
  return new Blob([...bagian, ...pusat, new Uint8Array(akhir.buffer)] as BlobPart[], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}

export const barisDocxSoal = (soal: SoalSpmb[]) => soal.flatMap((q, i) => [
  `NO: ${i + 1}`, 'TIPE: PG', ...(q.mapel ? [`MATA_PELAJARAN: ${q.mapel}`] : []), `PERTANYAAN: ${q.pertanyaan}`,
  ...q.opsi.map((o, k) => `PILIHAN_${'ABCD'[k]}: ${o}`), `KUNCI: ${'ABCD'[q.kunci]}`, '---'
])

export const CONTOH_SOAL: SoalSpmb[] = [
  { mapel: 'Matematika', pertanyaan: 'Hasil dari 7 × 8 adalah …', opsi: ['54', '56', '64', '48'], kunci: 1 },
  { mapel: 'Bahasa Indonesia', pertanyaan: 'Kata baku yang tepat adalah …', opsi: ['Apotik', 'Apotek', 'Apoteik', 'Apotiek'], kunci: 1 }
]
