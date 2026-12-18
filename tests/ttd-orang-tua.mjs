// Tes Pilihan TTD Orang Tua rapor — jalankan: node tests/ttd-orang-tua.mjs
import assert from 'node:assert/strict'
import {
  normalisasiPilihanTtd, namaTercetakTtd, ayahSudahAlm, bolehUbahTtdOrangTua
} from '../app/utils/ttdOrangTua.ts'

// Default & nilai asing = Ayah (perilaku lama tidak berubah).
assert.equal(normalisasiPilihanTtd(undefined), 'ayah')
assert.equal(normalisasiPilihanTtd(null), 'ayah')
assert.equal(normalisasiPilihanTtd(''), 'ayah')
assert.equal(normalisasiPilihanTtd('aneh'), 'ayah')
assert.equal(normalisasiPilihanTtd('ibu'), 'ibu')
assert.equal(normalisasiPilihanTtd('wali'), 'wali')

const lengkap = { ayah: '(Alm) Budi Santoso', ibu: 'Siti Aminah', wali: 'Ahmad Fauzi' }
assert.deepEqual(namaTercetakTtd(lengkap, 'ayah'),
  { nama: '(Alm) Budi Santoso', dari: 'ayah', fallback: false })
assert.deepEqual(namaTercetakTtd(lengkap, 'ibu'),
  { nama: 'Siti Aminah', dari: 'ibu', fallback: false })
assert.deepEqual(namaTercetakTtd(lengkap, 'wali'),
  { nama: 'Ahmad Fauzi', dari: 'wali', fallback: false })

// Nama pilihan kosong: jatuh ayah -> ibu -> wali, ditandai fallback.
assert.deepEqual(namaTercetakTtd({ ayah: '', ibu: 'Maya Dewi', wali: 'Hj. Fatimah' }, 'ayah'),
  { nama: 'Maya Dewi', dari: 'ibu', fallback: true })
assert.deepEqual(namaTercetakTtd({ ayah: 'Dedi', ibu: '', wali: 'Paman' }, 'ibu'),
  { nama: 'Dedi', dari: 'ayah', fallback: true })
assert.deepEqual(namaTercetakTtd({ ayah: null, ibu: undefined, wali: 'Nenek' }, 'ayah'),
  { nama: 'Nenek', dari: 'wali', fallback: true })
assert.deepEqual(namaTercetakTtd({ ayah: '', ibu: '', wali: '' }, 'wali'),
  { nama: '', dari: 'wali', fallback: true })
// Spasi saja dianggap kosong.
assert.equal(namaTercetakTtd({ ayah: '  ', ibu: 'Ibu', wali: '' }, 'ayah').nama, 'Ibu')

// Deteksi (Alm): penanda kata utuh saja.
assert.equal(ayahSudahAlm('(Alm) Budi Santoso'), true)
assert.equal(ayahSudahAlm('Alm. Budi'), true)
assert.equal(ayahSudahAlm('Almarhum Joko'), true)
assert.equal(ayahSudahAlm('ALMARHUMAH Siti'), true)
assert.equal(ayahSudahAlm('Budi Almada'), false)
assert.equal(ayahSudahAlm('Budi Santoso'), false)
assert.equal(ayahSudahAlm(''), false)
assert.equal(ayahSudahAlm(null), false)

// Izin ganti: Superadmin + Admin TU; peran lain hanya bila penegakan RBAC mati.
assert.equal(bolehUbahTtdOrangTua({ adalahSuperadmin: true, kunciPeran: 'guru_pengajar', penegakanAktif: true }), true)
assert.equal(bolehUbahTtdOrangTua({ adalahSuperadmin: false, kunciPeran: 'staff_adm', penegakanAktif: true }), true)
assert.equal(bolehUbahTtdOrangTua({ adalahSuperadmin: false, kunciPeran: 'wali_kelas', penegakanAktif: true }), false)
assert.equal(bolehUbahTtdOrangTua({ adalahSuperadmin: false, kunciPeran: 'guru_pengajar', penegakanAktif: true }), false)
assert.equal(bolehUbahTtdOrangTua({ adalahSuperadmin: false, kunciPeran: 'wali_kelas', penegakanAktif: false }), true)

console.log('ttd-orang-tua: semua lulus')
