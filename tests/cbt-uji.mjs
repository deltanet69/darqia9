// Uji logika murni Uji Bank Soal — jalankan: node --experimental-strip-types tests/cbt-uji.mjs
import assert from 'node:assert/strict'
import { JUMLAH_BAWAAN, bacaOpsiUji, pilihSoalUji, ringkasUji, hostProduksi, tautanUji, teksLaporan, jumlahSoal, hasilLaporan, statusUjiBank } from '../app/utils/cbtUji.ts'

let lulus = 0
const cek = (nama, fn) => { fn(); lulus++; console.log('ok -', nama) }

const buat = (type, n, awal = 1) => Array.from({ length: n }, (_, i) => ({ id: `${type}${awal + i}`, type, number: awal + i }))
const bank = [...buat('Esai', 3), ...buat('PG', 6), ...buat('Interaktif', 2), ...buat('Isian', 2)]
const nol = { pg: 0, isian: 0, esai: 0, interaktif: 0 }
// pengacak deterministik: selalu 0 -> Fisher-Yates menukar ke indeks 0
const tetap = () => 0

cek('bawaan', () => {
  assert.deepEqual(JUMLAH_BAWAAN, { pg: 40, isian: 0, esai: 5, interaktif: 2 })
})
cek('berurutan: N pertama menurut number, urutan jenis PG-Isian-Esai-Interaktif', () => {
  const r = pilihSoalUji(bank, { acak: false, pg: 3, isian: 1, esai: 2, interaktif: 1 })
  assert.deepEqual(r, ['PG1', 'PG2', 'PG3', 'Isian1', 'Esai1', 'Esai2', 'Interaktif1'])
})
cek('dibatasi soal yang tersedia', () => {
  const r = pilihSoalUji(bank, { acak: false, pg: 40, isian: 5, esai: 5, interaktif: 5 })
  assert.equal(r.length, 13)
})
cek('acak: jumlah sesuai, tanpa duplikat, terurut number per jenis', () => {
  const r = pilihSoalUji(bank, { ...nol, acak: true, pg: 3 }, tetap)
  assert.equal(r.length, 3)
  assert.equal(new Set(r).size, 3)
  const nomor = r.map(id => Number(id.slice(2)))
  assert.deepEqual(nomor, [...nomor].sort((x, y) => x - y))
})
cek('acak memakai fungsi acak yang diberikan', () => {
  const a = pilihSoalUji(bank, { ...nol, acak: true, pg: 2 }, tetap)
  const b = pilihSoalUji(bank, { ...nol, acak: true, pg: 2 }, () => 0.999)
  assert.notDeepEqual(a, b)
  assert.deepEqual(pilihSoalUji(bank, { ...nol, acak: true, pg: 2 }, tetap), a)
})
cek('jumlah dipotong ke bilangan bulat 0..300; nol/negatif -> kosong', () => {
  assert.deepEqual(pilihSoalUji(bank, { ...nol, acak: false, pg: -4 }), [])
  assert.equal(pilihSoalUji(bank, { ...nol, acak: false, pg: 2.9 }).length, 2)
  assert.equal(pilihSoalUji(bank, { ...nol, acak: false, pg: 9999 }).length, 6)
})
cek('bacaOpsiUji: bawaan untuk input tidak valid', () => {
  assert.deepEqual(bacaOpsiUji(null), { acak: true, ...JUMLAH_BAWAAN })
  assert.deepEqual(bacaOpsiUji('x'), { acak: true, ...JUMLAH_BAWAAN })
  assert.deepEqual(bacaOpsiUji({ acak: 'ya', pg: 'abc', esai: -1, isian: 301, interaktif: NaN }), { acak: true, ...JUMLAH_BAWAAN })
})
cek('bacaOpsiUji: nilai valid dipakai (dibulatkan)', () => {
  assert.deepEqual(bacaOpsiUji({ acak: false, pg: 10, isian: 0, esai: 2.7, interaktif: 300 }), { acak: false, pg: 10, isian: 0, esai: 2, interaktif: 300 })
})
cek('total soal terpilih dibatasi 300 (urutan PG, Isian, Esai, Interaktif)', () => {
  const besar = [...buat('PG', 250), ...buat('Esai', 100, 1000)]
  const r = pilihSoalUji(besar, { acak: false, pg: 300, isian: 0, esai: 300, interaktif: 0 })
  assert.equal(r.length, 300)
  assert.equal(r.filter(id => id.startsWith('PG')).length, 250)
  assert.equal(r.filter(id => id.startsWith('Esai')).length, 50)
})
// 4 soal -> bobot 25; ambang benar = 12.5
const baris = (q, skor, jawaban = 'x', tipe = 'PG') => ({ q, nomor: 1, tipe, jawaban, skor })
cek('ringkasUji: soal otomatis saja', () => {
  const r = ringkasUji([baris('a', 25), baris('b', 0), baris('c', 25), baris('d', 0, null)], [], 25)
  assert.deepEqual(r.ringkasan, { total: 4, dijawab: 3, benar: 2, menunggu: 0, salah: 2, kosong: 1, nilai: 50 })
})
cek('ringkasUji: skor AI esai digabung (0..1 x bobot), sebagian bisa benar', () => {
  const s = [baris('a', 25), baris('e1', null, 'jwb', 'Esai'), baris('e2', null, 'jwb', 'Esai'), baris('d', 0, null)]
  const r = ringkasUji(s, [{ q: 'e1', skor: 0.8 }, { q: 'e2', skor: 0.4 }], 25)
  assert.equal(r.soal.find(x => x.q === 'e1').skor, 20)
  assert.equal(r.soal.find(x => x.q === 'e2').skor, 10)
  assert.deepEqual(r.ringkasan, { total: 4, dijawab: 3, benar: 2, menunggu: 0, salah: 2, kosong: 1, nilai: 55 })
})
cek('ringkasUji: esai yang AI-nya gagal tetap menunggu; skor AI di luar 0..1 dijepit', () => {
  const s = [baris('e1', null, 'j', 'Esai'), baris('e2', null, 'j', 'Esai')]
  const r = ringkasUji(s, [{ q: 'e2', skor: 7 }], 50)
  assert.equal(r.soal[0].skor, null)
  assert.equal(r.soal[1].skor, 50)
  assert.deepEqual(r.ringkasan, { total: 2, dijawab: 2, benar: 1, menunggu: 1, salah: 0, kosong: 0, nilai: 50 })
})
cek('ringkasUji: nilai 1 desimal maks 100; jawaban kosong ("" / []) dihitung kosong', () => {
  const r = ringkasUji([baris('a', 33.33), baris('b', 33.33), baris('c', 33.34, ''), baris('d', 0, [])], [], 33.33)
  assert.equal(r.ringkasan.nilai, 100)
  assert.equal(r.ringkasan.kosong, 2)
  assert.equal(ringkasUji([baris('a', 33.33)], [], 33.33).ringkasan.nilai, 33.3)
})
cek('ringkasUji: tanpa soal', () => {
  assert.deepEqual(ringkasUji([], [], 0).ringkasan, { total: 0, dijawab: 0, benar: 0, menunggu: 0, salah: 0, kosong: 0, nilai: 0 })
})

