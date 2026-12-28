// Tes logika murni panel "Tes & Kelulusan" SPMB (app/utils/spmbFlowCore.ts).
// Jalankan: node --experimental-strip-types tests/spmb-flow-core.mjs
import assert from 'node:assert/strict'
import {
  BERKAS_WAJIB, daftarBerkas, jumlahBerkas, sudahBayar,
  rekomendasiKelulusan, rataWawancara, pilihCepat, ringkasanAlur,
  nomorGelombangBaru, estimasiKirimWa, isiYangKurang, sudahDikabariHasil, KKM_BAWAAN_TES, batasLulusTes, cocokPencarianSpmb, jadwalKartu, dalamJamKirim, pesanAntrean,
  SPMB_MAPEL, kelompokMapel, soalPerMapel, catatanKeadaanPenempatan,
  FUNGSI_WA, fungsiWaDariLabel, labelSumberWa, penjelasanGalatWa, slugWa
} from '../app/utils/spmbFlowCore.ts'

let lolos = 0
const cek = (nama, fn) => { fn(); lolos++; console.log(`  ok - ${nama}`) }

cek('BERKAS_WAJIB berisi 5 berkas dengan label persis', () => {
  assert.deepEqual(BERKAS_WAJIB, [
    { kunci: 'kk', label: 'Kartu Keluarga' },
    { kunci: 'akta', label: 'Akta Kelahiran' },
    { kunci: 'ktp', label: 'KTP Orang Tua / Wali' },
    { kunci: 'ijazah', label: 'Ijazah / SKL' },
    { kunci: 'foto', label: 'Pas Foto' }
  ])
})

cek('daftarBerkas: dokumen null/undefined -> semua belum ada', () => {
  for (const d of [null, undefined, {}]) {
    const r = daftarBerkas(d)
    assert.equal(r.length, 5)
    assert.ok(r.every(b => b.ada === false))
  }
})

cek('daftarBerkas: ktp ada bila salah satu ktp/ktp_ayah/ktp_ibu/ktp_wali terisi', () => {
  for (const k of ['ktp', 'ktp_ayah', 'ktp_ibu', 'ktp_wali']) {
    const r = daftarBerkas({ [k]: 'path/x.jpg' })
    assert.equal(r.find(b => b.kunci === 'ktp').ada, true, k)
  }
  assert.equal(daftarBerkas({ ktp_ayah: '' }).find(b => b.kunci === 'ktp').ada, false)
  assert.equal(daftarBerkas({ ktp_ayah: '   ' }).find(b => b.kunci === 'ktp').ada, false)
})

cek('daftarBerkas: hanya kunci kunci/label/ada (tanpa path)', () => {
  const r = daftarBerkas({ kk: 'rahasia/kk.pdf', foto: 'rahasia/foto.jpg' })
  assert.deepEqual(Object.keys(r[0]).sort(), ['ada', 'kunci', 'label'])
  assert.equal(r.find(b => b.kunci === 'kk').ada, true)
  assert.equal(r.find(b => b.kunci === 'akta').ada, false)
  assert.ok(!JSON.stringify(r).includes('rahasia'))
})

cek('jumlahBerkas menghitung 0-5', () => {
  assert.equal(jumlahBerkas(null), 0)
  assert.equal(jumlahBerkas({ kk: 'a', akta: 'b', ktp_ibu: 'c' }), 3)
  assert.equal(jumlahBerkas({ kk: 'a', akta: 'b', ktp_wali: 'c', ijazah: 'd', foto: 'e' }), 5)
})

cek('sudahBayar: tidak peka huruf besar-kecil', () => {
  assert.equal(sudahBayar('Pembayaran terverifikasi'), true)
  assert.equal(sudahBayar('Pembayaran Terverifikasi'), true)
  assert.equal(sudahBayar('DITERIMA'), true)
  assert.equal(sudahBayar('Diterima'), true)
  assert.equal(sudahBayar('Menunggu verifikasi'), false)
  assert.equal(sudahBayar('Ditolak'), false)
  assert.equal(sudahBayar(''), false)
})

