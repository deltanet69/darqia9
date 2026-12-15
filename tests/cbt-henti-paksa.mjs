// Uji logika murni Hentikan Paksa CBT (migrasi 0167).
// Jalankan: node --experimental-strip-types tests/cbt-henti-paksa.mjs
import assert from 'node:assert/strict'
import {
  KATEGORI_HENTI, LABEL_DIHENTIKAN_PAKSA, jendelaUjianLewat,
  kategoriHentiValid, labelKategoriHenti, validasiHentiPaksa, validasiPulihkanHenti
} from '../app/utils/cbtHentiPaksa.ts'
import { kategoriSusulan } from '../app/utils/cbtSusulan.ts'

let lulus = 0
const cek = (nama, fn) => { fn(); lulus++; console.log('ok -', nama) }

cek('empat kategori alasan sesuai keputusan user', () => {
  assert.deepEqual(KATEGORI_HENTI.map(k => k.kunci), ['mencontek', 'kerja_sama', 'tetap_nyontek', 'lainnya'])
  assert.equal(labelKategoriHenti('mencontek'), 'Mencontek (contekan / HP kedua)')
  assert.equal(labelKategoriHenti('tetap_nyontek'), 'Tetap nyontek setelah ditegur')
  assert.equal(labelKategoriHenti('tidak-dikenal'), 'Pelanggaran tata tertib ujian')
  assert.equal(kategoriHentiValid('kerja_sama'), true)
  assert.equal(kategoriHentiValid(''), false)
})

cek('modal henti wajib kategori + catatan', () => {
  assert.match(validasiHentiPaksa('', 'terbukti membuka HP kedua'), /kategori/)
  assert.match(validasiHentiPaksa('mencontek', '  '), /Catatan/)
  assert.match(validasiHentiPaksa('mencontek', 'ab'), /Catatan/)
  assert.equal(validasiHentiPaksa('mencontek', 'HP kedua di bawah meja'), '')
})

cek('modal pulihkan wajib catatan', () => {
  assert.match(validasiPulihkanHenti(''), /Catatan/)
  assert.equal(validasiPulihkanHenti('terbukti salah tuduh'), '')
})

cek('jendela ujian lewat terdeteksi dari mulai + durasi', () => {
  const mulai = '2026-12-15T00:30:00.000Z' // 07:30 WIB
  assert.equal(jendelaUjianLewat(mulai, 90, Date.parse('2026-12-15T01:59:00.000Z')), false)
  assert.equal(jendelaUjianLewat(mulai, 90, Date.parse('2026-12-15T02:00:00.000Z')), true)
  assert.equal(jendelaUjianLewat(null, 90, Date.now()), false)
  assert.equal(jendelaUjianLewat(mulai, null, Date.now()), false)
})

cek('siswa dihentikan paksa tetap kandidat susulan berlabel khusus', () => {
  const h = kategoriSusulan({ status: 'selesai', progress: 32, total: 55, dihentikanPaksa: true })
  assert.equal(h.kategori, 'dihentikan-paksa')
  assert.equal(h.eligible, true)
  assert.match(h.label, /^Dihentikan Paksa — Kecurangan · 32\/55 terjawab/)
  assert.match(h.label, /keputusan Superadmin & panitia/)
  assert.equal(LABEL_DIHENTIKAN_PAKSA, 'Dihentikan Paksa — Kecurangan')
})

cek('label dihentikan menang atas selesai tuntas & pelanggaran ke-3', () => {
  const tuntas = kategoriSusulan({ status: 'selesai', progress: 55, total: 55, nilai: 95, kkm: 75, dihentikanPaksa: true })
  assert.equal(tuntas.kategori, 'dihentikan-paksa')
  assert.equal(tuntas.eligible, true)
  const ke3 = kategoriSusulan({ status: 'selesai', progress: 20, total: 55, pelanggaranTerbesar: 3, dihentikanPaksa: true })
  assert.equal(ke3.kategori, 'dihentikan-paksa')
})

cek('tanpa flag dihentikan, kategori lama tidak berubah', () => {
  assert.equal(kategoriSusulan({ status: 'selesai', progress: 55, total: 55, nilai: 95, kkm: 75 }).kategori, 'selesai')
  assert.equal(kategoriSusulan({ status: 'selesai', progress: 20, total: 55, pelanggaranTerbesar: 3 }).kategori, 'terkumpul-paksa')
})

console.log(`\n${lulus} tes lulus`)
