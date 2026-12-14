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
const kosong = (v: unknown) => v === null || v === undefined || v === 0
  || (typeof v === 'object' ? !Object.values(v as object).some(x => !kosong(x)) : t(v) === '')
const digit = (v: unknown) => t(v).replace(/\D/g, '')
export const normalHp = (v: unknown) => {
  let d = digit(v)
  if (d.startsWith('62')) d = '0' + d.slice(2)
  return d
}
const HP = /^08\d{7,12}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

// Kolom migrasi 0163 & 0164: kode toleran sebelum migrasinya jalan — kolom yang
// belum ada dilewati gerbang/patch/form (probe kolomAda di pemanggil).
export const KOLOM_BARU_0163 = ['province', 'postal_code', 'email', 'previous_school_npsn', 'previous_school_address', 'previous_school_manual']
const WILAYAH = ['address', 'village', 'district', 'city', 'province', 'postal_code']
const ORTU_BARU = ['relation', 'family_card_number', 'birth_place', 'birth_date', ...WILAYAH]
export const KOLOM_BARU_0164 = [
  'child_status', 'shirt_size', 'spmb_major', 'guardian_source', 'notification_recipient',
  'previous_school_nsm', 'previous_school_level', 'previous_school_status',
  'previous_school_village', 'previous_school_district', 'previous_school_city',
  'previous_school_province', 'previous_school_postal_code',
  ...ORTU_BARU.map(k => `father_${k}`), ...ORTU_BARU.map(k => `mother_${k}`),
  'guardian_name', 'guardian_relation', 'guardian_nik', 'guardian_family_card_number',
  'guardian_birth_place', 'guardian_birth_date', 'guardian_email', 'guardian_phone',
  'guardian_education', 'guardian_job', 'guardian_income',
  ...WILAYAH.map(k => `guardian_${k}`),
  'spmb_registration_id', 'documents'
]

// Field wajib master: [kolom students, label]. Kolom 0163/0164 hanya wajib bila
// sudah ada di DB. Wajib baru 0164 = yang di SPMB wajib & pokok: status anak,
// ukuran baju, hubungan/No KK/tempat+tanggal lahir ayah-ibu. Alamat terpisah
// ayah/ibu + wilayahnya dan field sekolah asal selain nama TIDAK menghalangi
// gerbang (alamat rumah siswa sudah wajib; alamat ortu biasanya sama) —
// tampil + tersimpan, opsional. Dokumen/jurusan pilihan/notif/wali_sumber juga
// opsional; wali wajib nama+hubungan+NIK+HP hanya bila tidak tinggal dgn ortu.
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
  ['child_status', 'Status anak'],
  ['shirt_size', 'Ukuran baju'],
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
  ['father_relation', 'Hubungan ayah dengan siswa'],
  ['father_nik', 'NIK ayah'],
  ['father_family_card_number', 'No. KK ayah'],
  ['father_birth_place', 'Tempat lahir ayah'],
  ['father_birth_date', 'Tanggal lahir ayah'],
  ['father_birth_year', 'Tahun lahir ayah'],
  ['father_education', 'Pendidikan ayah'],
  ['father_job', 'Pekerjaan ayah'],
  ['father_income', 'Penghasilan ayah'],
  ['father_phone', 'No. HP/WA ayah'],
  ['mother_name', 'Nama ibu'],
  ['mother_relation', 'Hubungan ibu dengan siswa'],
  ['mother_nik', 'NIK ibu'],
  ['mother_family_card_number', 'No. KK ibu'],
  ['mother_birth_place', 'Tempat lahir ibu'],
  ['mother_birth_date', 'Tanggal lahir ibu'],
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
  ...KOLOM_BARU_0163, ...KOLOM_BARU_0164
])].join(', ')

export const tinggalDenganOrtu = (livingType: unknown) => /orang\s*tua/i.test(t(livingType))

