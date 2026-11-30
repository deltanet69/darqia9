// Tes data referensi & pencarian sekolah asal SPMB — jalankan: node tests/spmb-referensi.mjs
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { cariSekolah, kataCari, siapkanSekolah, skorSekolah } from '../server/utils/spmbReferensi.ts'

const baca = f => JSON.parse(readFileSync(new URL(`../server/assets/spmb/${f}`, import.meta.url), 'utf8'))
const fileSekolah = readdirSync(new URL('../server/assets/spmb/sekolah/', import.meta.url)).filter(f => /^sekolah-.+\.json$/.test(f))
const sekolah = fileSekolah.flatMap(f => baca(`sekolah/${f}`)).map(siapkanSekolah)
// Sama persis dengan server/api/spmb/sekolah.get.ts (15 saran teratas).
const perKelompok = { SD: sekolah.filter(s => ['SD', 'MI'].includes(s.jenjang)), SMP: sekolah.filter(s => ['SMP', 'MTs'].includes(s.jenjang)) }
const cariBaris = (q, jenjang) => { const kata = kataCari(q); return perKelompok[jenjang.includes('SD') ? 'SD' : 'SMP']
  .map(s => ({ s, skor: skorSekolah(s, kata) }))
  .filter(x => x.skor !== null)
  .sort((a, b) => b.skor - a.skor || a.s.nama.localeCompare(b.s.nama))
  .slice(0, 15)
  .map(x => x.s) }
const cari = (q, jenjang) => cariBaris(q, jenjang).map(s => s.nama)

// Contoh verifikasi wajib docs/SPMB/datasekolah.md
const at = sekolah.find(s => s.nsm === '111232160020')
assert.equal(at.nama, 'MIS AT-TAQWA 01')
assert.equal(at.desa_kelurahan, 'Bahagia')
assert.equal(at.akreditasi, 'A')
assert.ok(/^\d{8}$/.test(at.npsn) && at.alamat_jalan)

// Skema & dedupe NPSN
const KOLOM = ['nama', 'npsn', 'nsm', 'jenjang', 'status', 'alamat_jalan', 'desa_kelurahan', 'kecamatan', 'kabupaten_kota', 'provinsi', 'akreditasi', 'sumber']
for (const s of sekolah) for (const k of KOLOM) assert.ok(k in s, `${s.nama} tanpa kolom ${k}`)
const npsn = sekolah.filter(s => s.npsn).map(s => s.npsn)
assert.equal(new Set(npsn).size, npsn.length, 'NPSN kembar')

// Pencarian: tanda baca, singkatan, NPSN/NSM, filter jenjang
assert.equal(cari('attaqwa 01', ['SD', 'MI'])[0], 'MIS AT-TAQWA 01')
assert.equal(cari('60709245', ['SD', 'MI'])[0], 'MIS AT-TAQWA 01')
assert.equal(cari('111232160020', ['SD', 'MI'])[0], 'MIS AT-TAQWA 01')
assert.equal(cari('smpn 1 babelan', ['SMP', 'MTs'])[0], 'SMP NEGERI 1 BABELAN')
assert.equal(cari('attaqwa 01', ['SMP', 'MTs']).includes('MIS AT-TAQWA 01'), false)
assert.equal(cari('zzzz tidak ada', ['SD', 'MI']).length, 0)

// Cakupan: Bekasi Raya, DKI Jakarta, Tangerang Raya — madrasah ber-NSM dari Kemenag
const kab = new Set(sekolah.map(s => s.kabupaten_kota))
for (const k of ['Kab. Bekasi', 'Kota Bekasi', 'Kota Adm. Jakarta Timur', 'Kab. Adm. Kep. Seribu', 'Kab. Tangerang', 'Kota Tangerang', 'Kota Tangerang Selatan']) assert.ok(kab.has(k), k)
const min1 = sekolah.find(s => s.nama === 'MIN 1 JAKARTA')
assert.equal(min1.nsm, '111131730001')
assert.equal(min1.npsn, '60706427')
assert.equal(min1.kabupaten_kota, 'Kota Adm. Jakarta Barat')
assert.equal(cari('min 1 jakarta', ['SD', 'MI'])[0], 'MIN 1 JAKARTA')
assert.equal(cari('mi khoirul ummi', ['SD', 'MI'])[0], 'MI KHOIRUL UMMI')
assert.ok(cari('smpn 1 tangerang', ['SMP', 'MTs']).length > 0)
// Salah ketik dari laporan wali: "PGy"
assert.equal(cari('NP352819', ['SMP', 'MTs'])[0], 'SMP HARAPAN LESTARI')
assert.ok(cari('mis nurul huda setu', ['SD', 'MI']).length >= 1 && cariBaris('mis nurul huda setu', ['SD', 'MI'])[0].kecamatan === 'Setu')
assert.equal(cari('sdn balaraja 1', ['SD', 'MI'])[0], 'SDN BALARAJA I')
assert.equal(cari('SD NEGERI PULAU KELAPA 01 PGy', ['SD', 'MI'])[0], 'SD NEGERI PULAU KELAPA 01 PG')

// Setiap baris data (isi CSV) harus bisa ditemukan wali: nama lengkap, NPSN/NSM, dan nama + salah ketik.
const kelompok = s => (s.jenjang === 'SD' || s.jenjang === 'MI' ? ['SD', 'MI'] : ['SMP', 'MTs'])
const sama = a => b => b === a
const gagal = []
const kembar = new Map()
for (const s of sekolah) { const k = kelompok(s)[0] + s._kata.join(' '); kembar.set(k, (kembar.get(k) || 0) + 1) }
for (const s of sekolah) {
  const g = kelompok(s)
  // Nama kembar lebih dari 15 sekolah: wali menambahkan kecamatan.
  const q = kembar.get(g[0] + s._kata.join(' ')) > 15 ? `${s.nama} ${s.kecamatan}` : s.nama
  if (!cariBaris(q, g).some(sama(s))) gagal.push(`nama: ${q}`)
  if (s.npsn && cariBaris(s.npsn, g)[0] !== s) gagal.push(`npsn: ${s.npsn} ${s.nama}`)
  if (s.nsm && cariBaris(s.nsm, g)[0] !== s) gagal.push(`nsm: ${s.nsm} ${s.nama}`)
}
assert.deepEqual(gagal.slice(0, 20), [], `${gagal.length} sekolah tidak bisa ditemukan`)

// Nama di luar jenjang asal (mis. SMP diketik di formulir SMP) tetap muncul sebagai
// cadangan bila jenjang yang semestinya tidak ada yang cocok.
assert.equal(cariSekolah(sekolah, 'SMP Darul Izzah', 'smp')[0]?.nama, 'SMP Darul Izzah')
assert.equal(cariSekolah(sekolah, 'attaqwa 01', 'smp')[0].nama, 'MIS AT-TAQWA 01')
assert.ok(cariSekolah(sekolah, 'attaqwa 01', 'smp').every(s => ['SD', 'MI'].includes(s.jenjang)))

// Wilayah: kode pos terisi, contoh Babelan
const wilayah = baca('wilayah.json')
assert.ok(wilayah.length > 80000 && wilayah.every(w => /^\d{5}$/.test(w.kode_pos)))
assert.equal(wilayah.find(w => w.kecamatan === 'Babelan' && w.desa_kelurahan === 'Bahagia').kode_pos, '17610')

console.log('SEMUA TES REFERENSI SPMB LOLOS')
