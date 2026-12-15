// Kategorisasi eligibilitas susulan per siswa (logika murni, tanpa Vue/Supabase, agar bisa diuji).
// Aturan user (11 Des 2026): yang bisa ikut susulan = seluruh siswa yang tercatat belum
// menyelesaikan ujian — belum mengikuti, jawaban belum utuh (termasuk sudah terkumpul),
// remedial nilai di bawah KKM, terkunci 1-2, dan terkumpul paksa pelanggaran ke-3.
// Hanya yang dicentang operator yang bisa masuk jendela susulan. Tidak eligible:
// selesai lengkap tuntas, dan selesai lengkap yang esainya masih menunggu koreksi.

export interface SiswaSusulanInput {
  status: string // 'Belum mulai'|'Mengerjakan'|'Selesai'|'Terkunci' atau mentah DB 'belum_mulai'|'berlangsung'|'selesai'|'terkunci'
  progress: number
  total: number
  pelanggaran?: { ke: number, terkunci: boolean }[] // hanya yang tidak dipulihkan
  pelanggaranTerbesar?: number // alternatif ringkas dari RPC daftar susulan
  terkunciKe?: number
  nilai?: number | null // hanya siswa selesai
  kkm?: number | null
  menunggu?: number // jawaban score null (esai menunggu koreksi)
  dihentikanPaksa?: boolean // dihentikan Superadmin karena kecurangan (0167)
}

export type KategoriSusulan = 'belum-ujian' | 'belum-lengkap' | 'remedial' | 'perlu-koreksi' | 'terkunci' | 'terkumpul-paksa' | 'dihentikan-paksa' | 'selesai'

export interface HasilKategoriSusulan {
  kategori: KategoriSusulan
  label: string
  eligible: boolean
}

const fmtNilai = (n: number) => Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',')

export function kategoriSusulan(s: SiswaSusulanInput): HasilKategoriSusulan {
  const pelanggaran = s.pelanggaran ?? []
  const keTerbesar = Math.max(s.pelanggaranTerbesar ?? 0, pelanggaran.reduce((n, p) => Math.max(n, p.ke), 0))
  const menunggu = s.menunggu ?? 0
  const belumUtuh = s.total > 0 && s.progress < s.total
  // Dihentikan paksa Superadmin (0167): tetap kandidat susulan berlabel khusus,
  // penjadwalannya keputusan Superadmin & panitia ujian (bukan hak otomatis).
  if (s.dihentikanPaksa) {
    return {
      kategori: 'dihentikan-paksa',
      label: `Dihentikan Paksa — Kecurangan · ${s.progress}/${s.total} terjawab`
        + (menunggu > 0 ? ` · ${menunggu} esai menunggu koreksi` : '')
        + ' · susulan atas keputusan Superadmin & panitia',
      eligible: true
    }
  }
  if (keTerbesar >= 3) {
    return {
      kategori: 'terkumpul-paksa',
      label: `Terkumpul paksa pelanggaran ke-${keTerbesar} · ${s.progress}/${s.total} terjawab`
        + (menunggu > 0 ? ` · ${menunggu} esai menunggu koreksi` : ''),
      eligible: true
    }
  }
  const selesai = s.status === 'Selesai' || s.status === 'selesai'
  if (selesai) {
    if (menunggu > 0) {
      // Jawaban belum utuh tetap boleh susulan walau ada esai menunggu koreksi;
      // yang lengkap menunggu nilai final dulu.
      if (belumUtuh) {
        return {
          kategori: 'belum-lengkap',
          label: `Sudah terkumpul · jawaban belum lengkap · ${s.progress}/${s.total} terjawab · ${menunggu} esai menunggu koreksi`,
          eligible: true
        }
      }
      return {
        kategori: 'perlu-koreksi',
        label: `Perlu koreksi · ${menunggu} esai menunggu dinilai · ${s.progress}/${s.total} terjawab`,
        eligible: false
      }
    }
    const kkm = s.kkm ?? 75
    if (s.nilai != null && s.nilai < kkm) {
      return {
        kategori: 'remedial',
        label: `Remedial · nilai ${fmtNilai(s.nilai)} (KKM ${fmtNilai(kkm)}) · ${s.progress}/${s.total} terjawab`,
        eligible: true
      }
    }
    if (belumUtuh) {
      return {
        kategori: 'belum-lengkap',
        label: `Sudah terkumpul · jawaban belum lengkap · ${s.progress}/${s.total} terjawab`,
        eligible: true
      }
    }
    return { kategori: 'selesai', label: 'Sudah selesai', eligible: false }
  }
  const terkunciDariList = pelanggaran.filter(p => p.terkunci).sort((a, b) => b.ke - a.ke)[0]?.ke ?? 0
  const terkunciKe = Math.max(s.terkunciKe ?? 0, terkunciDariList)
  if (s.status === 'Terkunci' || s.status === 'terkunci' || terkunciKe > 0) {
    const ke = terkunciKe || keTerbesar
    const label = ke > 0 ? `Terkunci pelanggaran ke-${ke}` : 'Terkunci'
    return {
      kategori: 'terkunci',
      label: s.progress > 0 ? `${label} · ${s.progress}/${s.total} terjawab` : label,
      eligible: true
    }
  }
  if ((s.status === 'Belum mulai' || s.status === 'belum_mulai') && s.progress === 0) {
    return { kategori: 'belum-ujian', label: 'Belum ujian sama sekali', eligible: true }
  }
  return {
    kategori: 'belum-lengkap',
    label: `Jawaban belum lengkap · ${s.progress}/${s.total} terjawab`,
    eligible: true
  }
}

