import { ref } from 'vue'
import { useSupabaseClient } from '#imports'

// Pengaturan global Absensi (tabel absensi_pengaturan, migrasi 0101):
// on/off fitur absensi, switch absensi NFC SISWA (guru otomatis aktif),
// titik geolokasi Gedung BLK + radius geofence NFC guru (5-10 meter).
// Dibaca/ditulis dari Setup Absensi (staff, lewat RLS is_staff).
export interface PengaturanAbsensi {
  fiturAktif: boolean
  nfcSiswaAktif: boolean
  lokasiLabel: string
  lokasiLat: number | null
  lokasiLng: number | null
  radiusM: number
  siswaTepatMax: string
  siswaToleransiMax: string
  guruTepatMax: string
  guruToleransiMax: string
}

const bawaan = (): PengaturanAbsensi => ({
  fiturAktif: true,
  nfcSiswaAktif: false,
  lokasiLabel: 'Gedung BLK',
  lokasiLat: null,
  lokasiLng: null,
  radiusM: 10,
  siswaTepatMax: '06:45',
  siswaToleransiMax: '07:00',
  guruTepatMax: '06:45',
  guruToleransiMax: '07:00'
})

export function useAbsensiPengaturan() {
  const client = useSupabaseClient()
  const pengaturan = ref<PengaturanAbsensi>(bawaan())
  const dariDb = ref(false)
  const memuat = ref(false)
  const galat = ref('')

  const muat = async () => {
    memuat.value = true
    galat.value = ''
    const { data, error } = await client
      .from('absensi_pengaturan')
      .select('fitur_aktif, nfc_siswa_aktif, lokasi_label, lokasi_lat, lokasi_lng, radius_m, siswa_tepat_max, siswa_toleransi_max, guru_tepat_max, guru_toleransi_max')
      .eq('id', 1)
      .maybeSingle()
    memuat.value = false
    if (error) {
      dariDb.value = false
      galat.value = 'Tabel pengaturan belum ada — jalankan migrasi 0101_absensi_pengaturan.sql di Supabase.'
      return
    }
    if (data) {
      dariDb.value = true
      pengaturan.value = {
        fiturAktif: data.fitur_aktif !== false,
        nfcSiswaAktif: data.nfc_siswa_aktif === true,
        lokasiLabel: data.lokasi_label || 'Gedung BLK',
        lokasiLat: data.lokasi_lat ?? null,
        lokasiLng: data.lokasi_lng ?? null,
        radiusM: data.radius_m || 10,
        siswaTepatMax: data.siswa_tepat_max || '06:45',
        siswaToleransiMax: data.siswa_toleransi_max || '07:00',
        guruTepatMax: data.guru_tepat_max || '06:45',
        guruToleransiMax: data.guru_toleransi_max || '07:00'
      }
    }
  }

  const simpan = async (): Promise<boolean> => {
    const p = pengaturan.value
    const { error } = await client
      .from('absensi_pengaturan')
      .upsert({
        id: 1,
        fitur_aktif: p.fiturAktif,
        nfc_siswa_aktif: p.nfcSiswaAktif,
        lokasi_label: p.lokasiLabel || 'Gedung BLK',
        lokasi_lat: p.lokasiLat,
        lokasi_lng: p.lokasiLng,
        radius_m: Math.min(10, Math.max(5, Math.round(p.radiusM || 10))),
        siswa_tepat_max: p.siswaTepatMax || '06:45',
        siswa_toleransi_max: p.siswaToleransiMax || '07:00',
        guru_tepat_max: p.guruTepatMax || '06:45',
        guru_toleransi_max: p.guruToleransiMax || '07:00',
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' })
    if (error) {
      galat.value = 'Gagal menyimpan pengaturan — pastikan migrasi 0101 sudah dijalankan di Supabase.'
      return false
    }
    dariDb.value = true
    galat.value = ''
    return true
  }

  return { pengaturan, dariDb, memuat, galat, muat, simpan }
}

// Jarak dua titik koordinat (meter), rumus haversine.
export function jarakMeter(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(lat2 - lat1)
  const dLng = rad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2
  return Math.round(2 * R * Math.asin(Math.sqrt(a)))
}
