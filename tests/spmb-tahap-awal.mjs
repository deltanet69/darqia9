// Tes logika murni Pembayaran Tahap Awal SPMB (app/utils/spmbTahapAwalCore.ts).
// Jalankan: node --experimental-strip-types tests/spmb-tahap-awal.mjs
import assert from 'node:assert/strict'
import {
  SETINGAN_TAHAP_AWAL_BAWAAN, TEMPLATE_TAHAP_AWAL_BAWAAN,
  KUNCI_TPL_TAGIHAN, KUNCI_TPL_PENGINGAT, KUNCI_TPL_LUNAS,
  normalisasiSetinganTahapAwal, nominalTahapAwal, statusLunasTahapAwal, jurusanSingkatSmk,
  formatRupiahTahapAwal, batasBayarTeks, setinganTahapAwalLengkap,
  dedupeTagihanTahapAwal, dedupeLunasTahapAwal, dedupePengingatTahapAwal,
  lewatBatasBayar
} from '../app/utils/spmbTahapAwalCore.ts'
import { fungsiWaDariLabel } from '../app/utils/spmbFlowCore.ts'

let lolos = 0
const cek = (nama, fn) => { fn(); lolos++; console.log(`  ok - ${nama}`) }

cek('bawaan: SMK dari paket spmb1 Gelombang 1, SMP sementara sama', () => {
  assert.equal(SETINGAN_TAHAP_AWAL_BAWAAN.nominalSmk, 2287000)
  assert.equal(SETINGAN_TAHAP_AWAL_BAWAAN.nominalSmp, 2287000)
  assert.equal(SETINGAN_TAHAP_AWAL_BAWAAN.nominalSmpSementara, true)
  assert.equal(SETINGAN_TAHAP_AWAL_BAWAAN.batasMode, 'hari')
  assert.equal(SETINGAN_TAHAP_AWAL_BAWAAN.batasHari, 7)
  assert.equal(SETINGAN_TAHAP_AWAL_BAWAAN.bukti, 'wa')
  assert.equal(SETINGAN_TAHAP_AWAL_BAWAAN.lewatBatas, 'tunggu')
  assert.equal(setinganTahapAwalLengkap(SETINGAN_TAHAP_AWAL_BAWAAN).lengkap, true)
})

cek('normalisasi: nilai rusak jatuh ke bawaan, nilai valid dipertahankan', () => {
  const s = normalisasiSetinganTahapAwal({ nominalSmk: 'abc', nominalSmp: 4000000, batasMode: 'aneh', batasHari: 999, caraBayar: 123 })
  assert.equal(s.nominalSmk, 2287000)
  assert.equal(s.nominalSmp, 4000000)
  assert.equal(s.batasMode, 'hari')
  assert.equal(s.batasHari, 90)
  assert.equal(s.caraBayar, SETINGAN_TAHAP_AWAL_BAWAAN.caraBayar)
  assert.deepEqual(normalisasiSetinganTahapAwal(null), SETINGAN_TAHAP_AWAL_BAWAAN)
})

cek('nominal: hanya paket spmb1 yang menimpa setingan, paket lain tidak', () => {
  const s = normalisasiSetinganTahapAwal({ nominalJurusanSmk: { TKJ: 2500000 } })
  assert.equal(nominalTahapAwal(s, 'SMK', 'TKJ', { kode: 'spmb1', totalTingkat1: 2287000 }), 2287000)
  // R-2627 reguler: total Tingkat 1 penuh BUKAN tahap awal -> ikut setingan/jurusan
  assert.equal(nominalTahapAwal(s, 'SMK', 'TKJ', { kode: 'R-2627', totalTingkat1: 7625000 }), 2500000)
  assert.equal(nominalTahapAwal(s, 'SMK', 'AKL', { kode: 'R-2627', totalTingkat1: 7625000 }), 2287000)
  assert.equal(nominalTahapAwal(s, 'SMK', 'Teknik Komputer & Jaringan', null), 2500000)
  assert.equal(nominalTahapAwal(s, 'SMP', 'Tahfidz', null), 2287000)
  assert.equal(jurusanSingkatSmk('Akuntansi dan Keuangan Lembaga'), 'AKL')
  assert.equal(jurusanSingkatSmk('Teknik dan Bisnis Sepeda Motor'), 'TBSM')
  assert.equal(jurusanSingkatSmk(''), null)
})

cek('format rupiah + batas bayar dua mode', () => {
  assert.equal(formatRupiahTahapAwal(2287000), 'Rp2.287.000')
  const hari = normalisasiSetinganTahapAwal({ batasMode: 'hari', batasHari: 7 })
  assert.match(batasBayarTeks(hari, '2026-12-23T00:00:00Z'), /30 Desember 2026/)
  const tanggal = normalisasiSetinganTahapAwal({ batasMode: 'tanggal', batasTanggal: '2027-01-15' })
  assert.match(batasBayarTeks(tanggal, '2026-12-23T00:00:00Z'), /15 Januari 2027/)
})

