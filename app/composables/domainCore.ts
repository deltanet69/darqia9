// Aturan akses domain live (.sch.id): setiap subdomain hanya melayani modulnya sendiri.
// Host yang tidak terdaftar (localhost, staging Vercel, IP) tidak dibatasi sama sekali.
// Murni fungsi tanpa Nuxt agar bisa diuji (tests/domain-akses.mjs).
export type Jenjang = 'smp' | 'smk'
export type Modul = 'yayasan' | 'sekolah' | 'portal' | 'spmb' | 'cbt' | 'cbt-uji' | 'perpus' | 'absen' | 'absen-guru' | 'parent'

const SMP = 'smpitbca.sch.id'
const SMK = 'smkitattaqwa9.sch.id'
const YAYASAN = 'darqiaattaqwa.sch.id'

const HOST: Record<string, { modul: Modul, jenjang?: Jenjang }> = {
  [YAYASAN]: { modul: 'yayasan' },
  [SMP]: { modul: 'sekolah', jenjang: 'smp' },
  [SMK]: { modul: 'sekolah', jenjang: 'smk' },
  [`portal.${YAYASAN}`]: { modul: 'portal' },
  [`spmb.${SMP}`]: { modul: 'spmb', jenjang: 'smp' },
  [`spmb.${SMK}`]: { modul: 'spmb', jenjang: 'smk' },
  [`cbt.${SMP}`]: { modul: 'cbt', jenjang: 'smp' },
  [`cbt.${SMK}`]: { modul: 'cbt', jenjang: 'smk' },
  [`cbt.${YAYASAN}`]: { modul: 'cbt-uji' },
  [`perpus.${SMP}`]: { modul: 'perpus', jenjang: 'smp' },
  [`perpus.${SMK}`]: { modul: 'perpus', jenjang: 'smk' },
  [`absen.${YAYASAN}`]: { modul: 'absen-guru' },
  [`absen.${SMP}`]: { modul: 'absen', jenjang: 'smp' },
  [`absen.${SMK}`]: { modul: 'absen', jenjang: 'smk' },
  [`parent.${SMP}`]: { modul: 'parent', jenjang: 'smp' },
  [`parent.${SMK}`]: { modul: 'parent', jenjang: 'smk' }
}

// Halaman awal tiap modul. absen.darqiaattaqwa.sch.id = TV/papan Absensi Guru (/guru).
const beranda = (modul: Modul, jenjang?: Jenjang): string | null => {
  if (modul === 'absen-guru') return '/guru'
  if (modul === 'yayasan') return '/'
  if (modul === 'sekolah') return `/${jenjang}`
  if (modul === 'portal') return '/adminV2'
  if (modul === 'spmb') return `/spmb/${jenjang}`
  if (modul === 'cbt') return '/cbt'
  if (modul === 'cbt-uji') return '/cbt/uji'
  if (modul === 'perpus') return '/perpus'
  if (modul === 'absen') return '/absensi'
  if (modul === 'parent') return '/ortu'
  return null
}

export const hostUntuk = (modul: Modul, jenjang?: Jenjang) =>
  Object.keys(HOST).find(h => HOST[h]!.modul === modul && (!HOST[h]!.jenjang || HOST[h]!.jenjang === jenjang))

// Modul dan jenjang pemilik sebuah path. 'bebas' = boleh di semua domain; null = bukan rute modul mana pun.
const pemilik = (path: string): { modul: Modul, jenjang?: Jenjang } | 'bebas' | null => {
  const p = path.toLowerCase()
  const awal = (pre: string) => p === pre || p.startsWith(pre + '/')
  if (awal('/verifikasi')) return 'bebas'
  if (p === '/') return { modul: 'yayasan' }
  if (awal('/smp')) return { modul: 'sekolah', jenjang: 'smp' }
  if (awal('/smk')) return { modul: 'sekolah', jenjang: 'smk' }
  if (awal('/spmb/smp')) return { modul: 'spmb', jenjang: 'smp' }
  if (awal('/spmb/smk')) return { modul: 'spmb', jenjang: 'smk' }
  if (awal('/spmb')) return { modul: 'spmb' }
  // /cbt/uji dicek sebelum /cbt karena modulnya terpisah (domain cbt.darqiaattaqwa.sch.id)
  if (awal('/cbt/uji')) return { modul: 'cbt-uji' }
  if (awal('/cbt')) return { modul: 'cbt' }
  if (awal('/perpus')) return { modul: 'perpus' }
  if (awal('/guru') || awal('/absensi/guru')) return { modul: 'absen-guru' }
  if (awal('/absensi')) return { modul: 'absen' }
  if (awal('/ortu')) return { modul: 'parent' }
  if (p.startsWith('/admin')) return { modul: 'portal' }
  return null
}

