import { ref, reactive, watch, onMounted } from 'vue'
import { buatBuktiPdf, pdfKePng, simpanBerkas, type BuktiSpmb } from '~/utils/spmbBuktiPdf'
import { unggahDenganRetry } from '../utils/unggahSpmb.ts'
import { isiDraf, stepDrafAman } from '../utils/spmbDraf.ts'

export { isiDraf, stepDrafAman }

export interface SpmbRegistration {
  id: string
  jenjang: string
  jurusan?: string
  s_nama: string
  s_nisn: string
  s_sekolah: string
  o_nama: string
  o_hub: string
  o_hp: string
  waktu: string
  status: string
}

// Pilihan dropdown — persis docs/SPMB/formspmb.md.
export const SPMB_AGAMA = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu'] as const
export const SPMB_UKURAN_BAJU = ['S', 'M', 'L', 'XL', '2XL', '3XL'] as const
export const SPMB_STATUS_ANAK = ['Anak Kandung', 'Anak Tiri'] as const
export const SPMB_PENDIDIKAN = ['SD', 'SMP', 'SMA/SMK', 'D3', 'S1', 'S2', 'S3'] as const
export const SPMB_PEKERJAAN_LAIN = 'Pekerja Lainnya'
const PEKERJAAN = ['Karyawan Swasta', 'Karyawan BUMN', 'ASN', 'PNS', 'Guru/Dosen', 'Wirausaha', 'Wiraswasta']
export const SPMB_PEKERJAAN = {
  ayah: [...PEKERJAAN, SPMB_PEKERJAAN_LAIN],
  ibu: [...PEKERJAAN, 'Ibu Rumah Tangga', SPMB_PEKERJAAN_LAIN],
  wali: [...PEKERJAAN, 'Ibu Rumah Tangga', SPMB_PEKERJAAN_LAIN]
} as const
export const SPMB_PENGHASILAN = [
  'Tidak berpenghasilan – < Rp2.000.000',
  'Rp2.000.000 – Rp5.000.000',
  'Rp5.000.000 – Rp10.000.000',
  'Rp10.000.000 – Rp20.000.000',
  'Di atas Rp20.000.000'
] as const
export const SPMB_HUBUNGAN = {
  ayah: ['Ayah Kandung', 'Ayah Tiri'],
  ibu: ['Ibu Kandung', 'Ibu Tiri'],
  wali: ['Kakek', 'Nenek', 'Paman', 'Bibi', 'Kakak', 'Saudara Lainnya', 'Lainnya']
} as const
export const SPMB_METODE = { transfer: 'Transfer Bank BRI', tu: 'Bayar langsung ke Staf TU' } as const
// Rekening transfer resmi SPMB (SMK & SMP sama).
export const SPMB_REKENING = { bank: 'BRI', nomor: '479401018388534', atasNama: 'Dian Hardianti' } as const

export const SPMB_DOKUMEN_JENIS = [
  { kunci: 'kk', label: 'Kartu Keluarga (KK)', wajib: true },
  { kunci: 'akta', label: 'Akta Kelahiran Siswa', wajib: true },
  { kunci: 'ktp_ayah', label: 'KTP Ayah', wajib: true },
  { kunci: 'ktp_ibu', label: 'KTP Ibu', wajib: true },
  { kunci: 'ktp_wali', label: 'KTP Wali', wajib: true, hanyaWaliLain: true },
  { kunci: 'ijazah', label: 'Upload Ijazah/SKL (Surat Keterangan Lulus)', wajib: false },
  { kunci: 'foto', label: 'Pas Foto Siswa', wajib: true, catatan: 'Foto wajah siswa rapih & sopan' }
] as const

export type SpmbPeran = 'ayah' | 'ibu' | 'wali'

export interface SpmbAlamat {
  provinsi: string
  kabupaten_kota: string
  kecamatan: string
  desa_kelurahan: string
  kode_pos: string
}

const ortuKosong = () => reactive({
  nama: '', hubungan: '', nik: '', no_kk: '', tempat_lahir: '', tgl_lahir: '', email: '', wa: '',
  pendidikan: '', pekerjaan: '', pekerjaan_lain: '', penghasilan: '',
  alamat: '', provinsi: '', kabupaten_kota: '', kecamatan: '', desa_kelurahan: '', kode_pos: ''
})
export type SpmbOrtu = ReturnType<typeof ortuKosong>