cek('rekomendasiKelulusan: Lulus / Tidak Lulus / Belum Lengkap', () => {
  const sel = s => ({ skor: s, skor_quran: s, skor_siswa: s })
  assert.equal(rekomendasiKelulusan({ skor: 70 }, sel(60), 70), 'Lulus')
  assert.equal(rekomendasiKelulusan({ skor: 69 }, sel(90), 70), 'Tidak Lulus')
  assert.equal(rekomendasiKelulusan({ skor: 90 }, sel(59), 70), 'Tidak Lulus')
  // rata-rata (40 + 70 + 70) / 3 = 60
  assert.equal(rekomendasiKelulusan({ skor: 90 }, { skor: 40, skor_quran: 70, skor_siswa: 70 }, 70), 'Lulus')
  assert.equal(rataWawancara({ skor: 80, skor_quran: 85, skor_siswa: 90 }), 85)
})

cek('rekomendasiKelulusan: Belum Lengkap (tes kosong / ada skor wawancara yang kosong)', () => {
  const lengkap = { skor: 80, skor_quran: 80, skor_siswa: 80 }
  assert.equal(rekomendasiKelulusan(null, lengkap, 70), 'Belum Lengkap')
  assert.equal(rekomendasiKelulusan(undefined, undefined, 70), 'Belum Lengkap')
  assert.equal(rekomendasiKelulusan({ skor: 90 }, null, 70), 'Belum Lengkap')
  assert.equal(rekomendasiKelulusan({ skor: 90 }, { ...lengkap, skor_quran: null }, 70), 'Belum Lengkap')
  assert.equal(rekomendasiKelulusan({ skor: 90 }, { skor: 80 }, 70), 'Belum Lengkap')
})

const baris = [
  { id: 'a', sudahTes: false, pengingat: 0, wawancaraSelesai: false },
  { id: 'b', sudahTes: false, pengingat: 2, wawancaraSelesai: false },
  { id: 'c', sudahTes: true, pengingat: 1, wawancaraSelesai: false },
  { id: 'd', sudahTes: true, pengingat: 0, wawancaraSelesai: true }
]

cek('pilihCepat: semua / kosong', () => {
  assert.deepEqual(pilihCepat(baris, 'semua'), ['a', 'b', 'c', 'd'])
  assert.deepEqual(pilihCepat(baris, 'kosong'), [])
  assert.deepEqual(pilihCepat([], 'semua'), [])
})

cek('pilihCepat: belumtes / diingatkan / belumwawancara', () => {
  assert.deepEqual(pilihCepat(baris, 'belumtes'), ['a', 'b'])
  assert.deepEqual(pilihCepat(baris, 'diingatkan'), ['b'])
  assert.deepEqual(pilihCepat(baris, 'belumwawancara'), ['a', 'b', 'c'])
})

cek('pilihCepat: pendaftar ditolak tidak ikut pilihan cepat apa pun', () => {
  const dgTolak = [
    ...baris.map(b => ({ ...b, ditolak: false })),
    { id: 'x', sudahTes: false, pengingat: 2, wawancaraSelesai: false, ditolak: true }
  ]
  assert.deepEqual(pilihCepat(dgTolak, 'semua'), ['a', 'b', 'c', 'd'])
  assert.deepEqual(pilihCepat(dgTolak, 'belumtes'), ['a', 'b'])
  assert.deepEqual(pilihCepat(dgTolak, 'diingatkan'), ['b'])
  assert.deepEqual(pilihCepat(dgTolak, 'belumwawancara'), ['a', 'b', 'c'])
  assert.deepEqual(pilihCepat(dgTolak, 'kosong'), [])
})

cek('sudahDikabariHasil: cocokkan label riwayat dengan keputusan SAAT INI', () => {
  const lulus = { 'Hasil Tes — Lulus': 1 }
  assert.equal(sudahDikabariHasil('Lulus', lulus), true)
  assert.equal(sudahDikabariHasil('Tidak Lulus', lulus), false) // keputusan berubah -> perlu kabar baru
  assert.equal(sudahDikabariHasil('Tidak Lulus', { 'Hasil Tes — Tidak Lulus': 2 }), true)
  assert.equal(sudahDikabariHasil('Lulus', { 'Hasil Tes — Tidak Lulus': 1 }), false)
  assert.equal(sudahDikabariHasil('Lulus', undefined), false)
  assert.equal(sudahDikabariHasil('Cadangan', lulus), false)
  assert.equal(sudahDikabariHasil('Belum Diputuskan', {}), false)
})

