// Panen data referensi sekolah asal (SD, SMP, MI, MTs) untuk formulir SPMB.
// Lihat docs/SPMB/datasekolah.md.
//   A) Kemdikdasmen  referensi.data.kemendikdasmen.go.id — NPSN, nama, alamat, desa, status
//   B) Kemenag Jabar madrasahjabar.id — NSM, desa, akreditasi (khusus Jawa Barat)
// Madrasah A dan B di-join per kab/kota + kecamatan + nama ternormalisasi.
//
// Jalankan: node scripts/spmb-data/sekolah.mjs --prov 020000 --kab 022200,026500
//   --prov  kode provinsi Kemdikdasmen (wajib)
//   --kab   kode kab/kota Kemdikdasmen, pisah koma (kosong = seluruh provinsi)
// Keluaran digabung ke server/assets/spmb/sekolah/sekolah-<provinsi>.json (baris
// kab/kota yang dipanen diganti, kab/kota lain dibiarkan), indeks.json diperbarui,
// dan CSV + laporan ditulis ke docs/SPMB/data/.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const arg = nama => { const i = process.argv.indexOf(`--${nama}`); return i > 0 ? process.argv[i + 1] || '' : '' }
const KODE_PROV = arg('prov')
if (!/^\d{6}$/.test(KODE_PROV)) throw new Error('Wajib: --prov <kode provinsi Kemdikdasmen>, mis. 020000 untuk Jawa Barat')
const KODE_KAB = arg('kab').split(',').filter(Boolean)

const REF = 'https://referensi.data.kemendikdasmen.go.id'
const MJ = 'https://madrasahjabar.id'
const DIR_ASET = new URL('../../server/assets/spmb/sekolah/', import.meta.url)
const DIR_DOK = new URL('../../docs/SPMB/data/', import.meta.url)
const BENTUK = { SD: 5, SMP: 6, MI: 9, MTs: 10 }

const jeda = ms => new Promise(r => setTimeout(r, ms))
async function ambil(url, json = false) {
  for (let coba = 1; ; coba++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'Darqia9-SPMB-data/1.0 (referensi sekolah asal)' } })
      if (res.status === 429) {
        // Rate limit: tunggu sesuai Retry-After, tidak dihitung sebagai percobaan gagal.
        await jeda((Number(res.headers.get('retry-after')) || 30) * 1000)
        coba--
        continue
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return json ? await res.json() : await res.text()
    } catch (e) {
      if (coba >= 5) throw new Error(`${url} gagal: ${e.message}`)
      await jeda(1500 * coba)
    }
  }
}
// Jalankan fn untuk tiap item dengan paralelisme terbatas (sopan ke server sumber).
async function paralel(items, n, fn) {
  const hasil = new Array(items.length)
  let i = 0
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) { const k = i++; hasil[k] = await fn(items[k]) }
  }))
  return hasil
}

const ENTITAS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const teks = s => s.replace(/<[^>]*>/g, '')
  .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(parseInt(e.slice(1).replace(/^x/i, '0x'))) : (ENTITAS[e] ?? m))
  .replace(/\s+/g, ' ').trim()
