import { defineEventHandler } from 'h3'
import { serverSupabaseServiceRole } from '#supabase/server'

// Pengaturan absensi untuk halaman publik (TV & Absensi NFC guru):
// hanya field yang aman dibaca umum. Bila tabel belum dibuat (migrasi 0101
// belum jalan), kembalikan bawaan: fitur aktif, NFC siswa nonaktif,
// NFC guru otomatis aktif (digerbang geofence).
export default defineEventHandler(async (event) => {
  const bawaan = {
    fitur_aktif: true,
    nfc_siswa_aktif: false,
    nfc_guru_aktif: true, // guru otomatis aktif — digerbang geofence saja
    lokasi_label: 'Gedung BLK',
    lokasi_lat: null as number | null,
    lokasi_lng: null as number | null,
    radius_m: 10,
    siswa_tepat_max: '06:45',
    siswa_toleransi_max: '07:00',
    guru_tepat_max: '06:45',
    guru_toleransi_max: '07:00',
    dari_db: false
  }
  try {
    const supabase = serverSupabaseServiceRole(event)
    const { data, error } = await supabase
      .from('absensi_pengaturan')
      .select('fitur_aktif, nfc_siswa_aktif, lokasi_label, lokasi_lat, lokasi_lng, radius_m, siswa_tepat_max, siswa_toleransi_max, guru_tepat_max, guru_toleransi_max')
      .eq('id', 1)
      .maybeSingle()
    if (error || !data) return bawaan
    return { ...data, nfc_guru_aktif: true, dari_db: true }
  } catch {
    return bawaan
  }
})
