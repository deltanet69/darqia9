import { LABEL_STATUS, petaPertemuan, ringkasTanggal, totalJpLangkah, type ModulPembelajaran } from '../composables/useModulPembelajaran'

// Unduhan dokumen modul (PDF & DOCX) bersusunan sama dengan halaman dokumen di aplikasi (ModulDocument.vue):
// isi disusun sekali sebagai blok, lalu dirender ke HTML cetak A4 (PDF) dan WordprocessingML (DOCX).

type Blok =
  | { t: 'h2', teks: string }
  | { t: 'sub', teks: string, catatan?: string }
  | { t: 'p', teks: string, label?: string }
  | { t: 'kv', baris: Array<[string, string]> }
  | { t: 'chips', isi: string[], catatan: string, terang?: boolean }
  | { t: 'ol', isi: string[] }
  | { t: 'ul', isi: string[] }
  | { t: 'tabel', kepala: string[], baris: string[][], lebar: number[] }
  | { t: 'kolom', kiri: Blok[], kanan: Blok[] }
  | { t: 'ttd', isi: Array<{ judul: string, nama: string, tanggal: string }> }

const atau = (s: unknown) => String(s ?? '').trim() || '—'

const kepalaModul = (m: ModulPembelajaran) => ({
  jenis: m.jenis === 'projek' ? 'MODUL AJAR PROJEK' : 'MODUL AJAR',
  status: LABEL_STATUS[m.status],
  judul: m.judul || '(judul belum diisi)',
  sub: `${m.jenis === 'projek' ? 'Projek kokurikuler lintas mata pelajaran' : 'Modul ajar mata pelajaran'} · Sintaks ${m.isi.model}`,
  riwayat: m.status === 'draf'
    ? 'Modul masih draf — belum dikumpulkan.'
    : m.status === 'menunggu'
      ? `Dikumpulkan penulis ${ringkasTanggal(m.submittedAt)} — menunggu persetujuan admin.`
      : `Dikumpulkan ${ringkasTanggal(m.submittedAt)} → Disetujui ${m.approvedBy || 'Admin'} ${ringkasTanggal(m.approvedAt)}`
})

