// Paket wilayah nasional untuk dropdown berjenjang formulir SPMB.
// Sumber: kode wilayah Kepmendagri No 300.2.2-2138 Tahun 2025 + kode pos per
// desa/kelurahan, dihimpun repo cahyadsn/wilayah & cahyadsn/wilayah_kodepos.
// Keluaran: server/assets/spmb/wilayah.json — satu baris per desa/kelurahan.
// Jalankan: node scripts/spmb-data/wilayah.mjs
import { writeFile, mkdir } from 'node:fs/promises'

const SUMBER_WILAYAH = 'https://raw.githubusercontent.com/cahyadsn/wilayah/master/db/wilayah.sql'
const SUMBER_KODEPOS = 'https://raw.githubusercontent.com/cahyadsn/wilayah_kodepos/main/db/wilayah_kodepos.sql'
const KELUAR = new URL('../../server/assets/spmb/wilayah.json', import.meta.url)

const ambil = async (url) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`)
  return res.text()
}

// Baris dump berbentuk ('11.01.01.2001','Nama') — nama bisa memuat '' (kutip ganda SQL).
const pasangan = (sql) => {
  const hasil = new Map()
  for (const m of sql.matchAll(/\('([\d.]+)',\s*'((?:[^']|'')*)'\)/g)) hasil.set(m[1], m[2].replace(/''/g, "'").trim())
  return hasil
}

const nama = pasangan(await ambil(SUMBER_WILAYAH))
const kodepos = pasangan(await ambil(SUMBER_KODEPOS))

const baris = []
for (const [kode, desa] of nama) {
  const p = kode.split('.')
  if (p.length !== 4) continue
  const prov = nama.get(p[0])
  const kab = nama.get(`${p[0]}.${p[1]}`)
  const kec = nama.get(`${p[0]}.${p[1]}.${p[2]}`)
  if (!prov || !kab || !kec) throw new Error(`Induk wilayah ${kode} tidak lengkap`)
  baris.push({ provinsi: prov, kabupaten_kota: kab, kecamatan: kec, desa_kelurahan: desa, kode_pos: kodepos.get(kode) || null, _k: kode })
}
baris.sort((a, b) => a._k.localeCompare(b._k))
for (const b of baris) delete b._k

await mkdir(new URL('.', KELUAR), { recursive: true })
await writeFile(KELUAR, JSON.stringify(baris))

const tanpaPos = baris.filter(b => !b.kode_pos).length
console.log(`wilayah.json: ${baris.length} desa/kelurahan, ${new Set(baris.map(b => b.provinsi)).size} provinsi, ${new Set(baris.map(b => b.provinsi + b.kabupaten_kota)).size} kab/kota, ${new Set(baris.map(b => b.provinsi + b.kabupaten_kota + b.kecamatan)).size} kecamatan, tanpa kode pos: ${tanpaPos}`)
