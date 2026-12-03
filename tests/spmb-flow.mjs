// Tes logika murni alur SPMB (server/utils/spmbFlow.ts).
// Jalankan: node --experimental-strip-types tests/spmb-flow.mjs
import assert from 'node:assert/strict'
import { renderTemplateFlow, rekomendasiFlow, ringkasRiwayatWa, nisBerikutnyaFlow, nisSementaraDariId } from '../server/utils/spmbFlow.ts'

let lolos = 0
const cek = (nama, fn) => { fn(); lolos++; console.log(`  ok - ${nama}`) }

const reg = { id: 'SPMB27-SMK-AB12', jenjang: 'SMK IT Attaqwa 9', jurusan: 'TKJ', s_nama: 'Ali', o_nama: 'Pak Budi', o_hp: '0812', status: 'x' }

cek('renderTemplateFlow mengisi semua 10 tag', () => {
  const g = { gelombang: 1, label: 'G1', tes_at: '2027-01-10T01:00:00Z', durasi_menit: 60, kkm: 70, wawancara_tgl: null, set_smp_id: null, set_smk_id: null, publikasi: false }
  const isi = '{nama_wali}|{nama_anak}|{no_pendaftaran}|{link_tes}|{link_hasil}|{jadwal_tes}|{jenjang}|{jurusan}|{skor_tes}|{link_kartu}'
  const [wali, anak, no, lt, lh, jadwal, jj, jur, skor, lk] = renderTemplateFlow(isi, reg, g, { skor: 85 }).split('|')
  assert.equal(wali, 'Pak Budi')
  assert.equal(anak, 'Ali')
  assert.equal(no, reg.id)
  assert.equal(lt, 'https://spmb.smkitattaqwa9.sch.id/tes/SPMB27-SMK-AB12')
  assert.equal(lh, 'https://spmb.smkitattaqwa9.sch.id/hasil/SPMB27-SMK-AB12')
  assert.match(jadwal, /Minggu, 10 Januari 2027 pukul 08\.00 WIB/)
  assert.equal(jj, 'SMK IT Attaqwa 9')
  assert.equal(jur, 'TKJ')
  assert.equal(skor, '85')
  assert.equal(lk, lh + '?lihat=kartu') // halaman hasil yang sama, menggulir ke kartu tes
})

cek('rekomendasiFlow: Lulus hanya bila tes >= KKM dan rata-rata wawancara >= 60', () => {
  const sel = s => ({ skor: s, skor_quran: s, skor_siswa: s })
  assert.equal(rekomendasiFlow({ skor: 70 }, sel(60), 70), 'Lulus')
  assert.equal(rekomendasiFlow({ skor: 69 }, sel(90), 70), 'Tidak Lulus')
  assert.equal(rekomendasiFlow({ skor: 90 }, sel(59), 70), 'Tidak Lulus')
  assert.equal(rekomendasiFlow(null, sel(90), 70), 'Belum Lengkap')
  assert.equal(rekomendasiFlow({ skor: 90 }, { skor: null, skor_quran: 80, skor_siswa: 80 }, 70), 'Belum Lengkap')
})

cek('ringkasRiwayatWa: hanya yang terkirim, total per jenis, terakhir = terbaru', () => {
  // Urutan masuk: terbaru dulu (order dibuat_at desc), sama seperti query endpoint.
  const rows = [
    { reg_id: 'A', status: 'Pengingat Jadwal Tes', keadaan: 'antre', dibuat_at: '2027-01-05T00:00:00Z', terkirim_at: null },
    { reg_id: 'A', status: 'Pengingat Jadwal Tes', keadaan: 'terkirim', dibuat_at: '2027-01-04T00:00:00Z', terkirim_at: '2027-01-04T01:00:00Z' },
    { reg_id: 'A', status: 'Pengingat Jadwal Tes', keadaan: 'terkirim', dibuat_at: '2027-01-03T00:00:00Z', terkirim_at: '2027-01-03T01:00:00Z' },
    { reg_id: 'A', status: 'Kirim Link Tes', keadaan: 'gagal', dibuat_at: '2027-01-02T00:00:00Z', terkirim_at: null },
    { reg_id: 'B', status: 'Hasil Tes — Lulus', keadaan: 'terkirim', dibuat_at: '2027-01-06T00:00:00Z', terkirim_at: '2027-01-06T01:00:00Z' }
  ]
  const r = ringkasRiwayatWa(rows)
  assert.deepEqual(r.A, {
    total: 2, terakhirLabel: 'Pengingat Jadwal Tes', terakhirWaktu: '2027-01-04T01:00:00Z',
    pengingat: 2, hasilTerkirim: false, perJenis: { 'Pengingat Jadwal Tes': 2 }
  })
  assert.equal(r.B.hasilTerkirim, true)
  assert.deepEqual(r.B.perJenis, { 'Hasil Tes — Lulus': 1 })
})

cek('nisBerikutnyaFlow: mulai 27001xx/27002xx, lanjut dari NIS terbesar sejenjang pola 2700xxx', () => {
  assert.equal(nisBerikutnyaFlow([], 'SMK'), '2700101')
  assert.equal(nisBerikutnyaFlow([], 'SMP'), '2700201')
  const ada = [
    { jenjang: 'SMK', nis: '2700105' },
    { jenjang: 'SMK', nis: '99999999' }, // pola lain (NIS lama/manual) diabaikan
    { jenjang: 'SMK', nis: '2600150' },
    { jenjang: 'SMP', nis: '2700230' },
    { jenjang: 'SMK', nis: null }
  ]
  assert.equal(nisBerikutnyaFlow(ada, 'SMK'), '2700106')
  assert.equal(nisBerikutnyaFlow(ada, 'SMP'), '2700231')
  // Lebih dari 99 siswa SMK tetap urut, tapi NIS-nya masuk deret 27002xx yang sama dengan SMP.
  // Aman di DB hanya karena unique index-nya (grade, nis), bukan karena deret NIS terpisah.
  assert.equal(nisBerikutnyaFlow([{ jenjang: 'SMK', nis: '2700199' }], 'SMK'), '2700200')
  assert.equal(nisBerikutnyaFlow([{ jenjang: 'SMK', nis: '2700200' }], 'SMK'), '2700201')
})

cek('nisSementaraDariId: ID pendaftaran tanpa tanda baca, unik per pendaftaran', () => {
  assert.equal(nisSementaraDariId('SPMB27-SMP-AB12CD'), 'SPMB27SMPAB12CD')
  assert.notEqual(nisSementaraDariId('SPMB27-SMP-AB12CD'), nisSementaraDariId('SPMB27-SMK-AB12CD'))
  assert.equal(nisSementaraDariId(''), '')
})

console.log(`\n${lolos} tes lolos.`)
