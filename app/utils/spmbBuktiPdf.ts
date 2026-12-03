import { hostUntuk } from '../composables/domainCore'
import { SPMB_BIAYA, SPMB_TAHUN_AJARAN } from '../composables/useSpmbAdmin'

// Bukti Pendaftaran SPMB (PDF A4), digambar langsung dengan jsPDF agar tajam dan ringan.
// Dipakai tombol unduh di popup sukses dan sebagai lampiran WA notifikasi awal.
export interface BuktiSpmb {
  id: string
  jenjang: 'smp' | 'smk'
  waktu: string
  status: string
  jurusan: string
  s_nama: string
  s_nisn: string
  s_jk: string
  s_ttl: string
  s_agama: string
  s_ukuran_baju: string
  s_sekolah: string
  s_alsekolah: string
  ayah: string
  ibu: string
  wali: string
  o_nama: string
  o_hub: string
  o_hp: string
  metode: string
}

// Gambar -> PNG ≤ maks px lewat kanvas (jsPDF tidak bisa membaca WebP; logo asli terlalu besar untuk lampiran WA).
export function muatLogo(src: string, maks = 240): Promise<{ data: string, w: number, h: number } | null> {
  return new Promise((ok) => {
    const img = new Image()
    img.crossOrigin = 'anonymous' // foto siswa dari storage: tanpa ini kanvas ternoda dan gagal diekspor
    img.onload = () => {
      const s = Math.min(1, maks / Math.max(img.naturalWidth, img.naturalHeight))
      const c = document.createElement('canvas')
      c.width = Math.round(img.naturalWidth * s)
      c.height = Math.round(img.naturalHeight * s)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      try { ok({ data: c.toDataURL('image/png'), w: c.width, h: c.height }) } catch { ok(null) }
    }
    img.onerror = () => ok(null)
    img.src = src
  })
}