cek('hostProduksi: hanya domain sekolah dan subdomainnya', () => {
  assert.equal(hostProduksi('darqiaattaqwa.sch.id'), true)
  assert.equal(hostProduksi('admin.darqiaattaqwa.sch.id'), true)
  assert.equal(hostProduksi('localhost'), false)
  assert.equal(hostProduksi('x.vercel.app'), false)
  assert.equal(hostProduksi('evildarqiaattaqwa.sch.id'), false)
})
cek('tautanUji: produksi -> CBT dengan tiket; lainnya -> /cbt/uji', () => {
  assert.equal(tautanUji('admin.darqiaattaqwa.sch.id', 'u1', 'tk'), 'https://cbt.darqiaattaqwa.sch.id/?t=tk&uji=u1')
  assert.equal(tautanUji('localhost', 'u1'), '/cbt/uji?uji=u1')
  assert.equal(tautanUji('admin.darqiaattaqwa.sch.id', 'a b', 't&k'), 'https://cbt.darqiaattaqwa.sch.id/?t=t%26k&uji=a%20b')
})
cek('teksLaporan: ringkas, tanggal WIB, tanpa sesi -> kosong', () => {
  const s = { penguji: 'Bu Ani', dikumpulkan: '2026-03-01T17:30:00Z', acak: true, jumlah: 2, pelanggaran: 1, catatan: 'soal 2 ambigu',
    hasil: { ringkasan: { nilai: 50, benar: 1, salah: 1, kosong: 0, menunggu: 0 } },
    soal: [{ nomor: 1, tipe: 'PG', teks: 'A?', jawaban: 'B', kunci: 'B', skor: 50 }, { nomor: 2, tipe: 'PG', teks: 'C?', jawaban: 'A', kunci: 'D', skor: 0 }] }
  const t = teksLaporan('Matematika X', [s])
  assert.match(t, /Laporan Uji Bank Soal: Matematika X/)
  assert.match(t, /Bu Ani/)
  assert.match(t, /2 Mar 2026/)
  assert.match(t, /Nilai 50/)
  assert.match(t, /soal 2 ambigu/)
  assert.match(t, /2\. PG .*salah/)
  assert.equal(teksLaporan('X', []), '')
})