const susunBlok = (m: ModulPembelajaran): Blok[] => {
  const x = m.isi
  const alokasi = `${m.alokasiJp ?? '—'} JP${m.jumlahPertemuan ? ` · ${m.jumlahPertemuan} pertemuan` : ''}${m.durasiMinggu ? ` · ${m.durasiMinggu} minggu` : ''} (1 JP = ${m.jenjang === 'SMP' ? 40 : 45} menit)`
  const peta = petaPertemuan(x, m.jumlahPertemuan || 1)
  return [
    { t: 'h2', teks: 'A. Identitas Modul' },
    { t: 'kv', baris: [
      ['Nama Penyusun', atau(m.penyusun)], ['Satuan Pendidikan', atau(m.satuan)],
      ['Mata Pelajaran', atau(m.mapel)], ['Fase / Kelas', `${m.fase || '—'}${m.kelas ? ` / ${m.kelas}` : ''}`],
      ['Alokasi Waktu', alokasi], ['Nama Projek', atau(m.judul)]
    ] },

    { t: 'h2', teks: 'B. Komponen Inti' },
    { t: 'sub', teks: 'Capaian Pembelajaran', catatan: `(${x.cpReferensi})` },
    { t: 'p', teks: atau(x.cp) },
    { t: 'sub', teks: 'Dimensi Profil Lulusan yang ditargetkan' },
    { t: 'chips', isi: x.dimensi, catatan: 'dari 8 Dimensi Profil Lulusan' },
    { t: 'sub', teks: 'Tujuan Pembelajaran' },
    x.tujuan.length ? { t: 'ol', isi: x.tujuan } : { t: 'p', teks: '—' },
    { t: 'sub', teks: 'Pemahaman Bermakna' },
    { t: 'p', teks: atau(x.pemahamanBermakna) },
    { t: 'sub', teks: 'Pertanyaan Pemantik' },
    x.pertanyaanPemantik.length ? { t: 'ul', isi: x.pertanyaanPemantik } : { t: 'p', teks: '—' },
    { t: 'kolom',
      kiri: [{ t: 'sub', teks: 'Target Peserta Didik' }, { t: 'p', teks: atau(x.targetPeserta) }],
      kanan: [{ t: 'sub', teks: 'Model Pembelajaran' }, { t: 'p', teks: atau(x.model) }] },
    { t: 'sub', teks: 'Sarana dan Prasarana' },
    { t: 'p', teks: atau(x.sarana) },

    { t: 'h2', teks: 'C. Produk Projek' },
    { t: 'p', label: 'Produk akhir:', teks: atau(x.produkDeskripsi) },
    { t: 'p', label: 'Mitra / DU-DI:', teks: atau(x.mitra) },
    { t: 'sub', teks: 'Kriteria keberhasilan' },
    { t: 'tabel', kepala: ['Aspek', 'Sangat Baik (4)', 'Baik (3)', 'Cukup (2)', 'Perlu Bimbingan (1)'], lebar: [20, 20, 20, 20, 20],
      baris: x.kriteria.length ? x.kriteria.map(k => [k.aspek, k.sb, k.b, k.c, k.pb]) : [['Belum ada kriteria.', '', '', '', '']] },

    { t: 'h2', teks: 'D. Langkah Kegiatan (Sintaks PjBL)' },
    { t: 'tabel', kepala: ['Tahap', 'Kegiatan Guru', 'Kegiatan Siswa', 'Waktu'], lebar: [22, 34, 34, 10],
      baris: x.langkah.map((l, i) => [`${i + 1}. ${l.tahap}`, l.guru, l.siswa, `${l.jp} JP`]) },
    { t: 'chips', terang: true,
      isi: peta.map(p => `Pertemuan ${p.ke} (${p.jp} JP): Tahap ${p.tahapDari === p.tahapKe ? p.tahapDari : `${p.tahapDari}–${p.tahapKe}`}`),
      catatan: `Total ${totalJpLangkah(x)} JP${m.alokasiJp ? ` — alokasi di Identitas ${m.alokasiJp} JP` : ''}.` },

    { t: 'h2', teks: 'E. Asesmen' },
    { t: 'p', label: 'Awal (diagnostik):', teks: atau(x.asesmen.diagnostik) },
    { t: 'p', label: 'Proses (formatif):', teks: atau(x.asesmen.formatif) },
    { t: 'p', label: 'Produk (sumatif):', teks: atau(x.asesmen.sumatif) },
    { t: 'p', label: 'Dimensi Profil Lulusan:', teks: atau(x.asesmen.profil) },
    { t: 'tabel', kepala: ['Komponen', 'Bobot', 'Instrumen'], lebar: [35, 12, 53],
      baris: x.bobot.map(b => [b.komponen, `${b.persen}%`, b.instrumen]) },

    { t: 'kolom',
      kiri: [{ t: 'h2', teks: 'F. Diferensiasi' }, { t: 'p', label: 'Remedial:', teks: atau(x.diferensiasi.remedial) }, { t: 'p', label: 'Pengayaan:', teks: atau(x.diferensiasi.pengayaan) }],
      kanan: [{ t: 'h2', teks: 'G. Refleksi' }, { t: 'p', label: 'Guru:', teks: atau(x.refleksi.guru) }, { t: 'p', label: 'Siswa:', teks: atau(x.refleksi.siswa) }] },

    { t: 'h2', teks: 'H. Lampiran' },
    ...(x.lampiran.length
      ? x.lampiran.map((l): Blok => ({ t: 'p', label: `[${l.jenis}]`, teks: [l.judul, l.keterangan].filter(Boolean).join(' — ') || '—' }))
      : [{ t: 'p', teks: 'Belum ada lampiran berkas.' } as Blok]),
    { t: 'p', label: 'Glosarium:', teks: atau(x.glosarium) },
    { t: 'p', label: 'Daftar pustaka:', teks: atau(x.daftarPustaka) },

    { t: 'ttd', isi: [
      { judul: 'Disusun oleh', nama: atau(m.penyusun), tanggal: ringkasTanggal(m.createdAt) },
      ...(m.status === 'disetujui' ? [{ judul: 'Disetujui oleh', nama: m.approvedBy || 'Admin Darqia', tanggal: ringkasTanggal(m.approvedAt) }] : [])
    ] }
  ]
}