cek('ringkasanAlur: hitung per tahap', () => {
  const r = ringkasanAlur([
    { berkas: 5, sudahTes: true, wawancaraSelesai: true, keputusan: 'Lulus', ditempatkan: true },
    { berkas: 5, sudahTes: true, wawancaraSelesai: true, keputusan: 'Lulus', ditempatkan: false },
    { berkas: 4, sudahTes: true, wawancaraSelesai: false, keputusan: 'Belum Diputuskan', ditempatkan: false },
    { berkas: 0, sudahTes: false, wawancaraSelesai: false, keputusan: 'Tidak Lulus', ditempatkan: true }
  ])
  assert.deepEqual(r, { total: 4, berkasLengkap: 2, sudahTes: 3, sudahWawancara: 2, lulus: 2, belumDiputuskan: 1, ditempatkan: 1 })
})

cek('ringkasanAlur: daftar kosong -> semua nol', () => {
  assert.deepEqual(ringkasanAlur([]), { total: 0, berkasLengkap: 0, sudahTes: 0, sudahWawancara: 0, lulus: 0, belumDiputuskan: 0, ditempatkan: 0 })
})

cek('nomorGelombangBaru: maks + 1, kosong -> 1, mentok 20 -> null', () => {
  assert.equal(nomorGelombangBaru([]), 1)
  assert.equal(nomorGelombangBaru([{ gelombang: 1 }, { gelombang: 3 }]), 4)
  assert.equal(nomorGelombangBaru([{ gelombang: 20 }]), null)
})

cek('estimasiKirimWa: n x 22,5 detik dalam teks awam', () => {
  assert.equal(estimasiKirimWa(0), '')
  assert.equal(estimasiKirimWa(1), 'sekitar 23 detik')
  assert.equal(estimasiKirimWa(4), 'sekitar 1 menit 30 detik')
  assert.equal(estimasiKirimWa(8), 'sekitar 3 menit')
})

cek('isiYangKurang: tambah yang kurang, tidak menimpa isian yang ada', () => {
  const ada = { a: { skor: '77' } }
  const r = isiYangKurang(ada, ['a', 'b'], id => ({ skor: 'baru-' + id }))
  assert.deepEqual(r, { a: { skor: '77' }, b: { skor: 'baru-b' } })
  assert.equal(r.a, ada.a)
  assert.equal(ada.b, undefined)
})

cek('isiYangKurang: tidak ada yang kurang -> objek yang sama', () => {
  const ada = { a: 1 }
  assert.equal(isiYangKurang(ada, ['a'], () => 2), ada)
  assert.equal(isiYangKurang(ada, [], () => 2), ada)
})

cek('jadwalKartu: hari, tanggal, jam WIB pasti dari tes_at (UTC)', () => {
  // 2026-12-14 01:00 UTC = Senin 14 Desember 2026 08.00 WIB
  assert.deepEqual(jadwalKartu('2026-12-14T01:00:00Z', 60), {
    hari: 'Senin', tanggal: '14 Desember 2026', jam: '08.00 WIB', selesai: '09.00 WIB', durasi: 60
  })
  // lewat tengah malam WIB: 17:30 UTC = 00.30 WIB hari berikutnya
  const t = jadwalKartu('2027-01-16T17:30:00Z', 90)
  assert.equal(t.hari, 'Minggu'); assert.equal(t.tanggal, '17 Januari 2027'); assert.equal(t.jam, '00.30 WIB'); assert.equal(t.selesai, '02.00 WIB')
})

cek('jadwalKartu: belum diatur / tidak valid -> null', () => {
  assert.equal(jadwalKartu(null, 60), null)
  assert.equal(jadwalKartu('bukan-tanggal', 60), null)
})

cek('dalamJamKirim: 06.00-20.59 WIB boleh, di luar itu menunggu', () => {
  assert.equal(dalamJamKirim(new Date('2026-12-14T23:00:00Z')), true)  // 06.00 WIB
  assert.equal(dalamJamKirim(new Date('2026-12-14T13:59:00Z')), true)  // 20.59 WIB
  assert.equal(dalamJamKirim(new Date('2026-12-14T14:00:00Z')), false) // 21.00 WIB
  assert.equal(dalamJamKirim(new Date('2026-12-14T22:59:00Z')), false) // 05.59 WIB
})

