import type { Directive } from 'vue'

// Seperti "Shrink to fit" Excel: sel tbody bergaya nowrap tetap satu baris, ukuran hurufnya dikecilkan sampai muat lebar kolom.
const muatkan = (tbody: HTMLElement) => {
  for (const td of tbody.querySelectorAll<HTMLElement>('td')) {
    td.style.fontSize = ''
    if (getComputedStyle(td).whiteSpace !== 'nowrap') continue
    let px = parseFloat(getComputedStyle(td).fontSize)
    while (td.scrollWidth > td.clientWidth && px > 6) {
      px -= 0.25
      td.style.fontSize = `${px}px`
    }
  }
}

/** Pasang di <tbody> lembar raport; diulang setelah font web selesai dimuat agar lebar teks akurat. */
export const vMuatSelRaport: Directive<HTMLElement> = {
  mounted (el) {
    muatkan(el)
    document.fonts?.ready.then(() => muatkan(el))
  },
  updated: muatkan
}
