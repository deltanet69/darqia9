// Tes logika murni lanjutan internal SPMB antar jenjang (0193).
// Jalankan: node --experimental-strip-types tests/spmb-lanjutan.mjs
import assert from 'node:assert/strict'
import { aksiPenempatanLanjutan, labelLanjutan } from '../app/utils/spmbFlowCore.ts'

let lolos = 0
const cek = (nama, fn) => { fn(); lolos++; console.log(`  ok - ${nama}`) }

cek('label lanjutan per jenjang asal', () => {
  assert.equal(labelLanjutan('SMP'), 'Lanjutan SMP BCA')
  assert.equal(labelLanjutan('SMK'), 'Lanjutan SMK Attaqwa 9')
})

cek('pendaftar luar: record baru tanpa tautan', () => {
  assert.equal(aksiPenempatanLanjutan({
    jenjangTujuan: 'SMK', gradeTertaut: null,
    adaSejenjang: false, adaKandidatBedaJenjang: false, konfirmasi: null
  }), 'buat_baru')
})

cek('sudah ada siswa sejenjang: tautkan, jangan buat ganda', () => {
  assert.equal(aksiPenempatanLanjutan({
    jenjangTujuan: 'SMK', gradeTertaut: null,
    adaSejenjang: true, adaKandidatBedaJenjang: true, konfirmasi: null
  }), 'taut_sejenjang')
})

cek('kandidat beda jenjang belum konfirmasi: tahan, jangan menaut diam-diam', () => {
  assert.equal(aksiPenempatanLanjutan({
    jenjangTujuan: 'SMK', gradeTertaut: null,
    adaSejenjang: false, adaKandidatBedaJenjang: true, konfirmasi: null
  }), 'menunggu_konfirmasi')
})

cek('lanjutan terkonfirmasi: record tujuan baru tertaut ke asal', () => {
  assert.equal(aksiPenempatanLanjutan({
    jenjangTujuan: 'SMK', gradeTertaut: null,
    adaSejenjang: false, adaKandidatBedaJenjang: true, konfirmasi: 'tertaut'
  }), 'buat_baru_tertaut')
})

cek('bukan orang yang sama: record baru tanpa tautan', () => {
  assert.equal(aksiPenempatanLanjutan({
    jenjangTujuan: 'SMK', gradeTertaut: null,
    adaSejenjang: false, adaKandidatBedaJenjang: true, konfirmasi: 'bukan'
  }), 'buat_baru')
})

cek('terlanjur tertaut ke record jenjang asal: perbaiki jadi enrollment terpisah', () => {
  assert.equal(aksiPenempatanLanjutan({
    jenjangTujuan: 'SMK', gradeTertaut: 'SMP',
    adaSejenjang: false, adaKandidatBedaJenjang: true, konfirmasi: null
  }), 'perbaiki_tertaut_salah')
})

cek('sudah tertaut di jenjang tujuan: bukan perbaikan', () => {
  assert.notEqual(aksiPenempatanLanjutan({
    jenjangTujuan: 'SMK', gradeTertaut: 'SMK',
    adaSejenjang: true, adaKandidatBedaJenjang: false, konfirmasi: null
  }), 'perbaiki_tertaut_salah')
})

console.log(`\n${lolos} tes lanjutan internal lolos.`)