// Opsi dropdown mapel + filter list siswa per mapel, dari baris yang sudah kembali
// dari satu RPC daftar susulan kelas — tanpa query tambahan saat mapel dipilih.
export interface BarisMapelSusulan {
  examId: string
  mapel: string
  namaUjian: string
  mulaiUjian: string
}

export interface OpsiMapelSusulan extends BarisMapelSusulan {
  jumlah: number
}

export function opsiMapelSusulan(baris: BarisMapelSusulan[]): OpsiMapelSusulan[] {
  const opsi = new Map<string, OpsiMapelSusulan>()
  for (const b of baris) {
    const ada = opsi.get(b.examId)
    if (ada) ada.jumlah++
    else opsi.set(b.examId, { examId: b.examId, mapel: b.mapel, namaUjian: b.namaUjian, mulaiUjian: b.mulaiUjian, jumlah: 1 })
  }
  return [...opsi.values()]
}

export function barisMapelSusulan<T extends { examId: string }>(baris: T[], examId: string): T[] {
  return examId ? baris.filter(b => b.examId === examId) : []
}

// Entri jadwal susulan untuk time table Daftar Ujian: satu entri per ujian + jendela waktu,
// agar susulan yang dibuat operator muncul di list jadwal pada tanggal/jam susulannya
// (bukan hanya tersimpan diam-diam di penugasan siswa).
export interface BarisJadwalSusulan {
  assignmentId: string
  examId: string
  classId: string
  susulanMulai: string
  susulanSelesai: string
  namaSiswa: string
  // Ruang + pengawas susulan: ruang otomatis dari ruang ujian siswa (0155),
  // pengawas diset sekali per ruang. Jadwal lama sebelum 0154 kosong: tetap
  // tampil di timetable.
  susulanRoomId?: string | null
  namaRuang?: string | null
  susulanSupervisorId?: string | null
  namaPengawas?: string | null
}

export interface RuangEntriJadwalSusulan {
  roomId: string
  namaRuang: string
  supervisorId: string
  namaPengawas: string
  jumlah: number
}

export interface EntriJadwalSusulan {
  key: string
  examId: string
  classId: string
  mulai: string
  selesai: string
  jumlah: number
  namaSiswa: string[]
  // Ruang+pengawas diringkas di dalam kartu rombel, BUKAN kartu per ruang:
  // satu kelas susulannya tersebar di banyak ruang ujian siswa, memisahkannya
  // membuat timetable membludak (193 kartu untuk satu sesi Bahasa Inggris).
  ruangan: RuangEntriJadwalSusulan[]
  // Penugasan siswa pemilik jendela ini: sasaran tepat Ubah/Hapus susulan.
  // Hanya jendela susulan penugasan ini yang disentuh, ujian aslinya tidak.
  assignmentIds: string[]
}

