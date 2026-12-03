// Notifikasi lonceng portal admin: alert bank soal, pengumuman sekolah, dan tiketing.
// Status baca alert bank soal disimpan di database (dibaca_at); pengumuman & tiket memakai penanda "terakhir dilihat"
// per akun di peramban ini (tidak ada tabel status baca untuk keduanya).
export interface ItemNotif {
  id: string
  ikon: string
  judul: string
  isi: string
  waktu: string
  href: string
  baru: boolean
}

const HARI_TAMPIL = 14

export const waktuRelatif = (iso: string) => {
  const menit = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (menit < 1) return 'baru saja'
  if (menit < 60) return `${menit} mnt`
  if (menit < 1440) return `${Math.floor(menit / 60)} j`
  return `${Math.floor(menit / 1440)} h`
}

export const useNotifikasi = () => {
  const client = useSupabaseClient()
  const user = useSupabaseUser()
  const rbac = useRbac()
  const jenjang = useAdminJenjang()
  const daftar = useState<ItemNotif[]>('notifikasi-daftar', () => [])
  const jumlahBaru = computed(() => daftar.value.filter(item => item.baru).length)
  // Header dipasang ulang tiap pindah halaman: hasil < 1 menit untuk jenjang yang sama dipakai ulang.
  const dimuat = useState('notifikasi-dimuat', () => ({ pada: 0, jenjang: '' }))

  const kunciDilihat = () => `darqia:notif-dilihat:${(user.value as any)?.id || (user.value as any)?.sub || 'anon'}`
  const dilihatTerakhir = () => {
    try { return Number(localStorage.getItem(kunciDilihat())) || Date.now() - HARI_TAMPIL * 86400000 } catch { return Date.now() - HARI_TAMPIL * 86400000 }
  }

  const muat = async (paksa = false) => {
    if (!paksa && dimuat.value.jenjang === jenjang.value && Date.now() - dimuat.value.pada < 60_000) return
    dimuat.value = { pada: Date.now(), jenjang: jenjang.value }
    await rbac.muat()
    const sejak = new Date(Date.now() - HARI_TAMPIL * 86400000).toISOString()
    const dilihat = dilihatTerakhir()
    const lebihBaru = (iso: string) => new Date(iso).getTime() > dilihat
    const guruId = rbac.tertautGuru.value ? rbac.state.value.subjekSaya : null
    const grade = jenjang.value === 'smp' ? 'SMP' : 'SMK'

    const bank = guruId
      ? client.from('bank_soal_alert').select('id, source, pesan, created_at').eq('teacher_id', guruId).is('dibaca_at', null)
        .then(({ data }) => (data ?? []).map((r: any): ItemNotif => ({
          id: `bank-${r.id}`, ikon: 'book', judul: `Bank Soal ${r.source === 'ujian_harian' ? 'LMS' : 'CBT'} belum dibuat`, isi: r.pesan,
          waktu: r.created_at, href: r.source === 'ujian_harian' ? '/adminV2/lms' : '/adminV2/cbt', baru: true
        })))
      : Promise.resolve([] as ItemNotif[])

    let info = client.from('portal_information').select('id, judul, isi_html, tanggal')
      .eq('jenjang', grade).eq('status', 'Publish').is('deleted_at', null).in('target', ['Admin Portal', 'Keduanya']).gte('tanggal', sejak)
    info = rbac.modeGuru.value ? info.in('audiens', ['Semua', 'Guru']) : info.neq('audiens', 'Orang Tua')
    const pengumuman = info.order('tanggal', { ascending: false }).limit(5)
      .then(({ data }) => (data ?? []).map((r: any): ItemNotif => ({
        id: `info-${r.id}`, ikon: 'i-doc', judul: r.judul, isi: String(r.isi_html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
        waktu: r.tanggal, href: '/adminV2', baru: lebihBaru(r.tanggal)
      })))

    // Superadmin: tiket masuk berstatus Baru. Pelapor: perkembangan tiketnya sendiri (RLS membatasi barisnya).
    const tiket = rbac.adalahSuperadmin.value
      ? client.from('tiket').select('id, nomor, judul, created_at').eq('status', 'Baru').order('created_at', { ascending: false }).limit(5)
        .then(({ data }) => (data ?? []).map((r: any): ItemNotif => ({
          id: `tiket-${r.id}`, ikon: 'bell', judul: `Tiket baru ${r.nomor}`, isi: r.judul, waktu: r.created_at, href: '/adminV2/tiketing', baru: lebihBaru(r.created_at)
        })))
      : client.from('tiket').select('id, nomor, judul, status, updated_at').neq('status', 'Baru').gte('updated_at', sejak).order('updated_at', { ascending: false }).limit(5)
        .then(({ data }) => (data ?? []).map((r: any): ItemNotif => ({
          id: `tiket-${r.id}-${r.status}`, ikon: 'bell', judul: `Tiket ${r.nomor}: ${r.status}`, isi: r.judul, waktu: r.updated_at, href: '/adminV2/tiketing', baru: lebihBaru(r.updated_at)
        })))

    // Satu sumber gagal (mis. migrasi belum dijalankan) tidak boleh mematikan lonceng.
    const hasil = await Promise.allSettled([bank, pengumuman, tiket])
    daftar.value = hasil
      .flatMap(item => item.status === 'fulfilled' ? item.value : [])
      .sort((a, b) => new Date(b.waktu).getTime() - new Date(a.waktu).getTime())
      .slice(0, 15)
  }

  const tandaiDibaca = async () => {
    try { localStorage.setItem(kunciDilihat(), String(Date.now())) } catch { /* penanda tidak tersimpan: notifikasi muncul lagi */ }
    const idBank = daftar.value.filter(item => item.id.startsWith('bank-')).map(item => item.id.slice(5))
    if (idBank.length) await client.from('bank_soal_alert').update({ dibaca_at: new Date().toISOString() }).in('id', idBank)
    daftar.value = daftar.value.filter(item => !item.id.startsWith('bank-')).map(item => ({ ...item, baru: false }))
  }

  return { daftar, jumlahBaru, muat, tandaiDibaca }
}
