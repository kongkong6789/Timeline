import ExcelJS from 'exceljs'

const columns = 7
const line = { style: 'thin', color: { argb: 'FFE9EAEC' } }
const ink = { argb: 'FF252A30' }

function fill(argb) {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb } }
}

function solidColor(hex) {
  return 'FF' + hex.slice(1, 7).toUpperCase()
}

function tint(hex) {
  const opacity = parseInt(hex.slice(7), 16) / 255
  const color = [1, 3, 5].map(offset => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16)
    return Math.round(255 + (channel - 255) * opacity).toString(16).padStart(2, '0')
  })
  return 'FF' + color.join('').toUpperCase()
}

function heading(sheet, row, text, size) {
  sheet.mergeCells(row, 1, row, columns)
  const cell = sheet.getCell(row, 1)
  cell.value = text
  cell.font = { size, bold: true, color: ink }
  cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
  sheet.getRow(row).height = size + 16
}

function paintTask(sheet, row, first, last, text, color, background, textColor) {
  if (first < last) sheet.mergeCells(row, first, row, last)
  const cell = sheet.getCell(row, first)
  cell.value = text
  cell.font = { bold: true, size: 11, color: { argb: solidColor(textColor) } }
  cell.fill = fill(tint(background))
  cell.border = { left: { style: 'medium', color: { argb: solidColor(color) } } }
  cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
  const lines = text.split('\n').reduce((total, part) => {
    // CJK characters occupy roughly twice the width of Latin characters.
    const width = [...part].reduce((sum, char) => sum + (char.codePointAt(0) > 255 ? 2 : 1), 0)
    return total + Math.max(1, Math.ceil(width / ((last - first + 1) * 20)))
  }, 0)
  const taskRow = sheet.getRow(row)
  taskRow.height = Math.max(taskRow.height || 0, 28, Math.min(409, lines * 15 + 10))
}

function writeWeeks(sheet, calendar, weeks) {
  for (const [index, label] of [...calendar.querySelectorAll('.weekday')].entries()) {
    const cell = sheet.getCell(3, index + 1)
    cell.value = label.textContent
    cell.font = { bold: true, color: { argb: 'FF68717C' } }
    cell.alignment = { horizontal: 'center', vertical: 'middle' }
    cell.fill = fill('FFF5F7FA')
  }
  sheet.getRow(3).height = 23

  let row = 4
  for (const week of weeks) {
    for (const [index, date] of [...week.querySelectorAll('.date-cell')].entries()) {
      const cell = sheet.getCell(row, index + 1)
      if (date.dataset.date) {
        cell.value = new Date(date.dataset.date + 'T00:00:00Z')
        cell.numFmt = date.querySelector('.date-number').textContent.includes('/') ? 'm/d' : 'd'
      }
      cell.fill = fill(date.classList.contains('today') ? 'FF202833' :
        date.classList.contains('outside') ? 'FFF5F7FA' : 'FFFFFFFF')
      cell.font = { bold: true, color: { argb: date.classList.contains('today') ? 'FFFFFFFF' : 'FF68717C' } }
      cell.alignment = { horizontal: 'left', indent: 1, vertical: 'middle' }
      cell.border = { top: line, left: line, right: line }
    }
    sheet.getRow(row).height = 23

    const events = [...week.querySelectorAll('.calendar-event')]
    const lanes = Math.max(1, ...events.map(event => Number(event.style.gridRowStart)))
    for (let lane = 1; lane <= lanes; lane++) {
      sheet.getRow(row + lane).height = 30
      for (let col = 1; col <= columns; col++) {
        sheet.getCell(row + lane, col).border = { left: line, right: line }
      }
    }
    for (const event of events) {
      const text = [...event.querySelectorAll('.event-project,.event-name')]
        .map(label => label.textContent).join('\n')
      paintTask(sheet, row + Number(event.style.gridRowStart),
        Number(event.style.gridColumnStart), Number(event.style.gridColumnEnd) - 1, text,
        event.style.getPropertyValue('--project-color'), event.style.getPropertyValue('--event-bg'),
        event.style.getPropertyValue('--event-text'))
    }
    row += lanes + 1
  }
  return row + 1
}

function writeDay(sheet, calendar) {
  const header = calendar.querySelector('.day-view-date small')
  heading(sheet, 3, header.textContent, 11)
  let row = 4
  for (const event of calendar.querySelectorAll('.day-event-card')) {
    const text = [...event.querySelectorAll('.day-event-copy strong,.day-event-copy small')]
      .map(label => label.textContent).join('\n')
    paintTask(sheet, row++, 1, columns, text,
      event.style.getPropertyValue('--event-color'), event.style.getPropertyValue('--event-bg'),
        event.style.getPropertyValue('--event-text'))
  }
  if (row === 4) heading(sheet, row++, calendar.querySelector('.day-empty span').textContent, 11)
  return row + 1
}

export async function buildCalendarWorkbook(calendar, phases) {
  const days = calendar.querySelector('.day-view-date')
  const weeks = [...calendar.querySelectorAll('.calendar-week')]
  if (!days && !weeks.length) return null

  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('项目 TIMELINE', {
    views: [{ showGridLines: false }],
    pageSetup: { fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9, orientation: 'landscape' }
  })
  sheet.columns = Array.from({ length: columns }, () => ({ width: 23 }))
  heading(sheet, 1, calendar.querySelector('.calendar-heading h1').textContent, 17)
  const legendRow = days ? writeDay(sheet, calendar) : writeWeeks(sheet, calendar, weeks)
  for (const [index, phase] of phases.entries()) {
    const cell = sheet.getCell(legendRow + Math.floor(index / columns), index % columns + 1)
    cell.value = '● ' + phase.name
    cell.font = { size: 10, color: { argb: solidColor(phase.color) } }
  }
  return workbook.xlsx.writeBuffer()
}
