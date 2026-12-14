// Kelengkapan data master siswa (tabel students) + penyelarasan dari pendaftaran SPMB.
// Aturan terkunci 14 Des 2026: data master yang sudah ada dipertahankan, field kosong
// diisi dari SPMB, beda isi pada field pokok = konflik (tidak ditimpa diam-diam),
// kontak HP/email boleh mengikuti yang terbaru dari SPMB.
// Murni tanpa dependensi agar bisa dipakai server, browser, dan tes .mjs.
// Import relatif (bukan alias ~) supaya tes node --experimental-strip-types bisa memuatnya.
import { ortuDari } from './spmbLengkap.ts'

export type BarisMaster = Record<string, any>

export interface KonflikMaster { field: string, label: string, master: string, spmb: string }
export interface HasilSelaras {
  patch: Record<string, unknown>
  konflik: KonflikMaster[]
  kontakDiperbarui: string[]
}

const t = (v: unknown) => String(v ?? '').trim()
const kosong = (v: unknown) => v === null || v === undefined || t(v) === '' || v === 0
const digit = (v: unknown) => t(v).replace(/\D/g, '')
export const normalHp = (v: unknown) => {
  let d = digit(v)
  if (d.startsWith('62')) d = '0' + d.slice(2)
  return d
}
const HP = /^08\d{7,12}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

// Field wajib master: [kolom students, label]. provinsi/kode pos hanya wajib bila
// kolomnya sudah ada (migrasi 0163); sebelum itu dilewati agar portal tidak rusak.
export const FIELD_WAJIB_MASTER: Array<[string, string]> = [
  ['name', 'Nama lengkap siswa'],
  ['nisn', 'NISN'],
  ['gender', 'Jenis kelamin'],
  ['birth_place', 'Tempat lahir'],
  ['birth_date', 'Tanggal lahir'],
  ['nik', 'NIK siswa'],
  ['family_card_number', 'No. Kartu Keluarga'],
  ['religion', 'Agama'],
  ['birth_order', 'Anak ke-'],
  ['siblings_count', 'Jumlah saudara'],
  ['previous_school', 'Sekolah asal'],
  ['address', 'Alamat rumah'],
  ['rt', 'RT'],
  ['rw', 'RW'],
  ['village', 'Desa/Kelurahan'],
  ['district', 'Kecamatan'],
  ['city', 'Kota/Kabupaten'],
  ['province', 'Provinsi'],
  ['postal_code', 'Kode pos'],
  ['living_type', 'Tinggal dengan'],
  ['father_name', 'Nama ayah'],
  ['father_nik', 'NIK ayah'],
  ['father_birth_year', 'Tahun lahir ayah'],
  ['father_education', 'Pendidikan ayah'],
  ['father_job', 'Pekerjaan ayah'],
  ['father_income', 'Penghasilan ayah'],
  ['father_phone', 'No. HP/WA ayah'],
  ['mother_name', 'Nama ibu'],
  ['mother_nik', 'NIK ibu'],
  ['mother_birth_year', 'Tahun lahir ibu'],
  ['mother_education', 'Pendidikan ibu'],
  ['mother_job', 'Pekerjaan ibu'],
  ['mother_income', 'Penghasilan ibu'],
  ['mother_phone', 'No. HP/WA ibu']
]

// Kolom yang dibaca gerbang/form (satu baris siswa, ringan).
export const KOLOM_MASTER = [...new Set([
  'id', 'nis', 'grade', 'class_id', 'student_status', 'active',
  ...FIELD_WAJIB_MASTER.map(([k]) => k),
  'phone', 'email', 'transportation', 'distance_km', 'father_email', 'mother_email',
  'previous_school_npsn', 'previous_school_address', 'previous_school_manual'
])].join(', ')

export const tinggalDenganOrtu = (livingType: unknown) => /orang\s*tua/i.test(t(livingType))

function nilaiSah(field: string, v: unknown): boolean {
  if (kosong(v)) return false
  if (field === 'nisn') return /^\d{10}$/.test(digit(v))
  if (field === 'nik' || field === 'family_card_number' || field.endsWith('_nik')) return /^\d{16}$/.test(digit(v))
  if (field === 'gender') return ['L', 'P'].includes(t(v).toUpperCase())
  if (field === 'birth_date') return /^\d{4}-\d{2}-\d{2}/.test(t(v)) && !Number.isNaN(Date.parse(t(v).slice(0, 10)))
  if (field === 'birth_order' || field === 'siblings_count') return Number(v) >= 1
  if (field.endsWith('_birth_year')) { const y = Number(v); return y >= 1930 && y <= new Date().getFullYear() - 15 }
  if (field.endsWith('_phone')) return HP.test(normalHp(v))
  if (field === 'postal_code') return /^\d{5}$/.test(digit(v))
  return true
}