// Path internal yang tampil sebagai "/" di domain ini (router.options menambahkan alias "/" ke rute itu).
const normalHost = (hostname: string) => hostname.toLowerCase().replace(/^www\./, '')
export const berandaHost = (hostname: string): string | null => {
  const peran = HOST[normalHost(hostname)]
  // Portal sengaja tanpa alias "/" (lihat arahkanDomain): penjagaan login membaca path /admin*.
  return peran && peran.modul !== 'portal' ? beranda(peran.modul, peran.jenjang) : null
}
// Awalan web sekolah ('/smp' atau '/smk') bila host-nya web utama sekolah; di domain itu awalan dibuang dari URL.
export const awalanSekolahHost = (hostname: string): string | null => {
  const peran = HOST[normalHost(hostname)]
  return peran?.modul === 'sekolah' ? `/${peran.jenjang}` : null
}
const tanpaAwalan = (url: string) => url.replace(/^\/(smp|smk)(?=[/?#]|$)/i, '').replace(/^(?!\/)/, '/')
// Jenjang pemilik domain (cbt.smpitbca.sch.id = smp); null bila host tidak terdaftar atau tidak terikat jenjang.
export const jenjangHost = (hostname: string): Jenjang | null => HOST[normalHost(hostname)]?.jenjang ?? null
export const adalahHostAbsen =(hostname: string) => HOST[normalHost(hostname)]?.modul === 'absen'

// Mengembalikan tujuan pengalihan (path internal atau URL domain lain), atau null bila akses diizinkan.
// Beranda tiap domain selalu "/" (bersih, tanpa /smp, /cbt, dst.).
export const arahkanDomain = (hostname: string, path: string, fullPath = path): string | null => {
  const peran = HOST[normalHost(hostname)]
  if (!peran) return null
  const pemilikPath = pemilik(path)
  if (pemilikPath === 'bebas') return null

  const awal = beranda(peran.modul, peran.jenjang)
  if (!awal) return `https://${YAYASAN}/`
  // Portal TIDAK memakai alias "/": middleware auth/RBAC menjaga berdasarkan path /admin*, jadi "/" harus
  // dialihkan ke /adminV2 agar penjagaan login tidak terlewat.
  if (peran.modul === 'portal' && path === '/') return '/adminV2'
  if (path === '/' || pemilikPath === null) return null
  // di web sekolah /spmb adalah halaman info SPMB sekolah itu (SPMB asli ada di subdomain spmb.)
  if (peran.modul === 'sekolah' && /^\/spmb\/?$/i.test(path)) return null

  if (pemilikPath.modul === peran.modul && (!pemilikPath.jenjang || pemilikPath.jenjang === peran.jenjang)) {
    if (peran.modul === 'sekolah') return tanpaAwalan(fullPath)
    const p = path.toLowerCase().replace(/\/$/, '')
    // beranda modul, dan pemilih unit SPMB (tidak dipakai di domain SPMB per jenjang), tampil sebagai "/"
    if (peran.modul !== 'portal' && (p === awal.toLowerCase() || (peran.modul === 'spmb' && p === '/spmb'))) return '/'
    // absen.<sekolah>/<kelas> menggantikan /absensi/<kelas>
    const kelas = peran.modul === 'absen' && path.match(/^\/absensi\/([^/]+)\/?$/i)
    return kelas ? `/${kelas[1]}` : null
  }

  const jenjang = pemilikPath.jenjang ?? peran.jenjang
  const tujuan = hostUntuk(pemilikPath.modul, jenjang)
  if (!tujuan) return '/'
  if (pemilikPath.modul === 'sekolah') return `https://${tujuan}${tanpaAwalan(fullPath)}`
  // beranda modul (mis. /spmb/smp, /cbt) langsung ke "/" di domain tujuan, tanpa pengalihan kedua
  const p = path.toLowerCase().replace(/\/$/, '')
  const keBeranda = pemilikPath.modul !== 'portal' && p ===beranda(pemilikPath.modul, jenjang)?.toLowerCase() || (pemilikPath.modul === 'spmb' && p === '/spmb')
  return `https://${tujuan}${keBeranda ? '/' + fullPath.slice(path.length) : fullPath}`
}