// Satu entri per ujian (rombel) + jendela susulan, sama seperti ujian reguler:
// sesi mapel yang sama berisi kartu per rombel, bukan per ruang/per siswa.
export function kelompokJadwalSusulan(baris: BarisJadwalSusulan[]): EntriJadwalSusulan[] {
  const entri = new Map<string, EntriJadwalSusulan>()
  for (const b of baris) {
    if (!b.examId || !b.susulanMulai || !b.susulanSelesai) continue
    const key = `${b.examId}::${b.classId ?? ''}::${b.susulanMulai}::${b.susulanSelesai}`
    let ada = entri.get(key)
    if (!ada) {
      ada = {
        key, examId: b.examId, classId: b.classId ?? '', mulai: b.susulanMulai, selesai: b.susulanSelesai,
        jumlah: 0, namaSiswa: [], ruangan: [], assignmentIds: []
      }
      entri.set(key, ada)
    }
    ada.jumlah++
    if (b.namaSiswa) ada.namaSiswa.push(b.namaSiswa)
    if (b.assignmentId) ada.assignmentIds.push(b.assignmentId)
    const roomId = b.susulanRoomId ?? ''
    const supervisorId = b.susulanSupervisorId ?? ''
    if (roomId || supervisorId) {
      const ruang = ada.ruangan.find(r => r.roomId === roomId && r.supervisorId === supervisorId)
      if (ruang) ruang.jumlah++
      else ada.ruangan.push({ roomId, namaRuang: b.namaRuang ?? '', supervisorId, namaPengawas: b.namaPengawas ?? '', jumlah: 1 })
    }
  }
  const hasil = [...entri.values()]
  for (const e of hasil) {
    e.namaSiswa.sort((a, b) => a.localeCompare(b, 'id-ID'))
    e.ruangan.sort((a, b) => a.namaRuang.localeCompare(b.namaRuang, 'id-ID', { numeric: true }))
  }
  hasil.sort((a, b) => a.mulai.localeCompare(b.mulai) || a.examId.localeCompare(b.examId))
  return hasil
}

// Ringkasan ruang+pengawas satu kartu rombel susulan, tanpa kartu per ruang.
export function ringkasRuangPengawasSusulan(ruangan: RuangEntriJadwalSusulan[]): string {
  const beruang = ruangan.filter(r => r.namaRuang)
  const pengawas = [...new Set(ruangan.map(r => r.namaPengawas).filter(Boolean))]
  if (!beruang.length) return pengawas.length ? `Pengawas ${pengawas.join(', ')}` : ''
  if (beruang.length === 1) {
    const r = beruang[0]!
    return r.namaPengawas ? `${r.namaRuang} \\u00b7 Pengawas ${r.namaPengawas}` : r.namaRuang
  }
  const contoh = beruang.slice(0, 3).map(r => r.namaRuang).join(', ')
  const sisa = beruang.length > 3 ? '\\u2026' : ''
  return `${beruang.length} ruang \\u00b7 ${contoh}${sisa}`
    + (pengawas.length ? ` \\u00b7 ${pengawas.length} pengawas` : '')
}

// Hitungan "berlangsung" header mapel: ujian reguler per rombel, susulan per
// SESI (satu jendela susulan mapel yang sama = 1, walau banyak rombel/ruang).
export function hitungBerlangsungTimetable(
  exams: { status: string, susulan?: { mulai: string, selesai: string } | null, susulanTambahan?: { slotId: string } | null }[]
): number {
  let reguler = 0
  const sesiSusulan = new Set<string>()
  for (const e of exams) {
    if (e.status !== 'Berlangsung') continue
    if (e.susulanTambahan) sesiSusulan.add(`tambahan::${e.susulanTambahan.slotId}`)
    else if (e.susulan) sesiSusulan.add(`${e.susulan.mulai}::${e.susulan.selesai}`)
    else reguler++
  }
  return reguler + sesiSusulan.size
}

// Pewarisan pengawas susulan: bila ruang otomatis siswa sudah punya jadwal susulan lain
// pada jendela beririsan yang ber-pengawas (mis. X AK sudah dibuat, lalu XI TSM menyusul
// di ruang + jendela sama), pengawasnya diwarisi otomatis — operator tidak set ulang.
// Sumbernya baris susulan mendatang yang sudah termuat untuk timetable (tanpa query
// tambahan). abaikanAssignmentIds = penugasan entri sendiri saat mode Ubah, agar
// pewarisan tidak bentrok/terpicu oleh jadwalnya sendiri.
export interface PengawasWarisanSusulan {
  supervisorId: string
  namaPengawas: string
}