const kosong = v => (v && v !== '-' ? v : null)
const judul = s => s.toLowerCase().replace(/(^|[\s(.-])(\w)/g, (m, p, c) => p + c.toUpperCase())
const huruf = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
// Nama madrasah dinormalisasi: MIS/MIN tetap beda negeri-swasta? Brief: samakan MIS→MI dan MTSS→MTS.
const normNama = s => huruf(s.toUpperCase().replace(/^MIS\b/, 'MI').replace(/^MTSS\b/, 'MTS'))
const slug = s => s.toLowerCase().replace(/^kab\.\s*/, 'kab ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const tautan = (html, level) => [...html.matchAll(new RegExp(`href="/satpen/dikdas/(\\d{6})/${level}\\?[^"]*"[^>]*>([^<]+)`, 'g'))].map(m => ({ kode: m[1], nama: teks(m[2]) }))

// ---------- A) Kemdikdasmen ----------
const htmlProv = await ambil(`${REF}/satpen/dikdas/${KODE_PROV}/1?jalur=jf&status=all`)
// Nama dari daftar provinsi nasional (judul halaman provinsi menulis "D.k.i. Jakarta").
const namaProv = (tautan(await ambil(`${REF}/satpen/dikdas/000000/0`), 1).find(p => p.kode === KODE_PROV)?.nama || '').replace(/^Prov\.\s*/, '')
if (!namaProv) throw new Error('Nama provinsi tidak terbaca dari halaman Kemdikdasmen')
let daftarKab = tautan(htmlProv, 2)
if (KODE_KAB.length) daftarKab = daftarKab.filter(k => KODE_KAB.includes(k.kode))
if (!daftarKab.length) throw new Error('Tidak ada kab/kota yang cocok dengan --kab')

const qBentuk = Object.values(BENTUK).map(b => `bentuk[]=${b}`).join('&')
const sekolahA = []
for (const kab of daftarKab) {
  const kecs = tautan(await ambil(`${REF}/satpen/dikdas/${kab.kode}/2?jalur=jf&status=all`), 3)
  const perKec = await paralel(kecs, 4, async (kec) => {
    const html = await ambil(`${REF}/satpen/dikdas/${kec.kode}/3?jalur=jf&status=all&${qBentuk}`)
    const tbody = html.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] || ''
    return [...tbody.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((tr) => {
      const td = [...tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(m => teks(m[1]))
      if (td.length < 7) return null
      const jenjang = { SD: 'SD', SMP: 'SMP', MI: 'MI', MTS: 'MTs' }[td[3].toUpperCase()]
      if (!jenjang) return null
      return {
        nama: td[2], npsn: td[1], nsm: null, jenjang,
        status: td[4].toUpperCase() === 'NEGERI' ? 'Negeri' : 'Swasta',
        alamat_jalan: kosong(td[5]), desa_kelurahan: kosong(td[6]),
        kecamatan: kec.nama.replace(/^Kec\.\s*/, ''), kabupaten_kota: kab.nama, provinsi: namaProv,
        akreditasi: null, sumber: 'kemdikdasmen'
      }
    }).filter(Boolean)
  })
  const n = perKec.flat()
  sekolahA.push(...n)
  console.log(`A ${kab.nama}: ${kecs.length} kecamatan, ${n.length} sekolah`)
}

// ---------- B) Kemenag (Jawa Barat) ----------
const madrasahB = []
if (namaProv === 'Jawa Barat') {
  for (const kab of daftarKab) {
    for (const jenjang of ['MI', 'MTs']) {
      const html = await ambil(`${MJ}/search-madrasah/${slug(kab.nama)}/${jenjang.toLowerCase()}`)
      const baris = [...html.matchAll(/<tr data-key="[^"]*"[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => {
        const nama = teks(m[1].match(/class="row nm"[^>]*>([\s\S]*?)<\//)?.[1] || '')
        const kec = teks(m[1].match(/kec-col">([\s\S]*?)<\/td>/)?.[1] || '')
        const nsm = teks(m[1].match(/nsm-col">([\s\S]*?)<\/td>/)?.[1] || '')
        const st = teks(m[1].match(/class="st">([\s\S]*?)<\/td>/)?.[1] || '')
        return { nama, nsm: /^\d{12}$/.test(nsm) ? nsm : null, kecamatan: kec, status: /negeri/i.test(st) ? 'Negeri' : 'Swasta', jenjang, kab: kab.nama }
      })
      const target = Number(html.match(/"numberOfItems":(\d+)/)?.[1] || NaN)
      if (baris.length !== target) throw new Error(`madrasahjabar ${kab.nama} ${jenjang}: ${baris.length} baris, halaman menyebut ${target}`)
      madrasahB.push(...baris)
      console.log(`B ${kab.nama} ${jenjang}: ${baris.length}`)
    }
  }
  // Detail per NSM: desa/kelurahan + akreditasi. API dibatasi ketat, jadi satu per
  // satu dan hasilnya di-cache di folder temp agar panen ulang tidak mengulang.
  const fileCache = join(tmpdir(), 'darqia-spmb-nsm-cache.json')
  let cache = {}
  try { cache = JSON.parse(await readFile(fileCache, 'utf8')) } catch { /* cache baru */ }
  let n = 0
  for (const m of madrasahB.filter(m => m.nsm)) {
    if (!cache[m.nsm]) {
      cache[m.nsm] = (await ambil(`${MJ}/api/school-statistics/load-detail-madrasah?nsm=${m.nsm}`, true))?.data || {}
      if (++n % 25 === 0) { await writeFile(fileCache, JSON.stringify(cache)); console.log(`  detail NSM: ${n}`) }
      await jeda(400)
    }
    m.desa = cache[m.nsm].sub_district || null
    m.akreditasi = kosong((cache[m.nsm].accreditation || '').trim())
  }
  await writeFile(fileCache, JSON.stringify(cache))
} else {
  // Provinsi lain: GIS Madrasah Kemenag. Daftar per provinsi, lalu detail per
  // madrasah (NSM, NPSN, desa, kecamatan, kota, akreditasi), di-cache di folder temp.
  const GIS = 'https://madrasah.kemenag.go.id/api-gis/api'
  const NAMA_GIS = { 'D.K.I. Jakarta': 'Daerah Khusus Ibukota Jakarta', 'D.I. Yogyakarta': 'Daerah Istimewa Yogyakarta' }
  const daftar = await ambil(`${GIS}/madrasah/list?sw_lat=-11&sw_lng=94&ne_lat=6&ne_lng=141&type=MI,MTs&province=${encodeURIComponent(NAMA_GIS[namaProv] || namaProv)}`, true)
  if (!Array.isArray(daftar) || !daftar.length) throw new Error(`GIS Madrasah: daftar ${namaProv} kosong`)
  // 'Kab. Adm. Kep. Seribu' / 'KOTA ADM. JAKARTA BARAT' / 'TANGERANG' (= kabupaten) -> kunci seragam
  const normKab = s => huruf(s.toUpperCase().replace(/^KAB(UPATEN)?\.?\s*/, '').replace(/\bADM\.?\s*/g, '').replace(/\bKEP\.\s*/g, 'KEPULAUAN '))
  const kabKu = new Map(daftarKab.map(k => [normKab(k.nama), k.nama]))
  const fileCache = join(tmpdir(), 'darqia-spmb-gis-cache.json')
  let cache = {}
  try { cache = JSON.parse(await readFile(fileCache, 'utf8')) } catch { /* cache baru */ }
  let n = 0
  for (const m of daftar) {
    if (!cache[m.id]) {
      cache[m.id] = await ambil(`${GIS}/madrasah/${m.id}`, true)
      if (++n % 50 === 0) { await writeFile(fileCache, JSON.stringify(cache)); console.log(`  detail GIS: ${n}/${daftar.length}`) }
      await jeda(250)
    }
    const d = cache[m.id]
    const kab = kabKu.get(normKab(d.city || ''))
    if (!kab) continue
    madrasahB.push({
      nama: d.name, nsm: /^\d{12}$/.test(d.statistic_num || '') ? d.statistic_num : null, npsn: /^\d{8}$/.test(d.npsn || '') ? d.npsn : null,
      kecamatan: judul(d.district || ''), desa: d.sub_district || null, alamat: kosong((d.address || '').trim()),
      status: d.status === 'Negeri' ? 'Negeri' : 'Swasta', jenjang: d.type === 'MTs' ? 'MTs' : 'MI', kab,
      akreditasi: kosong((d.akreditasi || '').trim())
    })
  }
  await writeFile(fileCache, JSON.stringify(cache))
  for (const kab of daftarKab) console.log(`B ${kab.nama}: MI ${madrasahB.filter(b => b.kab === kab.nama && b.jenjang === 'MI').length}, MTs ${madrasahB.filter(b => b.kab === kab.nama && b.jenjang === 'MTs').length}`)
}

// ---------- JOIN madrasah ----------
const kunciKec = (kab, kec, nama) => `${kab}|${huruf(kec)}|${normNama(nama)}`
const madA = sekolahA.filter(s => s.jenjang === 'MI' || s.jenjang === 'MTs')
const petaA = new Map()
for (const s of madA) {
  const k = kunciKec(s.kabupaten_kota, s.kecamatan, s.nama) + '|' + s.jenjang
  petaA.set(k, petaA.has(k) ? null : s) // null = nama kembar, tidak dijoin otomatis
}
const terpakai = new Set()
const cocok = [], cocokNpsn = [], lintasKec = [], tidakCocokB = []
// NPSN + alamat jalan dari A; NSM, desa/kelurahan & akreditasi dari B (brief Tahap 1).
const gabung = (a, b) => {
  a.nsm = b.nsm; a.akreditasi = b.akreditasi ?? null; a.sumber = 'gabungan-kemdikdasmen-emis'
  if (b.desa) a.desa_kelurahan = judul(b.desa)
  terpakai.add(a)
}
const sisaB = []
// Join paling pasti: NPSN yang sama (GIS Kemenag menyertakan NPSN).
const aPerNpsn = new Map(madA.map(a => [a.npsn, a]))
for (const b of madrasahB) {
  const a = b.npsn && aPerNpsn.get(b.npsn)
  if (a && !terpakai.has(a)) { gabung(a, b); cocokNpsn.push(b); continue }
  const a2 = petaA.get(kunciKec(b.kab, b.kecamatan, b.nama) + '|' + b.jenjang)
  if (a2 && !terpakai.has(a2)) { gabung(a2, b); cocok.push(b) } else sisaB.push(b)
}
// Lintas kecamatan: nama ternormalisasi UNIK di kab/kota yang sama pada kedua sumber.
const unikDi = (arr, fk) => { const c = new Map(); for (const x of arr) c.set(fk(x), (c.get(fk(x)) || 0) + 1); return c }
const hitA = unikDi(madA.filter(a => !terpakai.has(a)), a => `${a.kabupaten_kota}|${a.jenjang}|${normNama(a.nama)}`)
const hitB = unikDi(sisaB, b => `${b.kab}|${b.jenjang}|${normNama(b.nama)}`)
for (const b of sisaB) {
  const k = `${b.kab}|${b.jenjang}|${normNama(b.nama)}`
  const a = hitA.get(k) === 1 && hitB.get(k) === 1 ? madA.find(x => !terpakai.has(x) && `${x.kabupaten_kota}|${x.jenjang}|${normNama(x.nama)}` === k) : null
  if (a) { gabung(a, b); lintasKec.push({ b, kecA: a.kecamatan }) } else tidakCocokB.push(b)
}
// Madrasah yang hanya ada di Kemenag tetap disertakan (npsn dari GIS bila ada, selain itu null).
const hanyaB = tidakCocokB.map(b => ({
  nama: b.nama, npsn: b.npsn ?? null, nsm: b.nsm, jenjang: b.jenjang, status: b.status,
  alamat_jalan: b.alamat ?? null, desa_kelurahan: b.desa ? judul(b.desa) : null,
  kecamatan: b.kecamatan, kabupaten_kota: b.kab, provinsi: namaProv, akreditasi: b.akreditasi ?? null, sumber: 'kemenag'
}))
const tidakCocokA = madA.filter(a => !terpakai.has(a))

// ---------- Dedupe NPSN & simpan ----------
const semua = []
const npsnAda = new Set()
let kembarNpsn = 0
for (const s of [...sekolahA, ...hanyaB]) {
  if (s.npsn) { if (npsnAda.has(s.npsn)) { kembarNpsn++; continue } npsnAda.add(s.npsn) }
  semua.push(s)
}

await mkdir(DIR_ASET, { recursive: true })
await mkdir(DIR_DOK, { recursive: true })
const namaFile = `sekolah-${slug(namaProv)}.json`
let lama = []
try { lama = JSON.parse(await readFile(new URL(namaFile, DIR_ASET), 'utf8')) } catch { /* file baru */ }
const kabDipanen = new Set(daftarKab.map(k => k.nama))
const isi = [...lama.filter(s => !kabDipanen.has(s.kabupaten_kota)), ...semua]
  .sort((a, b) => a.kabupaten_kota.localeCompare(b.kabupaten_kota) || a.kecamatan.localeCompare(b.kecamatan) || a.jenjang.localeCompare(b.jenjang) || a.nama.localeCompare(b.nama))
await writeFile(new URL(namaFile, DIR_ASET), JSON.stringify(isi))

// Indeks jumlah per provinsi (dari seluruh file yang ada).
const indeks = {}
for (const f of (await readdir(DIR_ASET)).filter(f => /^sekolah-.+\.json$/.test(f))) {
  const rows = JSON.parse(await readFile(new URL(f, DIR_ASET), 'utf8'))
  const jml = { SD: 0, SMP: 0, MI: 0, MTs: 0 }
  for (const r of rows) jml[r.jenjang]++
  const mad = rows.filter(r => r.jenjang === 'MI' || r.jenjang === 'MTs')
  indeks[rows[0]?.provinsi || f] = {
    file: f, total: rows.length, ...jml,
    madrasah_ber_nsm_persen: mad.length ? +(100 * mad.filter(r => r.nsm).length / mad.length).toFixed(1) : null,
    kabupaten_kota: [...new Set(rows.map(r => r.kabupaten_kota))].sort()
  }
}
await writeFile(new URL('indeks.json', DIR_ASET), JSON.stringify(indeks, null, 1))

const KOLOM = ['nama', 'npsn', 'nsm', 'jenjang', 'status', 'alamat_jalan', 'desa_kelurahan', 'kecamatan', 'kabupaten_kota', 'provinsi', 'akreditasi', 'sumber']
const csv = [KOLOM.join(','), ...isi.map(r => KOLOM.map(k => r[k] == null ? '' : `"${String(r[k]).replace(/"/g, '""')}"`).join(','))].join('\n')
await writeFile(new URL(namaFile.replace(/\.json$/, '.csv'), DIR_DOK), csv)

// ---------- Laporan ----------
const tgl = new Date().toISOString().slice(0, 10)
// Pembanding: api-sekolah-indonesia (snapshot lama Kemdikdasmen) dan jumlah daftar Kemenag.
const totalApi = async (j, kode) => {
  try { return (await ambil(`https://api-sekolah-indonesia.vercel.app/sekolah/${j}?kab_kota=${kode}&page=1&perPage=1`, true)).total_data ?? '-' } catch { return '-' }
}
const tabel = ['| Kab/Kota | SD | SMP | SD+SMP | SD+SMP di API lama | MI | MTs | MI / MTs di daftar Kemenag | MI/MTs ber-NSM |', '|---|---|---|---|---|---|---|---|---|']
for (const kab of daftarKab) {
  const r = semua.filter(s => s.kabupaten_kota === kab.nama)
  const j = t => r.filter(s => s.jenjang === t).length
  const mad = r.filter(s => s.jenjang === 'MI' || s.jenjang === 'MTs')
  const api = [await totalApi('sd', kab.kode), await totalApi('smp', kab.kode)]
  const b = t => madrasahB.filter(m => m.kab === kab.nama && m.jenjang === t).length
  tabel.push(`| ${kab.nama} | ${j('SD')} | ${j('SMP')} | ${j('SD') + j('SMP')} | ${api.join(' + ')} | ${j('MI')} | ${j('MTs')} | ${b('MI')} / ${b('MTs')} | ${mad.filter(s => s.nsm).length}/${mad.length} |`)
}
const daftar = (arr, f) => arr.length ? arr.map(f).join('\n') : '- (tidak ada)'
const laporan = `# Laporan panen data sekolah — ${namaProv}${KODE_KAB.length ? ' (' + daftarKab.map(k => k.nama).join(', ') + ')' : ''}

Tanggal snapshot: ${tgl}
Sumber A: Kemdikdasmen (${REF}) — SD, SMP, MI, MTs jalur formal, semua status.
Sumber B: ${namaProv === 'Jawa Barat' ? 'Kanwil Kemenag Jawa Barat (madrasahjabar.id) + detail per NSM' : 'GIS Madrasah Kemenag (madrasah.kemenag.go.id/gis) + detail per madrasah'}

## Jumlah per jenjang
${tabel.join('\n')}

Catatan:
- SD/SMP diambil dari daftar terkini Kemdikdasmen. Kolom "API lama" = api-sekolah-indonesia.vercel.app,
  snapshot lama yang belum memuat sekolah ber-NPSN baru dan masih memuat sekolah yang sudah tidak terdaftar.
- Jumlah MI/MTs = madrasah Sumber A (ber-NPSN) + madrasah yang hanya ada di Sumber B (npsn dari Kemenag bila ada, selain itu null).

## Join madrasah (A × B)
- Madrasah Sumber A: ${madA.length}
- Madrasah Sumber B: ${madrasahB.length}
- Cocok NPSN sama: ${cocokNpsn.length}
- Cocok kab/kota + kecamatan + nama: ${cocok.length}
- Cocok lintas kecamatan (nama unik di kab/kota yang sama di kedua sumber): ${lintasKec.length}
- Match rate (terhadap B): ${madrasahB.length ? (100 * (cocokNpsn.length + cocok.length + lintasKec.length) / madrasahB.length).toFixed(1) : '-'}%
- NPSN kembar dibuang (dedupe): ${kembarNpsn}

### Cocok lintas kecamatan
${daftar(lintasKec, x => `- ${x.b.nama} (${x.b.jenjang}, NSM ${x.b.nsm}) — Kemenag: Kec. ${x.b.kecamatan}, Kemdikdasmen: Kec. ${x.kecA}`)}

### Hanya di Sumber B (Kemenag) — disertakan dengan npsn = null
${daftar(tidakCocokB, b => `- ${b.nama} (${b.jenjang}, NSM ${b.nsm ?? '-'}) — Kec. ${b.kecamatan}, ${b.kab}`)}

### Hanya di Sumber A (Kemdikdasmen) — nsm = null
${daftar(tidakCocokA, a => `- ${a.nama} (${a.jenjang}, NPSN ${a.npsn}) — Kec. ${a.kecamatan}, ${a.kabupaten_kota}`)}
`
const namaLaporan = `laporan-${slug(namaProv)}${KODE_KAB.length ? '-' + daftarKab.map(k => slug(k.nama)).join('-') : ''}.md`
await writeFile(new URL(namaLaporan, DIR_DOK), laporan)
console.log(tabel.join('\n'))
console.log(`Join: A=${madA.length} B=${madrasahB.length} npsn=${cocokNpsn.length} cocok=${cocok.length} lintasKec=${lintasKec.length} hanyaB=${tidakCocokB.length} hanyaA=${tidakCocokA.length} kembarNPSN=${kembarNpsn}`)
console.log(`Tersimpan: ${namaFile} (${isi.length} baris), docs/SPMB/data/${namaLaporan}`)
