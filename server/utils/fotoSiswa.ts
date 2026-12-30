import { copyFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'

// Folder foto siswa di server (di luar repo, disinkronkan dari Google Drive sekolah):
// nama berkas = NIS siswa, mis. "26270120100.png". Lokasi dapat diganti lewat env NUXT_FOTO_SISWA_DIR.
const DIR = process.env.NUXT_FOTO_SISWA_DIR || '/srv/darqia/foto-siswa'
const EKSTENSI: [string, string][] = [['thumb.jpg', 'image/jpeg'], ['jpg', 'image/jpeg'], ['jpeg', 'image/jpeg'], ['png', 'image/png'], ['webp', 'image/webp']]

// NIS siswa aktif angka; NIS calon SPMB alfanumerik (cth SPMB27SMPYCX349).
// Pola ketat tanpa titik/garis miring agar tidak bisa dipakai membaca berkas lain.
export const NIS_FOTO_VALID = /^[0-9A-Za-z-]{4,30}$/

// Baca foto dari folder per NIS; null bila belum ada (pemanggil boleh fallback).
export const bacaFotoFolder = async (nis: string): Promise<{ buf: Buffer, mime: string } | null> => {
  if (!NIS_FOTO_VALID.test(nis)) return null
  for (const [ext, mime] of EKSTENSI) {
    try {
      return { buf: await readFile(join(DIR, `${nis}.${ext}`)), mime }
    } catch { /* coba ekstensi berikutnya */ }
  }
  return null
}

// Sajikan berkas foto siswa berdasarkan NIS dari folder foto.
export const sajikanFotoSiswa = async (event: any, nis: string) => {
  if (!NIS_FOTO_VALID.test(nis)) throw createError({ statusCode: 400, statusMessage: 'NIS tidak valid.' })
  const foto = await bacaFotoFolder(nis)
  if (!foto) throw createError({ statusCode: 404, statusMessage: 'Foto siswa belum tersedia.' })
  setResponseHeader(event, 'Content-Type', foto.mime)
  setResponseHeader(event, 'Cache-Control', 'private, max-age=3600')
  return foto.buf
}

/**
 * Salin berkas foto dari NIS lama ke NIS baru (anak lanjutan antar jenjang:
 * foto SMP ikut ke record Calon SMK). Best-effort: foto tidak ada / folder
 * tidak bisa ditulis tidak menggagalkan proses pemanggil. Tidak menimpa foto
 * tujuan yang sudah ada.
 */
export const salinFotoSiswa = async (nisAsal: string, nisBaru: string): Promise<boolean> => {
  if (!/^[0-9A-Za-z-]{4,30}$/.test(nisAsal) || !/^[0-9A-Za-z-]{4,30}$/.test(nisBaru) || nisAsal === nisBaru) return false
  let tersalin = false
  for (const [ext] of EKSTENSI) {
    try {
      await copyFile(join(DIR, `${nisAsal}.${ext}`), join(DIR, `${nisBaru}.${ext}`), 1 /* COPYFILE_EXCL */)
      tersalin = true
    } catch { /* ekstensi ini tidak ada / tujuan sudah ada */ }
  }
  return tersalin
}