function nilaiSah(field: string, v: unknown): boolean {
  if (kosong(v)) return false
  if (field === 'nisn') return /^\d{10}$/.test(digit(v))
  if (field === 'nik' || field.endsWith('_nik') || field.endsWith('family_card_number')) return /^\d{16}$/.test(digit(v))
  if (field === 'gender') return ['L', 'P'].includes(t(v).toUpperCase())
  if (field === 'birth_date' || field.endsWith('_birth_date')) {
    if (!/^\d{4}-\d{2}-\d{2}/.test(t(v))) return false
    const lahir = Date.parse(t(v).slice(0, 10))
    if (Number.isNaN(lahir) || lahir > Date.now()) return false
    // Tanggal lahir ortu/wali harus masuk akal: umur 15-110 tahun.
    if (field !== 'birth_date') { const umur = (Date.now() - lahir) / 31557600000; return umur >= 15 && umur <= 110 }
    return true
  }
  if (field === 'birth_order' || field === 'siblings_count') return Number(v) >= 1
  if (field.endsWith('_birth_year')) { const y = Number(v); return y >= 1930 && y <= new Date().getFullYear() - 15 }
  if (field.endsWith('_phone')) return HP.test(normalHp(v))
  if (field.endsWith('_email') || field === 'email') return EMAIL.test(t(v))
  if (field === 'postal_code' || field.endsWith('_postal_code')) return /^\d{5}$/.test(digit(v))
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
    // Sumber wali bisa baris student_parents, isian form lama (wali_*), atau guardian_* master.
    const nama = w.name ?? w.nama ?? row?.guardian_name
    const hubungan = w.hubungan ?? w.relation ?? row?.guardian_relation
    const nik = w.nik ?? row?.guardian_nik
    const hp = w.phone ?? w.wa ?? w.hp ?? row?.guardian_phone
    if (kosong(nama)) kurang.push('Nama wali')
    if (kosong(hubungan)) kurang.push('Hubungan wali dengan siswa')
    if (!/^\d{16}$/.test(digit(nik))) kurang.push('NIK wali')
    if (!HP.test(normalHp(hp))) kurang.push('No. HP/WA wali')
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
  const tgl = (v: unknown) => /^\d{4}-\d{2}-\d{2}/.test(t(v)) ? t(v).slice(0, 10) : ''
  // Blok ayah/ibu/wali SPMB -> kolom flat father_*/mother_*/guardian_* (0164).
  // Legacy o_*/ot_* sudah dinormalkan ortuDari() jadi bentuk blok yang sama
  // (sebagian field memang tidak ada di data lama -> kosong, tidak mengarang).
  const blok = (awal: string, o: BarisMaster | null) => ({
    [`${awal}_name`]: t(o?.nama), [`${awal}_relation`]: t(o?.hubungan),
    [`${awal}_nik`]: digit(o?.nik), [`${awal}_family_card_number`]: digit(o?.no_kk),
    [`${awal}_birth_place`]: t(o?.tempat_lahir), [`${awal}_birth_date`]: tgl(o?.tgl_lahir),
    [`${awal}_email`]: t(o?.email).toLowerCase(), [`${awal}_phone`]: normalHp(o?.wa),
    [`${awal}_education`]: t(o?.pendidikan), [`${awal}_job`]: pekerjaan(o),
    [`${awal}_income`]: t(o?.penghasilan), [`${awal}_address`]: t(o?.alamat),
    [`${awal}_village`]: t(o?.desa_kelurahan), [`${awal}_district`]: t(o?.kecamatan),
    [`${awal}_city`]: t(o?.kabupaten_kota), [`${awal}_province`]: t(o?.provinsi),
    [`${awal}_postal_code`]: digit(o?.kode_pos)
  })
  const sa = reg.sekolah_asal || {}
  const dokumen = Object.fromEntries(Object.entries(reg.dokumen || {})
    .filter(([, v]) => t(v)).map(([k, v]) => [k, t(v)]))
  const calon: Record<string, unknown> = {
    name: t(reg.s_nama),
    nisn: digit(reg.s_nisn),
    gender: t(reg.s_jk).toLowerCase().startsWith('p') ? 'P' : t(reg.s_jk) ? 'L' : '',
    birth_place: t(reg.s_tempat),
    birth_date: /^\d{4}-\d{2}-\d{2}/.test(t(reg.s_tgl)) ? t(reg.s_tgl).slice(0, 10) : '',
    nik: digit(reg.s_nik),
    family_card_number: digit(ayah?.no_kk || ibu?.no_kk || wali?.no_kk),
    religion: t(reg.s_agama),
    child_status: t(reg.s_status_anak),
    shirt_size: t(reg.s_ukuran_baju),
    spmb_major: t(reg.jurusan),
    guardian_source: t(reg.wali_sumber),
    notification_recipient: t(reg.notif_ke),
    spmb_registration_id: t(reg.id),
    documents: Object.keys(dokumen).length ? dokumen : null,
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
    previous_school_nsm: digit(sa.nsm) || t(sa.nsm),
    previous_school_level: t(sa.jenjang),
    previous_school_status: t(sa.status),
    previous_school_village: t(sa.desa_kelurahan),
    previous_school_district: t(sa.kecamatan),
    previous_school_city: t(sa.kabupaten_kota),
    previous_school_province: t(sa.provinsi),
    previous_school_postal_code: digit(sa.kode_pos),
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
    ...blok('father', ayah), father_birth_year: tahunDari(ayah?.tgl_lahir),
    ...blok('mother', ibu), mother_birth_year: tahunDari(ibu?.tgl_lahir),
    // Wali hanya bila wali orang lain (ortuDari mengembalikan null bila wali=ayah/ibu).
    ...blok('guardian', wali)
  }
  return calon
}

