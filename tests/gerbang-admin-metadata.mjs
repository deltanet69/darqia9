// Tes lubang otorisasi metadata akun — jalankan:
// node --experimental-strip-types tests/gerbang-admin-metadata.mjs
// Kasus audit 13 Des 2026: user_metadata bisa diedit pemilik akun sendiri,
// jadi user_metadata.role='admin' tidak boleh membuka gerbang admin mana pun.
// Role resmi hanya app_metadata.role (diisi server/admin).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { roleResmiAkun, adalahAdminMetadata } from '../app/utils/roleMetadata.ts'

const baca = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
let lulus = 0
const cek = (nama, fn) => { fn(); lulus++; console.log('ok -', nama) }

cek('user_metadata.role=admin DITOLAK (label tulisan sendiri)', () => {
  const siswa = { email: 'siswa@example.com', user_metadata: { role: 'admin' }, app_metadata: {} }
  assert.equal(roleResmiAkun(siswa), '')
  assert.equal(adalahAdminMetadata(siswa), false)
})

cek('user_metadata.role=superadmin DITOLAK walau app_metadata kosong', () => {
  assert.equal(adalahAdminMetadata({ user_metadata: { role: 'superadmin' } }), false)
  assert.equal(adalahAdminMetadata({ user_metadata: { role: 'super_admin' }, app_metadata: { provider: 'google' } }), false)
})

cek('app_metadata.role=admin DITERIMA (stempel resmi server)', () => {
  assert.equal(adalahAdminMetadata({ app_metadata: { role: 'admin' } }), true)
  assert.equal(adalahAdminMetadata({ app_metadata: { role: 'SuperAdmin' } }), true)
  assert.equal(adalahAdminMetadata({ app_metadata: { role: ' super_admin ' } }), true)
})

cek('app_metadata menang atas user_metadata yang bertentangan', () => {
  const akun = { app_metadata: { role: 'guru' }, user_metadata: { role: 'admin' } }
  assert.equal(roleResmiAkun(akun), 'guru')
  assert.equal(adalahAdminMetadata(akun), false)
})

cek('tanpa role resmi = bukan admin (fail-closed)', () => {
  assert.equal(adalahAdminMetadata({}), false)
  assert.equal(adalahAdminMetadata(null), false)
  assert.equal(adalahAdminMetadata(undefined), false)
  assert.equal(adalahAdminMetadata({ app_metadata: { role: 'guru' } }), false)
})

cek('tiga gerbang server memakai helper resmi, tanpa fallback user_metadata', () => {
  for (const berkas of [
    'server/utils/adminUsersGate.ts',
    'server/utils/kontenGate.ts',
    'server/api/admin/cbt/kode-buka.post.ts'
  ]) {
    const isi = baca(berkas)
    assert.ok(isi.includes('adalahAdminMetadata(caller)'), `${berkas} belum memakai adalahAdminMetadata`)
    assert.ok(!isi.includes('user_metadata?.role'), `${berkas} masih membaca user_metadata.role`)
    assert.ok(!isi.includes('user_metadata.role'), `${berkas} masih membaca user_metadata.role`)
  }
})

cek('label peran client/server tidak lagi percaya user_metadata.role', () => {
  for (const berkas of [
    'app/components/adminV2/AdminV2Popovers.vue',
    'app/pages/adminV2/users/index.vue',
    'app/composables/useLogAktivitas.ts',
    'server/api/admin/users/index.get.ts'
  ]) {
    const isi = baca(berkas)
    assert.ok(!isi.includes('user_metadata?.role'), `${berkas} masih membaca user_metadata.role`)
    assert.ok(!isi.includes('metadata.role'), `${berkas} masih membaca metadata.role`)
  }
})

console.log(`\n${lulus} tes lulus`)