/**
 * Label field wajib master yang belum terisi/valid; kosong = lengkap.
 * `kolomAda`: daftar kolom yang benar-benar ada di baris (untuk toleransi migrasi 0163).
 * `wali`: baris student_parents relationship='wali' (atau isian form wali); hanya
 * diperiksa bila siswa tidak tinggal dengan orang tua. Tanpa argumen wali, bagian
 * wali tidak dinilai (pemanggil yang tahu datanya yang memeriksa).
 */
export function kekuranganMaster(row: BarisMaster, opsi: { kolomAda?: Iterable<string>, wali?: BarisMaster | null } = {}): string[] {
  const ada = opsi.kolomAda ? new Set(opsi.kolomAda) : null
  const kurang: string[] = []
  for (const [field, label] of FIELD_WAJIB_MASTER) {
    if (ada && !ada.has(field)) continue
    if (!nilaiSah(field, row?.[field])) kurang.push(label)
  }
  const ke = Number(row?.birth_order)
  const dari = Number(row?.siblings_count)
  if (ke >= 1 && dari >= 1 && ke > dari && !kurang.includes('Jumlah saudara')) kurang.push('Jumlah saudara')
  if (opsi.wali !== undefined && !kosong(row?.living_type) && !tinggalDenganOrtu(row.living_type)) {
    const w = opsi.wali || {}
    if (kosong(w.name ?? w.nama)) kurang.push('Nama wali')
    if (!/^\d{16}$/.test(digit(w.nik))) kurang.push('NIK wali')
    if (!HP.test(normalHp(w.phone ?? w.wa ?? w.hp))) kurang.push('No. HP/WA wali')
  }
  return kurang
}

const tahunDari = (v: unknown) => {
  const m = t(v).match(/^(\d{4})/)
  return m ? Number(m[1]) : null
}
const rtRwDari = (alamat: unknown, kunci: 'rt' | 'rw') => {
  const m = t(alamat).match(new RegExp(kunci + '\\.?\\s*0*(\\d{1,3})', 'i'))
  return m ? m[1].padStart(3, '0') : null
}

/** Nilai calon dari pendaftaran SPMB untuk kolom-kolom students (belum dibandingkan dengan master). */
export function calonDariSpmb(reg: BarisMaster): Record<string, unknown> {
  const ayah = ortuDari(reg, 'ayah')
  const ibu = ortuDari(reg, 'ibu')
  const wali = ortuDari(reg, 'wali')
  // Alamat siswa mengikuti blok wali bila wali orang lain, selain itu ayah lalu ibu.
  const rumah = (reg.wali_sumber === 'lain' ? wali : null) || ayah || ibu || wali
  const alamat = t(rumah?.alamat) || t(reg.o_alamat)
  const pekerjaan = (o: BarisMaster | null) =>
    o?.pekerjaan === 'Pekerja Lainnya' && t(o?.pekerjaan_lain) ? t(o.pekerjaan_lain) : t(o?.pekerjaan)
  const calon: Record<string, unknown> = {
    name: t(reg.s_nama),
    nisn: digit(reg.s_nisn),
    gender: t(reg.s_jk).toLowerCase().startsWith('p') ? 'P' : t(reg.s_jk) ? 'L' : '',
    birth_place: t(reg.s_tempat),
    birth_date: /^\d{4}-\d{2}-\d{2}/.test(t(reg.s_tgl)) ? t(reg.s_tgl).slice(0, 10) : '',
    nik: digit(reg.s_nik),
    family_card_number: digit(ayah?.no_kk || ibu?.no_kk || wali?.no_kk),
    religion: t(reg.s_agama),
    birth_order: Number(reg.s_anak_ke) >= 1 ? Number(reg.s_anak_ke) : null,
    siblings_count: Number(reg.s_jml_saudara) >= 1 ? Number(reg.s_jml_saudara) : null,
    previous_school: t(reg.sekolah_asal?.nama || reg.s_sekolah),
    previous_school_npsn: digit(reg.sekolah_asal?.npsn),
    previous_school_address: t(reg.sekolah_asal
      ? [reg.sekolah_asal.alamat_jalan, reg.sekolah_asal.desa_kelurahan,
         reg.sekolah_asal.kecamatan && `Kec. ${reg.sekolah_asal.kecamatan}`,
         reg.sekolah_asal.kabupaten_kota, reg.sekolah_asal.provinsi].filter(Boolean).join(', ')
      : reg.s_alsekolah),
    previous_school_manual: reg.sekolah_asal ? !!reg.sekolah_asal.manual : null,
    phone: normalHp(reg.s_hp),
    email: t(reg.s_email).toLowerCase(),
    address: alamat,
    rt: rtRwDari(alamat, 'rt'),
    rw: rtRwDari(alamat, 'rw'),
    village: t(rumah?.desa_kelurahan),
    district: t(rumah?.kecamatan),
    city: t(rumah?.kabupaten_kota),
    province: t(rumah?.provinsi),
    postal_code: digit(rumah?.kode_pos),
    father_name: t(ayah?.nama), father_nik: digit(ayah?.nik), father_birth_year: tahunDari(ayah?.tgl_lahir),
    father_education: t(ayah?.pendidikan), father_job: pekerjaan(ayah), father_income: t(ayah?.penghasilan),
    father_phone: normalHp(ayah?.wa), father_email: t(ayah?.email).toLowerCase(),
    mother_name: t(ibu?.nama), mother_nik: digit(ibu?.nik), mother_birth_year: tahunDari(ibu?.tgl_lahir),
    mother_education: t(ibu?.pendidikan), mother_job: pekerjaan(ibu), mother_income: t(ibu?.penghasilan),
    mother_phone: normalHp(ibu?.wa), mother_email: t(ibu?.email).toLowerCase()
  }
  return calon
}

