// Data referensi formulir SPMB yang dibundel di server/assets/spmb (lihat
// scripts/spmb-data): wilayah administrasi + kode pos, dan sekolah asal.
// Dimuat sekali per proses lalu disimpan di memori.

export interface BarisWilayah {
  provinsi: string
  kabupaten_kota: string
  kecamatan: string
  desa_kelurahan: string
  kode_pos: string | null
}

export interface BarisSekolah {
  nama: string
  npsn: string | null
  nsm: string | null
  jenjang: 'SD' | 'SMPIT' | 'MI' | 'MTs'
  status: 'Negeri' | 'Swasta'
  alamat_jalan: string | null
  desa_kelurahan: string | null
  kecamatan: string
  kabupaten_kota: string
  provinsi: string
  akreditasi: string | null
  sumber: string
}

const bacaJson = async <T>(kunci: string): Promise<T | null> => {
  const isi = await useStorage('assets:server').getItem(kunci)
  if (isi == null) return null
  return (typeof isi === 'string' ? JSON.parse(isi) : isi) as T
}

let wilayah: Promise<BarisWilayah[]> | null = null
export const muatWilayah = () => (wilayah ??= bacaJson<BarisWilayah[]>('spmb/wilayah.json').then(w => w || []))

// Nama dinormalisasi untuk pencarian: huruf kapital & angka saja per kata.
// Angka pendek tanpa nol depan ("01" = "1") dan angka romawi jadi angka ("II" = "2");
// NPSN/NSM panjang tidak diubah.
const ROMAWI = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
export const normCari = (s: string) => s.toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean)
  .map(w => (/^\d{1,3}$/.test(w) ? String(Number(w)) : ROMAWI.indexOf(w) > 0 ? String(ROMAWI.indexOf(w)) : w)).join(' ')

// _kata: kata-kata nama; _padat: nama tanpa spasi/tanda baca ("AT-TAQWA" = "ATTAQWA");
// _wil: kata desa/kecamatan/kab-kota, untuk mempersempit nama yang kembar.
export type SekolahCari = BarisSekolah & { _kata: string[], _padat: string, _wil: string[] }

let sekolah: Promise<SekolahCari[]> | null = null
export const muatSekolah = () => (sekolah ??= (async () => {
  const kunci = (await useStorage('assets:server').getKeys('spmb/sekolah')).filter(k => /sekolah-[^/]+\.json$/.test(k.replace(/:/g, '/')))
  const semua: SekolahCari[] = []
  for (const k of kunci) {
    for (const s of (await bacaJson<BarisSekolah[]>(k)) || []) semua.push(siapkanSekolah(s))
  }
  return semua
})())

// Singkatan SDN / SMPN = SD / SMP NEGERI — berlaku untuk ketikan wali DAN nama resmi
// (sebagian nama resmi memang ditulis "SDN ...", sebagian "SD NEGERI ...").
const SINGKATAN: Record<string, string[]> = { SDN: ['SD', 'NEGERI'], SMPN: ['SMP', 'NEGERI'] }
export const kataCari = (q: string) => normCari(q).split(' ').filter(Boolean).flatMap(k => SINGKATAN[k] || [k])
export const siapkanSekolah = (s: BarisSekolah): SekolahCari => {
  const kata = kataCari(s.nama)
  return { ...s, _kata: kata, _padat: kata.join(''), _wil: kataCari(`${s.desa_kelurahan || ''} ${s.kecamatan} ${s.kabupaten_kota}`) }
}

/** null = tidak cocok; selain itu skor (makin besar makin relevan). */
export function skorSekolah(s: SekolahCari, kata: string[]): number | null {
  let skor = 0
  let cocok = 0
  for (const k of kata) {
    // NPSN bisa berhuruf (NPSN sementara, mis. "NP352819").
    if (k.length >= 8 && (s.npsn === k || s.nsm === k)) { skor += 3; cocok++ }
    else if (s._kata.includes(k)) { skor += 2; cocok++ }
    // Awalan kata hanya untuk huruf: "1" bukan awalan "10".
    else if (!/^\d+$/.test(k) && s._kata.some(w => w.startsWith(k))) { skor += 1; cocok++ }
    else if (s._padat.includes(k)) { skor += k.length >= 4 ? 1 : 0; cocok++ }
    // Salah ketik di ujung kata: "PGY" dianggap "PG".
    else if (k.length >= 3 && s._kata.some(w => w.length >= 2 && k.startsWith(w))) cocok++
    // Nama wilayah, mis. "nurul huda babelan".
    else if (s._wil.some(w => w.startsWith(k))) { skor += 1; cocok++ }
  }
  // Mengetik 3 kata atau lebih: satu kata boleh meleset. Cocok penuh tetap paling atas.
  if (cocok < kata.length - (kata.length >= 3 ? 1 : 0)) return null
  // Nama diketik persis lengkap: paling atas.
  if (s._kata.join(' ') === kata.join(' ')) skor += 5
  return cocok * 10 + skor
}

/**
 * Saran sekolah asal, maksimal 15. Pendaftar SMP berasal dari SD/MI, pendaftar SMK
 * dari SMP/MTs; bila jenjang itu tidak ada yang cocok, jenjang lain ditampilkan
 * (formulir memberi peringatan) agar sekolah yang ada di data tetap bisa dipilih.
 */
export function cariSekolah(semua: SekolahCari[], q: string, untuk: string) {
  const kata = kataCari(q.slice(0, 80))
  if (!kata.length || kata.join('').length < 3) return []
  const jenjang = untuk === 'smp' ? ['SD', 'MI'] : ['SMP', 'MTs']
  const cari = (cocokJenjang: boolean) => {
    const hasil: { s: SekolahCari, skor: number }[] = []
    for (const s of semua) {
      if (jenjang.includes(s.jenjang) !== cocokJenjang) continue
      const skor = skorSekolah(s, kata)
      if (skor !== null) hasil.push({ s, skor })
    }
    return hasil
  }
  const hasil = cari(true)
  return (hasil.length ? hasil : cari(false))
    .sort((a, b) => b.skor - a.skor || a.s.nama.localeCompare(b.s.nama))
    .slice(0, 15)
    .map(x => x.s)
}
