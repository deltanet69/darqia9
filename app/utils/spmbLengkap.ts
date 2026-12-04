// Kelengkapan data pendaftaran SPMB (aturan sama dengan formulir SPMB online, langkah 1-2 + dokumen wajib).
// Dipakai gerbang Portal Orang Tua: Calon Siswa yang datanya belum lengkap (mis. hasil impor Excel TU)
// wajib melengkapi dulu sebelum melihat tagihan. Murni tanpa dependensi agar bisa dipakai server & browser.

export type PeranOrtu = 'ayah' | 'ibu' | 'wali'
type Baris = Record<string, any>

// Kolom spmb_registrations yang dibutuhkan pemeriksaan kelengkapan & pengisian ulang formulir.
export const KOLOM_LENGKAP = 'id, jenjang, jurusan, s_nama, s_nisn, s_nik, s_jk, s_tempat, s_tgl, s_status_anak, s_anak_ke, s_jml_saudara, s_agama, s_ukuran_baju, s_sekolah, s_alsekolah, sekolah_asal, ayah, ibu, wali, wali_sumber, notif_ke, o_nama, o_hub, o_nik, o_hp, o_email, o_tempat, o_tgl, o_alamat, ot_nama, ot_hub, ot_nik, ot_hp, ot_email, ot_tempat, ot_tgl, ot_alamat, dokumen'

// Dokumen wajib formulir online (KTP Wali hanya bila wali orang lain; Ijazah/SKL opsional).
export const DOKUMEN_WAJIB: Array<[string, string]> = [
  ['kk', 'Kartu Keluarga (KK)'], ['akta', 'Akta Kelahiran Siswa'], ['ktp_ayah', 'KTP Ayah'], ['ktp_ibu', 'KTP Ibu'],
  ['ktp_wali', 'KTP Wali'], ['foto', 'Pas Foto Siswa']
]

const NIK = /^\d{16}$/
const HP = /^08\d{7,12}$/
const t = (v: unknown) => String(v ?? '').trim()
const adaIsi = (o: unknown): o is Baris => !!o && typeof o === 'object' && Object.values(o).some(v => v !== null && v !== '')

export const peranDariHub = (hub: unknown): PeranOrtu => (/ayah/i.test(String(hub)) ? 'ayah' : /ibu/i.test(String(hub)) ? 'ibu' : 'wali')

/** Data ayah/ibu/wali; pendaftaran lama tanpa kolom ini memakai penerima notifikasi (o_*) / orang tua kandung (ot_*). */
export function ortuDari(r: Baris, p: PeranOrtu): Baris | null {
  if (adaIsi(r[p])) return r[p]
  if (p === 'wali' && (r.wali_sumber === 'ayah' || r.wali_sumber === 'ibu')) return null
  for (const x of ['o', 'ot']) {
    const hub = r[`${x}_hub`]
    if (!r[`${x}_nama`] || peranDariHub(hub) !== p) continue
    return {
      nama: r[`${x}_nama`], hubungan: hub, nik: r[`${x}_nik`], tempat_lahir: r[`${x}_tempat`], tgl_lahir: r[`${x}_tgl`],
      email: r[`${x}_email`] === '-' ? '' : r[`${x}_email`], wa: r[`${x}_hp`], alamat: r[`${x}_alamat`]
    }
  }
  return null
}

const ortuLengkap = (o: Baris | null) => !!o && !!t(o.nama) && !!t(o.hubungan) && NIK.test(t(o.nik)) && NIK.test(t(o.no_kk))
  && !!t(o.tempat_lahir) && !!t(o.tgl_lahir) && HP.test(t(o.wa)) && !!t(o.pendidikan)
  && !!t(o.pekerjaan) && (o.pekerjaan !== 'Pekerja Lainnya' || !!t(o.pekerjaan_lain))
  && !!t(o.penghasilan) && !!t(o.alamat) && !!t(o.desa_kelurahan)

/** Daftar bagian yang belum lengkap; kosong = data lengkap. */
export function kekuranganSpmb(r: Baris): string[] {
  const kurang: string[] = []
  const cek = (label: string, salah: boolean) => { if (salah) kurang.push(label) }
  const ke = Number(r.s_anak_ke)
  const dari = Number(r.s_jml_saudara)
  const lain = r.wali_sumber === 'lain'
  cek(/^SMK/i.test(t(r.jenjang)) ? 'Jurusan' : 'Minat', !t(r.jurusan))
  cek('Nama siswa', !t(r.s_nama))
  cek('NISN', !/^\d{10}$/.test(t(r.s_nisn)))
  cek('Jenis kelamin', !t(r.s_jk))
  cek('Tempat dan tanggal lahir siswa', !t(r.s_tempat) || !t(r.s_tgl))
  cek('Status anak', !t(r.s_status_anak))
  cek('Anak ke dan jumlah saudara', !(ke >= 1 && dari >= 1 && ke <= dari))
  cek('Agama', !t(r.s_agama))
  cek('Ukuran baju', !t(r.s_ukuran_baju))
  cek('Sekolah asal', !t(r.sekolah_asal?.nama || r.s_sekolah))
  cek('Data ayah', !ortuLengkap(r.ayah))
  cek('Data ibu', !ortuLengkap(r.ibu))
  if (lain) cek('Data wali', !ortuLengkap(r.wali))
  cek('Penerima notifikasi WhatsApp', !r.notif_ke || (r.notif_ke === 'wali' && !lain))
  for (const [k, label] of DOKUMEN_WAJIB) if (k !== 'ktp_wali' || lain) cek(label, !t(r.dokumen?.[k]))
  return kurang
}