export const namaBerkasModul = (m: ModulPembelajaran) =>
  `Modul Ajar - ${m.judul || 'Tanpa Judul'} - ${m.penyusun || 'Penyusun'}`.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()

// ===== PDF: halaman cetak A4, dialog cetak/simpan PDF terbuka otomatis =====
const esc = (s: string) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const htmlBlok = (b: Blok): string => {
  switch (b.t) {
    case 'h2': return `<h2>${esc(b.teks)}</h2>`
    case 'sub': return `<h3>${esc(b.teks)}${b.catatan ? ` <span class="redup">${esc(b.catatan)}</span>` : ''}</h3>`
    case 'p': return `<p>${b.label ? `<b>${esc(b.label)}</b> ` : ''}${esc(b.teks)}</p>`
    case 'kv': {
      const baris: string[] = []
      for (let i = 0; i < b.baris.length; i += 2) {
        baris.push(`<tr>${b.baris.slice(i, i + 2).map(([k, v]) => `<td class="k">${esc(k)}</td><td class="v">${esc(v)}</td>`).join('')}</tr>`)
      }
      return `<table class="kv">${baris.join('')}</table>`
    }
    case 'chips': return `<div class="chips">${b.isi.map(c => `<span class="chip${b.terang ? ' terang' : ''}">${esc(c)}</span>`).join('')}${b.isi.length || b.terang ? '' : '<span>—</span>'}<span class="redup">${esc(b.catatan)}</span></div>`
    case 'ol': return `<ol>${b.isi.map((t, i) => `<li><span class="no">${i + 1}</span><span>${esc(t)}</span></li>`).join('')}</ol>`
    case 'ul': return `<ul>${b.isi.map(t => `<li>— ${esc(t)}</li>`).join('')}</ul>`
    case 'tabel': return `<table class="grid"><colgroup>${b.lebar.map(w => `<col style="width:${w}%">`).join('')}</colgroup><thead><tr>${b.kepala.map(k => `<th>${esc(k)}</th>`).join('')}</tr></thead><tbody>${b.baris.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
    case 'kolom': return `<div class="kolom"><div>${b.kiri.map(htmlBlok).join('')}</div><div>${b.kanan.map(htmlBlok).join('')}</div></div>`
    case 'ttd': return `<div class="ttd">${b.isi.map(t => `<div><span>${esc(t.judul)}</span><div class="ruang"></div><b>${esc(t.nama)}</b><span>${esc(t.tanggal)}</span></div>`).join('')}</div>`
  }
}

export const buatHtmlCetak = (m: ModulPembelajaran): string => {
  const k = kepalaModul(m)
  const warnaStatus = m.status === 'disetujui' ? 'background:#059669;color:#fff' : m.status === 'menunggu' ? 'background:#fcd34d;color:#78350f' : 'background:#94a3b8;color:#fff'
  return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>${esc(namaBerkasModul(m))}</title>
<style>
@page{size:A4;margin:16mm 16mm 18mm}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:Arial,'Helvetica Neue',Helvetica,sans-serif;color:#475569;font-size:10.5pt;line-height:1.55;margin:0}
.lembar{max-width:178mm;margin:0 auto;padding:8mm 0}
.lencana{display:flex;gap:6px;align-items:center}
.lencana span{font-size:8pt;font-weight:700;letter-spacing:.04em;border-radius:999px;padding:3px 10px}
.l-jenis{color:#047857;background:#ecfdf5;border:1px solid #d1fae5}
h1{font-size:19pt;line-height:1.3;color:#172554;font-weight:700;margin:10px 0 2px}
.sub{color:#64748b;margin:0}
.riwayat{color:#64748b;font-size:9pt;margin:8px 0 0;padding-bottom:12px;border-bottom:1px solid #e2e8f0}
h2{font-size:11.5pt;color:#172554;font-weight:700;margin:18px 0 8px;break-after:avoid}
h3{font-size:10.5pt;color:#334155;font-weight:700;margin:12px 0 3px;break-after:avoid}
.redup{color:#94a3b8;font-weight:400}
p{margin:0 0 6px;white-space:pre-line}
p b{color:#334155}
table{border-collapse:collapse;width:100%}
.kv td{padding:3px 0;vertical-align:top}
.kv .k{width:22%;color:#64748b;padding-right:10px}
.kv .v{width:28%;color:#334155;font-weight:600;padding-right:16px}
.grid{font-size:9.5pt;margin:6px 0 4px;table-layout:fixed}
.grid th,.grid td{border:1px solid #cbd5e1;padding:5px 8px;text-align:left;vertical-align:top;white-space:pre-line;word-wrap:break-word}
.grid th{background:#f8fafc;color:#475569;font-weight:700}
.grid td:first-child{color:#334155;font-weight:600}
.grid thead{display:table-header-group}
.grid tr{break-inside:avoid}
.chips{display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin:4px 0 6px;font-size:9pt}
.chip{background:#172554;color:#fff;border-radius:999px;padding:3px 11px;font-weight:600}
.chip.terang{background:#eff6ff;color:#1d4ed8;border:1px solid #dbeafe}
ol,ul{list-style:none;margin:4px 0 6px;padding:0}
ol li{display:flex;gap:8px;margin-bottom:5px;white-space:pre-line}
ul li{margin-bottom:3px;white-space:pre-line}
.no{flex:none;width:17px;height:17px;border-radius:999px;background:#eff6ff;border:1px solid #dbeafe;color:#1d4ed8;font-size:7.5pt;font-weight:700;display:flex;align-items:center;justify-content:center;margin-top:1px}
.kolom{display:grid;grid-template-columns:1fr 1fr;gap:0 18px;break-inside:avoid}
.ttd{display:flex;gap:56px;margin-top:22px;padding-top:12px;border-top:1px solid #e2e8f0;font-size:9.5pt;break-inside:avoid}
.ttd div{display:flex;flex-direction:column}
.ttd .ruang{height:52px}
.ttd b{color:#334155}
.alat{position:sticky;top:0;background:#f1f5f9;border-bottom:1px solid #e2e8f0;padding:10px;text-align:center;font-size:10pt}
.alat button{font:inherit;font-weight:700;background:#2563eb;color:#fff;border:0;border-radius:8px;padding:7px 16px;cursor:pointer}
@media print{.alat{display:none}.lembar{padding:0;max-width:none}}
</style></head><body>
<div class="alat">Pilih <b>Simpan sebagai PDF</b> untuk mengunduh, atau pilih printer untuk mencetak. <button type="button" onclick="window.print()">Cetak / Simpan PDF</button></div>
<div class="lembar">
<div class="lencana"><span class="l-jenis">${esc(k.jenis)}</span><span style="${warnaStatus}">${esc(k.status)}</span></div>
<h1>${esc(k.judul)}</h1>
<p class="sub">${esc(k.sub)}</p>
<p class="riwayat"><b>Status:</b> ${esc(k.riwayat)}</p>
${susunBlok(m).map(htmlBlok).join('\n')}
</div>
<script>window.onload = () => window.print()<\/script>
</body></html>`
}

// ===== DOCX: WordprocessingML A4 (tabel, chip, daftar bernomor), dikemas ZIP dengan CFB bawaan SheetJS =====
const xe = (s: string) => esc(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
const TEKS_LEBAR = 9638 // A4 11906 twip - margin kiri/kanan 1134

// Urutan elemen rPr/pPr mengikuti skema OOXML (Word menolak urutan yang salah).
const rpr = (o: { b?: boolean, warna?: string, pt?: number, latar?: string }) =>
  `${o.b ? '<w:b/>' : ''}${o.warna ? `<w:color w:val="${o.warna}"/>` : ''}${o.pt ? `<w:sz w:val="${o.pt * 2}"/><w:szCs w:val="${o.pt * 2}"/>` : ''}${o.latar ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.latar}"/>` : ''}`
const run = (teks: string, gaya: Parameters<typeof rpr>[0] = {}) => {
  const r = rpr(gaya)
  return String(teks ?? '').split('\n').map((baris, i) =>
    `<w:r>${r ? `<w:rPr>${r}</w:rPr>` : ''}${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${xe(baris)}</w:t></w:r>`).join('')
}
const para = (isi: string, o: { lanjut?: boolean, garis?: boolean, sebelum?: number, sesudah?: number, kiri?: number, gantung?: number } = {}) => {
  const p = `${o.lanjut ? '<w:keepNext/>' : ''}${o.garis ? '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="6" w:color="E2E8F0"/></w:pBdr>' : ''}`
    + `<w:spacing w:before="${o.sebelum ?? 0}" w:after="${o.sesudah ?? 80}"/>`
    + `${o.kiri ? `<w:ind w:left="${o.kiri}" w:hanging="${o.gantung ?? 0}"/>` : ''}`
  return `<w:p><w:pPr>${p}</w:pPr>${isi}</w:p>`
}
const tabel = (lebar: number[], baris: string[][], o: { garis?: boolean, kepala?: boolean } = {}) => {
  const total = lebar.reduce((a, b) => a + b, 0)
  const kol = lebar.map(w => Math.round(w / total * TEKS_LEBAR))
  const tepi = o.garis ? 'w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"' : 'w:val="nil"'
  const garis = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(s => `<w:${s} ${tepi}/>`).join('')
  const tr = baris.map((r, i) => {
    const judul = o.kepala && i === 0
    return `<w:tr><w:trPr><w:cantSplit/>${judul ? '<w:tblHeader/>' : ''}</w:trPr>${r.map((sel, j) =>
      `<w:tc><w:tcPr><w:tcW w:w="${kol[j]}" w:type="dxa"/>${judul ? '<w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/>' : ''}</w:tcPr>${sel}</w:tc>`).join('')}</w:tr>`
  }).join('')
  const mar = o.garis ? '<w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tblCellMar>' : '<w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="160" w:type="dxa"/></w:tblCellMar>'
  return `<w:tbl><w:tblPr><w:tblW w:w="${TEKS_LEBAR}" w:type="dxa"/><w:tblBorders>${garis}</w:tblBorders><w:tblLayout w:type="fixed"/>${mar}</w:tblPr>`
    + `<w:tblGrid>${kol.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${tr}</w:tbl>`
    + para('', { sesudah: 60 }) // pemisah agar tabel berurutan tidak menyatu
}

const docxBlok = (b: Blok): string => {
  switch (b.t) {
    case 'h2': return para(run(b.teks, { b: true, warna: '172554', pt: 11.5 }), { lanjut: true, sebelum: 280, sesudah: 120 })
    case 'sub': return para(run(b.teks, { b: true, warna: '334155' }) + (b.catatan ? run(` ${b.catatan}`, { warna: '94A3B8' }) : ''), { lanjut: true, sebelum: 160, sesudah: 40 })
    case 'p': return para((b.label ? run(`${b.label} `, { b: true, warna: '334155' }) : '') + run(b.teks))
    case 'kv': {
      const baris: string[][] = []
      for (let i = 0; i < b.baris.length; i += 2) {
        baris.push(b.baris.slice(i, i + 2).flatMap(([k, v]) => [para(run(k, { warna: '64748B' }), { sesudah: 60 }), para(run(v, { b: true, warna: '334155' }), { sesudah: 60 })]))
      }
      return tabel([22, 28, 22, 28], baris)
    }
    case 'chips': {
      const chip = b.isi.map(c => run(` ${c} `, b.terang ? { b: true, warna: '1D4ED8', pt: 9, latar: 'DBEAFE' } : { b: true, warna: 'FFFFFF', pt: 9, latar: '172554' })).join(run('  ', { pt: 9 }))
      return para(chip + (b.isi.length || b.terang ? '' : run('—')) + run(`${b.isi.length ? '   ' : ' '}${b.catatan}`, { warna: '94A3B8', pt: 9 }), { sebelum: 40, sesudah: 100 })
    }
    case 'ol': return b.isi.map((t, i) => para(run(`${i + 1}.`, { b: true, warna: '1D4ED8' }) + '<w:r><w:tab/></w:r>' + run(t), { kiri: 360, gantung: 360 })).join('')
    case 'ul': return b.isi.map(t => para(run('—') + '<w:r><w:tab/></w:r>' + run(t), { kiri: 360, gantung: 360, sesudah: 40 })).join('')
    case 'tabel': return tabel(b.lebar, [
      b.kepala.map(k => para(run(k, { b: true, warna: '475569', pt: 9.5 }), { sesudah: 0 })),
      ...b.baris.map(r => r.map((c, j) => para(run(c, j === 0 ? { b: true, warna: '334155', pt: 9.5 } : { pt: 9.5 }), { sesudah: 0 })))
    ], { garis: true, kepala: true })
    case 'kolom': return tabel([50, 50], [[b.kiri.map(docxBlok).join(''), b.kanan.map(docxBlok).join('')]])
    case 'ttd': return para('', { lanjut: true, garis: true, sebelum: 240, sesudah: 120 }) + tabel(b.isi.map(() => 1).concat(b.isi.length < 3 ? [3 - b.isi.length] : []), [[
      ...b.isi.map(t => para(run(t.judul, { pt: 9.5 }), { sesudah: 720 }) + para(run(t.nama, { b: true, warna: '334155', pt: 9.5 }), { sesudah: 0 }) + para(run(t.tanggal, { pt: 9.5 }), { sesudah: 0 })),
      ...(b.isi.length < 3 ? [para('')] : [])
    ]])
  }
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const NS_W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const NS_REL = 'http://schemas.openxmlformats.org/package/2006/relationships'

export const berkasDocxModul = (m: ModulPembelajaran): Record<string, string> => {
  const k = kepalaModul(m)
  const latarStatus = m.status === 'disetujui' ? { latar: '059669', warna: 'FFFFFF' } : m.status === 'menunggu' ? { latar: 'FCD34D', warna: '78350F' } : { latar: '94A3B8', warna: 'FFFFFF' }
  const tubuh = para(run(` ${k.jenis} `, { b: true, warna: '047857', pt: 8, latar: 'ECFDF5' }) + run('  ', { pt: 8 }) + run(` ${k.status} `, { b: true, pt: 8, ...latarStatus }), { sesudah: 160 })
    + para(run(k.judul, { b: true, warna: '172554', pt: 19 }), { sesudah: 40 })
    + para(run(k.sub, { warna: '64748B' }), { sesudah: 120 })
    + para(run('Status: ', { b: true, warna: '64748B', pt: 9 }) + run(k.riwayat, { warna: '64748B', pt: 9 }), { garis: true, sesudah: 120 })
    + susunBlok(m).map(docxBlok).join('')
    + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="907" w:right="1134" w:bottom="1020" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>'
  return {
    '[Content_Types].xml': `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="${NS_REL}"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/_rels/document.xml.rels': `${XML}<Relationships xmlns="${NS_REL}"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'word/styles.xml': `${XML}<w:styles xmlns:w="${NS_W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:color w:val="475569"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="id-ID"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>`,
    'word/document.xml': `${XML}<w:document xmlns:w="${NS_W}"><w:body>${tubuh}</w:body></w:document>`
  }
}

export const unduhDocxModul = async (m: ModulPembelajaran) => {
  const { CFB } = await import('xlsx') as any
  const zip = CFB.utils.cfb_new()
  const enc = new TextEncoder()
  for (const [jalur, xml] of Object.entries(berkasDocxModul(m))) CFB.utils.cfb_add(zip, jalur, enc.encode(xml))
  const data: number[] = CFB.write(zip, { type: 'array', fileType: 'zip', compression: true })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }))
  a.download = `${namaBerkasModul(m)}.docx`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export const unduhPdfModul = (m: ModulPembelajaran) => {
  const url = URL.createObjectURL(new Blob([buatHtmlCetak(m)], { type: 'text/html' }))
  window.open(url, '_blank')
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
