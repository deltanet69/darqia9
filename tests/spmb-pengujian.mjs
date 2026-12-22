// Tes logika murni Pengujian Bank Soal SPMB oleh Guru (app/utils/spmbPengujianCore.ts).
// Jalankan: node --experimental-strip-types tests/spmb-pengujian.mjs
import assert from 'node:assert/strict'
import {
  statusPengujian, bolehMulaiPengujian, sisaDetikPengujian,
  soalPublikGuru, hitungSkorPengujian, saringJawabanPengujian, saringTandaPengujian
} from '../app/utils/spmbPengujianCore.ts'

let lolos = 0
const cek = (nama, fn) => { fn(); lolos++; console.log(`  ok - ${nama}`) }
const kini = new Date('2026-12-24T10:00:00+07:00')

cek('status: belum/sedang/selesai/kedaluwarsa', () => {
  assert.equal(statusPengujian({ status: 'belum', batas_at: '2026-12-26T23:59:00+07:00' }, kini), 'belum')
  assert.equal(statusPengujian({ status: 'sedang', mulai_at: '2026-12-24T09:00:00+07:00', batas_at: '2026-12-23T23:59:00+07:00' }, kini), 'sedang')
  assert.equal(statusPengujian({ status: 'selesai', selesai_at: '2026-12-24T09:30:00+07:00' }, kini), 'selesai')
  assert.equal(statusPengujian({ status: 'belum', batas_at: '2026-12-23T23:59:00+07:00' }, kini), 'kedaluwarsa')
})

cek('bolehMulai: kedaluwarsa & selesai ditolak, sedang boleh lanjut', () => {
  assert.equal(bolehMulaiPengujian({ status: 'belum', batas_at: '2026-12-23T23:59:00+07:00' }, kini), false)
  assert.equal(bolehMulaiPengujian({ status: 'selesai' }, kini), false)
  assert.equal(bolehMulaiPengujian({ status: 'sedang', mulai_at: '2026-12-24T09:00:00+07:00', batas_at: '2026-12-23T23:59:00+07:00' }, kini), true)
  assert.equal(bolehMulaiPengujian({ status: 'belum', batas_at: '2026-12-26T23:59:00+07:00' }, kini), true)
})

cek('sisaDetik: mode persis dihitung dari mulai, mode semua null', () => {
  assert.equal(sisaDetikPengujian({ durasi_menit: 60, mulai_at: '2026-12-24T09:30:00+07:00' }, kini), 1800)
  assert.equal(sisaDetikPengujian({ durasi_menit: null, mulai_at: '2026-12-24T09:30:00+07:00' }, kini), null)
  assert.equal(sisaDetikPengujian({ durasi_menit: 60, mulai_at: null }, kini), null)
})

cek('soalPublikGuru: kunci TIDAK bocor ke payload browser', () => {
  const publik = soalPublikGuru(
    { id: 'q1', mapel: 'Matematika', pertanyaan: '2+2?', opsi: ['3', '4', '5', '6'], kunci: 1 },
    [2, 0, 3, 1]
  )
  assert.deepEqual(Object.keys(publik).sort(), ['id', 'mapel', 'opsi', 'pertanyaan', 'urut'])
  assert.deepEqual(publik.opsi, ['5', '3', '6', '4'])
  assert.ok(!JSON.stringify(publik).includes('kunci'))
})

cek('hitungSkor: benar/total/skor, jawaban asing diabaikan', () => {
  const soal = [{ id: 'a', kunci: 0 }, { id: 'b', kunci: 2 }, { id: 'c', kunci: 3 }]
  assert.deepEqual(hitungSkorPengujian(soal, { a: 0, b: 1, c: 3, asing: 0 }), { benar: 2, total: 3, skor: 67 })
  assert.deepEqual(hitungSkorPengujian([], {}), { benar: 0, total: 0, skor: 0 })
})

cek('saringJawaban & saringTanda: hanya soal attempt, nilai sah', () => {
  assert.deepEqual(
    saringJawabanPengujian(['a', 'b'], { a: 1, b: 9, c: 0, d: 'x' }),
    { a: 1 }
  )
  assert.deepEqual(saringTandaPengujian(['a', 'b'], ['a', 'a', 'c', 5]), ['a'])
  assert.deepEqual(saringJawabanPengujian(['a'], null), {})
  assert.deepEqual(saringTandaPengujian(['a'], 'bukan-array'), [])
})

console.log(`\nspmb-pengujian: ${lolos} tes lolos`)
