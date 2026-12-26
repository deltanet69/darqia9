import { ambilSemua } from './useAbsensiData'
import { rekapKehadiran, susunRaport, type InputRaport, type RaportSiswa, type RekapKehadiranSiswa } from './raportCore'
import { useProduktif, type DataProduktif } from './useProduktif'
import { cacheKelasRaport, cacheSiswaRaport, invalidasiCacheRaport, kunciKelasRaport, kunciSiswaRaport } from './raportCache'
import { tambahOpsiProduktifPraktik } from './raportSmk'
import type { PilihanTtdOrangTua } from '~/utils/ttdOrangTua'

// Daftar id dipecah agar URL filter .in() tidak kepanjangan.
const potong = <T>(daftar: T[], ukuran = 100): T[][] =>
  Array.from({ length: Math.ceil(daftar.length / ukuran) }, (_, i) => daftar.slice(i * ukuran, (i + 1) * ukuran))

export const useRaportSiswa = () => {
  const client = useSupabaseClient()
  const produktifStore = useProduktif()

  const ambilPerBuku = async (tabel: string, kolom: string, bukuIds: string[]) =>
    (await Promise.all(potong(bukuIds).map(ids =>
      ambilSemua((dari, sampai) => client.from(tabel as any).select(kolom).in('buku_id', ids).order('id').range(dari, sampai))
    ))).flat()

  type KelasRaport = { id: string; name: string; major: string; wali: string; waliId: string; waliNomor: string; jumlah?: number }

  const ambilKelas = async (grade: 'SMP' | 'SMK', tahunAjaran: string, kelasId?: string | null): Promise<KelasRaport[]> => {
    let q = client.from('classes')
      .select('id, name, major, homeroom_teacher_id, wali:teachers!homeroom_teacher_id(name, nuptk, nip)')
      .eq('grade', grade).eq('academic_year', tahunAjaran).eq('active', true).order('name')
    if (kelasId) q = q.eq('id', kelasId)
    const kelasRes = await q
    if (kelasRes.error) throw kelasRes.error
    return ((kelasRes.data ?? []) as any[]).map(k => ({
      id: k.id as string, name: k.name as string, major: (k.major ?? '') as string, wali: (k.wali?.name ?? '') as string, waliId: (k.homeroom_teacher_id ?? '') as string,
      waliNomor: (k.wali?.nuptk ? `NUPTK. ${k.wali.nuptk}` : k.wali?.nip ? `NIP. ${k.wali.nip}` : '') as string
    }))
  }

  // Daftar rombel + jumlah siswa saja (ringan): halaman Raport membuka satu rombel dulu,
  // data nilai se-jenjang baru diunduh bila user memilih Semua Rombel.
  const muatKelasBaru = async (grade: 'SMP' | 'SMK', tahunAjaran: string): Promise<KelasRaport[]> => {
    const kelas = await ambilKelas(grade, tahunAjaran)
    if (!kelas.length) return kelas
    const baris = await ambilSemua((dari, sampai) => client.from('students')
      .select('class_id').in('class_id', kelas.map(k => k.id)).eq('active', true).order('id').range(dari, sampai))
    const jumlah = new Map<string, number>()
    for (const s of baris as any[]) jumlah.set(s.class_id, (jumlah.get(s.class_id) ?? 0) + 1)
    return kelas.map(k => ({ ...k, jumlah: jumlah.get(k.id) ?? 0 }))
  }

  // kelasId terisi = unduh data nilai rombel itu saja; kosong = seluruh jenjang (Semua Rombel).
  // Pilihan mapel Ujian Praktik per rombel (0178) + opsi dropdown leger:
  // mapel terjadwal rombel itu dari jadwal yang sudah termuat (tanpa query
  // tambahan). tersedia=false = migrasi 0178 belum jalan (label polos,
  // pemilih di leger nonaktif, isi nilai praktik tetap jalan).
  type PraktikRaport = { tersedia: boolean; pilihan: Record<string, string>; opsi: Record<string, { id: string; nama: string }[]> }
  const praktikKosong: PraktikRaport = { tersedia: false, pilihan: {}, opsi: {} }

  const muatBaru = async (grade: 'SMP' | 'SMK', tahunAjaran: string, semester: 1 | 2, kelasId?: string | null, daftarKelas?: KelasRaport[]): Promise<{ kelas: KelasRaport[]; siswa: RaportSiswa[]; tanggalRapor: string | null; tanggalLeger: string | null; praktik: PraktikRaport; ttdTersedia: boolean; rekapKehadiran: Record<string, RekapKehadiranSiswa> }> => {
    // Daftar rombel yang sudah dimuat halaman tidak diambil ulang.
    const kelas = daftarKelas?.length
      ? daftarKelas.filter(k => !kelasId || k.id === kelasId)
      : await ambilKelas(grade, tahunAjaran, kelasId)
    if (!kelas.length) return { kelas: [], siswa: [], tanggalRapor: null, tanggalLeger: null, praktik: praktikKosong, ttdTersedia: false, rekapKehadiran: {} }
    const kelasIds = kelas.map(k => k.id)

    const [siswaHasil, bukuRes, jadwalAsli, produktif, subjekRes] = await Promise.all([
      // TTD Orang Tua (0180): nama ayah/ibu/wali dari master + pilihan
      // tersimpan. Kolom pilihan belum ada sebelum 0180 dijalankan user:
      // ulangi tanpa kolom itu, pilihan default Ayah dan ttdTersedia=false
      // (dropdown sesi-saja, UI jujur belum tersimpan permanen).
      (async (): Promise<{ baris: any[], ttdTersedia: boolean }> => {
        const kolomDasar = 'id, nisn, nis, name, gender, class_id, father_name, mother_name, guardian_name, guardian_relation'
        const ambil = (kolom: string) => ambilSemua((dari, sampai) => client.from('students')
          .select(kolom)
          .in('class_id', kelasIds).eq('active', true).order('name').order('id').range(dari, sampai))
        try {
          return { baris: await ambil(`${kolomDasar}, raport_ttd_orang_tua`), ttdTersedia: true }
        } catch {
          return { baris: await ambil(kolomDasar), ttdTersedia: false }
        }
      })(),
      // kehadiran_mulai_pertemuan ada setelah SQL 0146; sebelum itu pakai bawaan pertemuan ke-1.
      (async () => {
        const kolom = 'id, kelas_id, mapel_id, guru_id, teachers(name), subjects(name, kkm, category, category_tambahan)'
        const denganMulai = await client.from('agenda_buku')
          .select(`${kolom}, kehadiran_mulai_pertemuan`)
          .in('kelas_id', kelasIds).eq('semester', semester).eq('tahun_ajaran', tahunAjaran)
        if (!denganMulai.error) return denganMulai
        return client.from('agenda_buku')
          .select(kolom)
          .in('kelas_id', kelasIds).eq('semester', semester).eq('tahun_ajaran', tahunAjaran)
      })(),
      ambilSemua((dari, sampai) => client.from('class_schedules')
        .select('class_id, subject_id, teacher_id, subjects(name, kkm, category, category_tambahan), teachers(name)')
        .in('class_id', kelasIds).eq('active', true).order('id').range(dari, sampai)),
      grade === 'SMK' ? produktifStore.muat() : Promise.resolve<DataProduktif>({ siap: false, baris: [], mapelPaket: {} }),
      client.from('subjects').select('id, name, grade, kkm, category, category_tambahan').eq('active', true)
    ])
    if (bukuRes.error) throw bukuRes.error
    const siswa = siswaHasil.baris
    // Produktif SMK (0132): sub mapel menggantikan mapel produktif jadwal (mis. "Produktif AK") di kelas yang sudah diatur,
    // dan penugasan sub mapel diperlakukan seperti jadwal (kelas, mapel, guru). Mapel ujian Produktif 1/2 tidak tampil.
    const barisProduktif = produktif.baris.filter(b => kelasIds.includes(b.kelas_id))
    const tersembunyi = new Set([
      ...barisProduktif.filter(b => b.induk_mapel_id).map(b => `${b.kelas_id}:${b.induk_mapel_id}`),
      ...kelasIds.flatMap(k => Object.values(produktif.mapelPaket).map(m => `${k}:${m}`))
    ])
    const namaMapel = new Map<string, any>(((subjekRes as any).data ?? []).map((x: any) => [x.id, x]))
    const jadwal = [
      ...(jadwalAsli as any[]).filter(j => !tersembunyi.has(`${j.class_id}:${j.subject_id}`)),
      // Sub mapel tanpa guru tetap ikut (kolom kosong), karena mapel induknya sudah disembunyikan.
      ...barisProduktif.map(b => ({
        class_id: b.kelas_id, subject_id: b.mapel_id, teacher_id: b.guru_id, subjects: namaMapel.get(b.mapel_id) ?? null, teachers: null
      }))
    ]
    // Hanya mapel aktif kelas itu: buku yang kelas + mapelnya ada di jadwal
    // aktif (termasuk sub mapel Produktif). Kelompok Muatan Lokal bukan
    // mapel aktif: bukunya tidak dimuat sama sekali (nilai IV/Mulok hanya
    // isian manual Leger), kecuali Pramuka/Ekskul/Muhadoroh terjadwal yang
    // perilaku kehadirannya dipertahankan. Guru buku boleh beda dari jadwal
    // (guru berganti/buku lama) — nilainya tetap masuk raport, tidak
    // dibuang. Bila satu kelas+mapel punya beberapa buku, dipilih buku yang
    // gurunya cocok jadwal; data buku lain digabung ke buku itu.
    const aktif = new Set(jadwal.map((j: any) => `${j.class_id}:${j.subject_id}:${j.teacher_id}`))
    const aktifKelasMapel = new Set(jadwal.map((j: any) => `${j.class_id}:${j.subject_id}`))
    const bukanMapelAktif = (nama: string, kategori: string) =>
      kategori === 'Kelompok Muatan Lokal' && !/^\s*(pramuka|ekskul)\s*$/i.test(nama) && !/muhad\w*roh/i.test(nama)
    const kandidat = ((bukuRes.data ?? []) as any[])
      .filter(b => aktifKelasMapel.has(`${b.kelas_id}:${b.mapel_id}`)
        && !bukanMapelAktif(b.subjects?.name ?? '', b.subjects?.category ?? ''))
      .sort((a, b) => Number(aktif.has(`${b.kelas_id}:${b.mapel_id}:${b.guru_id}`)) - Number(aktif.has(`${a.kelas_id}:${a.mapel_id}:${a.guru_id}`))
        || Number(!!b.guru_id) - Number(!!a.guru_id))
    const bukuAktif: any[] = []
    const petaBuku = new Map<string, string>()
    for (const b of kandidat) {
      const kunci = `${b.kelas_id}:${b.mapel_id}`
      const terpilih = bukuAktif.find(x => `${x.kelas_id}:${x.mapel_id}` === kunci)
      if (terpilih) petaBuku.set(b.id, terpilih.id)
      else { bukuAktif.push(b); petaBuku.set(b.id, b.id) }
    }
    const buku: InputRaport['buku'] = bukuAktif.map(b => ({
      id: b.id as string, kelas_id: b.kelas_id as string,
      mapel: (b.subjects?.name ?? '—') as string, kategori: (b.subjects?.category ?? '') as string,
      kategoriTambahan: (b.subjects?.category_tambahan ?? '') as string, guru: (b.teachers?.name ?? '') as string,
      kkm: Number(b.subjects?.kkm) || 75, kehadiranMulai: Number(b.kehadiran_mulai_pertemuan) || 1,
      // III Muatan Unggulan SMP hanya tampil bila mapelnya terjadwal aktif
      // di rombel ini; admin input jadwalnya = otomatis masuk rapor/leger.
      unggulanTerjadwal: aktifKelasMapel.has(`${b.kelas_id}:${b.mapel_id}`)
    }))
    // Leger & raport mengikuti jadwal rombel secara lengkap: mapel jadwal yang belum punya buku Agenda
    // (mis. guru belum ditetapkan) tetap tampil sebagai kolom kosong.
    const adaBuku = new Set(bukuAktif.map(b => `${b.kelas_id}:${b.mapel_id}`))
    for (const j of jadwal as any[]) {
      if (bukanMapelAktif(j.subjects?.name ?? '', j.subjects?.category ?? '')) continue
      const kunci = `${j.class_id}:${j.subject_id}`
      if (adaBuku.has(kunci)) continue
      adaBuku.add(kunci)
      buku.push({
        id: `jadwal:${kunci}`, kelas_id: j.class_id, mapel: j.subjects?.name ?? '—', kategori: j.subjects?.category ?? '',
        kategoriTambahan: j.subjects?.category_tambahan ?? '',
        guru: j.teachers?.name ?? '', kkm: Number(j.subjects?.kkm) || 75, tanpaBuku: true, unggulanTerjadwal: true
      })
    }
    const bukuIds = kandidat.map(b => b.id as string)
    // Data buku duplikat (kelas+mapel sama) digabung ke buku terpilih; baris yang
    // sama persis dari buku terpilih menang, sisanya melengkapi yang kosong.
    const gabung = (rows: any[], kunci: (r: any) => string) => {
      const urut = [...rows].sort((a, b) => Number(petaBuku.get(b.buku_id) !== b.buku_id) - Number(petaBuku.get(a.buku_id) !== a.buku_id))
      const terlihat = new Set<string>()
      return urut.filter(r => {
        r.buku_id = petaBuku.get(r.buku_id) ?? r.buku_id
        const k = kunci(r)
        if (terlihat.has(k)) return false
        terlihat.add(k)
        return true
      })
    }

    const idSiswa = siswa.map((x: any) => x.id as string)
    // Nilai ekskul (0125) & Ket. Naik/Lulus (0126): bila migrasinya belum dijalankan, raport tetap tampil tanpa data itu.
    const ambilOpsional = async (tabel: string, kolom: string, saring: (q: any) => any) =>
      (await Promise.all(potong(idSiswa).map(async ids => {
        const r = await saring(client.from(tabel as any).select(kolom).in('student_id', ids))
        return (r.error ? [] : r.data ?? []) as any[]
      }))).flat()
    // Satu gelombang: agenda + presensi + data opsional sekaligus, bukan 2 gelombang serial.
    const [pertemuanMentah, kehadiranMentah, nilaiMentah, ekskul, keputusan, nilaiManual, ujianPraktik, pilihanPraktik, mulok, mulokSmp, kkmKelas, pengaturan] = await Promise.all([
      ambilPerBuku('agenda_pertemuan', 'buku_id, pertemuan_ke, tanggal', bukuIds),
      ambilPerBuku('agenda_kehadiran', 'buku_id, pertemuan_ke, siswa_id, status', bukuIds),
      ambilPerBuku('agenda_nilai', 'buku_id, siswa_id, jenis, nomor, nilai', bukuIds),
      ambilOpsional('nilai_ekskul', 'student_id, nama, nilai, urutan', q => q.eq('tahun_ajaran', tahunAjaran).eq('semester', semester)),
      ambilOpsional('raport_keputusan', 'student_id, keputusan', q => q.eq('tahun_ajaran', tahunAjaran)),
      (async () => (await Promise.all(potong(bukuIds).map(async ids => {
        if (!ids.length) return [] as any[]
        const r = await client.from('raport_nilai_manual' as any).select('student_id, buku_id, nilai').in('buku_id', ids)
        return (r.error ? [] : r.data ?? []) as any[]
      }))).flat())(),
      ambilOpsional('raport_ujian_praktik', 'student_id, nilai', q => q.eq('tahun_ajaran', tahunAjaran).eq('semester', semester)),
      // Pilihan mapel praktik per rombel (0178). Tabel belum ada -> tersedia
      // false; rapor/leger tampil label polos "Ujian Praktik" seperti semula.
      (async () => {
        const r = await client.from('raport_ujian_praktik_mapel' as any).select('kelas_id, subject_id')
          .in('kelas_id', kelasIds).eq('tahun_ajaran', tahunAjaran).eq('semester', semester).eq('urutan', 1)
        return r.error ? { tersedia: false, baris: [] as any[] } : { tersedia: true, baris: (r.data ?? []) as any[] }
      })(),
      grade === 'SMK' ? ambilOpsional('raport_mulok', 'student_id, mulok, nilai', q => q.eq('tahun_ajaran', tahunAjaran).eq('semester', semester)) : [],
      // Nilai manual IV SMP (raport_mulok yang sama dengan Mulok SMK; nama
      // item SMP perlu migrasi 0177). Tabel/constraint belum ada -> kosong,
      // IV tampil kosong sampai diisi di Leger (tanpa fallback Agenda).
      grade === 'SMP' ? ambilOpsional('raport_mulok', 'student_id, mulok, nilai', q => q.eq('tahun_ajaran', tahunAjaran).eq('semester', semester)) : [],
      // Override KKM + nilai min/maks rombel (0170/0176). Kolom min/maks belum
      // ada (migrasi 0176 belum jalan) -> ulangi select kolom lama; tabel belum
      // ada sama sekali -> kosong, ketentuan bawaan tingkat yang berlaku.
      (async () => {
        const baru = await client.from('kkm_kelas' as any).select('kelas_id, kkm, nilai_min, nilai_maks')
          .in('kelas_id', kelasIds).eq('tahun_ajaran', tahunAjaran).eq('semester', semester)
        if (!baru.error) return (baru.data ?? []) as any[]
        const lama = await client.from('kkm_kelas' as any).select('kelas_id, kkm')
          .in('kelas_id', kelasIds).eq('tahun_ajaran', tahunAjaran).eq('semester', semester)
        return (lama.error ? [] : lama.data ?? []) as any[]
      })(),
      // Tanggal terbit rapor & leger per jenjang+TA+semester (0176, mengikuti
      // dinas). Tabel belum ada / belum diset -> null, tanggal tampil kosong
      // seperti sebelum fitur ini. Satu query ringan, gelombang yang sama.
      (async () => {
        const r = await client.from('raport_pengaturan' as any).select('tanggal_rapor, tanggal_leger')
          .eq('jenjang', grade).eq('tahun_ajaran', tahunAjaran).eq('semester', semester).maybeSingle()
        return (r.error ? null : r.data ?? null) as any
      })()
    ])
    // kkm/nilai_min/nilai_maks boleh null (0176: hanya sebagian yang diset
    // khusus); null = ikut bawaan, BUKAN 0.
    const angkaAtauNull = (v: any) => v === null || v === undefined ? null : Number(v)
    const ketentuanOverride = new Map(kkmKelas.map((r: any) => [r.kelas_id as string, {
      kkmOverride: angkaAtauNull(r.kkm),
      nilaiMinOverride: angkaAtauNull(r.nilai_min),
      nilaiMaksOverride: angkaAtauNull(r.nilai_maks)
    }]))
    const kelasKkm = kelas.map(k => ({ ...k, ...(ketentuanOverride.get(k.id) ?? { kkmOverride: null, nilaiMinOverride: null, nilaiMaksOverride: null }) }))
    const pertemuan = gabung(pertemuanMentah, r => `${r.buku_id}:${r.pertemuan_ke}`)
    const kehadiran = gabung(kehadiranMentah, r => `${r.buku_id}:${r.siswa_id}:${r.pertemuan_ke}`)
    const nilai = gabung(nilaiMentah, r => `${r.buku_id}:${r.siswa_id}:${r.jenis}:${r.nomor ?? ''}`)
    const siswaRaport = siswa.map((s: any) => ({
      ...s,
      ttdPilihan: s.raport_ttd_orang_tua ?? 'ayah',
      ttdNamaAyah: s.father_name ?? '', ttdNamaIbu: s.mother_name ?? '',
      ttdNamaWali: s.guardian_name ?? '', ttdHubunganWali: s.guardian_relation ?? ''
    }))
    // Opsi dropdown mapel praktik: mapel terjadwal rombel itu (jadwal
    // aktif + sub mapel Produktif), tanpa ekskul terjadwal dan tanpa Mulok
    // SMK yang memang diganti baris manual. Unik per mapel, urut nama.
    const opsiPraktik: PraktikRaport['opsi'] = {}
    for (const j of jadwal as any[]) {
      const nama = (j.subjects?.name ?? '') as string
      if (!nama || /^\s*(pramuka|ekskul)\s*$/i.test(nama) || /muhad\w*roh/i.test(nama)) continue
      if (j.subjects?.category === 'Kelompok Muatan Lokal') continue
      const daftar = opsiPraktik[j.class_id] ??= []
      if (!daftar.some(o => o.id === j.subject_id)) daftar.push({ id: j.subject_id, nama })
    }
    for (const daftar of Object.values(opsiPraktik)) daftar.sort((a, b) => a.nama.localeCompare(b.nama))
    // Induk Produktif jurusan rombel SMK tidak ada di `jadwal` (disembunyikan
    // demi sub mapel Produktif di atas), jadi ditambahkan dari Master Mapel:
    // rombel AKL/AK -> Produktif AK, TKJ -> Produktif TKJ, TBSM/TSM -> Produktif TSM.
    const opsiPraktikFinal = grade === 'SMK'
      ? tambahOpsiProduktifPraktik(opsiPraktik, kelas, ((subjekRes as any).data ?? []) as any[])
      : opsiPraktik
    const pilihanPraktikKelas: Record<string, string> = {}
    const ujianPraktikMapel: { kelas_id: string; mapel: string }[] = []
    for (const r of pilihanPraktik.baris) {
      pilihanPraktikKelas[r.kelas_id] = r.subject_id
      const nama = namaMapel.get(r.subject_id)?.name
      if (nama) ujianPraktikMapel.push({ kelas_id: r.kelas_id, mapel: nama })
    }
    // Kunci lama raport_mulok "Tahfidz Al-Qur'an" (250 siswa sebelum
    // koreksi nama 26 Des 2026) dibaca sebagai item IV "Unggul Tahfidz
    // Qur'an"; SQL 0189 me-rename kuncinya. Bila keduanya ada, kunci baru
    // yang menang.
    const mulokSmpFinal = grade === 'SMP'
      ? [...new Map([...(mulokSmp as any[])]
          .sort((a, b) => Number(a.mulok === "Unggul Tahfidz Qur'an") - Number(b.mulok === "Unggul Tahfidz Qur'an"))
          .map(r => ({ ...r, mulok: r.mulok === "Tahfidz Al-Qur'an" ? "Unggul Tahfidz Qur'an" : r.mulok }))
          .map(r => [`${r.student_id}:${r.mulok}`, r])).values()]
      : mulokSmp
    return {
      kelas,
      siswa: susunRaport({ grade, semester, kelas: kelasKkm, siswa: siswaRaport, buku, pertemuan, kehadiran, nilai, ekskul, keputusan, nilaiManual, ujianPraktik, ujianPraktikMapel, mulok, mulokSmp: mulokSmpFinal }),
      tanggalRapor: (pengaturan?.tanggal_rapor ?? null) as string | null,
      tanggalLeger: (pengaturan?.tanggal_leger ?? null) as string | null,
      praktik: { tersedia: pilihanPraktik.tersedia, pilihan: pilihanPraktikKelas, opsi: opsiPraktikFinal },
      ttdTersedia: siswaHasil.ttdTersedia,
      // Rincian tab Rekap Kehadiran dari data Agenda yang SUDAH dimuat di
      // gelombang ini (buku/pertemuan/kehadiran rombel terpilih): tanpa
      // query tambahan, aturan hitung sama persis rapor (raportCore).
      rekapKehadiran: rekapKehadiran({ buku, pertemuan, kehadiran }, idSiswa)
    }
  }

  // Cache sesi (raportCache.ts): cakupan yang sudah berhasil dimuat tidak diunduh ulang
  // saat pindah tab/modul lalu kembali, tanpa batas waktu selama halaman admin yang sama.
  // Jenjang/tahun/semester/rombel yang belum pernah dimuat tetap diunduh; mutasi dari sesi
  // ini menginvalidasi lewat invalidasiCache; F5 selalu mengambil data segar.
  const muatKelas = (grade: 'SMP' | 'SMK', tahunAjaran: string): Promise<KelasRaport[]> =>
    cacheKelasRaport.ambil(kunciKelasRaport(grade, tahunAjaran), () => muatKelasBaru(grade, tahunAjaran))
  const muat = (grade: 'SMP' | 'SMK', tahunAjaran: string, semester: 1 | 2, kelasId?: string | null, daftarKelas?: KelasRaport[]): Promise<{ kelas: KelasRaport[]; siswa: RaportSiswa[]; tanggalRapor: string | null; tanggalLeger: string | null; praktik: PraktikRaport; ttdTersedia: boolean; rekapKehadiran: Record<string, RekapKehadiranSiswa> }> =>
    cacheSiswaRaport.ambil(kunciSiswaRaport(grade, tahunAjaran, semester, kelasId), () => muatBaru(grade, tahunAjaran, semester, kelasId, daftarKelas))
  const kelasSudahDimuat = (grade: 'SMP' | 'SMK', tahunAjaran: string) =>
    cacheKelasRaport.punya(kunciKelasRaport(grade, tahunAjaran))
  const sudahDimuat = (grade: 'SMP' | 'SMK', tahunAjaran: string, semester: 1 | 2, kelasId?: string | null) =>
    cacheSiswaRaport.punya(kunciSiswaRaport(grade, tahunAjaran, semester, kelasId))

  // Simpan pilihan TTD Orang Tua satu siswa (0180). Pemanggil hanya
  // memanggil bila ttdTersedia; error dikembalikan apa adanya supaya UI
  // bisa mengembalikan dropdown dan memberi tahu, bukan diam-diam gagal.
  const simpanPilihanTtd = async (siswaId: string, pilihan: PilihanTtdOrangTua): Promise<{ error: string | null }> => {
    const { error } = await client.from('students')
      .update({ raport_ttd_orang_tua: pilihan } as any).eq('id', siswaId)
    return { error: error ? error.message : null }
  }

  return { muat, muatKelas, kelasSudahDimuat, sudahDimuat, simpanPilihanTtd, invalidasiCache: invalidasiCacheRaport }
}