export async function buatBuktiPdf(b: BuktiSpmb): Promise<Blob> {
  const smp = b.jenjang === 'smp'
  const C = smp
    ? { utama: '#0B5138', aksen: '#15803D', muda: '#E7F6ED', garis: '#A6E9C5', pudar: '#BFE6D2' }
    : { utama: '#0A2A5C', aksen: '#1B5FD9', muda: '#EEF3FC', garis: '#C9D9F6', pudar: '#C7D7F2' }
  const EMAS = '#E8A93D'
  const sekolah = smp ? 'SMP IT Bina Cendekia Assalam' : 'SMK IT Attaqwa 9'
  const linkStatus = `https://${hostUntuk('spmb', b.jenjang)}/hasil/${encodeURIComponent(b.id)}`

  const [{ jsPDF }, { default: QRCode }, logo] = await Promise.all([
    import('jspdf'), import('qrcode'), muatLogo(smp ? '/asset/logosmp.webp' : '/asset/logo.png')
  ])
  const qr = await QRCode.toDataURL(linkStatus, { margin: 0, width: 320, errorCorrectionLevel: 'M' })
  const doc = new jsPDF({ format: 'a4', unit: 'mm' })
  const W = 210
  const M = 16
  const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', ...o }).format(d)
  const tgl = new Date(b.waktu)
  const waktuDaftar = `${fmt(tgl, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${fmt(tgl, { hour: '2-digit', minute: '2-digit' })} WIB`

  // ---------- Kop ----------
  doc.setFillColor(C.utama).rect(0, 0, W, 44, 'F')
  doc.setFillColor(EMAS).rect(0, 44, W, 1.6, 'F')
  doc.setFillColor('#FFFFFF').roundedRect(M, 9, 26, 26, 4, 4, 'F')
  if (logo) {
    const s = Math.min(22 / logo.w, 22 / logo.h)
    doc.addImage(logo.data, 'PNG', M + 13 - (logo.w * s) / 2, 22 - (logo.h * s) / 2, logo.w * s, logo.h * s, undefined, 'FAST')
  }
  doc.setTextColor('#FFFFFF').setFont('helvetica', 'bold').setFontSize(16).text(sekolah.toUpperCase(), M + 32, 19)
  doc.setTextColor(C.pudar).setFont('helvetica', 'normal').setFontSize(9.5)
    .text(`Seleksi Penerimaan Murid Baru · Tahun Ajaran ${SPMB_TAHUN_AJARAN}`, M + 32, 25.5)
  doc.setFillColor(EMAS).roundedRect(M + 32, 29.5, 44, 6.5, 3.25, 3.25, 'F')
  doc.setTextColor(C.utama).setFont('helvetica', 'bold').setFontSize(7.5).text('BUKTI PENDAFTARAN', M + 54, 33.8, { align: 'center', charSpace: 0.3 })

  // ---------- Judul ----------
  let y = 58
  doc.setTextColor(C.utama).setFont('helvetica', 'bold').setFontSize(19).text('Bukti Pendaftaran SPMB', M, y)
  doc.setTextColor('#475467').setFont('helvetica', 'normal').setFontSize(9.5)
    .text('Tanda bukti resmi bahwa data pendaftaran calon murid telah diterima oleh sistem SPMB sekolah.', M, y + 6)

  // ---------- Kotak ID ----------
  y = 70
  doc.setFillColor(C.muda).setDrawColor(C.garis).setLineWidth(0.3).roundedRect(M, y, W - 2 * M, 38, 4, 4, 'FD')
  doc.setTextColor(C.aksen).setFont('helvetica', 'bold').setFontSize(7.5).text('ID PENDAFTARAN', M + 7, y + 9, { charSpace: 0.6 })
  doc.setTextColor(C.utama).setFont('courier', 'bold').setFontSize(22).text(b.id, M + 7, y + 19)
  doc.setTextColor('#475467').setFont('helvetica', 'normal').setFontSize(8.5).text(`Didaftarkan ${waktuDaftar}`, M + 7, y + 26)
  doc.setFont('helvetica', 'bold').setFontSize(8)
  const lebarStatus = doc.getTextWidth(b.status) + 10
  const lunas = /terverifikasi/i.test(b.status)
  doc.setFillColor(lunas ? '#DCFCE7' : '#FEF3C7').roundedRect(M + 7, y + 29, lebarStatus, 6, 3, 3, 'F')
  doc.setTextColor(lunas ? '#166534' : '#92400E').text(b.status, M + 12, y + 33.1)
  doc.setFillColor('#FFFFFF').setDrawColor(C.utama).setLineWidth(0.5).roundedRect(W - M - 33, y + 4, 28, 28, 2, 2, 'FD')
  doc.addImage(qr, 'PNG', W - M - 31, y + 6, 24, 24, undefined, 'FAST')
  doc.setTextColor('#667085').setFont('helvetica', 'normal').setFontSize(6.5).text('Pindai untuk cek status', W - M - 19, y + 35.5, { align: 'center' })

  // ---------- Bagian data ----------
  const lebarKol = (W - 2 * M - 8) / 2
  const judulBagian = (t: string) => {
    doc.setTextColor(C.utama).setFont('helvetica', 'bold').setFontSize(11).text(t, M, y)
    doc.setFillColor(EMAS).rect(M, y + 2, 10, 0.9, 'F')
    doc.setDrawColor('#E4E7EC').setLineWidth(0.2).line(M + 11, y + 2.45, W - M, y + 2.45)
    y += 8
  }
  // Satu baris berisi 1–2 sel label/nilai; nilai panjang dibungkus, tinggi baris mengikuti.
  const baris = (...sel: [string, string][]) => {
    const lebar = sel.length === 1 ? W - 2 * M : lebarKol
    doc.setFont('helvetica', 'bold').setFontSize(10)
    const isi = sel.map(([l, v]) => [l, doc.splitTextToSize(v || '–', lebar) as string[]] as const)
    const tinggi = Math.max(...isi.map(([, v]) => v.length)) * 4.4 + 6
    isi.forEach(([l, v], i) => {
      const x = M + i * (lebarKol + 8)
      doc.setTextColor('#98A2B3').setFont('helvetica', 'bold').setFontSize(7).text(l.toUpperCase(), x, y, { charSpace: 0.4 })
      doc.setTextColor('#101828').setFont('helvetica', 'bold').setFontSize(10).text(v, x, y + 5)
    })
    y += tinggi
  }

  y = 116
  judulBagian('Data Calon Murid')
  baris(['Nama Lengkap', b.s_nama], ['NISN', b.s_nisn])
  baris(['Jenis Kelamin', b.s_jk], ['Tempat, Tanggal Lahir', b.s_ttl])
  baris(['Agama', b.s_agama], ['Ukuran Baju', b.s_ukuran_baju])
  baris([smp ? 'Minat' : 'Jurusan', b.jurusan], ['Jenjang', sekolah])
  baris(['Sekolah Asal', [b.s_sekolah, b.s_alsekolah].filter(Boolean).join(' — ')])

  y += 4
  judulBagian('Data Orang Tua / Wali')
  baris(['Nama Ayah', b.ayah], ['Nama Ibu', b.ibu])
  baris(['Wali', b.wali], ['Penerima Notifikasi WhatsApp', `${b.o_nama} (${b.o_hub}) · ${b.o_hp}`])

  y += 4
  judulBagian('Pembayaran Formulir')
  baris(['Biaya Pendaftaran', SPMB_BIAYA], ['Cara Pembayaran', b.metode])

  // ---------- Langkah selanjutnya ----------
  const langkah = [
    'Panitia memverifikasi berkas dan pembayaran paling lambat 1×24 jam.',
    'Pantau status lewat menu Cek Status atau pindai kode QR (pakai ID pendaftaran dan NISN).',
    'Jadwal tes dan Kartu Tes Masuk dikirim melalui WhatsApp ke nomor notifikasi di atas.'
  ]
  y += 5
  const tinggiKotak = 12 + langkah.length * 7
  doc.setFillColor('#F8FAFC').setDrawColor('#E4E7EC').setLineWidth(0.3).roundedRect(M, y, W - 2 * M, tinggiKotak, 3, 3, 'FD')
  doc.setTextColor(C.utama).setFont('helvetica', 'bold').setFontSize(10).text('Langkah Selanjutnya', M + 6, y + 8)
  langkah.forEach((t, i) => {
    const ly = y + 15 + i * 7
    doc.setFillColor(C.aksen).circle(M + 8, ly - 1.2, 2.3, 'F')
    doc.setTextColor('#FFFFFF').setFontSize(7.5).text(String(i + 1), M + 8, ly, { align: 'center' })
    doc.setTextColor('#344054').setFont('helvetica', 'normal').setFontSize(8.8).text(t, M + 13, ly)
    doc.setFont('helvetica', 'bold')
  })

  // ---------- Kaki ----------
  doc.setDrawColor('#E4E7EC').setLineWidth(0.3).line(M, 280, W - M, 280)
  doc.setTextColor('#667085').setFont('helvetica', 'normal').setFontSize(7.5)
    .text(`${sekolah} · Babelan, Kab. Bekasi · 021-88886776`, M, 285)
    .text(`Dibuat otomatis oleh sistem SPMB · ${fmt(new Date(), { day: 'numeric', month: 'long', year: 'numeric' })}`, W - M, 285, { align: 'right' })

  return doc.output('blob')
}

