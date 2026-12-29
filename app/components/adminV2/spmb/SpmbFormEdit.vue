<script setup lang="ts">
import { reactive } from 'vue'
import { isiDraf, useSpmbForm } from '~/composables/useSpmbForm'
import type { SpmbAdminRecord, SpmbJenjangKey } from '~/composables/useSpmbAdmin'
import { ortuDari } from '~/utils/spmbLengkap'

// Edit data pendaftar = wizard yang sama persis dengan pendaftaran online
// (langkah 1-2 + dokumen + set penerima notifikasi WA), terisi penuh dari data
// yang masuk. Formulir edit lama hanya menampilkan sebagian field lama (o_*/ot_*)
// sehingga data lengkap (ayah/ibu/wali, notif_ke, dst.) tidak tampil dan
// hubungan wali kosong. ID pendaftaran dan status tidak berubah.
const props = defineProps<{ jenjang: SpmbJenjangKey, record: SpmbAdminRecord }>()
const emit = defineEmits<{ selesai: [waBerubah: boolean], batal: [] }>()

const key = props.jenjang === 'SMP' ? 'smp' : 'smk'
const r = props.record
const teks = (v: unknown) => (v === null || v === undefined ? undefined : String(v))
const sek = r.sekolah_asal && typeof r.sekolah_asal === 'object'
  ? r.sekolah_asal
  : (r.s_sekolah ? { manual: true, nama: r.s_sekolah, alamat_jalan: r.s_alsekolah } : null)

const spmb = useSpmbForm(key, {
  lengkapi: {
    id: r.id,
    dokumenAda: Object.keys(r.dokumen || {}).filter(k => r.dokumen?.[k]),
    dokumenLama: { ...(r.dokumen || {}) },
    simpan: async (isian, dokumen) => {
      const supabase = useSupabaseClient()
      const { data, error } = await supabase
        .from('spmb_registrations')
        .update({ ...isian, dokumen: { ...(r.dokumen || {}), ...dokumen } })
        .eq('id', r.id)
        .select('id')
      if (error) throw new Error(error.message)
      if (!data?.length) throw new Error('Data tidak ditemukan di database.')
      emit('selesai', String(isian.o_hp || '') !== r.o_hp)
    }
  }
})
isiDraf(spmb.form, {
  jurusan: r.jurusan, s_nama: r.s_nama, s_nisn: r.s_nisn, s_nik: r.s_nik, s_jk: r.s_jk,
  s_tempat: r.s_tempat, s_tgl: r.s_tgl ? String(r.s_tgl).slice(0, 10) : null,
  s_status_anak: r.s_status_anak, s_anak_ke: teks(r.s_anak_ke), s_jml_saudara: teks(r.s_jml_saudara),
  s_agama: r.s_agama, s_ukuran_baju: r.s_ukuran_baju,
  sekolah: sek,
  ayah: ortuDari(r as unknown as Record<string, unknown>, 'ayah'),
  ibu: ortuDari(r as unknown as Record<string, unknown>, 'ibu'),
  wali: r.wali_sumber === 'lain' ? ortuDari(r as unknown as Record<string, unknown>, 'wali') : null,
  wali_sumber: r.wali_sumber || 'ayah',
  notif_ke: r.notif_ke || ''
})
if (!spmb.form.s_agama) spmb.form.s_agama = 'Islam'
// Pendaftar lama tanpa notif_ke: penerima notifikasi = o_* yang sudah tercatat.
if (!spmb.form.notif_ke && r.o_hp) {
  spmb.form.notif_ke = /ibu/i.test(r.o_hub) ? 'ibu' : /ayah/i.test(r.o_hub) ? 'ayah' : (spmb.form.wali_sumber === 'lain' ? 'wali' : 'ayah')
}
const wiz = reactive(spmb)
const { wizEl } = spmb
</script>

<template>
  <div>
    <button type="button" class="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-[#175CD3]" @click="emit('batal')">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
      Kembali ke daftar pendaftar
    </button>
    <h2 class="mt-2 text-xl font-semibold tracking-tight">Ubah Data Pendaftar</h2>
    <p class="mt-1 text-sm text-[#667085]">Seluruh data yang masuk saat pendaftaran tampil di sini, termasuk set penerima notifikasi WhatsApp. ID pendaftaran dan status tidak berubah.</p>

    <div ref="wizEl" class="mx-auto mt-4 max-w-4xl rounded-2xl border border-[#E7EBF2] bg-white p-4 sm:p-8">
      <SpmbLangkah :step="wiz.step" :step-maks="wiz.stepMaks" :jenjang="key" :jumlah="2" @pilih="wiz.keStep" />
      <SpmbFormulir :w="wiz" :jenjang="key" />
    </div>
  </div>
</template>