export function pengawasWarisanSusulan(
  baris: BarisJadwalSusulan[],
  roomId: string,
  mulai: string,
  selesai: string,
  abaikanAssignmentIds: string[] = []
): PengawasWarisanSusulan | null {
  if (!roomId || !mulai || !selesai) return null
  const mulaiMs = Date.parse(mulai)
  const selesaiMs = Date.parse(selesai)
  if (!Number.isFinite(mulaiMs) || !Number.isFinite(selesaiMs) || selesaiMs <= mulaiMs) return null
  const abaikan = new Set(abaikanAssignmentIds)
  const cocok = baris
    .filter(b => b.susulanRoomId === roomId && b.susulanSupervisorId && !abaikan.has(b.assignmentId)
      && Date.parse(b.susulanMulai) < selesaiMs && mulaiMs < Date.parse(b.susulanSelesai))
    .sort((a, b) => a.susulanMulai.localeCompare(b.susulanMulai))
  const pertama = cocok[0]
  return pertama ? { supervisorId: pertama.susulanSupervisorId!, namaPengawas: pertama.namaPengawas ?? '' } : null
}

// Grup ruang otomatis siswa tercentang (0155): ruang susulan TIDAK dipilih manual —
// mengikuti ruang ujian tiap siswa (roomId/roomName dari RPC daftar susulan).
// Ahmad di Ruang 03 -> susulannya di Ruang 03. Siswa tanpa ruang masuk grup
// "Belum ada ruang" (roomId '') agar jelas dan simpan bisa ditolak di klien;
// server juga menolak. Grup tanpa ruang selalu terakhir.
export interface SiswaRuangSusulan {
  assignmentId: string
  nama?: string
  roomId?: string | null
  roomName?: string | null
}

export interface GrupRuangSusulan {
  roomId: string // '' = belum ada ruang
  namaRuang: string
  jumlah: number
  assignmentIds: string[]
  namaSiswa: string[]
}

export function grupRuangSusulan(siswa: SiswaRuangSusulan[]): GrupRuangSusulan[] {
  const grup = new Map<string, GrupRuangSusulan>()
  for (const s of siswa) {
    const roomId = s.roomId ?? ''
    const ada = grup.get(roomId)
    if (ada) {
      ada.jumlah++
      if (s.assignmentId) ada.assignmentIds.push(s.assignmentId)
      if (s.nama) ada.namaSiswa.push(s.nama)
      if (roomId && ada.namaRuang === 'Ruang ujian' && s.roomName) ada.namaRuang = s.roomName
    } else {
      grup.set(roomId, {
        roomId,
        namaRuang: roomId ? (s.roomName || 'Ruang ujian') : 'Belum ada ruang',
        jumlah: 1,
        assignmentIds: s.assignmentId ? [s.assignmentId] : [],
        namaSiswa: s.nama ? [s.nama] : []
      })
    }
  }
  const hasil = [...grup.values()]
  for (const g of hasil) g.namaSiswa.sort((a, b) => a.localeCompare(b, 'id-ID'))
  hasil.sort((a, b) => (a.roomId ? 0 : 1) - (b.roomId ? 0 : 1)
    || a.namaRuang.localeCompare(b.namaRuang, 'id-ID') || a.roomId.localeCompare(b.roomId))
  return hasil
}

// Rencana pengawas per ruang: grup ruang otomatis + pengawas warisan per ruang
// (ruang+jam beririsan yang sudah ber-pengawas susulan tidak perlu diset lagi).
// Sumber pewarisan baris susulan mendatang yang sudah termuat — tanpa query tambahan.
export interface RencanaPengawasRuangSusulan extends GrupRuangSusulan {
  warisan: PengawasWarisanSusulan | null
}

export function rencanaPengawasRuangSusulan(
  siswaTerpilih: SiswaRuangSusulan[],
  barisJadwal: BarisJadwalSusulan[],
  mulai: string,
  selesai: string,
  abaikanAssignmentIds: string[] = []
): RencanaPengawasRuangSusulan[] {
  return grupRuangSusulan(siswaTerpilih).map(g => ({
    ...g,
    warisan: g.roomId
      ? pengawasWarisanSusulan(barisJadwal, g.roomId, mulai, selesai, abaikanAssignmentIds)
      : null
  }))
}

