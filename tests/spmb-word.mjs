// Uji impor/ekspor docx Bank Soal SPMB: jalankan dengan  node tests/spmb-word.mjs
import assert from 'node:assert'
import { buatDocx, barisDocxSoal, bacaSoalSpmb, CONTOH_SOAL } from '../app/utils/spmbWordBank.ts'
import { sidik, acakan, kocok } from '../app/utils/cbtAcak.ts'

const soal = [...CONTOH_SOAL, { pertanyaan: 'Baris satu & <dua>', opsi: ['a', 'b', 'c', 'd'], kunci: 3 }, { mapel: 'Tes Potensi Akademik (TPA)', pertanyaan: 'TPA', opsi: ['a', 'b', 'c', 'd'], kunci: 0 }]
const file = new File([buatDocx(barisDocxSoal(soal))], 'bank.docx')
const { soal: hasil, galat } = await bacaSoalSpmb(file)
assert.deepEqual(galat, [])
assert.deepEqual(hasil, soal, 'ekspor lalu impor harus sama')

// Mapel ditulis "TPA" di Word tetap dikenali; mapel asing ditolak.
const tpa = await bacaSoalSpmb(new File([buatDocx(['NO: 1', 'MATA_PELAJARAN: tpa', 'PERTANYAAN: x', 'PILIHAN_A: a', 'PILIHAN_B: b', 'PILIHAN_C: c', 'PILIHAN_D: d', 'KUNCI: A', '---'])], 'x.docx'))
assert.equal(tpa.soal[0].mapel, 'Tes Potensi Akademik (TPA)')
const asing = await bacaSoalSpmb(new File([buatDocx(['NO: 1', 'MATA_PELAJARAN: Fisika', 'PERTANYAAN: x', 'PILIHAN_A: a', 'PILIHAN_B: b', 'PILIHAN_C: c', 'PILIHAN_D: d', 'KUNCI: A', '---'])], 'x.docx'))
assert.match(asing.galat[0], /tidak dikenal/)

const banyak = Array.from({ length: 301 }, (_, i) => ({ pertanyaan: `q${i}`, opsi: ['a', 'b', 'c', 'd'], kunci: 0 }))
await assert.rejects(bacaSoalSpmb(new File([buatDocx(barisDocxSoal(banyak))], 'x.docx')), /Maksimal 300/)

const urut = id => kocok([...Array(20).keys()], acakan(sidik(`${id}|tes-spmb`))).join()
assert.equal(urut('A1'), urut('A1'), 'stabil per siswa')
assert.notEqual(urut('A1'), urut('A2'), 'beda antar siswa')
console.log('ok')