// Halaman 1 PDF -> PNG (pdf.js legacy, aman untuk HP lama). Unduhan orang tua berupa gambar:
// tampil langsung di galeri, tanpa aplikasi pembaca PDF. lebarPx = lebar gambar hasil.
export async function pdfKePng(pdf: Blob, lebarPx: number): Promise<Blob> {
  const pdfjs: any = await import('pdfjs-dist/legacy/build/pdf.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await pdf.arrayBuffer()) }).promise
  try {
    const page = await doc.getPage(1)
    const vp = page.getViewport({ scale: lebarPx / page.getViewport({ scale: 1 }).width })
    const kanvas = document.createElement('canvas')
    kanvas.width = Math.round(vp.width)
    kanvas.height = Math.round(vp.height)
    const ctx = kanvas.getContext('2d')!
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, kanvas.width, kanvas.height)
    // intent 'print': tanpa requestAnimationFrame, jadi tetap selesai walau tab sedang di latar belakang.
    await page.render({ canvasContext: ctx, viewport: vp, intent: 'print' }).promise
    const png = await new Promise<Blob | null>(r => kanvas.toBlob(r, 'image/png'))
    if (!png) throw new Error('Gambar gagal dibuat.')
    return png
  } finally { doc.destroy() }
}

export function simpanBerkas(blob: Blob, nama: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nama
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
