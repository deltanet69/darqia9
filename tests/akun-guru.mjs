// Uji pagar buat akun portal guru — jalankan: node tests/akun-guru.mjs
// Kasus 21 Des 2026: satu guru tidak bisa dibuatkan akun; dua pintu rusak
// (tombol Buat akun hanya lokal, password bawaan modal impor < 8 karakter).
// Syarat owner: akun guru lain yang sudah terhubung tidak boleh terganggu.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const baca = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
let lulus = 0
const cek = (nama, fn) => { fn(); lulus++; console.log('ok -', nama) }

const halamanGuru = baca('app/pages/adminV2/guru/index.vue')
const modalGuru = baca('app/components/adminV2/guru/GuruV2Modal.vue')
const modalImpor = baca('app/components/adminV2/sistem/UserImportModal.vue')
const apiUsers = baca('server/api/admin/users/index.post.ts')
const apiSync = baca('server/api/admin/teachers/sync-accounts.post.ts')

cek('password bawaan modal impor lolos validasi minimal 8', () => {
  const m = modalImpor.match(/const password = ref\('([^']+)'\)/)
  assert.ok(m, 'password bawaan tidak ditemukan')
  assert.ok(m[1].length >= 8, `password bawaan ${m[1].length} karakter < 8`)
  assert.ok(!modalImpor.includes("password.value = 'Darqia9'"))
})

cek('pesan hasil impor tampil di footer, bukan di bawah daftar', () => {
  const footer = modalImpor.indexOf('border-t border-[#E7EBF2] shrink-0')
  const pesan = modalImpor.indexOf('v-if="pesan"')
  assert.ok(footer !== -1 && pesan > footer, 'pesan harus sesudah footer dimulai')
})

cek('tombol Buat akun memanggil API, bukan menandai lokal', () => {
  assert.ok(halamanGuru.includes('syncTeacherAccounts(akunTarget.value, akunPassword.value)'))
  assert.ok(!halamanGuru.includes('target.isUserSynced = true'))
  assert.ok(!halamanGuru.includes('staff.isUserSynced = true'))
})

cek('hanya guru belum terhubung yang jadi target buat akun', () => {
  assert.ok(halamanGuru.includes('targets.filter(s => !s.isUserSynced)'))
})

cek('checkbox form guru bukan bukti akun terhubung', () => {
  assert.ok(modalGuru.includes('isUserSynced: formData.value.isUserSynced'))
  assert.ok(!modalGuru.includes('syncUserAccount.value || formData.value.isUserSynced'))
})

cek('endpoint pengguna menolak guru yang sudah punya akun sebelum membuat akun', () => {
  const pagar = apiUsers.indexOf('if (guru.user_id)')
  const buat = apiUsers.indexOf('auth.admin.createUser')
  assert.ok(pagar !== -1 && buat !== -1 && pagar < buat)
  assert.ok(apiUsers.includes("statusMessage: 'Guru ini sudah punya akun portal.'"))
})

cek('tautan guru hanya ditulis bila masih kosong, profil ikut ditulis', () => {
  assert.ok(apiUsers.includes(".is('user_id', null)"))
  assert.ok(apiUsers.includes("from('profiles').upsert"))
})

cek('sinkron akun melewati guru terhubung dan akun milik guru lain', () => {
  assert.ok(apiSync.includes('if (guru.user_id)'))
  assert.ok(apiSync.includes('pemilik.id !== guru.id'))
  // Akun lama: profil/peran tidak ditimpa, kata sandi tidak disentuh.
  assert.ok(apiSync.includes('baru\n      ? await supabase.from(\'profiles\')'))
})

console.log(`\n${lulus} uji lulus`)