// Field pokok: beda isi master vs SPMB dilaporkan sebagai konflik, master dipertahankan.
const FIELD_POKOK: Array<[string, string]> = [
  ['name', 'Nama lengkap siswa'], ['nisn', 'NISN'], ['birth_date', 'Tanggal lahir'], ['nik', 'NIK siswa']
]
// Kontak boleh mengikuti SPMB terbaru.
const FIELD_KONTAK = ['phone', 'email', 'father_phone', 'mother_phone', 'father_email', 'mother_email']

const samaNilai = (field: string, a: unknown, b: unknown) => {
  if (field === 'name') return t(a).toLowerCase().replace(/\s+/g, ' ') === t(b).toLowerCase().replace(/\s+/g, ' ')
  if (field === 'birth_date') return t(a).slice(0, 10) === t(b).slice(0, 10)
  return digit(a) === digit(b) && digit(a) !== ''
}

/**
 * Selaraskan baris master dengan pendaftaran SPMB.
 * patch = hanya kolom kosong di master (plus kontak terbaru yang valid);
 * konflik = field pokok yang isinya beda (master tetap menang).
 * `kolomAda` membatasi patch ke kolom yang ada (toleransi migrasi 0163).
 */
export function selaraskanMasterDariSpmb(
  master: BarisMaster,
  reg: BarisMaster,
  opsi: { kolomAda?: Iterable<string> } = {}
): HasilSelaras {
  const ada = opsi.kolomAda ? new Set(opsi.kolomAda) : null
  const calon = calonDariSpmb(reg)
  const patch: Record<string, unknown> = {}
  const konflik: KonflikMaster[] = []
  const kontakDiperbarui: string[] = []
  for (const [field, nilai] of Object.entries(calon)) {
    if (kosong(nilai)) continue
    if (ada && !ada.has(field)) continue
    const pokok = FIELD_POKOK.find(([f]) => f === field)
    if (!kosong(master?.[field])) {
      if (pokok && !samaNilai(field, master[field], nilai)) {
        konflik.push({ field, label: pokok[1], master: t(master[field]), spmb: t(nilai) })
      } else if (FIELD_KONTAK.includes(field)) {
        const valid = field.endsWith('_email') ? EMAIL.test(t(nilai)) : HP.test(t(nilai))
        const beda = field.endsWith('_email') ? t(master[field]).toLowerCase() !== t(nilai) : normalHp(master[field]) !== t(nilai)
        if (valid && beda) { patch[field] = nilai; kontakDiperbarui.push(field) }
      }
      continue
    }
    // Kolom kosong: hanya isi nilai yang masuk akal untuk field wajib berformat.
    if (FIELD_WAJIB_MASTER.some(([f]) => f === field) && !nilaiSah(field, nilai)) continue
    patch[field] = nilai
  }
  return { patch, konflik, kontakDiperbarui }
}

/**
 * Validasi + normalisasi isian form lengkapi data master dari orang tua.
 * Mengembalikan nilai siap simpan ke students, isian wali, dan daftar kekurangan.
 * Field di luar daftar dikenal diabaikan (siswa selalu dari sesi, bukan dari body).
 */
