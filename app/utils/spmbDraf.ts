// Draf formulir SPMB (autosave sessionStorage): helper murni tanpa dependensi
// agar bisa dites langsung dengan node (tests/spmb-form.mjs).

/**
 * Isi formulir dari draf tersimpan, field demi field: objek bersarang (sekolah, ayah, ...)
 * tetap objek reaktif aslinya, kunci yang tidak dikenal dan `jenjang` diabaikan.
 */
export function isiDraf(form: Record<string, unknown>, draf: unknown) {
  if (!draf || typeof draf !== 'object') return
  for (const [k, v] of Object.entries(draf)) {
    if (k === 'jenjang' || !(k in form)) continue
    const lama = form[k]
    if (lama && typeof lama === 'object') { if (v && typeof v === 'object') isiDraf(lama as Record<string, unknown>, v) }
    else if (typeof v === typeof lama) form[k] = v
  }
}

/**
 * Langkah yang aman dipulihkan dari draf. Berkas unggahan (dokumen langkah 2,
 * bukti pembayaran langkah 3) tidak ikut tersimpan di draf, jadi draf yang
 * berhenti di langkah 3 harus kembali ke langkah 2 untuk unggah ulang dokumen.
 * Tanpa ini, muat ulang halaman di langkah 3 membuat pendaftaran bisa terkirim
 * tanpa dokumen sama sekali (kejadian 15 Des 2026).
 */
export function stepDrafAman(stepTersimpan: unknown): number {
  return stepTersimpan === 2 || stepTersimpan === 3 ? 2 : 1
}
