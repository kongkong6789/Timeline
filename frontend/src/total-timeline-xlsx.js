import ExcelJS from 'exceljs'

function excelColor(color) {
  const rgba = color.match(/[\d.]+/g)?.map(Number)
  if (!rgba || rgba.length < 3 || rgba[3] === 0) return null
  const opacity = rgba[3] ?? 1
  return 'FF' + rgba.slice(0, 3).map(channel =>
    Math.round(255 + (channel - 255) * opacity).toString(16).padStart(2, '0'),
  ).join('').toUpperCase()
}

export async function downloadTotalTimeline(table, filename) {
  if (!table || !filename) return false
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet(table.classList.contains('propagation-table') ? '传播规划' : '任务排期')
  if (table.querySelector('th.tt-day')) sheet.views = [{state:'frozen',xSplit:2,ySplit:1}]
  for (const [index, row] of [...table.rows].entries()) {
    const rowNumber = index + 1
    let column = 1
    for (const cell of row.cells) {
      if (cell.querySelector('button') || (cell.tagName === 'TH' && cell.textContent.trim() === '操作')) continue
      while (sheet.getCell(rowNumber, column).isMerged) column++
      const across = cell.colSpan
      const down = cell.rowSpan
      if (across > 1 || down > 1) sheet.mergeCells(rowNumber, column, rowNumber + down - 1, column + across - 1)
      const output = sheet.getCell(rowNumber, column)
      output.value = cell.innerText.trim()
      output.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
      const chip = cell.querySelector('.tt-date-value,.tt-deadline-value,.tt-owner-note,.tt-status,.pm-content.has-content > span')
      const style = getComputedStyle(chip || cell)
      const color = cell.matches('td.tt-day') ? 'FF000000' : excelColor(style.color)
      const background = excelColor(style.backgroundColor) || excelColor(getComputedStyle(cell).backgroundColor)
      if (color) output.font = { color: { argb: color }, bold: Number(style.fontWeight) >= 600 }
      if (background) output.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: background } }
      const outline = { style: 'thin', color: { argb: 'FFE6ECEF' } }
      output.border = { top: outline, bottom: outline, left: outline, right: outline }
      if (across === 1) sheet.getColumn(column).width = Math.min(48, Math.max(12, Math.round(cell.getBoundingClientRect().width / 8)))
      column += across
    }
    const lines = Math.max(0,...Array.from(row.querySelectorAll('.tt-day.scheduled'),c=>c.innerText.split('\n').reduce((sum,line)=>sum+Math.ceil(line.length/12),0)))
    sheet.getRow(rowNumber).height = row.querySelector('.tt-batch-name,.tt-day.scheduled')
      ? Math.min(409, Math.max(60, lines*18+10, Math.ceil(row.getBoundingClientRect().height * 0.85))) : 28
  }
  const buffer = await workbook.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename + '.xlsx'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
  return true
}