// Field pokok: beda isi master vs SPMB dilaporkan sebagai konflik, master dipertahankan.
const FIELD_POKOK: Array<[string, string]> = [
  ['name', 'Nama lengkap siswa'], ['nisn', 'NISN'], ['birth_date', 'Tanggal lahir'], ['nik', 'NIK siswa']
]
// Kontak boleh mengikuti SPMB terbaru.
const FIELD_KONTAK = ['phone', 'email', 'father_phone', 'mother_phone', 'guardian_phone', 'father_email', 'mother_email', 'guardian_email']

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
    if (field === 'documents' && !kosong(master?.[field])) {
      // Referensi dokumen: gabung kunci yang belum ada, yang sudah ada dipertahankan.
      const lama = (master[field] && typeof master[field] === 'object') ? master[field] : {}
      const gabung = { ...nilai as object, ...lama }
      if (Object.keys(gabung).length > Object.keys(lama).length) patch[field] = gabung
      continue
    }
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
    // Kolom kosong: hanya isi nilai yang masuk akal (field wajib maupun opsional berformat).
    const berformat = FIELD_WAJIB_MASTER.some(([f]) => f === field)
      || /(_nik|family_card_number|_birth_date|_postal_code|_phone|_email)$/.test(field) || field === 'email'
    if (berformat && !nilaiSah(field, nilai)) continue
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
  // Blok ayah/ibu/wali: guardian_* menerima juga alias form lama wali_* agar
  // hubungan/email/alamat wali akhirnya tersimpan awet di master (0164).
  const blokForm = (awal: string) => {
    const alias: Record<string, string> = awal === 'guardian'
      ? { name: 'wali_nama', relation: 'wali_hubungan', nik: 'wali_nik', phone: 'wali_phone', email: 'wali_email', address: 'wali_alamat' } : {}
    const ambil = (k: string) => b[`${awal}_${k}`] ?? (alias[k] ? b[alias[k]] : undefined)
    const teksA = (k: string, maks = 200) => t(ambil(k)).slice(0, maks)
    return {
      [`${awal}_name`]: teksA('name'), [`${awal}_relation`]: teksA('relation', 50),
      [`${awal}_nik`]: digit(ambil('nik')), [`${awal}_family_card_number`]: digit(ambil('family_card_number')),
      [`${awal}_birth_place`]: teksA('birth_place', 100), [`${awal}_birth_date`]: t(ambil('birth_date')).slice(0, 10),
      [`${awal}_email`]: teksA('email', 120).toLowerCase(), [`${awal}_phone`]: normalHp(ambil('phone')),
      [`${awal}_education`]: teksA('education', 100), [`${awal}_job`]: teksA('job', 100),
      [`${awal}_income`]: teksA('income', 100), [`${awal}_address`]: teksA('address', 300),
      [`${awal}_village`]: teksA('village', 100), [`${awal}_district`]: teksA('district', 100),
      [`${awal}_city`]: teksA('city', 100), [`${awal}_province`]: teksA('province', 100),
      [`${awal}_postal_code`]: digit(ambil('postal_code'))
    }
  }
  const nilai: Record<string, unknown> = {
    name: teks('name'), nisn: digit(b.nisn), gender: t(b.gender).toUpperCase(),
    birth_place: teks('birth_place', 100), birth_date: t(b.birth_date).slice(0, 10),
    nik: digit(b.nik), family_card_number: digit(b.family_card_number), religion: teks('religion', 50),
    birth_order: Number(b.birth_order) >= 1 ? Number(b.birth_order) : null,
    siblings_count: Number(b.siblings_count) >= 1 ? Number(b.siblings_count) : null,
    child_status: teks('child_status', 50), shirt_size: teks('shirt_size', 10),
    spmb_major: teks('spmb_major', 50), guardian_source: teks('guardian_source', 10),
    notification_recipient: teks('notification_recipient', 10),
    previous_school: teks('previous_school'),
    previous_school_npsn: digit(b.previous_school_npsn),
    previous_school_address: teks('previous_school_address', 300),
    previous_school_manual: b.previous_school_manual === true,
    previous_school_nsm: teks('previous_school_nsm', 30),
    previous_school_level: teks('previous_school_level', 30),
    previous_school_status: teks('previous_school_status', 30),
    previous_school_village: teks('previous_school_village', 100),
    previous_school_district: teks('previous_school_district', 100),
    previous_school_city: teks('previous_school_city', 100),
    previous_school_province: teks('previous_school_province', 100),
    previous_school_postal_code: digit(b.previous_school_postal_code),
    phone: normalHp(b.phone), email: teks('email', 120).toLowerCase(),
    address: teks('address', 300), rt: teks('rt', 10), rw: teks('rw', 10),
    village: teks('village', 100), district: teks('district', 100), city: teks('city', 100),
    province: teks('province', 100), postal_code: digit(b.postal_code),
    living_type: teks('living_type', 50), transportation: teks('transportation', 50),
    distance_km: b.distance_km === '' || b.distance_km == null ? null : Number(String(b.distance_km).replace(',', '.')),
    ...blokForm('father'),
    father_birth_year: Number(b.father_birth_year) || tahunDari(b.father_birth_date),
    ...blokForm('mother'),
    mother_birth_year: Number(b.mother_birth_year) || tahunDari(b.mother_birth_date),
    ...blokForm('guardian')
  }
  // Tahun lahir mengikuti tanggal lahir lengkap bila keduanya diisi.
  if (nilai.father_birth_date) nilai.father_birth_year = tahunDari(nilai.father_birth_date)
  if (nilai.mother_birth_date) nilai.mother_birth_year = tahunDari(nilai.mother_birth_date)
  if (!Number.isFinite(nilai.distance_km as number)) nilai.distance_km = null
  const wali = {
    nama: t(nilai.guardian_name), hubungan: t(nilai.guardian_relation), nik: t(nilai.guardian_nik),
    phone: t(nilai.guardian_phone), email: t(nilai.guardian_email), alamat: t(nilai.guardian_address)
  }
  const kurang = kekuranganMaster(nilai, { kolomAda: ada ?? undefined, wali })
  if (!kosong(nilai.phone) && !HP.test(t(nilai.phone))) kurang.push('No. HP/WA siswa')
  if (!kosong(nilai.email) && !EMAIL.test(t(nilai.email))) kurang.push('Email siswa')
  if (nilai.previous_school_manual && kosong(nilai.previous_school_address)) kurang.push('Alamat sekolah asal (isi manual)')
  if (!kosong(nilai.previous_school_npsn) && !/^\d{8}$/.test(t(nilai.previous_school_npsn))) kurang.push('NPSN sekolah asal')
  if (!kosong(nilai.father_email) && !EMAIL.test(t(nilai.father_email))) kurang.push('Email ayah')
  if (!kosong(nilai.mother_email) && !EMAIL.test(t(nilai.mother_email))) kurang.push('Email ibu')
  if (wali.email && !EMAIL.test(wali.email)) kurang.push('Email wali')
  // Field opsional yang diisi tetap harus berformat benar.
  const opsional: Array<[string, string]> = [
    ['father_postal_code', 'Kode pos ayah'], ['mother_postal_code', 'Kode pos ibu'],
    ['guardian_postal_code', 'Kode pos wali'], ['previous_school_postal_code', 'Kode pos sekolah asal'],
    ['guardian_nik', 'NIK wali'], ['guardian_family_card_number', 'No. KK wali'],
    ['guardian_birth_date', 'Tanggal lahir wali'], ['guardian_phone', 'No. HP/WA wali']
  ]
  for (const [f, label] of opsional) if (!kosong(nilai[f]) && !nilaiSah(f, nilai[f])) kurang.push(label)
  if (nilai.birth_date && Date.parse(t(nilai.birth_date)) > Date.now()) kurang.push('Tanggal lahir')
  // Kolom yang belum ada di DB (migrasi 0163) tidak ikut disimpan.
  if (ada) for (const k of Object.keys(nilai)) if (!ada.has(k)) delete nilai[k]
  for (const k of Object.keys(nilai)) if (nilai[k] === '') nilai[k] = null
  return { nilai, wali, kurang: [...new Set(kurang)] }
}
