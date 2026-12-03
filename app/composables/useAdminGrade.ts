// Pilihan jenjang disimpan di cookie agar tetap sama setelah halaman dimuat ulang (cookie terbaca juga saat SSR).
export const useAdminGrade = () => {
  const cookie = useCookie<'SMK' | 'SMP'>('adminGrade', { default: () => 'SMK', maxAge: 31536000, sameSite: 'lax' })
  const grade = useState<'SMK' | 'SMP'>('adminGrade', () => cookie.value === 'SMP' ? 'SMP' : 'SMK')
  return computed<'SMK' | 'SMP'>({
    get: () => grade.value,
    set: (v) => { grade.value = v; cookie.value = v }
  })
}

// Jenjang huruf kecil yang terhubung ke state bersama, sehingga pilihan tetap terkunci antarhalaman.
export const useAdminJenjang = () => {
  const grade = useAdminGrade()
  return computed<'smp' | 'smk'>({
    get: () => grade.value.toLowerCase() as 'smp' | 'smk',
    set: v => { grade.value = v.toUpperCase() as 'SMP' | 'SMK' }
  })
}