cek('pesanAntrean: jujur soal antre, gagal, tanpa nomor, dan di luar jam kirim', () => {
  const siang = new Date('2026-12-14T05:00:00Z')
  const malam = new Date('2026-12-14T16:00:00Z')
  const ok = pesanAntrean({ diantrikan: 3, sudahAntre: 0, tanpaNomor: 0, gagal: 0 }, siang)
  assert.match(ok, /3 pesan masuk antrean/); assert.match(ok, /otomatis/); assert.doesNotMatch(ok, /menunggu jam/)
  assert.match(pesanAntrean({ diantrikan: 2, tanpaNomor: 1 }, siang), /1 tanpa nomor WA valid/)
  assert.match(pesanAntrean({ diantrikan: 2, gagal: 1 }, siang), /1 gagal dimasukkan/)
  assert.match(pesanAntrean({ diantrikan: 2 }, malam), /menunggu jam kirim 06\.00/)
  assert.match(pesanAntrean({ diantrikan: 0, gagal: 2 }, siang), /^Tidak ada pesan yang masuk antrean/)
  assert.match(pesanAntrean({ diantrikan: 0, sudahAntre: 2 }, siang), /sudah ada di antrean/)
})

cek('batasLulusTes: persis KKM gelombang, skor pas KKM lulus', () => {
  assert.equal(batasLulusTes(50), 50)
  assert.equal(batasLulusTes(70), 70)
  assert.equal(batasLulusTes(0), 0)
  assert.equal(batasLulusTes(80), 80)
  assert.equal(batasLulusTes(120), 100)
  // Gelombang belum punya KKM: pakai angka bawaan, bukan 0.
  assert.equal(KKM_BAWAAN_TES, 75)
  assert.equal(batasLulusTes(undefined), 75)
  assert.equal(batasLulusTes(null), 75)
})

cek('FUNGSI_WA: tujuh fungsi urut preview', () => {
  assert.deepEqual(FUNGSI_WA.map(f => f.id), ['pendaftaran', 'status', 'tes', 'hasil', 'akses', 'pembayaran', 'pengumuman'])
  assert.deepEqual(FUNGSI_WA.map(f => f.nama), ['Pendaftaran', 'Status Pendaftaran', 'Tes & Wawancara', 'Hasil / Keputusan', 'Akses Portal Orang Tua', 'Pembayaran Tahap Awal', 'Pengumuman'])
})

cek('fungsiWaDariLabel: label log lama terpetakan ke fungsi + kunci', () => {
  assert.deepEqual(fungsiWaDariLabel('Bukti Pendaftaran SPMB Online'), { fungsi: 'pendaftaran', templateKunci: 'bukti_pendaftaran' })
  assert.deepEqual(fungsiWaDariLabel('Menunggu verifikasi'), { fungsi: 'status', templateKunci: 'status:menunggu-verifikasi' })
  assert.deepEqual(fungsiWaDariLabel('Pembayaran terverifikasi'), { fungsi: 'status', templateKunci: 'status:pembayaran-terverifikasi' })
  assert.deepEqual(fungsiWaDariLabel('Diterima'), { fungsi: 'status', templateKunci: 'status:diterima' })
  assert.deepEqual(fungsiWaDariLabel('Ditolak'), { fungsi: 'status', templateKunci: 'status:ditolak' })
  assert.deepEqual(fungsiWaDariLabel('Kirim Link Tes'), { fungsi: 'tes', templateKunci: 'linktes' })
  assert.deepEqual(fungsiWaDariLabel('Pengingat Jadwal Tes'), { fungsi: 'tes', templateKunci: 'pengingat' })
  assert.deepEqual(fungsiWaDariLabel('Hasil Tes — Lulus'), { fungsi: 'hasil', templateKunci: 'hasil_lulus' })
  assert.deepEqual(fungsiWaDariLabel('Hasil Tes — Tidak Lulus'), { fungsi: 'hasil', templateKunci: 'hasil_tidak' })
  assert.deepEqual(fungsiWaDariLabel('Akses Portal Orang Tua'), { fungsi: 'akses', templateKunci: 'akses_portal' })
  assert.deepEqual(fungsiWaDariLabel('Pengumuman Umum'), { fungsi: 'pengumuman', templateKunci: 'info' })
  assert.deepEqual(fungsiWaDariLabel('Pemberitahuan Penting'), { fungsi: 'pengumuman', templateKunci: 'alert' })
})

