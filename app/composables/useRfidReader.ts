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