cek('teksLaporan: jumlah berupa objek jsonb tidak jadi [object Object]', () => {
  const s = { penguji: 'Pak Budi', dikumpulkan: '2026-03-01T01:00:00Z', acak: false, jumlah: { pg: 3, isian: 0, esai: 1, interaktif: 0 }, pelanggaran: 0, hasil: { ringkasan: {} },
    soal: [{ nomor: 1, tipe: 'PG', teks: 'a', jawaban: 'A', kunci: 'A', skor: 1 }] }
  assert.match(teksLaporan('X', [s]), /urut 1 soal/)
  assert.equal(jumlahSoal({ jumlah: { pg: 3, isian: 0, esai: 1, interaktif: 2 }, soal: [] }), 6)
  assert.equal(jumlahSoal({ jumlah: 7, soal: [] }), 7)
  assert.doesNotMatch(teksLaporan('X', [s]), /object/)
})

cek('hasilLaporan: hasil tersimpan datar dipetakan ke ringkasan tanpa soal', () => {
  const datar = { nilai: 50, benar: 1, salah: 1, kosong: 0, menunggu: 0, soal: [{ q: 'a' }] }
  assert.deepEqual(hasilLaporan(datar), { ringkasan: { nilai: 50, benar: 1, salah: 1, kosong: 0, menunggu: 0 } })
  assert.equal(hasilLaporan(null), null)
  const s = { penguji: 'X', dikumpulkan: null, acak: false, jumlah: 1, pelanggaran: 0, hasil: hasilLaporan(datar), soal: [] }
  assert.match(teksLaporan('J', [s]), /Nilai 50 \(benar 1, salah 1, kosong 0\)/)
})

cek('statusUjiBank: penguji per bank dan yang sudah mengumpulkan minimal satu sesi', () => {
  const baris = [
    { bank_id: 'b1', uji_bank_sesi: [{ dikumpulkan: '2026-12-01T00:00:00Z' }, { dikumpulkan: '2026-12-02T00:00:00Z' }] },
    { bank_id: 'b1', uji_bank_sesi: [{ dikumpulkan: null }] },
    { bank_id: 'b1', uji_bank_sesi: [] },
    { bank_id: 'b2', uji_bank_sesi: null }
  ]
  assert.deepEqual(statusUjiBank(baris), { b1: { penguji: 3, sudah: 1 }, b2: { penguji: 1, sudah: 0 } })
  assert.deepEqual(statusUjiBank([]), {})
})

console.log(`\n${lulus} uji lulus`)
