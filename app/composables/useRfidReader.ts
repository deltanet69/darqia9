import { onBeforeUnmount, onMounted } from 'vue'

// Tangkap ketikan RFID reader USB (keyboard wedge): karakter cepat
// berurutan + Enter. Ketikan di INPUT/TEXTAREA diabaikan agar form tetap normal.
export const useRfidReader = (onUid: (uid: string) => void) => {
  let buffer = ''
  let waktuCharTerakhir = 0
  const padaTekan = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
    const now = Date.now()
    if (now - waktuCharTerakhir > 120) buffer = ''
    waktuCharTerakhir = now
    if (e.key === 'Enter') {
      if (buffer.length >= 4) onUid(buffer)
      buffer = ''
    } else if (e.key.length === 1) {
      buffer += e.key
    }
  }
  onMounted(() => window.addEventListener('keydown', padaTekan))
  onBeforeUnmount(() => window.removeEventListener('keydown', padaTekan))
}

// Baca satu kartu lewat NFC HP (Web NFC: Chrome Android, HTTPS). UID dinormalisasi sama dengan
// Registrasi Kartu (hex huruf besar) agar cocok di endpoint tap. Pesan galat siap ditampilkan.
export const bacaUidNfc = async (batasMs = 30000): Promise<string> => {
  const W: any = window
  if (!('NDEFReader' in W)) throw new Error('Browser ini tidak mendukung NFC — buka di Chrome Android dengan NFC menyala.')
  const reader = new W.NDEFReader()
  const henti = new AbortController()
  try {
    await reader.scan({ signal: henti.signal })
  } catch {
    throw new Error('Izin NFC ditolak / NFC HP mati — aktifkan NFC lalu coba lagi.')
  }
  return new Promise((resolve, reject) => {
    const waktu = setTimeout(() => { henti.abort(); reject(new Error('Tidak ada kartu terbaca — coba lagi.')) }, batasMs)
    reader.onreading = (ev: any) => {
      const uid = String(ev.serialNumber || '').replace(/[^0-9a-fA-F]/g, '').toUpperCase()
      if (!uid) return
      clearTimeout(waktu)
      henti.abort()
      resolve(uid)
    }
    reader.onreadingerror = () => { clearTimeout(waktu); henti.abort(); reject(new Error('Kartu tidak terbaca — tempelkan lagi perlahan.')) }
  })
}