// Payload p_pengawas_per_ruang RPC jadwal susulan (0155): satu entri per ruang
// otomatis. Ruang ber-warisan dikirim supervisorId null agar server mewarisi
// pengawas terjadwalnya; grup tanpa ruang tidak pernah dikirim (simpan ditolak
// sebelum RPC). Klien tidak mengirim ruang per siswa — server menurunkan ruang
// dari ruang ujian tiap siswa.
export interface PengawasPerRuangSusulan {
  roomId: string
  supervisorId: string | null
}

export function payloadPengawasPerRuangSusulan(
  rencana: RencanaPengawasRuangSusulan[],
  pilihan: Record<string, string | undefined>
): PengawasPerRuangSusulan[] {
  return rencana
    .filter(g => g.roomId)
    .map(g => ({ roomId: g.roomId, supervisorId: g.warisan ? null : (pilihan[g.roomId] || null) }))
}

export function statusJadwalSusulan(mulai: string, selesai: string, sekarangMs: number): 'Terjadwal' | 'Berlangsung' | 'Selesai' {
  const mulaiMs = Date.parse(mulai)
  const selesaiMs = Date.parse(selesai)
  if (!Number.isFinite(mulaiMs) || !Number.isFinite(selesaiMs)) return 'Terjadwal'
  if (sekarangMs < mulaiMs) return 'Terjadwal'
  if (sekarangMs <= selesaiMs) return 'Berlangsung'
  return 'Selesai'
}

// --- Ujian Susulan Tambahan (0157): sesi Senin/Selasa Jam 1-3, mapel tiap jam
// ditentukan panitia, tidak terikat ruang/jadwal ujian asli. ---
export interface SlotSusulanTambahan {
  id?: string
  jam: number
  mulai: string // ISO
  selesai: string // ISO
  supervisorId: string
  subjectIds: string[]
}

export function validasiSlotSusulanTambahan(slots: SlotSusulanTambahan[]): string | null {
  if (!slots.length || slots.length > 6) return 'Sesi susulan tambahan harus berisi 1 sampai 6 slot jam.'
  for (const s of slots) {
    if (![1, 2, 3].includes(s.jam)) return 'Jam slot susulan tambahan harus Jam 1, 2, atau 3.'
    const mulai = Date.parse(s.mulai)
    const selesai = Date.parse(s.selesai)
    if (!Number.isFinite(mulai) || !Number.isFinite(selesai) || selesai <= mulai) {
      return `Jam selesai Jam ${s.jam} harus setelah jam mulainya.`
    }
    if (!s.supervisorId) return `Pengawas standby Jam ${s.jam} wajib dipilih.`
    if (!s.subjectIds.length) return `Mapel Jam ${s.jam} wajib ditentukan panitia (minimal satu mapel).`
  }
  const urut = [...slots].sort((a, b) => Date.parse(a.mulai) - Date.parse(b.mulai))
  for (let i = 1; i < urut.length; i++) {
    if (Date.parse(urut[i].mulai) < Date.parse(urut[i - 1].selesai)) {
      return 'Slot jam dalam satu sesi susulan tambahan tidak boleh beririsan.'
    }
  }
  return null
}

export type KeadaanSlotTambahan = 'belum' | 'berlangsung' | 'lewat'
export function keadaanSlotTambahan(mulai: string, selesai: string, sekarang: number): KeadaanSlotTambahan {
  if (sekarang < Date.parse(mulai)) return 'belum'
  if (sekarang >= Date.parse(selesai)) return 'lewat'
  return 'berlangsung'
}

// Siswa hanya masuk mapel yang panitia jadwalkan di slot aktif dan hanya bila
// belum tuntas di mapel itu; satu ujian per slot (sudah klaim mapel lain = tutup).
export function bisaKlaimSlotTambahan(input: {
  keadaan: KeadaanSlotTambahan
  eligible: boolean
  sudahKlaimIni: boolean
  sudahKlaimLain: boolean
}): boolean {
  if (input.sudahKlaimIni) return input.keadaan === 'berlangsung'
  return input.keadaan === 'berlangsung' && input.eligible && !input.sudahKlaimLain
}