cek('kelengkapan: nominal 0 / cara bayar placeholder = belum lengkap', () => {
  assert.equal(setinganTahapAwalLengkap(normalisasiSetinganTahapAwal({ nominalSmp: 0 })).lengkap, false)
  assert.equal(setinganTahapAwalLengkap(normalisasiSetinganTahapAwal({ caraBayar: '  ' })).lengkap, false)
  assert.equal(setinganTahapAwalLengkap(normalisasiSetinganTahapAwal({ caraBayar: 'placeholder isi di sini' })).lengkap, false)
  assert.equal(setinganTahapAwalLengkap(normalisasiSetinganTahapAwal({ batasMode: 'tanggal', batasTanggal: '' })).lengkap, false)
})

cek('lunas tahap awal: cukup nominal spmb1, tidak menunggu Tingkat 1 penuh', () => {
  assert.equal(statusLunasTahapAwal(2287000, 2287000), 'Lunas')
  assert.equal(statusLunasTahapAwal(2287000, 3000000), 'Lunas') // bayar di atas tahap awal, Tingkat 1 reguler belum lunas
  assert.equal(statusLunasTahapAwal(2287000, 1000000), 'Kurang')
  assert.equal(statusLunasTahapAwal(2287000, 0), 'Belum Bayar')
})

cek('anti-dobel: tagihan/lunas permanen, pengingat per hari WIB', () => {
  assert.equal(dedupeTagihanTahapAwal('SPMB27-SMK-ABC'), 'SPMB27-SMK-ABC:tahap-awal:tagihan')
  assert.equal(dedupeLunasTahapAwal('SPMB27-SMK-ABC'), 'SPMB27-SMK-ABC:tahap-awal:lunas')
  const a = dedupePengingatTahapAwal('X', new Date('2026-12-23T01:00:00Z'))
  const b = dedupePengingatTahapAwal('X', new Date('2026-12-23T16:00:00Z'))
  assert.equal(a, 'X:tahap-awal:pengingat:2026-12-23')
  assert.equal(a, b) // 01.00 & 16.00 UTC sama-sama 23 Des WIB
  assert.equal(dedupePengingatTahapAwal('X', new Date('2026-12-23T17:30:00Z')), 'X:tahap-awal:pengingat:2026-12-24')
})

cek('lewat batas: hanya penandaan, mode hari & tanggal', () => {
  const hari = normalisasiSetinganTahapAwal({ batasMode: 'hari', batasHari: 7 })
  assert.equal(lewatBatasBayar(hari, '2026-12-01T00:00:00Z', new Date('2026-12-23T00:00:00Z')), true)
  assert.equal(lewatBatasBayar(hari, '2026-12-20T00:00:00Z', new Date('2026-12-23T00:00:00Z')), false)
  assert.equal(lewatBatasBayar(hari, null, new Date()), false)
  const tanggal = normalisasiSetinganTahapAwal({ batasMode: 'tanggal', batasTanggal: '2026-12-26' })
  assert.equal(lewatBatasBayar(tanggal, null, new Date('2026-12-27T00:00:00Z')), true)
})

cek('3 template bawaan memuat variabel baru; lunas memuat akses portal', () => {
  for (const kunci of [KUNCI_TPL_TAGIHAN, KUNCI_TPL_PENGINGAT]) {
    const isi = TEMPLATE_TAHAP_AWAL_BAWAAN[kunci].isi
    for (const v of ['{nominal_tahap_awal}', '{batas_bayar}', '{cara_bayar}', '{nama_wali}', '{nama_anak}']) {
      assert.ok(isi.includes(v), `${kunci} kurang ${v}`)
    }
  }
  const lunas = TEMPLATE_TAHAP_AWAL_BAWAAN[KUNCI_TPL_LUNAS].isi
  for (const v of ['{nominal_tahap_awal}', '{tanggal_bayar}', '{link_portal}', '{nisn}', '{kata_sandi}']) {
    assert.ok(lunas.includes(v), `lunas kurang ${v}`)
  }
})

cek('log WA: kunci/label tahap awal masuk fungsi pembayaran', () => {
  assert.deepEqual(fungsiWaDariLabel('Tagihan Pembayaran Tahap Awal', 'tahap_awal_tagihan'),
    { fungsi: 'pembayaran', templateKunci: 'tahap_awal_tagihan' })
  assert.deepEqual(fungsiWaDariLabel('Pembayaran Tahap Awal Lunas — Akses Portal Orang Tua', null),
    { fungsi: 'pembayaran', templateKunci: 'tahap_awal_lunas' })
  assert.deepEqual(fungsiWaDariLabel('Pengingat Pembayaran Tahap Awal', null),
    { fungsi: 'pembayaran', templateKunci: 'tahap_awal_pengingat' })
})

console.log(`\n${lolos} tes lolos.`)