export function validasiMasterForm(body: unknown, opsi: { kolomAda?: Iterable<string> } = {}): {
  nilai: Record<string, unknown>
  wali: { nama: string, hubungan: string, nik: string, phone: string, email: string, alamat: string }
  kurang: string[]
} {
  const b = (body && typeof body === 'object' ? body : {}) as BarisMaster
  const ada = opsi.kolomAda ? new Set(opsi.kolomAda) : null
  const teks = (k: string, maks = 200) => t(b[k]).slice(0, maks)
  const nilai: Record<string, unknown> = {
    name: teks('name'), nisn: digit(b.nisn), gender: t(b.gender).toUpperCase(),
    birth_place: teks('birth_place', 100), birth_date: t(b.birth_date).slice(0, 10),
    nik: digit(b.nik), family_card_number: digit(b.family_card_number), religion: teks('religion', 50),
    birth_order: Number(b.birth_order) >= 1 ? Number(b.birth_order) : null,
    siblings_count: Number(b.siblings_count) >= 1 ? Number(b.siblings_count) : null,
    previous_school: teks('previous_school'),
    previous_school_npsn: digit(b.previous_school_npsn),
    previous_school_address: teks('previous_school_address', 300),
    previous_school_manual: b.previous_school_manual === true,
    phone: normalHp(b.phone), email: teks('email', 120).toLowerCase(),
    address: teks('address', 300), rt: teks('rt', 10), rw: teks('rw', 10),
    village: teks('village', 100), district: teks('district', 100), city: teks('city', 100),
    province: teks('province', 100), postal_code: digit(b.postal_code),
    living_type: teks('living_type', 50), transportation: teks('transportation', 50),
    distance_km: b.distance_km === '' || b.distance_km == null ? null : Number(String(b.distance_km).replace(',', '.')),
    father_name: teks('father_name'), father_nik: digit(b.father_nik),
    father_birth_year: Number(b.father_birth_year) || null, father_education: teks('father_education', 100),
    father_job: teks('father_job', 100), father_income: teks('father_income', 100),
    father_phone: normalHp(b.father_phone), father_email: teks('father_email', 120).toLowerCase(),
    mother_name: teks('mother_name'), mother_nik: digit(b.mother_nik),
    mother_birth_year: Number(b.mother_birth_year) || null, mother_education: teks('mother_education', 100),
    mother_job: teks('mother_job', 100), mother_income: teks('mother_income', 100),
    mother_phone: normalHp(b.mother_phone), mother_email: teks('mother_email', 120).toLowerCase()
  }
  if (!Number.isFinite(nilai.distance_km as number)) nilai.distance_km = null
  const wali = {
    nama: teks('wali_nama'), hubungan: teks('wali_hubungan', 50), nik: digit(b.wali_nik),
    phone: normalHp(b.wali_phone), email: teks('wali_email', 120).toLowerCase(), alamat: teks('wali_alamat', 300)
  }
  const kurang = kekuranganMaster(nilai, { kolomAda: ada ?? undefined, wali })
  if (!kosong(nilai.phone) && !HP.test(t(nilai.phone))) kurang.push('No. HP/WA siswa')
  if (!kosong(nilai.email) && !EMAIL.test(t(nilai.email))) kurang.push('Email siswa')
  if (nilai.previous_school_manual && kosong(nilai.previous_school_address)) kurang.push('Alamat sekolah asal (isi manual)')
  if (!kosong(nilai.previous_school_npsn) && !/^\d{8}$/.test(t(nilai.previous_school_npsn))) kurang.push('NPSN sekolah asal')
  if (!kosong(nilai.father_email) && !EMAIL.test(t(nilai.father_email))) kurang.push('Email ayah')
  if (!kosong(nilai.mother_email) && !EMAIL.test(t(nilai.mother_email))) kurang.push('Email ibu')
  if (wali.email && !EMAIL.test(wali.email)) kurang.push('Email wali')
  if (!tinggalDenganOrtu(nilai.living_type) && !kosong(nilai.living_type) && !wali.hubungan) kurang.push('Hubungan wali dengan siswa')
  if (nilai.birth_date && Date.parse(t(nilai.birth_date)) > Date.now()) kurang.push('Tanggal lahir')
  // Kolom yang belum ada di DB (migrasi 0163) tidak ikut disimpan.
  if (ada) for (const k of Object.keys(nilai)) if (!ada.has(k)) delete nilai[k]
  for (const k of Object.keys(nilai)) if (nilai[k] === '') nilai[k] = null
  return { nilai, wali, kurang: [...new Set(kurang)] }
}
