// Tes draf formulir SPMB (autosave sessionStorage).
// Jalankan: node --experimental-strip-types tests/spmb-form.mjs
import assert from 'node:assert/strict'
import { reactive } from 'vue'
import { isiDraf } from '../app/composables/useSpmbForm.ts'

const sekolah = reactive({ manual: false, nama: '', kode_pos: '' })
const ayah = reactive({ nama: '', provinsi: '' })
const form = reactive({ s_nama: '', jenjang: 'smp', agree: false, sekolah, ayah })

isiDraf(form, JSON.parse(JSON.stringify({
  s_nama: 'Budi', jenjang: 'smk', agree: true, asing: 'x',
  sekolah: { manual: true, nama: 'SD X', kode_pos: '17610' }, ayah: { nama: 'Pak Budi', provinsi: 'Jawa Barat' }
})))

assert.equal(form.s_nama, 'Budi')
assert.equal(form.agree, true)
// Jenjang ditentukan halaman, bukan draf; kunci tak dikenal diabaikan.
assert.equal(form.jenjang, 'smp')
assert.equal('asing' in form, false)
// Objek bersarang diisi per field, objek reaktif aslinya tetap dipakai.
assert.equal(form.sekolah, sekolah)
assert.deepEqual({ ...form.sekolah }, { manual: true, nama: 'SD X', kode_pos: '17610' })
assert.equal(form.ayah.provinsi, 'Jawa Barat')
// Draf rusak / kosong tidak melempar galat.
isiDraf(form, null)
isiDraf(form, 'bukan objek')
assert.equal(form.s_nama, 'Budi')

console.log('SEMUA TES FORM SPMB LOLOS')
