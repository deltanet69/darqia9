// Lapisan data Keuangan Sekolah (migrasi 0026) — dirancang RINGAN:
// - Daftar & overview membaca view agregat keuangan_rekap (maks 4 baris per
//   siswa), bukan memindai seluruh riwayat pembayaran.
// - Siswa dibaca dari tabel students dengan kolom seperlunya saja.
// - Semua himpunan kecil (paket, penetapan, rekap, cut-off, keterangan)
//   dimuat SEKALI per grade lalu disimpan di state bersama; pindah tab /
//   buka-tutup halaman tidak mengunduh ulang. Riwayat global & rincian
//   per siswa dimuat terpaginasi / per NIS saat dibutuhkan saja.
// - Selama migrasi 0026 belum dijalankan, halaman masuk mode contoh lokal
//   (data keuanganCore) dengan banner penanda — pola yang sama seperti
//   Tiketing sebelum migrasi 0025 dijalankan.
import { computed, ref } from 'vue'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  BAYAR_CONTOH, CUTOFF_CONTOH, KETERANGAN_AWAL, PAKET_CONTOH, PENETAPAN_CONTOH, SISWA_CONTOH,
  berkasBuktiSerahValid, formatTanggal, hitungSiswa, jejakUbahBayar, pathBuktiSerah, rentangMingguIni, ringkasKeterangan, selisihHari, statusDari,
  type BarisSiswa, type Cutoff, type Grade, type ItemBayar, type PaketKeuangan, type Pembayaran,
  type PenetapanSiswa, type RekapBayar, type SiswaInduk
} from './keuanganCore'
import { kompresGambar } from '~/utils/kompresGambar'

// Release Tagihan (meeting 4 Nov 2026): tagihan satu tingkat dinyatakan
// resmi diterbitkan ke wali — nanti tampil sebagai notifikasi di Portal
// Orang Tua (portalnya belum dibangun; sekarang aksi + datanya dulu).
export interface RilisTagihan { nis: string, tingkat: number, pada: string, oleh: string }

interface KeadaanKeuangan {
  keadaan: 'siap' | 'belum-migrasi' | 'galat'
  memuat: boolean
  termuatGrade: Grade | null
  paket: PaketKeuangan[]
  keterangan: string[]
  siswaInduk: SiswaInduk[]
  penetapan: PenetapanSiswa[]
  rekap: RekapBayar[]
  cutoffs: Cutoff[]
  rilis: RilisTagihan[]
  bayarLokal: Pembayaran[]
  urutKwitansiLokal: number
}

const buatAwal = (): KeadaanKeuangan => ({
  keadaan: 'siap', memuat: false, termuatGrade: null,
  paket: [], keterangan: [...KETERANGAN_AWAL], siswaInduk: [], penetapan: [], rekap: [], cutoffs: [], rilis: [],
  bayarLokal: [], urutKwitansiLokal: 100
})

const KOL_PEMBAYARAN = 'id, no_kwitansi, no_invoice, grade, nis, tingkat, nominal, keterangan, metode, petugas, tanggal, cutoff_id'
const KOL_CUTOFF = 'id, kode, grade, dari, sampai, trx, total, oleh, bukti, jumlah_setor, bukti_path, bukti_nama, bukti_pada'
const BUCKET_BUKTI = 'keuangan-bukti'

