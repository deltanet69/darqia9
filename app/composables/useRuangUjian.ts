// Akses data Ruang Ujian (migrasi 0033). Semua aturan berat (kapasitas, satu siswa satu ruang,
// pembagian acak) dijaga fungsi database; di sini hanya pemanggilan tipis.
import type { ProgresRow } from './ruangUjianCore'
import type { AksiRbac } from './rbacCore'

export interface RuangUjian {
  id: string
  grade: 'SMP' | 'SMK'
  periode: string
  name: string
  capacity: number
  supervisorId: string | null
  jumlahSiswa: number
}

export type JenisSeb = 'ruang' | 'kelas'

export interface TautanUjian {
  exam_id: string
  room_id: string
  supervisor_id: string | null
}

export interface KodeQuitSeb {
  kode: string | null
  kodeLama?: string[] // kode sebelum Generate ulang, terbaru di depan (migrasi 0086)
  sesiAktif?: number // siswa yang sedang ujian; generate ulang ditolak selama > 0 (migrasi 0087)
  diubahPada: string
  diubahOleh: string
}

export interface AnggotaRuang {
  studentId: string
  nama: string
  nis: string
  classId: string | null
  kelas: string
}

export interface SiswaBebas {
  id: string
  nama: string
  nis: string
  classId: string
  kelas: string
}

export interface AlertRuang {
  violation_id: string
  student_id: string
  student_name: string
  class_name: string | null
  exam_id: string
  exam_name: string
  violation_type: string
  occurrence: number
  locked: boolean
  unlock_code: string | null
  occurred_at: string
  unlocked_at: string | null
}

