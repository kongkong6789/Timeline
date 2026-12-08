import { toCanvas } from 'html-to-image'
import { jsPDF } from 'jspdf'

const printControls = [
  '.calendar-header-left', '.calendar-header-right', '.calendar-arrow',
  '.calendar-range-controls', '.day-view-header button', '.day-empty button',
  '.day-event-open', '.calendar-project-summary [data-page]',
].join(',')

export async function downloadCalendarPdf(markup, filename) {
  const surface = document.createElement('div')
  surface.className = 'pdf-export-surface'
  surface.setAttribute('aria-hidden', 'true')
  surface.inert = true
  surface.innerHTML = markup
  surface.querySelectorAll(printControls).forEach(control => control.remove())
  document.body.append(surface)

  try {
    await document.fonts.ready
    const pdf = new jsPDF({ format: 'a4', unit: 'mm', compress: true })
    pdf.setProperties({ title: filename })
    const margin = 10
    const width = pdf.internal.pageSize.getWidth() - margin * 2
    const limit = pdf.internal.pageSize.getHeight() - margin
    let y = margin
    const sections = surface.querySelectorAll([
      '.event-calendar-header', '.weekday-row', '.calendar-week',
      '.day-view-header', '.day-empty', '.day-event-card', '.calendar-grid > .empty',
      '.calendar-footer', '.calendar-project-summary',
    ].join(','))

    for (const section of sections) {
      const canvas = await toCanvas(section, {
        pixelRatio: 2, backgroundColor: '#ffffff', skipFonts: true,
      })
      const height = canvas.height * width / canvas.width
      const scale = Math.min(1, (limit - margin) / height)
      if (y > margin && y + height * scale > limit) {
        pdf.addPage()
        y = margin
      }
      pdf.addImage(canvas, 'PNG', margin + width * (1 - scale) / 2, y, width * scale, height * scale, undefined, 'FAST')
      y += height * scale
      canvas.width = canvas.height = 0
    }
    pdf.save(filename + '.pdf')
  } finally {
    surface.remove()
  }
}
