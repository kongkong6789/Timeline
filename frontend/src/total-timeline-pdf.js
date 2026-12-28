import { toCanvas } from 'html-to-image'
import { jsPDF } from 'jspdf'

export async function downloadTotalTimelinePdf(tables, filename, sheetClass = 'total-timeline-page') {
  const surface = document.createElement('div')
  surface.className = 'tt-pdf-surface'
  const sheet = document.createElement('div')
  sheet.className = sheetClass
  surface.append(sheet)
  surface.inert = true
  surface.setAttribute('aria-hidden', 'true')
  document.body.append(surface)
  const pdf = new jsPDF({ orientation: 'landscape', format: 'a4', unit: 'mm', compress: true })
  pdf.setProperties({ title: filename })
  const margin = 10
  const pageWidth = pdf.internal.pageSize.getWidth() - 2 * margin
  const pageHeight = pdf.internal.pageSize.getHeight() - 2 * margin
  let firstPage = true

  try {
    await document.fonts.ready
    for (const section of tables) {
      sheet.innerHTML = section.html
      const title = document.createElement('h2')
      title.textContent = section.title
      sheet.prepend(title)
      surface.style.width = '1280px'
      const table = sheet.querySelector('table')
      if (table && sheet.scrollWidth > sheet.clientWidth) {
        surface.style.width = sheet.scrollWidth + 'px'
      }
      const bounds = sheet.getBoundingClientRect()
      const rows = [...(table?.rows || [])]
      const blockedBreaks = new Set()
      rows.forEach((row, index) => {
        for (const cell of row.cells) {
          for (let offset = 0; offset < cell.rowSpan - 1; offset++) blockedBreaks.add(index + offset)
        }
      })
      const rowBottoms = rows.filter((_, index) => !blockedBreaks.has(index)).map(row =>
        row.getBoundingClientRect().bottom - bounds.top,
      )
      const canvas = await toCanvas(sheet, { pixelRatio: tables.length > 6 ? 1.5 : 2, skipFonts: true, backgroundColor: '#ffffff' })
      const pixelScale = canvas.width / bounds.width
      const breaks = rowBottoms.map(bottom => Math.round(bottom * pixelScale))
      const pagePixels = Math.floor(pageHeight * canvas.width / pageWidth)

      for (let top = 0; top < canvas.height;) {
        const limit = Math.min(canvas.height, top + pagePixels)
        const bottom = limit === canvas.height ? limit : (breaks.findLast(edge => edge > top && edge <= limit) || limit)
        if (!firstPage) pdf.addPage()
        firstPage = false
        const page = document.createElement('canvas')
        page.width = canvas.width
        page.height = bottom - top
        page.getContext('2d').drawImage(canvas, 0, top, page.width, page.height, 0, 0, page.width, page.height)
        const blob = await new Promise(resolve => page.toBlob(resolve, 'image/jpeg', 0.94))
        if (!blob) throw new Error('PDF 页面生成失败')
        pdf.addImage(new Uint8Array(await blob.arrayBuffer()), 'JPEG', margin, margin, pageWidth, page.height * pageWidth / page.width)
        page.width = page.height = 0
        top = bottom
      }
      canvas.width = canvas.height = 0
    }
    pdf.save(filename + '.pdf')
  } finally {
    surface.remove()
  }
}
