import { computed } from 'vue'

// State tampilan yang disimpan di URL (?key=nilai): tombol Back mengembalikan ke tampilan sebelumnya,
// dan reload tetap di tampilan yang sama. Nilai bawaan tidak ditulis ke URL.
export function useQueryRef<T extends string>(key: string, awal: T, sah: readonly T[]) {
  const route = useRoute()
  const router = useRouter()
  return computed<T>({
    get: () => {
      const v = route.query[key]
      return typeof v === 'string' && (sah as readonly string[]).includes(v) ? v as T : awal
    },
    set: (v) => { void router.push({ query: { ...route.query, [key]: v === awal ? undefined : v } }) }
  })
}