cek('fungsiWaDariLabel: kunci menang atas label; template manual masuk pengumuman', () => {
  assert.deepEqual(fungsiWaDariLabel('Nama Bebas Admin', 'linktes'), { fungsi: 'tes', templateKunci: 'linktes' })
  assert.deepEqual(fungsiWaDariLabel('Menunggu verifikasi', 'status:menunggu-verifikasi'), { fungsi: 'status', templateKunci: 'status:menunggu-verifikasi' })
  assert.deepEqual(fungsiWaDariLabel('Info Libur', '9f2c-uuid-template'), { fungsi: 'pengumuman', templateKunci: '9f2c-uuid-template' })
  assert.deepEqual(fungsiWaDariLabel('Info Libur Lebaran'), { fungsi: 'pengumuman', templateKunci: 'manual:info-libur-lebaran' })
  assert.equal(slugWa('Hasil Tes — Lulus!'), 'hasil-tes-lulus')
})

cek('labelSumberWa + penjelasanGalatWa: bahasa awam, galat mentah tidak bocor jadi penjelasan', () => {
  assert.equal(labelSumberWa('otomatis'), 'Otomatis')
  assert.equal(labelSumberWa('kirim-ulang'), 'Kirim ulang')
  assert.equal(labelSumberWa(null), '')
  assert.match(penjelasanGalatWa('WhatsApp reports recipient 628x@s.whatsapp.net is not registered'), /tidak terdaftar di WhatsApp/)
  assert.match(penjelasanGalatWa('An earlier request with this Idempotency-Key failed'), /Cek chat wali dulu/)
  assert.match(penjelasanGalatWa('Nomor WA wali tidak valid'), /Perbaiki nomor/)
  assert.match(penjelasanGalatWa(''), /tanpa keterangan/)
  assert.match(penjelasanGalatWa('ECONNRESET aneh'), /detail teknis/)
})

cek('cocokPencarianSpmb: nama/NISN/no pendaftaran/HP, tanda hubung dan kata majemuk', () => {
  const f = ['SPMB27-SMP-C7B4BT', 'Zilan Aqila Purwanto', '0012345678', 'Budi Santoso', '0812-3456-7890', 'TKJ', '']
  assert.equal(cocokPencarianSpmb('', f), true)
  assert.equal(cocokPencarianSpmb('zilan', f), true)
  assert.equal(cocokPencarianSpmb('aqila purwanto', f), true)
  assert.equal(cocokPencarianSpmb('c7b4', f), true)
  assert.equal(cocokPencarianSpmb('SPMB27 SMP', f), true)
  assert.equal(cocokPencarianSpmb('0012345', f), true)
  assert.equal(cocokPencarianSpmb('08123456', f), true)
  assert.equal(cocokPencarianSpmb('budi tkj', f), true)
  assert.equal(cocokPencarianSpmb('zilan budi', f), true)
  assert.equal(cocokPencarianSpmb('rahma', f), false)
  assert.equal(cocokPencarianSpmb('zilan rahma', f), false)
})


cek('catatanKeadaanPenempatan: kegagalan disebut apa adanya, bukan generik NISN', () => {
  assert.match(catatanKeadaanPenempatan([{ keadaan: 'gagal_buat_siswa' }]), /1 gagal dibuatkan data Siswa SPMB/)
  assert.match(catatanKeadaanPenempatan([{ keadaan: 'gagal_sinkron_pendaftaran' }]), /gagal disinkronkan/)
  assert.match(catatanKeadaanPenempatan([{ keadaan: 'belum_lulus' }, { keadaan: 'belum_lulus' }]), /2 belum berkeputusan Lulus/)
  assert.match(catatanKeadaanPenempatan([{ keadaan: 'tidak_ditemukan' }]), /tidak ditemukan/)
  assert.match(catatanKeadaanPenempatan([{ keadaan: 'sudah_ditempatkan' }]), /sudah tercatat sebelumnya/)
  assert.match(catatanKeadaanPenempatan([{ keadaan: 'diperbaiki_lanjutan' }]), /tautan lama diperbaiki/)
  assert.equal(catatanKeadaanPenempatan([{ keadaan: 'ditempatkan' }]), '')
  assert.equal(catatanKeadaanPenempatan([]), '')
})

console.log(`\n${lolos} tes lolos`)