/** 'Jl. X, Desa, Kec. Y, Kab, Provinsi 17610' — alamat lengkap satu baris. */
export function gabungAlamat(a: { alamat?: string, alamat_jalan?: string | null } & Partial<SpmbAlamat>): string {
  const wil = [a.desa_kelurahan, a.kecamatan && `Kec. ${a.kecamatan}`, a.kabupaten_kota, a.provinsi].filter(Boolean).join(', ')
  return [a.alamat ?? a.alamat_jalan, wil].filter(Boolean).join(', ') + (a.kode_pos ? ` ${a.kode_pos}` : '')
}

const NIK = /^\d{16}$/
const HP = /^08\d{7,12}$/
const isEmail = (v: string) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)

// `manual`: dipakai admin (Tambah Manual) — isian, aturan, dan data yang disimpan sama persis dengan pendaftaran
// online; bedanya hanya via = 'Manual', status pembayaran dipilih petugas, dan hasilnya diserahkan ke `onSukses`.
// `lengkapi`: dipakai Portal Orang Tua untuk melengkapi data pendaftaran (mis. hasil impor TU) — hanya langkah 1-2,
// dokumen yang sudah ada tidak wajib diunggah ulang, dan hasilnya diserahkan ke `simpan` (tanpa draf sessionStorage).
export interface SpmbLengkapiOpsi {
  id: string
  dokumenAda: string[]
  // Path dokumen lama per kunci (bila diketahui pemanggil): sesudah simpan
  // berhasil, berkas lama yang terganti dibersihkan agar tidak menumpuk
  // salinan yatim di storage setiap kali admin/orang tua mengganti berkas.
  dokumenLama?: Record<string, string>
  simpan: (data: Record<string, unknown>, dokumen: Record<string, string>) => Promise<void>
}
export function useSpmbForm(initialJenjang: 'smp' | 'smk' = 'smk', opsi: { manual?: boolean, onSukses?: (reg: SpmbRegistration) => void, lengkapi?: SpmbLengkapiOpsi } = {}) {
  const manual = !!opsi.manual
  const lengkapi = opsi.lengkapi
  const langkahAkhir = lengkapi ? 2 : 3
  const step = ref(1)
  const wizEl = ref<HTMLElement | null>(null)
  const supabase = useSupabaseClient()

  const form = reactive({
    jenjang: initialJenjang,
    jurusan: '',
    s_nama: '',
    s_nisn: '',
    s_nik: '',
    s_jk: '',
    s_tempat: '',
    s_tgl: '',
    s_status_anak: '',
    s_anak_ke: '',
    s_jml_saudara: '',
    s_agama: 'Islam',
    s_ukuran_baju: '',
    sekolah: reactive({
      manual: false, nama: '', npsn: '', nsm: '', jenjang: '', status: '',
      alamat_jalan: '', provinsi: '', kabupaten_kota: '', kecamatan: '', desa_kelurahan: '', kode_pos: ''
    }),
    ayah: ortuKosong(),
    ibu: ortuKosong(),
    wali: ortuKosong(),
    wali_sumber: 'ayah' as 'ayah' | 'ibu' | 'lain',
    notif_ke: '' as '' | SpmbPeran,
    metode: '' as '' | 'transfer' | 'tu',
    bayar: 'sudah' as 'sudah' | 'belum',
    agree: false
  })

  // Autosave: isian bertahan saat halaman dimuat ulang, hilang saat tab ditutup
  // (sessionStorage). File unggahan tidak ikut tersimpan. `pulih` naik setelah draf
  // dipulihkan, dipakai halaman sebagai :key agar formulir memuat ulang daftar wilayah.
  const kunciDraf = `spmb_draf_${manual ? 'manual_' : ''}${initialJenjang}`
  const pulih = ref(0)
  onMounted(() => {
    if (lengkapi) return
    try {
      const d = JSON.parse(sessionStorage.getItem(kunciDraf) || 'null')
      if (d) {
        isiDraf(form, d.form)
        if (!form.s_agama) form.s_agama = 'Islam'
        step.value = stepDrafAman(d.step)
        pulih.value++
      }
    } catch { /* draf rusak / storage diblokir: mulai kosong */ }
    watch([form, step], () => {
      try { sessionStorage.setItem(kunciDraf, JSON.stringify({ form, step: step.value })) } catch { /* storage penuh/diblokir */ }
    }, { deep: true })
  })

  // Kunci galat: nama field siswa, 'sekolah.<field>', '<peran>.<field>', 'dok.<jenis>', dst.
  const errs = reactive<Record<string, boolean>>({})
  // Tulis hanya bila ada galat: menulis kunci baru memicu re-render yang tidak perlu.
  const clearErr = (key: string) => { if (errs[key]) errs[key] = false }

  const angka = (v: string, maks: number) => (v || '').replace(/\D/g, '').slice(0, maks)
  const hp = (v: string) => {
    let x = (v || '').replace(/\D/g, '')
    if (x.startsWith('62')) x = '0' + x.substring(2)
    return x
  }

  // Satu nomor WA saja yang menerima notifikasi: centang ulang untuk melepas.
  const toggleNotif = (p: SpmbPeran) => {
    form.notif_ke = form.notif_ke === p ? '' : p
    clearErr('notif_ke')
  }
  const waliLain = () => form.wali_sumber === 'lain'
  const dokumenAktif = () => SPMB_DOKUMEN_JENIS.filter(d => !('hanyaWaliLain' in d) || waliLain())

  const cekOrtu = (p: SpmbPeran): boolean => {
    const o = form[p]
    const gagal = (f: string, salah: boolean) => { if (salah) errs[`${p}.${f}`] = true; return salah }
    return ![
      gagal('nama', !o.nama.trim()),
      gagal('hubungan', !o.hubungan),
      gagal('nik', !NIK.test(o.nik)),
      gagal('no_kk', !NIK.test(o.no_kk)),
      gagal('tempat_lahir', !o.tempat_lahir.trim()),
      gagal('tgl_lahir', !o.tgl_lahir),
      gagal('email', !isEmail(o.email)),
      gagal('wa', !HP.test(o.wa)),
      gagal('pendidikan', !o.pendidikan),
      gagal('pekerjaan', !o.pekerjaan || (o.pekerjaan === SPMB_PEKERJAAN_LAIN && !o.pekerjaan_lain.trim())),
      gagal('penghasilan', !o.penghasilan),
      gagal('alamat', !o.alamat.trim()),
      gagal('wilayah', !o.desa_kelurahan)
    ].some(Boolean)
  }

  const validStep = (n: number): boolean => {
    let ok = true
    const cek = (key: string, salah: boolean) => { if (salah) { errs[key] = true; ok = false } }
    if (n === 1) {
      const s = form.sekolah
      cek('jurusan', !form.jurusan)
      cek('s_nama', !form.s_nama.trim())
      cek('s_nisn', !/^\d{10}$/.test(form.s_nisn))
      cek('s_nik', !!form.s_nik && !NIK.test(form.s_nik))
      cek('s_jk', !form.s_jk)
      cek('s_tempat', !form.s_tempat.trim())
      cek('s_tgl', !form.s_tgl)
      cek('s_status_anak', !form.s_status_anak)
      const ke = Number(form.s_anak_ke)
      const dari = Number(form.s_jml_saudara)
      cek('s_anak_ke', !(ke >= 1 && dari >= 1 && ke <= dari))
      cek('s_agama', !form.s_agama)
      cek('s_ukuran_baju', !form.s_ukuran_baju)
      if (!s.manual) {
        cek('sekolah.pilih', !s.nama)
      } else {
        cek('sekolah.nama', !s.nama.trim())
        cek('sekolah.npsn', !!s.npsn && !/^\d{8}$/.test(s.npsn))
        cek('sekolah.alamat_jalan', !s.alamat_jalan.trim())
        cek('sekolah.wilayah', !s.desa_kelurahan)
      }
    } else if (n === 2) {
      const peran: SpmbPeran[] = waliLain() ? ['ayah', 'ibu', 'wali'] : ['ayah', 'ibu']
      for (const p of peran) if (!cekOrtu(p)) ok = false
      cek('notif_ke', !form.notif_ke || (form.notif_ke === 'wali' && !waliLain()))
      for (const d of dokumenAktif()) cek(`dok.${d.kunci}`, d.wajib && !dokumenFiles[d.kunci] && !lengkapi?.dokumenAda.includes(d.kunci))
    } else if (n === 3) {
      cek('metode', !form.metode)
      cek('bukti', !fileObj.value)
      cek('agree', !form.agree)
    }
    return ok
  }

  // ---------- Berkas ----------
  const berkasOk = (f: File) => (/^image\//.test(f.type) || f.type === 'application/pdf') && f.size <= 5 * 1024 * 1024

  const fileObj = ref<File | null>(null)
  const filePreview = ref('')
  const fileIsImg = ref(false)
  const fileName = ref('')

  const onFileChange = (e: Event) => {
    const target = e.target as HTMLInputElement
    const f = target.files && target.files[0]
    clearErr('bukti')
    filePreview.value = ''
    if (!f) {
      fileObj.value = null
      return
    }
    if (!berkasOk(f)) {
      errs.bukti = true
      target.value = ''
      fileObj.value = null
      return
    }
    fileObj.value = f
    terunggah.delete('bukti')
    fileName.value = `${f.name} (${Math.round(f.size / 1024)} KB)`
    if (/^image\//.test(f.type)) {
      fileIsImg.value = true
      const r = new FileReader()
      r.onload = (ev) => {
        filePreview.value = (ev.target?.result as string) || ''
      }
      r.readAsDataURL(f)
    } else {
      fileIsImg.value = false
      filePreview.value = 'pdf'
    }
  }

  // Dokumen pendukung (Step 2): satu berkas per jenis dokumen.
  const dokumenFiles = reactive<Record<string, File | null>>({})
  const dokumenNama = reactive<Record<string, string>>({})

  const onDokumenChange = (jenis: string, e: Event) => {
    const target = e.target as HTMLInputElement
    const f = target.files && target.files[0]
    clearErr(`dok.${jenis}`)
    dokumenFiles[jenis] = null
    dokumenNama[jenis] = ''
    if (!f) return
    if (!berkasOk(f)) {
      errs[`dok.${jenis}`] = true
      target.value = ''
      return
    }
    dokumenFiles[jenis] = f
    terunggah.delete(`dok.${jenis}`)
    dokumenNama[jenis] = `${f.name} (${Math.round(f.size / 1024)} KB)`
  }

  const scrollToTop = () => {
    if (wizEl.value && typeof window !== 'undefined') {
      const top = wizEl.value.getBoundingClientRect().top + window.scrollY - 90
      window.scrollTo({ top, behavior: 'smooth' })
    }
  }

  const mengirim = ref(false)
  const galatKirim = ref('')
  // Keterangan proses kirim yang terlihat pengguna (berkas ke berapa dari
  // berapa) agar tombol tidak diam "Mengirim..." di koneksi lambat.
  const statusKirim = ref('')
  // Berkas yang sudah berhasil terunggah pada sesi form ini (kunci -> path).
  // Kirim ulang melewatinya, jadi koneksi putus di tengah tidak mengulang
  // unggahan dari nol.
  const terunggah = new Map<string, string>()

  // Periksa ULANG semua langkah sebelum kirim, bukan hanya langkah yang sedang
  // tampil. Draf pulih / lompat langkah tidak boleh melewati dokumen wajib
  // langkah 2. Langkah pertama yang tidak valid ditampilkan lagi.
  const validasiSemua = (): boolean => {
    for (let n = 1; n <= langkahAkhir; n++) {
      if (!validStep(n)) {
        step.value = n
        galatKirim.value = n === 2
          ? 'Dokumen pendukung wajib belum lengkap. Unggah semua dokumen bertanda wajib, lalu kirim lagi.'
          : 'Ada isian wajib yang belum lengkap. Periksa tanda merah, lalu kirim lagi.'
        setTimeout(() => wizEl.value?.querySelector('[data-galat="1"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0)
        return false
      }
    }
    return true
  }

  const nextStep = () => {
    if (!validStep(step.value)) {
      // Bawa pengguna ke field pertama yang salah.
      setTimeout(() => wizEl.value?.querySelector('[data-galat="1"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0)
      return
    }
    if (step.value < langkahAkhir) {
      step.value++
      scrollToTop()
    } else if (!mengirim.value) {
      void (lengkapi ? simpanLengkapi(lengkapi) : submitForm())
    }
  }

  const prevStep = () => {
    if (step.value > 1) {
      step.value--
      scrollToTop()
    }
  }

  // Lompat lewat indikator langkah. Mundur selalu boleh (isian tetap tersimpan);
  // maju hanya ke langkah yang pernah dicapai dan setelah langkah di antaranya valid.
  const stepMaks = ref(step.value)
  watch(step, (v) => { if (v > stepMaks.value) stepMaks.value = v }, { immediate: true })
  const keStep = (n: number) => {
    if (n === step.value || n < 1 || n > stepMaks.value) return
    while (step.value < n) {
      if (!validStep(step.value)) {
        setTimeout(() => wizEl.value?.querySelector('[data-galat="1"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0)
        return
      }
      step.value++
    }
    if (n < step.value) step.value = n
    scrollToTop()
  }

  // ---------- Kirim ----------
  const modalSuccess = ref(false)
  const submittedReg = ref<SpmbRegistration>({ id: '', jenjang: '', s_nama: '', s_nisn: '', s_sekolah: '', o_nama: '', o_hub: '', o_hp: '', waktu: '', status: '' })
  const copyText = ref('Salin ID')
  let buktiData: BuktiSpmb | null = null
  let buktiBlob: Blob | null = null

  const genId = () => {
    const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    let s = ''
    for (let i = 0; i < 6; i++) s += c[Math.floor(Math.random() * c.length)]
    const pref = form.jenjang === 'smp' ? 'SMP' : 'SMK'
    return `SPMB27-${pref}-${s}`
  }

  const ortuKeDb = (o: SpmbOrtu) => ({
    nama: o.nama.trim(),
    hubungan: o.hubungan,
    nik: o.nik,
    no_kk: o.no_kk,
    tempat_lahir: o.tempat_lahir.trim(),
    tgl_lahir: o.tgl_lahir,
    email: o.email.trim() || null,
    wa: o.wa,
    pendidikan: o.pendidikan,
    pekerjaan: o.pekerjaan,
    pekerjaan_lain: o.pekerjaan === SPMB_PEKERJAAN_LAIN ? o.pekerjaan_lain.trim() : null,
    penghasilan: o.penghasilan,
    alamat: o.alamat.trim(),
    provinsi: o.provinsi,
    kabupaten_kota: o.kabupaten_kota,
    kecamatan: o.kecamatan,
    desa_kelurahan: o.desa_kelurahan,
    kode_pos: o.kode_pos || null
  })

  const sekolahAsalDb = () => {
    const s = form.sekolah
    return {
      manual: s.manual,
      nama: s.nama.trim(),
      npsn: s.npsn || null,
      nsm: s.nsm || null,
      jenjang: s.jenjang || null,
      status: s.status || null,
      alamat_jalan: s.alamat_jalan.trim() || null,
      desa_kelurahan: s.desa_kelurahan || null,
      kecamatan: s.kecamatan || null,
      kabupaten_kota: s.kabupaten_kota || null,
      provinsi: s.provinsi || null,
      kode_pos: s.kode_pos || null
    }
  }

  // Isian langkah 1-2 dalam bentuk kolom spmb_registrations (dipakai kirim pendaftaran & lengkapi data).
  const barisFormulir = (): Record<string, unknown> => {
    const sekolahAsal = sekolahAsalDb()
    const notif = form[form.notif_ke as SpmbPeran]
    return {
      jurusan: form.jurusan || null,
      s_nama: form.s_nama.trim(),
      s_nisn: form.s_nisn,
      s_nik: form.s_nik || null,
      s_jk: form.s_jk,
      s_tempat: form.s_tempat.trim(),
      s_tgl: form.s_tgl || null,
      s_status_anak: form.s_status_anak,
      s_anak_ke: Number(form.s_anak_ke),
      s_jml_saudara: Number(form.s_jml_saudara),
      s_agama: form.s_agama,
      s_ukuran_baju: form.s_ukuran_baju,
      s_sekolah: sekolahAsal.nama,
      s_alsekolah: gabungAlamat(sekolahAsal),
      sekolah_asal: sekolahAsal,
      ayah: ortuKeDb(form.ayah),
      ibu: ortuKeDb(form.ibu),
      wali: waliLain() ? ortuKeDb(form.wali) : null,
      wali_sumber: form.wali_sumber,
      notif_ke: form.notif_ke,
      o_nama: notif.nama.trim(),
      o_hub: notif.hubungan,
      o_nik: notif.nik,
      o_hp: notif.wa,
      o_email: notif.email.trim() || '-',
      o_tempat: notif.tempat_lahir.trim(),
      o_tgl: notif.tgl_lahir || null,
      o_alamat: gabungAlamat(notif)
    }
  }

  // Unggah satu berkas dengan retry/timeout; path yang sudah terunggah pada
  // sesi ini dilewati (resume). Mengembalikan path, atau null bila gagal.
  const unggahBerkas = async (kunci: string, mentah: File, buatPath: (nama: string) => string, label: string, urutan: string) => {
    const sudah = terunggah.get(kunci)
    if (sudah) return sudah
    statusKirim.value = `Mengunggah berkas ${urutan}: ${label}…`
    const berkas = await kompresGambar(mentah, 1280, 0.75)
    const path = buatPath(berkas.name.replace(/[^\w.\-]+/g, '_'))
    const { error } = await unggahDenganRetry(
      () => supabase.storage.from('spmb-bukti').upload(path, berkas),
      { onPercobaan: (n) => { if (n > 1) statusKirim.value = `Koneksi lambat, mengunggah ulang berkas ${urutan}: ${label} (percobaan ${n})…` } }
    )
    if (error) { console.warn('SPMB: unggah berkas gagal.', label, error.message); return null }
    terunggah.set(kunci, path)
    return path
  }

  // Lengkapi data (Portal Orang Tua): unggah dokumen baru langsung ke storage, lalu server memeriksa & menyimpan.
  const simpanLengkapi = async (l: SpmbLengkapiOpsi) => {
    if (!validasiSemua()) return
    mengirim.value = true
    galatKirim.value = ''
    try {
      const daftar = dokumenAktif().filter(d => dokumenFiles[d.kunci])
      const dokumen: Record<string, string> = {}
      for (let i = 0; i < daftar.length; i++) {
        const d = daftar[i]
        const path = await unggahBerkas(`dok.${d.kunci}`, dokumenFiles[d.kunci]!, nama => `${l.id}/dokumen/${d.kunci}-${Date.now()}-${nama}`, d.label, `${i + 1} dari ${daftar.length}`)
        if (!path) { galatKirim.value = `Berkas ${d.label} gagal diunggah. Periksa koneksi lalu coba lagi — berkas yang sudah terunggah tidak diulang.`; return }
        dokumen[d.kunci] = path
      }
      statusKirim.value = 'Menyimpan data…'
      await l.simpan(barisFormulir(), dokumen)
      // Simpan berhasil: berkas lama yang terganti tidak lagi dirujuk data,
      // bersihkan dari storage (best-effort — kegagalan bersih-bersih tidak
      // menggagalkan simpan yang sudah berhasil, hanya dicatat).
      const usang = Object.entries(dokumen)
        .map(([k, path]) => l.dokumenLama?.[k] && l.dokumenLama[k] !== path ? l.dokumenLama[k] : '')
        .filter(Boolean)
      if (usang.length) {
        const { error: eHapus } = await supabase.storage.from('spmb-bukti').remove(usang)
        if (eHapus) console.warn('SPMB: berkas dokumen lama gagal dibersihkan.', eHapus.message)
      }
    } catch (e: any) {
      galatKirim.value = e?.data?.statusMessage || e?.data?.message || 'Data gagal disimpan. Periksa koneksi lalu coba lagi.'
      if (e?.statusCode === 409 || e?.response?.status === 409) { errs.s_nisn = true; step.value = 1; scrollToTop() }
    } finally {
      mengirim.value = false
      statusKirim.value = ''
    }
  }

  // ID pendaftaran dibuat sekali per sesi form: kirim ulang sesudah gagal
  // memakai ID + folder berkas yang sama, bukan mulai dari nol.
  let idKirim = ''
  const submitForm = async () => {
    if (!validasiSemua()) return
    mengirim.value = true
    galatKirim.value = ''
    if (!idKirim) idKirim = genId()
    const id = idKirim
    const jenjFull = form.jenjang === 'smp' ? 'SMP IT Bina Cendekia Assalam' : 'SMK IT Attaqwa 9'
    const sekolahAsal = sekolahAsalDb()
    // Penerima notifikasi (o_*) = orang tua/wali yang dicentang; bila wali sama
    // dengan ayah/ibu, notifikasi "wali" tidak bisa dipilih (lihat validStep).
    const notif = form[form.notif_ke as SpmbPeran]
    const statusAwal = manual && form.bayar === 'sudah' ? 'Pembayaran terverifikasi' : 'Menunggu verifikasi'
    const reg: SpmbRegistration = {
      id,
      jenjang: jenjFull,
      jurusan: form.jurusan,
      s_nama: form.s_nama.trim(),
      s_nisn: form.s_nisn,
      s_sekolah: sekolahAsal.nama,
      o_nama: notif.nama.trim(),
      o_hub: notif.hubungan,
      o_hp: notif.wa,
      waktu: new Date().toISOString(),
      status: 'Menunggu verifikasi'
    }

    // Simpan ke database pusat (Supabase) + unggah berkas, agar pendaftaran
    // langsung terbaca di Manajemen SPMB admin dari perangkat mana pun. Bila
    // jaringan/database gagal, data tetap tersimpan lokal sebagai cadangan.
    let tersimpanDb = false
    // Berkas wajib ikut tersimpan: bila unggahan gagal, pendaftaran tidak dikirim (tanpa ini data masuk tanpa dokumen).
    const gagalUnggah = (nama: string) => {
      galatKirim.value = `Berkas ${nama} gagal diunggah. Periksa koneksi lalu klik kirim lagi — berkas yang sudah terunggah tidak diulang. Pendaftaran belum terkirim.`
      mengirim.value = false
      statusKirim.value = ''
    }
    try {
      const daftarDok = dokumenAktif().filter(d => dokumenFiles[d.kunci])
      const totalBerkas = daftarDok.length + (fileObj.value ? 1 : 0)
      let urutan = 0
      let buktiPath: string | null = null
      if (fileObj.value) {
        urutan++
        buktiPath = await unggahBerkas('bukti', fileObj.value, nama => `${id}/${nama}`, 'bukti pembayaran', `${urutan} dari ${totalBerkas}`)
        if (!buktiPath) return gagalUnggah('bukti pembayaran')
      }
      // Dokumen pendukung: terkompresi, satu folder per pendaftaran.
      const petaDokumen: Record<string, string> = {}
      for (const d of daftarDok) {
        urutan++
        const pathDok = await unggahBerkas(`dok.${d.kunci}`, dokumenFiles[d.kunci]!, nama => `${id}/dokumen/${d.kunci}-${nama}`, d.label || d.kunci, `${urutan} dari ${totalBerkas}`)
        if (!pathDok) return gagalUnggah(d.label || d.kunci)
        petaDokumen[d.kunci] = pathDok
      }
      // Penjaga terakhir: dokumen wajib harus benar-benar terunggah sebelum
      // baris pendaftaran dibuat. Kurang satu saja = batal, tidak ada insert.
      const dokKurang = dokumenAktif().filter(d => d.wajib && !petaDokumen[d.kunci])
      if (dokKurang.length || !buktiPath) return gagalUnggah(dokKurang[0]?.label || 'bukti pembayaran')
      statusKirim.value = 'Menyimpan pendaftaran…'
      const muatan: Record<string, unknown> = {
        id: reg.id,
        jenjang: reg.jenjang,
        ...barisFormulir(),
        via: manual ? 'Manual' : 'Online',
        ...(manual && { oleh: 'Admin TU' }),
        metode: SPMB_METODE[form.metode as 'transfer' | 'tu'],
        bukti_path: buktiPath,
        dokumen: petaDokumen,
        status: statusAwal
      }
      let { error: errIns } = await supabase.from('spmb_registrations').insert(muatan)
      if (errIns && !errIns.code) {
        // Gagal jaringan tanpa kode Postgres: coba sekali lagi sebelum menyerah.
        statusKirim.value = 'Koneksi lambat, menyimpan ulang pendaftaran…'
        ;({ error: errIns } = await supabase.from('spmb_registrations').insert(muatan))
      }
      if (errIns) {
        if ((errIns as { code?: string }).code === '23505') {
          // Dijaga unik oleh database: NISN sudah terdaftar di jenjang ini.
          errs.s_nisn = true
          step.value = 1
          mengirim.value = false
          scrollToTop()
          return
        }
        // Gagal simpan = gagal nyata untuk semua jalur. Dulu kegagalan ini
        // ditelan lalu popup sukses tetap tampil dari simpanan lokal, jadi
        // orang tua merasa terdaftar padahal data tidak masuk database.
        galatKirim.value = `Pendaftaran gagal disimpan: ${errIns.message}. Periksa koneksi lalu klik kirim lagi — berkas yang sudah terunggah tidak diulang.`
        mengirim.value = false
        statusKirim.value = ''
        return
      }
      tersimpanDb = true
    } catch (e) {
      console.warn('SPMB: database tidak terjangkau.', e)
      galatKirim.value = 'Pendaftaran gagal disimpan. Periksa koneksi lalu klik kirim lagi — berkas yang sudah terunggah tidak diulang.'
      mengirim.value = false
      statusKirim.value = ''
      return
    }

    // Bukti pendaftaran: PDF diunduh dari popup sukses; PNG hasil render PDF yang sama
    // dilampirkan pada WA agar mudah dilihat/disimpan orang tua (server melampirkannya
    // bila berkas ini ada di storage, PDF jadi cadangan).
    const tglLahir = form.s_tgl ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${form.s_tgl}T00:00:00`)) : ''
    buktiData = {
      id, jenjang: form.jenjang, waktu: reg.waktu, status: statusAwal, jurusan: form.jurusan,
      s_nama: reg.s_nama, s_nisn: reg.s_nisn, s_jk: form.s_jk, s_ttl: [form.s_tempat.trim(), tglLahir].filter(Boolean).join(', '),
      s_agama: form.s_agama, s_ukuran_baju: form.s_ukuran_baju, s_sekolah: sekolahAsal.nama, s_alsekolah: gabungAlamat(sekolahAsal),
      ayah: form.ayah.nama.trim(), ibu: form.ibu.nama.trim(),
      wali: waliLain() ? form.wali.nama.trim() : `Sama dengan ${form.wali_sumber === 'ayah' ? 'Ayah' : 'Ibu'}`,
      o_nama: reg.o_nama, o_hub: reg.o_hub, o_hp: reg.o_hp, metode: SPMB_METODE[form.metode as 'transfer' | 'tu']
    }
    buktiBlob = null
    try {
      buktiBlob = await buatBuktiPdf(buktiData)
      if (tersimpanDb) {
        await supabase.storage.from('spmb-bukti').upload(`${id}/bukti-pendaftaran.pdf`, buktiBlob, { contentType: 'application/pdf' })
        try {
          const buktiPng = await pdfKePng(buktiBlob, 1240)
          await supabase.storage.from('spmb-bukti').upload(`${id}/bukti-pendaftaran.png`, buktiPng, { contentType: 'image/png' })
        } catch (e) {
          console.warn('SPMB: bukti pendaftaran PNG gagal dibuat/diunggah, WA memakai PDF.', e)
        }
      }
    } catch (e) {
      console.warn('SPMB: bukti pendaftaran PDF gagal dibuat/diunggah.', e)
    }

    // Notifikasi resmi ke nomor WA terpilih lewat endpoint server: antrean
    // WhatsApp (OpenWA) + email (Brevo). Kegagalan notifikasi tidak
    // mengganggu keberhasilan pendaftaran.
    if (tersimpanDb) {
      void $fetch('/api/spmb/notifikasi', { method: 'POST', body: { id: reg.id } }).catch(() => {})
    }

    mengirim.value = false
    statusKirim.value = ''
    try { sessionStorage.removeItem(kunciDraf) } catch { /* abaikan */ }
    if (manual) return opsi.onSukses?.(reg)
    submittedReg.value = reg
    modalSuccess.value = true
  }

  const copyId = async () => {
    const t = submittedReg.value.id
    if (!t) return
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(t)
      } else {
        const ta = document.createElement('textarea')
        ta.value = t
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        ta.remove()
      }
      copyText.value = 'Tersalin!'
      setTimeout(() => { copyText.value = 'Salin ID' }, 1800)
    } catch (e) {
      console.error('Gagal menyalin ID:', e)
    }
  }

  const unduhBukti = async () => {
    if (!buktiData) return
    try {
      buktiBlob ??= await buatBuktiPdf(buktiData)
      // Unduhan orang tua berupa PNG (1240 px ≈ 150 DPI A4), sama seperti lampiran WA.
      simpanBerkas(await pdfKePng(buktiBlob, 1240), `Bukti-Pendaftaran-${buktiData.id}.png`)
    } catch (e) {
      console.error('Gagal membuat bukti pendaftaran:', e)
    }
  }

  // ---------- Lacak ----------
  const modalTrack = ref(false)
  const trackQuery = ref('')
  const trackResult = ref<SpmbRegistration | null>(null)
  const trackNotFound = ref(false)

  const openTrackModal = () => {
    trackQuery.value = ''
    trackResult.value = null
    trackNotFound.value = false
    modalTrack.value = true
  }

  const doTrack = async () => {
    const id = trackQuery.value.trim().toUpperCase()
    if (!id) return
    // Utama: database pusat lewat RPC spmb_lacak — publik hanya dapat
    // melihat status untuk ID pendaftarannya sendiri.
    try {
      const { data, error } = await supabase.rpc('spmb_lacak', { p_id: id })
      if (!error && data && data.length) {
        const r = data[0] as { id: string; s_nama: string; jenjang: string; jurusan?: string; s_sekolah?: string; status: string; created_at: string }
        trackNotFound.value = false
        trackResult.value = {
          id: r.id, jenjang: r.jenjang, jurusan: r.jurusan || '', s_nama: r.s_nama, s_nisn: '',
          s_sekolah: r.s_sekolah || '', o_nama: '', o_hub: '', o_hp: '', waktu: r.created_at, status: r.status
        }
        return
      }
    } catch { /* lanjut ke simpanan lokal */ }
    let regs: SpmbRegistration[] = []
    if (typeof localStorage !== 'undefined') {
      try {
        regs = JSON.parse(localStorage.getItem('spmb27_regs') || '[]')
      } catch (e) {
        console.error('Gagal membaca pendaftaran:', e)
      }
    }
    const reg = regs.find(r => r.id === id)
    if (reg) {
      trackNotFound.value = false
      trackResult.value = reg
    } else {
      trackNotFound.value = true
      trackResult.value = null
    }
  }

  return {
    manual,
    langkahAkhir,
    dokumenAda: lengkapi?.dokumenAda ?? [],
    step,
    pulih,
    wizEl,
    form,
    fileObj,
    filePreview,
    fileIsImg,
    fileName,
    errs,
    clearErr,
    angka,
    hp,
    toggleNotif,
    onFileChange,
    dokumenNama,
    onDokumenChange,
    dokumenAktif,
    mengirim,
    galatKirim,
    statusKirim,
    nextStep,
    prevStep,
    stepMaks,
    keStep,
    scrollToTop,
    modalSuccess,
    submittedReg,
    copyText,
    submitForm,
    copyId,
    unduhBukti,
    modalTrack,
    trackQuery,
    trackResult,
    trackNotFound,
    openTrackModal,
    doTrack
  }
}
