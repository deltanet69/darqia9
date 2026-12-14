// Tes unggah berkas SPMB tahan koneksi lambat (retry/timeout/duplicate).
// Jalankan: node --experimental-strip-types tests/spmb-unggah.mjs
import assert from 'node:assert/strict'
import { galatLayakUlang, galatSudahAda, unggahDenganRetry } from '../app/utils/unggahSpmb.ts'

const tanpaTidur = async () => {}

// Klasifikasi galat.
assert.equal(galatSudahAda({ message: 'The resource already exists', statusCode: 409 }), true)
assert.equal(galatSudahAda({ message: 'new row violates row-level security policy', statusCode: 400 }), false)
assert.equal(galatLayakUlang({ statusCode: 408 }), true)
assert.equal(galatLayakUlang({ statusCode: 503 }), true)
assert.equal(galatLayakUlang({ message: 'Failed to fetch' }), true)
assert.equal(galatLayakUlang({ message: 'new row violates row-level security policy', statusCode: 400 }), false)

// Sukses percobaan pertama: satu panggilan saja.
let n = 0
let hasil = await unggahDenganRetry(async () => { n++; return { error: null } }, { tidur: tanpaTidur })
assert.equal(hasil.error, null)
assert.equal(n, 1)

// Timeout lalu sukses: diulang, hasil sukses.
n = 0
hasil = await unggahDenganRetry(async () => { n++; return n < 3 ? { error: { statusCode: 408, message: 'timeout' } } : { error: null } }, { tidur: tanpaTidur })
assert.equal(hasil.error, null)
assert.equal(n, 3)

// Berkas sudah ada di server = sukses, tidak diulang.
n = 0
hasil = await unggahDenganRetry(async () => { n++; return { error: { statusCode: 409, message: 'The resource already exists' } } }, { tidur: tanpaTidur })
assert.equal(hasil.error, null)
assert.equal(n, 1)

// Galat policy 400: langsung gagal, tidak diulang.
n = 0
hasil = await unggahDenganRetry(async () => { n++; return { error: { statusCode: 400, message: 'new row violates row-level security policy' } } }, { tidur: tanpaTidur })
assert.equal(hasil.error.statusCode, 400)
assert.equal(n, 1)

// Menggantung melewati timeout: diputus lalu diulang sampai batas.
n = 0
hasil = await unggahDenganRetry(
  async () => { n++; return new Promise(() => {}) },
  { maksPercobaan: 2, timeoutMs: 20, tidur: (ms) => new Promise(r => setTimeout(r, Math.min(ms, 20))) }
)
assert.equal(hasil.error.statusCode, 408)
assert.equal(n, 2)

console.log('SEMUA TES UNGGAH SPMB LOLOS')
