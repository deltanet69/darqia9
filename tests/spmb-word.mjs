// Uji impor/ekspor docx Bank Soal SPMB: jalankan dengan  node tests/spmb-word.mjs
import assert from 'node:assert'
import { buatDocx, barisDocxSoal, bacaSoalSpmb, CONTOH_SOAL } from '../app/utils/spmbWordBank.ts'
import { sidik, acakan, kocok } from '../app/utils/cbtAcak.ts'

const soal = [...CONTOH_SOAL, { pertanyaan: 'Baris satu & <dua>', opsi: ['a', 'b', 'c', 'd'], kunci: 3 }]
const file = new File([buatDocx(barisDocxSoal(soal))], 'bank.docx')
const { soal: hasil, galat } = await bacaSoalSpmb(file)
assert.deepEqual(galat, [])
assert.deepEqual(hasil, soal, 'ekspor lalu impor harus sama')

const banyak = Array.from({ length: 101 }, (_, i) => ({ pertanyaan: `q${i}`, opsi: ['a', 'b', 'c', 'd'], kunci: 0 }))
await assert.rejects(bacaSoalSpmb(new File([buatDocx(barisDocxSoal(banyak))], 'x.docx')), /Maksimal 100/)

const urut = id => kocok([...Array(20).keys()], acakan(sidik(`${id}|tes-spmb`))).join()
assert.equal(urut('A1'), urut('A1'), 'stabil per siswa')
assert.notEqual(urut('A1'), urut('A2'), 'beda antar siswa')
console.log('ok')
