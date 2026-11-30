// Jalur server Uji Bank Soal: guru/staf mencoba bank soal di aplikasi CBT. Identitas = sesi login (bukan NIS/token);
// semua tabel uji_bank_* hanya bisa diakses service role.
import { serverSupabaseClient, serverSupabaseUser } from '#supabase/server'
import type { H3Event } from 'h3'
import { klienService } from './cbtSiswa'
import { wajibStaf } from './wajibStaf'

export const UUID_UJI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const SUMBER_UJI = ['cbt', 'ujian_harian'] as const
export const tabelBank = (source: string) => (source === 'cbt' ? 'question_banks' : 'ujian_harian_banks')
export const tabelSoal = (source: string) => (source === 'cbt' ? 'questions' : 'ujian_harian_questions')

export const galat = (kode: number, pesan: string) => createError({ statusCode: kode, statusMessage: pesan })
// Pesan galat database tidak boleh bocor ke klien.
export const galatDb = (error: any, pesan = 'Data pengujian gagal diproses.') => {
  if (error) { console.error('[cbt-uji]', error.message || error); throw galat(500, pesan) }
}

export interface KonteksUji { uid: string, email: string, db: ReturnType<typeof klienService>, body: Record<string, any> }

// Gerbang semua endpoint aplikasi: harus staf, header no-store, body objek.
export async function bukaUji(event: H3Event): Promise<KonteksUji> {
  await wajibStaf(event)
  const user: any = await serverSupabaseUser(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const body = await readBody(event).catch(() => null)
  return {
    uid: String(user.sub), email: String(user.email || ''), db: klienService(event),
    body: body && typeof body === 'object' ? body : {}
  }
}

export interface PengujiBaris { id: string, source: 'cbt' | 'ujian_harian', bank_id: string, user_id: string }
export interface SesiBaris {
  id: string, penguji_id: string, user_id: string, acak: boolean, jumlah: any, soal_ids: string[], durasi: number,
  jawaban: Record<string, { a: unknown, d: boolean }>, pelanggaran: number, mulai_pada: string | null,
  dikumpulkan: string | null, hasil: any, catatan: string | null, created_at: string
}

// examId (UUID penugasan) wajib ada dan milik pengguna yang login.
export async function penugasanUji(ctx: KonteksUji): Promise<PengujiBaris> {
  const id = ctx.body.examId
  if (typeof id !== 'string' || !UUID_UJI.test(id)) throw galat(400, 'Data pengujian tidak valid.')
  const { data, error } = await ctx.db.from('uji_bank_penguji').select('id, source, bank_id, user_id').eq('id', id).eq('user_id', ctx.uid).maybeSingle()
  galatDb(error)
  if (!data) throw galat(404, 'Pengujian tidak ditemukan.')
  return data as PengujiBaris
}

// Sesi terbaru yang belum dikumpulkan.
export async function sesiAktifUji(ctx: KonteksUji, pengujiId: string): Promise<SesiBaris | null> {
  const { data, error } = await ctx.db.from('uji_bank_sesi').select('*').eq('penguji_id', pengujiId).is('dikumpulkan', null)
    .order('created_at', { ascending: false }).limit(1).maybeSingle()
  galatDb(error)
  return (data as SesiBaris) ?? null
}

export const sisaDetikUji = (s: Pick<SesiBaris, 'mulai_pada' | 'durasi'>): number | null =>
  s.mulai_pada ? Math.max(0, Math.floor(s.durasi * 60 - (Date.now() - new Date(s.mulai_pada).getTime()) / 1000)) : null

// Bank per penugasan; penugasan yang bank-nya sudah dihapus tidak ada di peta.
export async function petaBankUji(db: KonteksUji['db'], penguji: PengujiBaris[]) {
  const hasil = new Map<string, any>()
  for (const source of SUMBER_UJI) {
    const ids = [...new Set(penguji.filter(p => p.source === source).map(p => p.bank_id))]
    if (!ids.length) continue
    const { data, error } = await db.from(tabelBank(source)).select('id, name, code, subject, classroom').in('id', ids)
    galatDb(error)
    const bank = new Map((data || []).map((b: any) => [b.id, b]))
    for (const p of penguji) if (p.source === source && bank.has(p.bank_id)) hasil.set(p.id, bank.get(p.bank_id))
  }
  return hasil
}

// Penyusun bank (admin): lolos bank_soal_boleh memakai KLIEN PENGGUNA agar auth.uid() dikenali fungsi tersebut.
export async function gerbangBankUji(event: H3Event, source: unknown, bankId: unknown) {
  await wajibStaf(event)
  if (typeof source !== 'string' || !(SUMBER_UJI as readonly string[]).includes(source) || typeof bankId !== 'string' || !UUID_UJI.test(bankId)) {
    throw galat(400, 'Sumber atau bank soal tidak valid.')
  }
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const db = klienService(event)
  const { data: bank, error } = await db.from(tabelBank(source)).select('owner_teacher_id, class_id, grade').eq('id', bankId).maybeSingle()
  galatDb(error)
  if (!bank) throw galat(404, 'Bank soal tidak ditemukan.')
  const user: any = await serverSupabaseClient(event)
  const { data: boleh } = await user.rpc('bank_soal_boleh', { p_owner: bank.owner_teacher_id ?? null, p_class: bank.class_id ?? null, p_grade: bank.grade ?? null })
  if (boleh !== true) throw galat(403, 'Anda tidak berhak mengelola pengujian bank soal ini.')
  const u: any = await serverSupabaseUser(event)
  return { db, source: source as PengujiBaris['source'], bankId, uid: String(u.sub) }
}

// Gabung jawaban kiriman [{q,a,d}] ke peta tersimpan; q harus soal sesi ini.
export function gabungJawabanUji(s: Pick<SesiBaris, 'soal_ids' | 'jawaban'>, masuk: unknown) {
  if (masuk === undefined) return s.jawaban || {}
  if (!Array.isArray(masuk) || masuk.length > 300) throw galat(400, 'Data jawaban tidak valid.')
  const sah = new Set(s.soal_ids)
  const peta = { ...(s.jawaban || {}) }
  for (const j of masuk as any[]) {
    if (!j || typeof j.q !== 'string' || !sah.has(j.q)) throw galat(400, 'Data jawaban tidak valid.')
    if (JSON.stringify(j.a ?? null).length > 20000) throw galat(400, 'Jawaban terlalu panjang.')
    peta[j.q] = { a: j.a ?? null, d: j.d === true }
  }
  return peta
}
