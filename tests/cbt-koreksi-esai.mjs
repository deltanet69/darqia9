// Tes izin koreksi esai per ujian (pengampu) — jalankan: node tests/cbt-koreksi-esai.mjs
import assert from 'node:assert/strict'
import { bolehKoreksiUjianMurni } from '../app/utils/cbtKoreksiEsai.ts'
import { RBAC_SEED_IZIN } from '../app/composables/rbacCore.ts'

const dasar = {
  izinUbah: false,
  guruId: 'g1',
  exam: { classId: 'k1', subjectId: 's1', questionBankId: 'b1' },
  jadwal: [{ class_id: 'k1', subject_id: 's1', teacher_id: 'g2' }],
  waliKelasIds: [],
  bank: [{ id: 'b1', ownerTeacherId: 'g2' }]
}
// Bukan pengampu, bukan pemilik bank, tanpa izin global -> tidak boleh.
assert.equal(bolehKoreksiUjianMurni(dasar), false)
// Pengampu jadwal kelas+mapel itu -> boleh walau izin global ubah=false.
assert.equal(bolehKoreksiUjianMurni({ ...dasar, jadwal: [{ class_id: 'k1', subject_id: 's1', teacher_id: 'g1' }] }), true)
// Pengampu mapel lain di kelas sama -> tidak.
assert.equal(bolehKoreksiUjianMurni({ ...dasar, jadwal: [{ class_id: 'k1', subject_id: 's9', teacher_id: 'g1' }] }), false)
// Wali rombel ujian (mapel terjadwal di kelasnya) -> boleh.
assert.equal(bolehKoreksiUjianMurni({ ...dasar, waliKelasIds: ['k1'] }), true)
// Wali rombel lain -> tidak.
assert.equal(bolehKoreksiUjianMurni({ ...dasar, waliKelasIds: ['k9'] }), false)
// Pemilik bank soal ujian -> boleh (ujian tanpa jadwal pengampu tetap terkoreksi pemiliknya).
assert.equal(bolehKoreksiUjianMurni({ ...dasar, jadwal: [], bank: [{ id: 'b1', ownerTeacherId: 'g1' }] }), true)
// Izin global ubah (mis. Superadmin/operator) -> boleh tanpa kaitan pengampu.
assert.equal(bolehKoreksiUjianMurni({ ...dasar, izinUbah: true, guruId: null }), true)
// Akun tak tertaut guru + tanpa izin -> tidak, walau ada baris jadwal/bank.
assert.equal(bolehKoreksiUjianMurni({ ...dasar, guruId: null, jadwal: [{ class_id: 'k1', subject_id: 's1', teacher_id: null }], bank: [{ id: 'b1', ownerTeacherId: null }] }), false)

// Seed guru: lihat Nilai Siswa CBT & LMS (koreksi tetap gerbang pengampu/izin ubah di server).
for (const peran of ['wali_kelas', 'guru_pengajar']) {
  assert.equal(RBAC_SEED_IZIN[peran]['Manajemen CBT/results']?.lihat, true, `${peran} lihat results CBT`)
  assert.equal(RBAC_SEED_IZIN[peran]['LMS/results']?.lihat, true, `${peran} lihat results LMS`)
  assert.notEqual(RBAC_SEED_IZIN[peran]['Manajemen CBT/results']?.ubah, true, `${peran} tidak ubah global CBT`)
  assert.notEqual(RBAC_SEED_IZIN[peran]['LMS/results']?.ubah, true, `${peran} tidak ubah global LMS`)
}
console.log('cbt-koreksi-esai: pengampu/wali/pemilik bank/izin global + seed lulus')
