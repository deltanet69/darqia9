// Uji pembaca teks Perpustakaan Digital — jalankan: node --experimental-strip-types tests/perpus-teks.mjs
import assert from 'node:assert/strict'
import { susunParagraf } from '../app/composables/perpusTeksCore.ts'
import { pdfContoh } from '../server/utils/perpusContoh.ts'

const it = (s, x, y, h = 10) => ({ s, x, y, h })

// judul besar, paragraf berindentasi, butir bernomor, nomor halaman di kaki, kata terpotong tanda hubung
const hal = susunParagraf([
  it('Prakata', 200, 700, 20),
  it('Mata pelajaran ini diorientasikan agar peserta didik men-', 100, 650),
  it('jadi duta Islam yang menebarkan rahmat.', 100, 638),
  it('Capaian tersebut selaras dengan kurikulum.', 118, 620),
  it('1. Potensi spiritual dan sosial;', 100, 590),
  it('2. Tingkat perkembangan fisik;', 100, 578),
  it('vii', 300, 20)
], 800)
assert.deepEqual(hal, [
  '# Prakata',
  'Mata pelajaran ini diorientasikan agar peserta didik menjadi duta Islam yang menebarkan rahmat.',
  'Capaian tersebut selaras dengan kurikulum.',
  '1. Potensi spiritual dan sosial;',
  '2. Tingkat perkembangan fisik;'
])
assert.deepEqual(susunParagraf([], 800), [])
console.log('ok - susunParagraf')

// PDF nyata lewat pdf.js (jalur yang sama dengan server)
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
const doc = await pdfjs.getDocument({ data: new Uint8Array(pdfContoh({ judul: 'Uji' })), verbosity: 0 }).promise
const page = await doc.getPage(2)
const tc = await page.getTextContent()
const p = susunParagraf(tc.items.map(x => ({ s: x.str, x: x.transform[4], y: x.transform[5], h: x.height })), page.view[3])
assert.ok(p.length >= 2 && p.some(x => x.includes('Belajar adalah proses')), JSON.stringify(p))
console.log('ok - ekstrak PDF contoh:', p.length, 'paragraf')