export const useKeuangan = () => {
  const client = useSupabaseClient() as unknown as SupabaseClient
  const { catat } = useLogAktivitas()
  const state = useState<KeadaanKeuangan>('keuangan', buatAwal)
  const pesanGalat = ref('')

  const lokal = computed(() => state.value.keadaan === 'belum-migrasi')

  // Petugas = akun yang sedang login (nama guru tertaut > nama metadata > email).
  // Tidak pernah nama hardcode: siapa yang input, dia yang tercatat.
  let namaPetugasCache = ''
  const namaPetugasSaya = async (): Promise<string> => {
    if (namaPetugasCache) return namaPetugasCache
    try {
      const { data } = await client.auth.getUser()
      const u = data?.user
      if (u?.id) {
        try {
          const { data: guru } = await client.from('teachers').select('name').eq('user_id', u.id).maybeSingle()
          if (guru?.name) namaPetugasCache = guru.name
        } catch { /* kolom user_id belum ada */ }
        if (!namaPetugasCache) {
          const meta: any = u.user_metadata
          namaPetugasCache = String(meta?.name || meta?.full_name || '').trim() || u.email || ''
        }
      }
    } catch { /* belum login */ }
    return namaPetugasCache || 'Petugas Keuangan'
  }

  const tanganiGalat = (error: any): boolean => {
    const pesan = String(error?.message || error || '')
    if (error?.code === '42P01' || error?.code === 'PGRST205' || /does not exist|schema cache|Could not find the table/i.test(pesan)) {
      masukModeLokal()
      return true
    }
    pesanGalat.value = pesan
    return false
  }

  const masukModeLokal = () => {
    if (state.value.keadaan === 'belum-migrasi') return
    state.value.keadaan = 'belum-migrasi'
    state.value.paket = structuredClone(PAKET_CONTOH)
    state.value.keterangan = [...KETERANGAN_AWAL]
    state.value.siswaInduk = structuredClone(SISWA_CONTOH)
    state.value.penetapan = structuredClone(PENETAPAN_CONTOH)
    state.value.bayarLokal = structuredClone(BAYAR_CONTOH)
    state.value.cutoffs = structuredClone(CUTOFF_CONTOH)
    state.value.rekap = agregatLokal(state.value.bayarLokal)
  }

  // Sama dengan view keuangan_rekap: item bertingkat dihitung terarah, sisanya lepas (waterfall).
  const agregatLokal = (rows: Pembayaran[]): RekapBayar[] => {
    const peta = new Map<string, RekapBayar>()
    const tambah = (nis: string, tingkat: number | null, dibayar: number, terarah: boolean) => {
      const kunci = `${nis}|${terarah ? tingkat : 'lepas'}`
      const r = peta.get(kunci) || { nis, tingkat, dibayar: 0, terarah }
      r.dibayar += dibayar
      peta.set(kunci, r)
    }
    for (const b of rows) {
      let terarah = 0
      for (const it of b.items || []) {
        if (it.tingkat === null || it.tingkat === undefined) continue
        tambah(b.nis, it.tingkat, it.nominal, true)
        terarah += it.nominal
      }
      if (b.nominal - terarah > 0) tambah(b.nis, null, b.nominal - terarah, false)
    }
    return [...peta.values()]
  }

  const barisRekap = (rows: any[]): RekapBayar[] =>
    rows.map(r => ({ nis: r.nis, tingkat: r.tingkat, dibayar: Number(r.dibayar), terarah: !!r.terarah }))

  // Kolom terarah baru ada setelah migrasi 0046: sebelum itu ulangi tanpa kolom itu (semua dibayar mengalir waterfall).
  const kueriRekap = async (grade: Grade, nis?: string) => {
    const ambil = (kolom: string) => {
      const q = client.from('keuangan_rekap').select(kolom).eq('grade', grade)
      return nis ? q.eq('nis', nis) : q
    }
    const hasil = await ambil('nis, tingkat, dibayar, terarah')
    return hasil.error && /terarah/i.test(String(hasil.error.message || '')) ? await ambil('nis, tingkat, dibayar') : hasil
  }

  // Muat ulang rekap satu siswa setelah simpan/hapus pembayaran (satu query kecil terindeks).
  const segarkanRekap = async (grade: Grade, nis: string) => {
    if (lokal.value) { state.value.rekap = agregatLokal(state.value.bayarLokal); return }
    const { data, error } = await kueriRekap(grade, nis)
    if (error) { tanganiGalat(error); return }
    state.value.rekap = state.value.rekap.filter(x => x.nis !== nis).concat(barisRekap(data || []))
  }

  // Muat himpunan kecil satu grade (7 query kecil paralel, sekali saja).
  const muatSemua = async (grade: Grade, paksa = false) => {
    if (state.value.memuat) return
    if (!paksa && state.value.termuatGrade === grade && state.value.keadaan !== 'galat') return
    if (lokal.value) { state.value.termuatGrade = grade; return }
    state.value.memuat = true
    try {
      // Rilis tagihan ikut paralel, tetapi toleran: tabelnya baru ada setelah
      // migrasi 0030 — kegagalannya tidak boleh menjatuhkan seluruh halaman.
      const [siswaRes, kelasRes, paketRes, tetapRes, rekapRes, cutoffAwal, ketRes, rilisRes] = await Promise.all([
        client.from('students').select('nis, nisn, name, class_id, entry_year, student_status, father_phone, mother_phone, phone').eq('grade', grade).eq('active', true).order('name'),
        client.from('classes').select('id, name').eq('grade', grade).eq('active', true),
        client.from('keuangan_paket').select('kode, nama, grade, nominal_1, nominal_2, nominal_3, nominal_akhir, aktif').eq('grade', grade).order('kode'),
        client.from('keuangan_siswa').select('grade, nis, kode, tambahan_1, tambahan_2, tambahan_3, tambahan_akhir').eq('grade', grade),
        kueriRekap(grade),
        client.from('keuangan_cutoff').select(KOL_CUTOFF).eq('grade', grade).order('created_at', { ascending: false }).limit(1000),
        client.from('keuangan_keterangan').select('nama').order('urutan'),
        client.from('keuangan_rilis_tagihan').select('nis, tingkat, dirilis_pada, oleh').eq('grade', grade)
      ])
      // Pra-migrasi kolom baru belum ada (0030 jumlah_setor, 0195 bukti_*):
      // ulangi bertahap tanpa kolom itu agar halaman tetap jalan.
      let cutoffRes: any = cutoffAwal
      if (cutoffRes.error && /bukti_path|bukti_nama|bukti_pada/i.test(String(cutoffRes.error.message || ''))) {
        cutoffRes = await client.from('keuangan_cutoff').select(KOL_CUTOFF.replace(', bukti_path, bukti_nama, bukti_pada', '')).eq('grade', grade).order('created_at', { ascending: false }).limit(1000)
      }
      if (cutoffRes.error && /jumlah_setor/i.test(String(cutoffRes.error.message || ''))) {
        cutoffRes = await client.from('keuangan_cutoff').select('id, kode, grade, dari, sampai, trx, total, oleh, bukti').eq('grade', grade).order('created_at', { ascending: false }).limit(1000)
      }
      for (const r of [paketRes, tetapRes, rekapRes, cutoffRes, ketRes]) if (r.error) throw r.error
      if (siswaRes.error) throw siswaRes.error
      const namaKelas = new Map<string, string>((kelasRes.data || []).map((k: any) => [k.id, k.name]))
      state.value.siswaInduk = (siswaRes.data || []).filter((s: any) => s.nis).map((s: any) => ({
        nis: s.nis, nisn: s.nisn || '', nama: s.name, grade,
        kelas: namaKelas.get(s.class_id) || (s.student_status === 'Calon Siswa' ? 'Siswa SPMB' : 'Tanpa Kelas'),
        angkatan: s.entry_year || 0, status: s.student_status || 'Aktif',
        hpWali: s.father_phone || s.mother_phone || s.phone || ''
      }))
      state.value.paket = (paketRes.data || []).map((p: any) => ({
        kode: p.kode, nama: p.nama, grade: p.grade,
        nominal: [p.nominal_1, p.nominal_2, p.nominal_3, p.nominal_akhir], aktif: p.aktif
      }))
      state.value.penetapan = (tetapRes.data || []).map((p: any) => ({
        nis: p.nis, grade: p.grade, kode: p.kode,
        tambahan: [p.tambahan_1, p.tambahan_2, p.tambahan_3, p.tambahan_akhir]
      }))
      state.value.rekap = barisRekap(rekapRes.data || [])
      state.value.cutoffs = (cutoffRes.data || []).map(barisCutoff)
      const ket = (ketRes.data || []).map((k: any) => k.nama)
      if (ket.length) state.value.keterangan = ket
      state.value.rilis = rilisRes.error ? [] : (rilisRes.data || []).map((r: any) => ({
        nis: r.nis, tingkat: r.tingkat, pada: r.dirilis_pada, oleh: r.oleh || ''
      }))
      state.value.keadaan = 'siap'
      state.value.termuatGrade = grade
    } catch (e) {
      if (!tanganiGalat(e)) state.value.keadaan = 'galat'
    } finally {
      state.value.memuat = false
    }
  }

  const barisCutoff = (c: any): Cutoff => ({
    id: c.id, kode: c.kode, grade: c.grade,
    dari: formatTanggal(c.dari), sampai: formatTanggal(c.sampai), dariISO: c.dari, sampaiISO: c.sampai,
    hari: selisihHari(c.dari, c.sampai), trx: c.trx, total: Number(c.total), oleh: c.oleh || '', bukti: !!c.bukti,
    buktiPath: c.bukti_path || '', buktiNama: c.bukti_nama || '', buktiPada: c.bukti_pada || '',
    jumlahSetor: c.jumlah_setor === null || c.jumlah_setor === undefined ? null : Number(c.jumlah_setor)
  })

  // Muat rincian item keterangan untuk sekelompok pembayaran (satu query).
  // Toleran pra-migrasi 0030: tabel item belum ada -> item dibiarkan kosong,
  // header keterangan tetap terbaca dari kolom pembayaran.
  const muatItems = async (rows: Pembayaran[]) => {
    const ids = rows.map(r => r.id).filter(Boolean) as string[]
    if (!ids.length || lokal.value) return
    const ambil = (kolom: string) => client.from('keuangan_pembayaran_item').select(kolom).in('pembayaran_id', ids).order('urutan')
    let { data, error } = await ambil('pembayaran_id, keterangan, nominal, tingkat')
    if (error && /tingkat/i.test(String(error.message || ''))) ({ data, error } = await ambil('pembayaran_id, keterangan, nominal'))
    if (error || !data) return
    const peta = new Map<string, ItemBayar[]>()
    for (const it of data) {
      const daftar = peta.get(it.pembayaran_id) || []
      daftar.push({ keterangan: it.keterangan, nominal: Number(it.nominal), tingkat: it.tingkat ?? null })
      peta.set(it.pembayaran_id, daftar)
    }
    for (const r of rows) if (r.id && peta.has(r.id)) r.items = peta.get(r.id)
  }

  const barisBayar = (b: any, kodeCutoff?: Map<string, string>): Pembayaran => ({
    id: b.id, no: b.no_kwitansi, noInvoice: b.no_invoice || null, nis: b.nis, grade: b.grade, tingkat: b.tingkat,
    nominal: Number(b.nominal), keterangan: b.keterangan, metode: b.metode, petugas: b.petugas || '',
    tanggal: formatTanggal(b.tanggal), tanggalISO: b.tanggal,
    cutoff: b.cutoff_id ? (kodeCutoff?.get(b.cutoff_id) || 'Cut-off') : null
  })

  // Gabungkan induk + penetapan + rekap menjadi baris siap tampil (murni lokal).
  const barisSiswa = (grade: Grade): BarisSiswa[] => {
    const petaPaket = new Map(state.value.paket.map(p => [p.kode, p]))
    const petaTetap = new Map(state.value.penetapan.filter(p => p.grade === grade).map(p => [p.nis, p]))
    return state.value.siswaInduk.filter(s => s.grade === grade).map(s => {
      const tetap = petaTetap.get(s.nis)
      const paket = tetap ? petaPaket.get(tetap.kode) : undefined
      const hitung = hitungSiswa(paket, tetap?.tambahan || [0, 0, 0, 0], state.value.rekap.filter(r => r.nis === s.nis))
      return { ...s, kode: tetap?.kode || '', tambahan: tetap?.tambahan || [0, 0, 0, 0], hitung, statusBayar: statusDari(hitung) }
    })
  }

  const siswaSatu = (grade: Grade, nis: string): BarisSiswa | undefined => barisSiswa(grade).find(s => s.nis === nis)

  // Riwayat global: terpaginasi di server. Agregat kartu total dihitung dari
  // SELURUH data sesuai filter (kolom ringan metode+nominal), bukan halaman ini.
  interface AgregatRiwayat { totalNominal: number, tunaiTrx: number, tunaiTotal: number, nonTunaiTrx: number, nonTunaiTotal: number }
  const agregatDari = (rows: Array<{ metode: string, nominal: number }>): AgregatRiwayat => rows.reduce((a, b) => {
    a.totalNominal += b.nominal
    if (b.metode === 'Tunai') { a.tunaiTrx++; a.tunaiTotal += b.nominal }
    else { a.nonTunaiTrx++; a.nonTunaiTotal += b.nominal }
    return a
  }, { totalNominal: 0, tunaiTrx: 0, tunaiTotal: 0, nonTunaiTrx: 0, nonTunaiTotal: 0 })

  const muatRiwayat = async (grade: Grade, f: { cari?: string, metode?: string, dari?: number, jumlah?: number, dariISO?: string, sampaiISO?: string }): Promise<{ rows: Pembayaran[], total: number, agregat: AgregatRiwayat }> => {
    if (lokal.value) {
      let rows = state.value.bayarLokal.filter(b => b.grade === grade).slice().reverse()
      if (f.dariISO) rows = rows.filter(b => b.tanggalISO >= f.dariISO!)
      if (f.sampaiISO) rows = rows.filter(b => b.tanggalISO <= f.sampaiISO!)
      if (f.metode) rows = rows.filter(b => b.metode === f.metode)
      if (f.cari) {
        const q = f.cari.toLowerCase()
        const nama = new Map(state.value.siswaInduk.map(s => [s.nis, s]))
        rows = rows.filter(b => b.no.toLowerCase().includes(q) || (b.noInvoice || '').toLowerCase().includes(q) || b.nis.toLowerCase().includes(q) || (nama.get(b.nis)?.nama || '').toLowerCase().includes(q) || (nama.get(b.nis)?.kelas || '').toLowerCase().includes(q))
      }
      const agregat = agregatDari(rows)
      const dari = f.dari || 0
      return { rows: f.jumlah ? rows.slice(dari, dari + f.jumlah) : rows, total: rows.length, agregat }
    }
    const saring = (q: any) => {
      q = q.eq('grade', grade).is('dihapus_pada', null)
      if (f.metode) q = q.eq('metode', f.metode)
      if (f.dariISO) q = q.gte('tanggal', f.dariISO)
      if (f.sampaiISO) q = q.lte('tanggal', f.sampaiISO)
      if (f.cari) q = q.or(`no_kwitansi.ilike.%${f.cari}%,no_invoice.ilike.%${f.cari}%,nis.ilike.%${f.cari}%`)
      return q
    }
    const [halamanRes, agregatRes] = await Promise.all([
      saring(client.from('keuangan_pembayaran').select(KOL_PEMBAYARAN + ', keuangan_cutoff(kode)', { count: 'exact' }))
        .order('tanggal', { ascending: false }).order('created_at', { ascending: false })
        .range(f.dari || 0, (f.dari || 0) + (f.jumlah || 100) - 1),
      saring(client.from('keuangan_pembayaran').select('metode, nominal')).limit(20000)
    ])
    if (halamanRes.error) { tanganiGalat(halamanRes.error); return { rows: [], total: 0, agregat: agregatDari([]) } }
    const rows = (halamanRes.data || []).map((b: any) => ({ ...barisBayar(b), cutoff: b.cutoff_id ? (b.keuangan_cutoff?.kode || 'Cut-off') : null }))
    await muatItems(rows)
    return { rows, total: halamanRes.count || rows.length, agregat: agregatDari(agregatRes.data || []) }
  }

  // Pemasukan minggu ini (Senin–Minggu) untuk Overview kepsek: satu query
  // ringan kolom seperlunya, diringkas per hari oleh keuanganCore.
  const muatPemasukanMingguIni = async (grade: Grade, hariIniISO: string): Promise<Pembayaran[]> => {
    const { seninISO, mingguISO } = rentangMingguIni(hariIniISO)
    if (lokal.value) {
      return state.value.bayarLokal.filter(b => b.grade === grade && b.tanggalISO >= seninISO && b.tanggalISO <= mingguISO).slice().reverse()
    }
    const { data, error } = await client.from('keuangan_pembayaran')
      .select(KOL_PEMBAYARAN)
      .eq('grade', grade).is('dihapus_pada', null)
      .gte('tanggal', seninISO).lte('tanggal', mingguISO)
      .order('tanggal', { ascending: false }).order('created_at', { ascending: false })
      .limit(2000)
    if (error) { tanganiGalat(error); return [] }
    return (data || []).map(barisBayar)
  }

  // Rincian pembayaran satu siswa (query terindeks per NIS).
  const muatBayarSiswa = async (grade: Grade, nis: string): Promise<Pembayaran[]> => {
    if (lokal.value) return state.value.bayarLokal.filter(b => b.nis === nis && b.grade === grade).slice().reverse()
    const { data, error } = await client.from('keuangan_pembayaran').select(KOL_PEMBAYARAN + ', keuangan_cutoff(kode)')
      .eq('grade', grade).eq('nis', nis).is('dihapus_pada', null).order('tanggal', { ascending: false }).order('created_at', { ascending: false })
    if (error) { tanganiGalat(error); return [] }
    const rows = (data || []).map((b: any) => ({ ...barisBayar(b), cutoff: b.cutoff_id ? (b.keuangan_cutoff?.kode || 'Cut-off') : null }))
    await muatItems(rows)
    return rows
  }

  // Simpan pembayaran model LIST: satu pembayaran, banyak item keterangan.
  // tingkat selalu null (waterfall) — pembayaran menempel ke siswa; alokasi
  // ke tingkat dihitung ulang oleh keuanganCore dari total riwayat.
  const simpanBayar = async (input: { grade: Grade, nis: string, nominal: number, items: ItemBayar[], metode: Pembayaran['metode'], petugas?: string, tanggalISO: string, noKwitansi?: string }): Promise<Pembayaran> => {
    const items = input.items.filter(i => i.keterangan.trim() && i.nominal > 0)
    if (!items.length) throw new Error('Isi minimal satu keterangan pembayaran dengan nominal di atas 0.')
    const keterangan = ringkasKeterangan(items, input.grade)
    const petugas = await namaPetugasSaya()
    // Satu nomor resmi: No. Kwitansi manual staff (kolom warisan no_invoice);
    // kosong = tampil nomor otomatis sistem.
    const noKwitansi = input.noKwitansi?.trim() || ''
    if (noKwitansi && lokal.value && state.value.bayarLokal.some(b => b.noInvoice === noKwitansi)) throw new Error(`No. Kwitansi ${noKwitansi} sudah dipakai pembayaran lain.`)
    // Keterangan yang diketik manual & belum ada di master didaftarkan
    // otomatis agar muncul sebagai pilihan combobox berikutnya.
    for (const it of items) if (!state.value.keterangan.includes(it.keterangan.trim())) void tambahKeterangan(it.keterangan.trim())
    if (lokal.value) {
      const no = 'KEU-' + input.tanggalISO.slice(0, 4) + '-' + String(++state.value.urutKwitansiLokal).padStart(4, '0')
      const b: Pembayaran = { no, noInvoice: noKwitansi || null, nis: input.nis, grade: input.grade, tingkat: null, nominal: input.nominal, keterangan, items, metode: input.metode, petugas, tanggal: formatTanggal(input.tanggalISO), tanggalISO: input.tanggalISO, cutoff: null }
      state.value.bayarLokal.push(b)
      await segarkanRekap(b.grade, b.nis)
      return b
    }
    const sisip = (tingkat: number | null) => client.from('keuangan_pembayaran').insert({
      grade: input.grade, nis: input.nis, tingkat, nominal: input.nominal,
      keterangan, metode: input.metode, petugas, tanggal: input.tanggalISO, no_invoice: noKwitansi || null
    }).select(KOL_PEMBAYARAN).single()
    let { data, error } = await sisip(null)
    if (error && /tingkat/i.test(String(error.message || ''))) {
      // Pra-migrasi 0030 kolom tingkat belum boleh null: pakai tingkat pertama
      // yang masih bersisa sebagai anotasi (alokasi angka tetap waterfall).
      const h = siswaSatu(input.grade, input.nis)?.hitung
      const t = h ? h.per.findIndex(p => p.sisa > 0) : -1
      ;({ data, error } = await sisip(t >= 0 ? t : 0))
    }
    if (error?.code === '23505') throw new Error(`No. Kwitansi ${noKwitansi} sudah dipakai pembayaran lain.`)
    if (error || !data) { tanganiGalat(error); throw error || new Error('Pembayaran gagal disimpan') }
    // Item + tingkatnya menentukan tagihan mana yang tertutup: bila gagal, pembayaran dibatalkan agar tidak setengah tersimpan.
    const barisItem = items.map((it, i) => ({ pembayaran_id: data.id, keterangan: it.keterangan.trim(), nominal: it.nominal, tingkat: it.tingkat ?? null, urutan: i + 1 }))
    const { error: errItem } = await client.from('keuangan_pembayaran_item').insert(barisItem)
    if (errItem) {
      await client.from('keuangan_pembayaran').delete().eq('id', data.id)
      throw new Error('Pembayaran gagal disimpan. Pastikan migrasi 0046_keuangan_tingkat_per_item.sql sudah dijalankan di Supabase SQL Editor.')
    }
    await segarkanRekap(input.grade, input.nis)
    catat('Keuangan', 'Input pembayaran', `${data.no_kwitansi} - NIS ${data.nis}`)
    return { ...barisBayar(data), items }
  }

  // Soft delete: baris tetap di database (dengan siapa + alasan) agar jejak pembukuan utuh; rekap & riwayat mengabaikannya.
  const hapusBayar = async (b: Pembayaran, alasan: string) => {
    if (b.cutoff) throw new Error('Transaksi sudah cut-off dan terkunci')
    if (alasan.trim().length < 5) throw new Error('Alasan penghapusan wajib diisi (minimal 5 karakter).')
    if (lokal.value) {
      state.value.bayarLokal = state.value.bayarLokal.filter(x => x.no !== b.no)
      await segarkanRekap(b.grade, b.nis)
      return
    }
    const { data: u } = await client.auth.getUser()
    const { error } = await client.from('keuangan_pembayaran')
      .update({ dihapus_pada: new Date().toISOString(), dihapus_oleh: u?.user?.email || '', alasan_hapus: alasan.trim() }).eq('id', b.id)
    if (error) { tanganiGalat(error); throw error }
    await segarkanRekap(b.grade, b.nis)
    catat('Keuangan', 'Hapus pembayaran (soft delete)', `${b.no} - ${alasan.trim()}`)
  }

  // Ubah pembayaran (nominal, item, metode, tanggal, no kwitansi).
  // Alasan wajib; jejak nilai lama→baru + alasan masuk Log Aktivitas.
  const ubahBayar = async (b: Pembayaran, input: { items: ItemBayar[], metode: Pembayaran['metode'], tanggalISO: string, noKwitansi: string, alasan: string }) => {
    if (b.cutoff) throw new Error('Transaksi sudah cut-off dan terkunci')
    if (input.alasan.trim().length < 5) throw new Error('Alasan perubahan wajib diisi (minimal 5 karakter).')
    const items = input.items.filter(i => i.keterangan.trim() && i.nominal > 0)
    if (!items.length) throw new Error('Isi minimal satu keterangan pembayaran dengan nominal di atas 0.')
    const nominal = items.reduce((a, i) => a + i.nominal, 0)
    const keterangan = ringkasKeterangan(items, b.grade)
    const noKwitansi = input.noKwitansi.trim()
    if (lokal.value) {
      if (noKwitansi && state.value.bayarLokal.some(x => x !== b && x.noInvoice === noKwitansi)) throw new Error(`No. Kwitansi ${noKwitansi} sudah dipakai pembayaran lain.`)
      Object.assign(b, { noInvoice: noKwitansi || null, items, nominal, keterangan, metode: input.metode, tanggalISO: input.tanggalISO, tanggal: formatTanggal(input.tanggalISO) })
      await segarkanRekap(b.grade, b.nis)
      return
    }
    const { error } = await client.rpc('keuangan_ubah_pembayaran', {
      p_id: b.id, p_nominal: nominal, p_metode: input.metode, p_tanggal: input.tanggalISO, p_no_invoice: noKwitansi, p_keterangan: keterangan,
      p_items: items.map((it, i) => ({ keterangan: it.keterangan.trim(), nominal: it.nominal, tingkat: it.tingkat ?? null, urutan: i + 1 }))
    })
    if (error?.code === '23505') throw new Error(`No. Kwitansi ${noKwitansi} sudah dipakai pembayaran lain.`)
    if (error) { tanganiGalat(error); throw error }
    await segarkanRekap(b.grade, b.nis)
    catat('Keuangan', 'Ubah pembayaran', jejakUbahBayar(b, { items, metode: input.metode, tanggalISO: input.tanggalISO, noKwitansi }, input.alasan))
  }

  const simpanPenetapan = async (grade: Grade, nis: string, kode: string, tambahan: [number, number, number, number]) => {
    const ada = state.value.penetapan.find(p => p.grade === grade && p.nis === nis)
    if (ada) { ada.kode = kode; ada.tambahan = [...tambahan] }
    else state.value.penetapan.push({ grade, nis, kode, tambahan: [...tambahan] })
    if (lokal.value) return
    const { error } = await client.from('keuangan_siswa').upsert({
      grade, nis, kode, tambahan_1: tambahan[0], tambahan_2: tambahan[1], tambahan_3: tambahan[2], tambahan_akhir: tambahan[3],
      updated_at: new Date().toISOString()
    })
    if (error) { tanganiGalat(error); throw error }
    catat('Keuangan', 'Pasang kode keuangan', `NIS ${nis} -> ${kode}`)
  }

  const simpanPaket = async (p: PaketKeuangan, kodeLama?: string) => {
    const idx = state.value.paket.findIndex(x => x.kode === (kodeLama || p.kode))
    if (idx >= 0) state.value.paket[idx] = { ...p }
    else state.value.paket.push({ ...p })
    if (lokal.value) return
    const baris = { kode: p.kode, nama: p.nama, grade: p.grade, nominal_1: p.nominal[0], nominal_2: p.nominal[1], nominal_3: p.nominal[2], nominal_akhir: p.nominal[3], aktif: p.aktif, updated_at: new Date().toISOString() }
    const { error } = kodeLama && kodeLama !== p.kode
      ? await client.from('keuangan_paket').update(baris).eq('kode', kodeLama)
      : await client.from('keuangan_paket').upsert(baris)
    if (error) { tanganiGalat(error); throw error }
    catat('Keuangan', kodeLama ? 'Ubah kode keuangan' : 'Tambah kode keuangan', p.kode)
  }

  // Impor Excel: satu upsert untuk seluruh kode master / penetapan siswa (bukan satu query per baris).
  const simpanPaketBanyak = async (daftar: PaketKeuangan[]) => {
    if (!daftar.length) return
    for (const p of daftar) {
      const idx = state.value.paket.findIndex(x => x.kode === p.kode)
      if (idx >= 0) state.value.paket[idx] = { ...p }
      else state.value.paket.push({ ...p })
    }
    if (lokal.value) return
    const { error } = await client.from('keuangan_paket').upsert(daftar.map(p => ({
      kode: p.kode, nama: p.nama, grade: p.grade, nominal_1: p.nominal[0], nominal_2: p.nominal[1], nominal_3: p.nominal[2], nominal_akhir: p.nominal[3], aktif: p.aktif, updated_at: new Date().toISOString()
    })))
    if (error) { tanganiGalat(error); throw error }
    catat('Keuangan', 'Impor kode keuangan', `${daftar.length} kode`)
  }

  const simpanPenetapanBanyak = async (grade: Grade, daftar: Array<{ nis: string, kode: string, tambahan: [number, number, number, number] }>) => {
    if (!daftar.length) return
    for (const d of daftar) {
      const ada = state.value.penetapan.find(p => p.grade === grade && p.nis === d.nis)
      if (ada) { ada.kode = d.kode; ada.tambahan = [...d.tambahan] }
      else state.value.penetapan.push({ grade, nis: d.nis, kode: d.kode, tambahan: [...d.tambahan] })
    }
    if (lokal.value) return
    const baris = daftar.map(d => ({ grade, nis: d.nis, kode: d.kode, tambahan_1: d.tambahan[0], tambahan_2: d.tambahan[1], tambahan_3: d.tambahan[2], tambahan_akhir: d.tambahan[3], updated_at: new Date().toISOString() }))
    for (let i = 0; i < baris.length; i += 500) {
      const { error } = await client.from('keuangan_siswa').upsert(baris.slice(i, i + 500))
      if (error) { tanganiGalat(error); throw error }
    }
    catat('Keuangan', 'Impor kode siswa', `${daftar.length} siswa`)
  }

  // Penetapan yang NIS-nya tak ada di tabel students (sisa uji coba / siswa dihapus) bukan pemakai sungguhan.
  const nisTerdaftar = async (grade: Grade, nisList: string[]): Promise<Set<string>> => {
    if (lokal.value || !nisList.length) return new Set(state.value.siswaInduk.filter(s => s.grade === grade).map(s => s.nis))
    const { data, error } = await client.from('students').select('nis').eq('grade', grade).in('nis', nisList)
    if (error) { tanganiGalat(error); throw error }
    return new Set((data || []).map((s: any) => s.nis))
  }

  const hapusPaket = async (kode: string) => {
    const p = state.value.paket.find(x => x.kode === kode)
    if (!p) return
    const tetap = state.value.penetapan.filter(x => x.kode === kode)
    // Siswa nonaktif/lulus tetap dihitung: hanya NIS yang sama sekali tak ada di Data Induk dianggap yatim.
    const terdaftar = await nisTerdaftar(p.grade, tetap.map(x => x.nis))
    if (tetap.some(x => terdaftar.has(x.nis))) { // paket terpakai tidak dihapus — dinonaktifkan agar riwayat tetap terbaca
      p.aktif = false
      if (!lokal.value) {
        const { error } = await client.from('keuangan_paket').update({ aktif: false }).eq('kode', kode)
        if (error) { tanganiGalat(error); throw error }
      }
      return 'nonaktif'
    }
    if (!lokal.value) {
      // Penetapan yatim menahan FK keuangan_siswa -> keuangan_paket: bersihkan dulu.
      if (tetap.length) {
        const { error } = await client.from('keuangan_siswa').delete().eq('grade', p.grade).eq('kode', kode)
        if (error) { tanganiGalat(error); throw error }
      }
      const { error } = await client.from('keuangan_paket').delete().eq('kode', kode)
      if (error) { tanganiGalat(error); throw error }
    }
    state.value.penetapan = state.value.penetapan.filter(x => x.kode !== kode)
    state.value.paket = state.value.paket.filter(x => x.kode !== kode)
    catat('Keuangan', 'Hapus kode keuangan', kode)
    return 'hapus'
  }

  const tambahKeterangan = async (nama: string) => {
    if (state.value.keterangan.includes(nama)) return
    state.value.keterangan.push(nama)
    if (lokal.value) return
    const { error } = await client.from('keuangan_keterangan').insert({ nama, urutan: state.value.keterangan.length })
    if (error) tanganiGalat(error)
  }

  const hapusKeterangan = async (nama: string) => {
    state.value.keterangan = state.value.keterangan.filter(k => k !== nama)
    if (lokal.value) return
    const { error } = await client.from('keuangan_keterangan').delete().eq('nama', nama)
    if (error) tanganiGalat(error)
  }

  // Release Tagihan per (siswa, tingkat): menandai tagihan tingkat itu resmi
  // diterbitkan ke wali. Saldo waterfall siswa otomatis "menempel" ke
  // tagihan yang sudah dirilis ini dalam tampilan rincian.
  const rilisTagihan = async (grade: Grade, nis: string, tingkat: number, oleh: string): Promise<RilisTagihan> => {
    const r: RilisTagihan = { nis, tingkat, pada: new Date().toISOString(), oleh }
    if (lokal.value) {
      if (!state.value.rilis.some(x => x.nis === nis && x.tingkat === tingkat)) state.value.rilis.push(r)
      return r
    }
    const { error } = await client.from('keuangan_rilis_tagihan').upsert({ grade, nis, tingkat, oleh }, { onConflict: 'grade,nis,tingkat' })
    if (error) throw new Error('Release tagihan belum bisa: jalankan dulu migrasi 0030_keuangan_meeting.sql di Supabase SQL Editor.')
    if (!state.value.rilis.some(x => x.nis === nis && x.tingkat === tingkat)) state.value.rilis.push(r)
    catat('Keuangan', 'Release tagihan', `NIS ${nis} tingkat ${tingkat + 1}`)
    return r
  }

  const sudahDirilis = (nis: string, tingkat: number): RilisTagihan | undefined =>
    state.value.rilis.find(r => r.nis === nis && r.tingkat === tingkat)

  // Release cut-off (meeting 4 Nov 2026): HANYA uang TUNAI yang masuk
  // administrasi & diserahkan ke yayasan; Transfer/QRIS langsung ke rekening
  // dan tidak pernah dikunci cut-off. jumlahSetor = uang fisik yang
  // diserahkan petugas (bawaan: sama dengan total tunai dalam rentang).
  const buatCutoff = async (grade: Grade, dariISO: string, sampaiISO: string, oleh: string, jumlahSetor?: number): Promise<{ cutoff: Cutoff, modeLama: boolean }> => {
    if (lokal.value) {
      const rows = state.value.bayarLokal.filter(b => b.grade === grade && !b.cutoff && b.metode === 'Tunai' && b.tanggalISO >= dariISO && b.tanggalISO <= sampaiISO)
      if (!rows.length) throw new Error('Tidak ada transaksi TUNAI terbuka dalam rentang ini')
      const kode = 'CUT-' + sampaiISO.slice(0, 4) + '-' + String(state.value.cutoffs.length + 1).padStart(3, '0')
      const total = rows.reduce((a, b) => a + b.nominal, 0)
      const c: Cutoff = { kode, grade, dari: formatTanggal(dariISO), sampai: formatTanggal(sampaiISO), dariISO, sampaiISO, hari: selisihHari(dariISO, sampaiISO), trx: rows.length, total, oleh, bukti: false, jumlahSetor: jumlahSetor ?? total }
      rows.forEach(b => { b.cutoff = c.dari + ' – ' + c.sampai })
      state.value.cutoffs.unshift(c)
      return { cutoff: c, modeLama: false }
    }
    let modeLama = false
    let { data, error } = await client.rpc('keuangan_buat_cutoff', { p_grade: grade, p_dari: dariISO, p_sampai: sampaiISO, p_oleh: oleh, p_jumlah_setor: jumlahSetor ?? null })
    if (error) {
      // Pra-migrasi 0030 fungsi lamanya belum kenal jumlah setor & masih
      // memproses semua metode — tetap jalan sebagai jalan mundur.
      ;({ data, error } = await client.rpc('keuangan_buat_cutoff', { p_grade: grade, p_dari: dariISO, p_sampai: sampaiISO, p_oleh: oleh }))
      modeLama = !error
    }
    if (error || !data) { tanganiGalat(error); throw error || new Error('Cut-off gagal dibuat') }
    const c = barisCutoff(data)
    state.value.cutoffs.unshift(c)
    catat('Keuangan', 'Release cut-off', `${c.kode} - ${c.trx} transaksi tunai`)
    return { cutoff: c, modeLama }
  }

  // Unggah/ganti berkas bukti serah terima cut-off (foto/PDF) ke bucket
  // privat keuangan-bukti (migrasi 0195). Satu aksi dari baris riwayat,
  // modal Release, maupun modal Ubah — status mengikuti berkas aslinya.
  const unggahBuktiCutoff = async (c: Cutoff, berkas: File) => {
    const tidakValid = berkasBuktiSerahValid(berkas)
    if (tidakValid) throw new Error(tidakValid)
    const target = state.value.cutoffs.find(x => x.kode === c.kode)
    const lama = target?.buktiPath || c.buktiPath || ''
    const pada = new Date().toISOString()
    if (lokal.value || !c.id) {
      // Mode contoh lokal: berkas hanya hidup di sesi ini (object URL).
      if (target) { target.bukti = true; target.buktiPath = URL.createObjectURL(berkas); target.buktiNama = berkas.name; target.buktiPada = pada }
      return
    }
    const siap = await kompresGambar(berkas)
    const path = pathBuktiSerah(c.id, siap.name, Date.now())
    const { error: galatUnggah } = await client.storage.from(BUCKET_BUKTI).upload(path, siap, { contentType: siap.type })
    if (galatUnggah) {
      throw new Error(/bucket|not found/i.test(String(galatUnggah.message || ''))
        ? 'Upload bukti belum bisa: jalankan dulu migrasi 0195_keuangan_bukti_serah.sql di Supabase SQL Editor.'
        : `Berkas bukti gagal diunggah: ${galatUnggah.message}`)
    }
    const { error } = await client.from('keuangan_cutoff')
      .update({ bukti: true, bukti_path: path, bukti_nama: berkas.name, bukti_pada: pada }).eq('id', c.id)
    if (error) {
      await client.storage.from(BUCKET_BUKTI).remove([path]).catch(() => {})
      throw new Error(/bukti_path|bukti_nama|bukti_pada|schema cache/i.test(String(error.message || ''))
        ? 'Upload bukti belum bisa: jalankan dulu migrasi 0195_keuangan_bukti_serah.sql di Supabase SQL Editor.'
        : `Berkas bukti gagal dicatat: ${error.message}`)
    }
    if (target) { target.bukti = true; target.buktiPath = path; target.buktiNama = berkas.name; target.buktiPada = pada }
    if (lama && lama !== path && !/^(blob:|https?:)/.test(lama)) await client.storage.from(BUCKET_BUKTI).remove([lama]).catch(() => {})
    catat('Keuangan', 'Unggah bukti serah cut-off', c.kode)
  }

  // Hapus berkas bukti (catatan cut-off tetap ada, status kembali belum).
  const hapusBuktiCutoff = async (c: Cutoff) => {
    const target = state.value.cutoffs.find(x => x.kode === c.kode)
    const lama = target?.buktiPath || c.buktiPath || ''
    if (!lokal.value && c.id) {
      const { error } = await client.from('keuangan_cutoff')
        .update({ bukti: false, bukti_path: null, bukti_nama: null, bukti_pada: null }).eq('id', c.id)
      if (error) throw new Error(`Bukti gagal dihapus: ${error.message}`)
      if (lama && !/^(blob:|https?:)/.test(lama)) await client.storage.from(BUCKET_BUKTI).remove([lama]).catch(() => {})
    }
    if (target) { target.bukti = false; target.buktiPath = ''; target.buktiNama = ''; target.buktiPada = '' }
    catat('Keuangan', 'Hapus bukti serah cut-off', c.kode)
  }

  // Tautan bertanda tangan 1 jam untuk membuka berkas bukti (staf login).
  const urlBuktiCutoff = async (c: Cutoff): Promise<string> => {
    const path = c.buktiPath || ''
    if (!path) return ''
    if (/^(blob:|https?:)/.test(path)) return path
    const { data, error } = await client.storage.from(BUCKET_BUKTI).createSignedUrl(path, 3600)
    if (error || !data?.signedUrl) throw new Error('Berkas bukti tidak bisa dibuka. Coba lagi sebentar.')
    return data.signedUrl
  }

  // Ubah catatan cut-off (penanggung jawab + jumlah setor; berkas bukti
  // diurus unggahBuktiCutoff/hapusBuktiCutoff). Rentang, jumlah transaksi,
  // dan total TIDAK bisa diubah — angka itu berasal dari transaksi terkunci.
  const ubahCutoff = async (c: Cutoff, oleh: string, jumlahSetor?: number | null) => {
    const target = state.value.cutoffs.find(x => x.kode === c.kode)
    if (target) { target.oleh = oleh; if (jumlahSetor !== undefined) target.jumlahSetor = jumlahSetor }
    if (lokal.value || !c.id) return
    let { error } = await client.from('keuangan_cutoff').update({ oleh, jumlah_setor: jumlahSetor ?? null }).eq('id', c.id)
    if (error && /jumlah_setor/i.test(String(error.message || ''))) {
      ;({ error } = await client.from('keuangan_cutoff').update({ oleh }).eq('id', c.id))
    }
    if (error) { tanganiGalat(error); throw error }
    catat('Keuangan', 'Ubah cut-off', c.kode)
  }

  // Hapus cut-off: seluruh transaksinya dibuka kembali (cutoff_id dikosongkan
  // oleh RPC migrasi 0027 yang menembus kunci secara resmi), lalu catatan
  // cut-off dihapus. Dana dianggap belum diserahkan lagi.
  const hapusCutoff = async (c: Cutoff) => {
    if (lokal.value) {
      const label = c.dari + ' – ' + c.sampai
      state.value.bayarLokal.forEach(b => { if (b.cutoff === label) b.cutoff = null })
      state.value.cutoffs = state.value.cutoffs.filter(x => x.kode !== c.kode)
      return
    }
    const { error } = await client.rpc('keuangan_hapus_cutoff', { p_id: c.id })
    // Sengaja TIDAK lewat tanganiGalat: fungsi RPC yang belum ada (migrasi
    // 0027 belum dijalankan) pesannya mengandung "schema cache" dan akan
    // keliru membalik halaman ke mode contoh lokal.
    if (error) throw new Error('Hapus cut-off belum bisa: jalankan dulu migrasi 0027_keuangan_cutoff_crud.sql di Supabase SQL Editor.')
    if (c.buktiPath && !/^(blob:|https?:)/.test(c.buktiPath)) await client.storage.from(BUCKET_BUKTI).remove([c.buktiPath]).catch(() => {})
    state.value.cutoffs = state.value.cutoffs.filter(x => x.kode !== c.kode)
    catat('Keuangan', 'Hapus cut-off', `${c.kode} - ${c.trx} transaksi dibuka kembali`)
  }

  return {
    state, lokal, pesanGalat, muatSemua, barisSiswa, siswaSatu,
    namaPetugasSaya, muatRiwayat, muatPemasukanMingguIni, muatBayarSiswa, simpanBayar, hapusBayar, ubahBayar,
    simpanPenetapan, simpanPaket, hapusPaket, simpanPaketBanyak, simpanPenetapanBanyak,
    tambahKeterangan, hapusKeterangan, buatCutoff, unggahBuktiCutoff, hapusBuktiCutoff, urlBuktiCutoff, ubahCutoff, hapusCutoff,
    rilisTagihan, sudahDirilis
  }
}
