import assert from 'node:assert/strict'
import {
  labelJawaban, labelKunci, ringkasJawaban, saringJawaban, statusJawaban, tandaCurigaAI
} from '../app/utils/cbtDetailJawaban.ts'

const opsi = [
  { key: 'A', text: 'Satu' }, { key: 'B', text: 'Dua' },
  { key: 'C', text: 'Tiga' }, { key: 'D', text: 'Empat' }
]
const soal = (ubah) => ({
  questionId: 'q', nomor: 1, tipe: 'PG', pertanyaan: 'Soal?', imageUrl: null,
  mediaType: null, mediaUrl: null, storyText: null, isRtl: false,
  isMultiSelect: false, interactiveAnswerType: null, options: opsi,
  kunci: 'B', rubrik: null, rubricImageUrl: null, jawabanPasti: null,
  jawaban: '1', skor: 2, bobot: 2, ...ubah
})

// PG tunggal: jawaban = indeks opsi, kunci = huruf.
assert.equal(statusJawaban(soal({})), 'benar')
assert.equal(statusJawaban(soal({ jawaban: '0' })), 'salah')
assert.equal(statusJawaban(soal({ jawaban: null })), 'kosong')
assert.equal(statusJawaban(soal({ jawaban: '' })), 'kosong')
assert.equal(labelJawaban(soal({})), 'B. Dua')
assert.equal(labelKunci(soal({})), 'B. Dua')
assert.equal(labelJawaban(soal({ jawaban: null })), 'Tidak dijawab')

// PG multi: urutan pilihan tidak penting, harus persis sama dengan kunci.
const multi = soal({ isMultiSelect: true, kunci: ['A', 'C'], jawaban: ['2', '0'] })
assert.equal(statusJawaban(multi), 'benar')
assert.equal(statusJawaban(soal({ isMultiSelect: true, kunci: ['A', 'C'], jawaban: ['0'] })), 'salah')
assert.equal(statusJawaban(soal({ isMultiSelect: true, kunci: ['A', 'C'], jawaban: [] })), 'kosong')
assert.equal(labelJawaban(multi), 'C. Tiga · A. Satu')

// Isian: huruf besar/kecil + spasi ganda diabaikan, jawaban benar dipisah titik koma.
const isian = soal({ tipe: 'Isian', options: null, kunci: 'Jakarta; DKI Jakarta', jawaban: '  dki   jakarta ' })
assert.equal(statusJawaban(isian), 'benar')
assert.equal(statusJawaban(soal({ tipe: 'Isian', options: null, kunci: 'Jakarta', jawaban: 'Bogor' })), 'salah')
assert.equal(labelKunci(isian), 'Jakarta / DKI Jakarta')

// Interaktif mengikuti interactiveAnswerType.
assert.equal(statusJawaban(soal({ tipe: 'Interaktif', interactiveAnswerType: 'PG_Multi', kunci: ['B', 'D'], jawaban: ['3', '1'] })), 'benar')
assert.equal(statusJawaban(soal({ tipe: 'Interaktif', interactiveAnswerType: 'Isian', options: null, kunci: 'merah', jawaban: 'Merah' })), 'benar')
assert.equal(statusJawaban(soal({ tipe: 'Interaktif', interactiveAnswerType: 'PG', jawaban: '1' })), 'benar')

// Esai bukan benar/salah.
const esai = soal({ tipe: 'Esai', options: null, kunci: null, jawaban: 'Isi esai', skor: null })
assert.equal(statusJawaban(esai), 'esai')

const daftar = [
  soal({ nomor: 1 }),
  soal({ nomor: 2, jawaban: '0' }),
  soal({ nomor: 3, jawaban: null }),
  soal({ nomor: 4, tipe: 'Isian', options: null, kunci: 'x', jawaban: 'x' }),
  soal({ nomor: 5, tipe: 'Esai', options: null, kunci: null, jawaban: 'teks', skor: null })
]
assert.deepEqual(ringkasJawaban(daftar), { benar: 2, salah: 1, kosong: 1, totalObjektif: 4, esai: 1, esaiMenunggu: 1 })
assert.deepEqual(saringJawaban(daftar, 'PG', '').map(j => j.nomor), [1, 2, 3, 4], 'filter PG ikut objektif lain')
assert.deepEqual(saringJawaban(daftar, 'Esai', '').map(j => j.nomor), [5])
assert.deepEqual(saringJawaban(daftar, 'salah', '').map(j => j.nomor), [2])
assert.deepEqual(saringJawaban(daftar, 'kosong', '').map(j => j.nomor), [3])
assert.deepEqual(saringJawaban(daftar, 'semua', '5').map(j => j.nomor), [5], 'cari nomor persis')
assert.deepEqual(saringJawaban(daftar, 'semua', '99'), [])

// Badge perlu dicek guru tetap dari bukti keras saja.
assert.deepEqual(tandaCurigaAI('Lihat https://contoh.id'), ['ada link'])
assert.deepEqual(tandaCurigaAI('Jawaban biasa saja.'), [])
assert.deepEqual(tandaCurigaAI(''), [])

console.log('ok detail jawaban')
