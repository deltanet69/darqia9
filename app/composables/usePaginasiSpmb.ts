import { computed, reactive, ref, watch } from 'vue'
import { jepitHalaman, jumlahHalaman, potongHalaman } from '~/composables/paginasiCore'

// Pagination client-side bersama untuk SEMUA listing siswa SPMB
// (pendaftar, notifikasi WA, hasil tes, wawancara, keputusan, Siswa SPMB,
// penempatan kelas, log WA). Satu pola: per halaman 10/20/50 (bawaan 20),
// halaman reset ke 1 saat pencarian/saringan berubah, pilihan centang
// (state di pemanggil) tidak disentuh sehingga bertahan antar halaman.
// Tampilan kakinya: komponen PaginationSpmb.
export function usePaginasiSpmb<T>(sumber: () => T[], reset: () => unknown[] = () => []) {
  const halaman = ref(1)
  const perHalaman = ref(20)
  watch(() => reset(), () => { halaman.value = 1 })
  watch(perHalaman, () => { halaman.value = 1 })

  const total = computed(() => sumber().length)
  const totalHalaman = computed(() => jumlahHalaman(total.value, perHalaman.value))
  const halamanAman = computed(() => jepitHalaman(halaman.value, total.value, perHalaman.value))
  const barisHalaman = computed(() => potongHalaman(sumber(), halaman.value, perHalaman.value))

  // reactive() WAJIB: template hanya meng-unwrap ref top-level, jadi object
  // biasa membuat pg.barisHalaman tetap ComputedRef (v-for mengiterasi
  // propertinya -> b.r undefined -> section blank). reactive meng-unwrap
  // ref bersarang saat diakses, di template maupun script.
  return reactive({ halaman, perHalaman, total, totalHalaman, halamanAman, barisHalaman })
}
