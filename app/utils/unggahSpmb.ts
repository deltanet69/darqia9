// Unggah berkas SPMB yang tahan koneksi lambat: timeout per percobaan,
// retry untuk galat jaringan/server, dan galat "berkas sudah ada" dianggap
// sukses (berkas percobaan sebelumnya ternyata sampai ke server).
// Murni tanpa dependensi agar bisa dites di node.

export interface GalatUnggah {
  message?: string
  statusCode?: number | string
  status?: number
  name?: string
}

const kodeStatus = (e: GalatUnggah | null | undefined): number => {
  const n = Number(e?.statusCode ?? e?.status)
  return Number.isFinite(n) ? n : 0
}

export const galatSudahAda = (e: GalatUnggah | null | undefined): boolean =>
  kodeStatus(e) === 409 || /already exists|duplicate|resource already/i.test(e?.message || '')

export const galatLayakUlang = (e: GalatUnggah | null | undefined): boolean => {
  if (!e) return false
  const kode = kodeStatus(e)
  if (kode === 408 || kode === 429 || kode >= 500) return true
  if (kode >= 400) return false
  return /network|fetch|timeout|timed out|abort|connection|socket/i.test(`${e.name || ''} ${e.message || ''}`)
}

export interface OpsiUnggah {
  maksPercobaan?: number
  jedaMs?: number[]
  timeoutMs?: number
  tidur?: (ms: number) => Promise<void>
  onPercobaan?: (percobaan: number) => void
}

// unggah() mengembalikan { error } ala supabase storage. Hasil akhir
// { error: null } berarti berkas ada di server (termasuk sudah-ada).
export async function unggahDenganRetry(
  unggah: () => Promise<{ error: GalatUnggah | null }>,
  opsi: OpsiUnggah = {}
): Promise<{ error: GalatUnggah | null }> {
  const maks = opsi.maksPercobaan ?? 3
  const jeda = opsi.jedaMs ?? [2000, 5000]
  const timeoutMs = opsi.timeoutMs ?? 90000
  const tidur = opsi.tidur ?? ((ms: number) => new Promise<void>(r => setTimeout(r, ms)))
  let galatTerakhir: GalatUnggah | null = null
  for (let percobaan = 1; percobaan <= maks; percobaan++) {
    opsi.onPercobaan?.(percobaan)
    try {
      const hasil = await Promise.race([
        unggah(),
        tidur(timeoutMs).then(() => ({ error: { message: 'timeout mengunggah berkas', statusCode: 408 } as GalatUnggah }))
      ])
      if (!hasil.error || galatSudahAda(hasil.error)) return { error: null }
      galatTerakhir = hasil.error
    } catch (e) {
      galatTerakhir = (e as GalatUnggah) || { message: 'gagal mengunggah berkas' }
      if (galatSudahAda(galatTerakhir)) return { error: null }
    }
    if (percobaan >= maks || !galatLayakUlang(galatTerakhir)) break
    await tidur(jeda[Math.min(percobaan - 1, jeda.length - 1)] ?? 2000)
  }
  return { error: galatTerakhir }
}