export const useRuangUjian = () => {
  const client = useSupabaseClient()
  const galat = (error: { message: string } | null) => { if (error) throw new Error(error.message) }
  // Ruang ujian hanya dikelola Superadmin; guru dan wali kelas hanya memantau (muat/progres/peringatan).
  const rbac = useRbac()
  // RBAC sub-modul Ruang Ujian (akun belum ditugaskan: aturan lama — hanya Superadmin).
  const wajib = (aksi: AksiRbac) => {
    if (!rbac.bolehAksi('Manajemen CBT', 'rooms', aksi, rbac.adalahSuperadmin.value)) throw new Error(`Peran Anda tidak memiliki izin ${aksi} di Ruang Ujian.`)
  }

  const muatPeriodeRiwayat = async (grade: string): Promise<string[]> => {
    const { data, error } = await client.from('exam_rooms').select('periode').eq('grade', grade).is('deleted_at', null)
    galat(error)
    return (data ?? []).map((row: any) => row.periode)
  }

  const muatRuang = async (grade: string, periode: string): Promise<RuangUjian[]> => {
    const { data, error } = await client.from('exam_rooms')
      .select('id, grade, periode, name, capacity, supervisor_id, exam_room_members(count)')
      .eq('grade', grade).eq('periode', periode).is('deleted_at', null).is('exam_room_members.deleted_at', null).order('name')
    galat(error)
    return (data ?? []).map((row: any) => ({
      id: row.id, grade: row.grade, periode: row.periode, name: row.name, capacity: row.capacity,
      supervisorId: row.supervisor_id ?? null, jumlahSiswa: row.exam_room_members?.[0]?.count ?? 0
    }))
  }

  const simpanRuang = async (input: { id?: string, grade: string, periode: string, name: string, capacity: number, supervisorId: string | null }) => {
    wajib(input.id ? 'ubah' : 'buat')
    const payload = { grade: input.grade, periode: input.periode, name: input.name.trim(), capacity: input.capacity, supervisor_id: input.supervisorId }
    const { data, error } = input.id
      ? await client.from('exam_rooms').update(payload).eq('id', input.id).select('id').single()
      : await client.from('exam_rooms').insert(payload).select('id').single()
    if (error?.code === '23505') throw new Error('Nama ruang sudah dipakai pada periode ini.')
    galat(error)
    return (data as any).id as string
  }

  const hapusRuang = async (id: string) => {
    wajib('hapus')
    // Soft delete: ruang dan anggotanya ditandai dihapus, datanya tetap ada di database.
    const { error } = await client.rpc('soft_delete_exam_room', { p_room: id })
    galat(error)
  }

  const generateRuang = async (input: { grade: string, periode: string, jumlahRuang: number, kapasitas: number, classIds: string[] | null, supervisorId: string | null }) => {
    wajib('buat')
    const { data, error } = await client.rpc('generate_exam_rooms', {
      p_grade: input.grade, p_periode: input.periode, p_room_count: input.jumlahRuang, p_capacity: input.kapasitas,
      p_class_ids: input.classIds?.length ? input.classIds : null, p_supervisor: input.supervisorId
    })
    galat(error)
    return data as { ruang: number, siswa: number, sisa: number }
  }

  const isiAcak = async (roomId: string, jumlah: number | null, classIds: string[] | null) => {
    wajib('ubah')
    const { data, error } = await client.rpc('fill_exam_room_random', { p_room: roomId, p_count: jumlah, p_class_ids: classIds?.length ? classIds : null })
    galat(error)
    return Number(data)
  }

  const tambahAnggota = async (roomId: string, studentIds: string[]) => {
    wajib('ubah')
    const { data, error } = await client.rpc('add_exam_room_members', { p_room: roomId, p_student_ids: studentIds })
    galat(error)
    return Number(data)
  }

  const keluarkanAnggota = async (roomId: string, studentId: string) => {
    wajib('ubah')
    const { error } = await client.rpc('remove_exam_room_member', { p_room: roomId, p_student: studentId })
    galat(error)
  }

  const muatAnggota = async (roomId: string): Promise<AnggotaRuang[]> => {
    const { data, error } = await client.from('exam_room_members')
      .select('student_id, students(name, nis, class_id, classes(name))').eq('room_id', roomId).is('deleted_at', null)
    galat(error)
    return (data ?? []).map((row: any) => ({
      studentId: row.student_id, nama: row.students?.name ?? '-', nis: row.students?.nis ?? '-',
      classId: row.students?.class_id ?? null, kelas: row.students?.classes?.name ?? '-'
    })).sort((a: AnggotaRuang, b: AnggotaRuang) => a.nama.localeCompare(b.nama))
  }

  // PostgREST membatasi 1000 baris per permintaan, jadi ambil bertahap.
  const ambilSemua = async (buat: (from: number, to: number) => PromiseLike<{ data: any[] | null, error: any }>) => {
    const rows: any[] = []
    for (let from = 0; ; from += 1000) {
      const page = await buat(from, from + 999)
      galat(page.error)
      rows.push(...(page.data ?? []))
      if ((page.data?.length ?? 0) < 1000) return rows
    }
  }

  // Siswa aktif berkelas pada jenjang ini yang belum punya ruang pada periode tersebut.
  const muatSiswaBebas = async (grade: string, periode: string): Promise<SiswaBebas[]> => {
    const [siswa, terpakai] = await Promise.all([
      ambilSemua((from, to) => client.from('students').select('id, name, nis, class_id, classes(name)')
        .eq('active', true).eq('grade', grade).not('class_id', 'is', null).neq('student_status', 'Calon Siswa').order('id').range(from, to)),
      ambilSemua((from, to) => client.from('exam_room_members').select('student_id').eq('periode', periode).is('deleted_at', null).order('student_id').range(from, to))
    ])
    const dipakai = new Set(terpakai.map((row: any) => row.student_id))
    return siswa.filter((row: any) => !dipakai.has(row.id) && !/^SPMB /.test(row.classes?.name ?? '')).map((row: any) => ({
      id: row.id, nama: row.name, nis: row.nis ?? '-', classId: row.class_id, kelas: row.classes?.name ?? '-'
    })).sort((a: SiswaBebas, b: SiswaBebas) => a.nama.localeCompare(b.nama))
  }

  const muatProgres = async (roomId: string): Promise<ProgresRow[]> => {
    const { data, error } = await client.rpc('room_progress', { p_room: roomId })
    galat(error)
    return (data ?? []) as ProgresRow[]
  }

  const muatAlert = async (roomId: string): Promise<AlertRuang[]> => {
    const { data, error } = await client.rpc('room_alerts', { p_room: roomId })
    galat(error)
    return (data ?? []) as AlertRuang[]
  }

  const bukaKunci = async (violationId: string) => {
    const { error } = await client.rpc('unlock_exam_violation', { p_violation: violationId })
    galat(error)
  }

  // Ujian yang sudah ditautkan ke ruang (lintas kelas) dengan daftar ruang dan pengawas jadwalnya (migrasi 0088).
  const muatTautanUjian = async (roomIds: string[]): Promise<TautanUjian[]> => {
    if (!roomIds.length) return []
    // Tautan semua sesi bisa lewat 1000 baris (SMP PAS 1295): tanpa paging, jadwal yang
    // sedang berjalan terpotong batas PostgREST dan tidak muncul di akun pengawas.
    const ambil = (kolom: string) => ambilSemua((from, to) => client.from('exam_room_exams').select(kolom)
      .in('room_id', roomIds).order('exam_id').order('room_id').range(from, to))
    let data: any[]
    try {
      data = await ambil('exam_id, room_id, supervisor_id')
    } catch (e: any) {
      // Migrasi 0088 belum dijalankan: ruang tetap tampil, pengawas jadwal kosong.
      if (!/supervisor_id/.test(String(e?.message ?? e))) throw e
      data = await ambil('exam_id, room_id')
    }
    return data.map(row => ({ ...row, supervisor_id: row.supervisor_id ?? null })) as TautanUjian[]
  }

  // Pengawas per ruang + jadwal. Hak akses dan bentrok jam pengawas dijaga trigger database (0088).
  const tugaskanPengawas = async (roomId: string, examIds: string[], supervisorId: string | null) => {
    wajib('ubah')
    const { error } = await client.from('exam_room_exams').update({ supervisor_id: supervisorId }).eq('room_id', roomId).in('exam_id', examIds)
    galat(error)
  }

  // Ujian kelas siswa ruang ini (dari Daftar Ujian) ditautkan otomatis (migrasi 0091). Mengembalikan jadwal yang ditolak.
  const sinkronJadwal = async (roomId: string): Promise<string[]> => {
    wajib('ubah')
    const { data, error } = await client.rpc('sinkron_jadwal_ruang', { p_room: roomId })
    galat(error)
    return (data ?? []) as string[]
  }

  // Kode quit SEB iOS per ruang CBT (migrasi 0061) atau per kelas LMS (0062). Hak akses & log dijaga fungsi database.
  const kodeQuitSeb = async (jenis: JenisSeb, id: string, tampil = false) => {
    const { data, error } = jenis === 'kelas'
      ? await client.rpc('seb_kode_quit_kelas', { p_class: id, p_tampil: tampil })
      : await client.rpc('seb_kode_quit', { p_room: id, p_tampil: tampil })
    galat(error)
    return data as KodeQuitSeb
  }
  const generateKodeQuitSeb = async (jenis: JenisSeb, id: string) => {
    const { data, error } = jenis === 'kelas'
      ? await client.rpc('seb_generate_kode_quit_kelas', { p_class: id })
      : await client.rpc('seb_generate_kode_quit', { p_room: id })
    galat(error)
    return data as KodeQuitSeb
  }

  return {
    muatPeriodeRiwayat, muatRuang, simpanRuang, hapusRuang, generateRuang, isiAcak, tambahAnggota,
    keluarkanAnggota, muatAnggota, muatSiswaBebas, muatProgres, muatAlert, bukaKunci,
    muatTautanUjian, sinkronJadwal, tugaskanPengawas, kodeQuitSeb, generateKodeQuitSeb
  }
}
