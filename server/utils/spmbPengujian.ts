// Server Pengujian Bank Soal SPMB oleh Guru (migrasi 0186).
// Assignment diberikan Superadmin; guru mengerjakan persis ujian calon siswa
// (atau semua soal bank) sebagai pra-testing. Kunci jawaban hanya di server
// sampai guru mengumpulkan; hasil terpisah dari spmb_tes/data calon.
import { serverSupabaseServiceRole, serverSupabaseUser } from '#supabase/server'
import { PRIMARY_SUPERADMIN_EMAIL } from './adminUsersGate'
import { adalahAdminMetadata } from '../../app/utils/roleMetadata'
import { bankSoalJenjang, type JenjangKey } from './spmbFlow'
import { wajibStaf } from './wajibStaf'
import { sidik, acakan, kocok } from '../../app/utils/cbtAcak'
import { kelompokMapel, soalPerMapel } from '../../app/utils/spmbFlowCore'
import { soalPublikGuru, type SoalBank } from '../../app/utils/spmbPengujianCore'

export const PESAN_SQL_0186 = 'Fitur pengujian bank soal belum aktif. Jalankan SQL 0186_pengujian_bank_soal_spmb.sql di Studio Supabase self-hosted (VPS) terlebih dahulu.'
export const tabelPengujianAda = (error: any) => !error || !['42P01', 'PGRST205', 'PGRST204'].includes(String(error.code || ''))

const galat = (kode: number, pesan: string) => createError({ statusCode: kode, statusMessage: pesan })

/**
 * Gerbang Superadmin saja (assign/reset/cabut/lihat semua hasil):
 * email utama, role resmi app_metadata, atau peran RBAC terkunci.
 * user_metadata TIDAK pernah dipercaya (fix 0ee0097). Fail-closed.
 */
export async function gerbangSuperadminPengujian(event: any) {
  let claims: any = null
  try { claims = await serverSupabaseUser(event) } catch { claims = null }
  if (!claims?.sub) throw galat(401, 'Silakan masuk terlebih dahulu.')
  const supabase: any = serverSupabaseServiceRole(event)
  const { data: callerData, error } = await supabase.auth.admin.getUserById(claims.sub)
  const caller = callerData?.user
  if (error || !caller?.email) throw galat(401, 'Akun tidak dapat diverifikasi.')
  const email = String(caller.email).toLowerCase()
  const konteks = { supabase, uid: String(claims.sub), email }
  if (email === PRIMARY_SUPERADMIN_EMAIL || adalahAdminMetadata(caller)) return konteks
  try {
    const { data: guru } = await supabase.from('teachers').select('id').eq('user_id', claims.sub).maybeSingle()
    const subjek = [String(claims.sub), guru?.id ? String(guru.id) : null].filter(Boolean) as string[]
    const { data: tugas } = await supabase.from('rbac_assignments').select('peran_id').in('subjek_id', subjek)
    const peranIds = [...new Set((tugas || []).map((t: any) => String(t.peran_id)))]
    if (peranIds.length) {
      const { data: terkunci } = await supabase.from('rbac_roles').select('id').in('id', peranIds).eq('terkunci', true)
      if (terkunci?.length) return konteks
    }
  } catch { /* RBAC belum tersedia: tetap fail-closed */ }
  throw galat(403, 'Pengujian bank soal hanya dikelola Superadmin.')
}

/** Identitas guru dari sesi login (teachers.user_id). Bukan guru tertaut = null. */
export async function guruDariSesi(event: any) {
  const claims: any = await wajibStaf(event)
  const supabase: any = serverSupabaseServiceRole(event)
  const { data: guru } = await supabase.from('teachers')
    .select('id, name, grade, phone, user_id').eq('user_id', claims.sub).maybeSingle()
  return { supabase, uid: String(claims.sub), email: String(claims.email || ''), guru: guru || null }
}

/** Konfigurasi ujian calon terdekat (gelombang tes_at >= sekarang, else terakhir): jumlah/durasi/acak. */
export async function konfigurasiTesCalon(supabase: any) {
  const { data } = await supabase.from('spmb_gelombang').select('*').order('gelombang')
  const daftar = (data || []) as any[]
  const kini = Date.now()
  const terdekat = daftar
    .filter(g => g.tes_at && new Date(g.tes_at).getTime() >= kini)
    .sort((a, b) => new Date(a.tes_at).getTime() - new Date(b.tes_at).getTime())[0]
  const g = terdekat || daftar[daftar.length - 1] || null
  return {
    gelombang: g?.gelombang ?? null,
    tes_at: g?.tes_at ?? null,
    jumlah_soal: Number(g?.jumlah_soal) || 40,
    durasi_menit: Number(g?.durasi_menit) || 60,
    acak_soal: g?.acak_soal !== false
  }
}

/**
 * Susun soal satu attempt + urutan pilihan tampil, deterministik dari
 * assignment+attempt (refresh tidak mengubah soal). Mode persis: jumlah
 * dibagi rata per mapel seperti calon siswa (soalPerMapel), urutan soal &
 * pilihan diacak dalam mapel bila acak. Mode semua: seluruh bank per mapel.
 * Mengembalikan soal TANPA kunci untuk browser + snapshot id/urut disimpan.
 */
export async function susunSoalPengujian(supabase: any, a: any) {
  const bank = await bankSoalJenjang(supabase, a.jenjang as JenjangKey) as SoalBank[]
  if (!bank.length) throw galat(400, `Bank soal ${a.jenjang} masih kosong.`)
  const benih = `${a.id}|attempt-${a.attempt || 1}`
  let dipilih: SoalBank[]
  if (a.mode === 'semua') {
    dipilih = kelompokMapel(bank).flatMap(([, daftar]) => daftar)
  } else if (a.acak === false) {
    dipilih = soalPerMapel(bank, Number(a.jumlah_soal) || 40, null)
  } else {
    // Geser jendela per guru agar himpunan soal antar penguji berbeda.
    dipilih = soalPerMapel(bank, Number(a.jumlah_soal) || 40, { benih: `${a.jenjang}|bank-spmb`, geser: sidik(benih) % 97 })
  }
  const rnd = acakan(sidik(`${benih}|urut`))
  const soalIds: string[] = []
  const urutanOpsi: Record<string, number[]> = {}
  const publik = kelompokMapel(dipilih).flatMap(([mapel, daftar]) =>
    (a.mode !== 'semua' && a.acak !== false ? kocok(daftar, rnd) : daftar).map((q) => {
      const urut = a.mode !== 'semua' && a.acak !== false ? kocok([0, 1, 2, 3], rnd) : [0, 1, 2, 3]
      soalIds.push(q.id)
      urutanOpsi[q.id] = urut
      return soalPublikGuru({ ...q, mapel }, urut)
    }))
  return { publik, soalIds, urutanOpsi }
}

/** Soal attempt dari snapshot id (untuk skoring/review sesudah kumpul). */
export async function soalAttemptPengujian(supabase: any, a: any): Promise<SoalBank[]> {
  const bank = await bankSoalJenjang(supabase, a.jenjang as JenjangKey) as SoalBank[]
  const peta = new Map(bank.map(q => [q.id, q]))
  return ((a.soal_ids || []) as string[]).map(id => peta.get(id)).filter(Boolean) as SoalBank[]
}
