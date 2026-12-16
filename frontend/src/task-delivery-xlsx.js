import ExcelJS from 'exceljs'

export async function downloadDeliveryXlsx(rows, filename) {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('任务与交付物', { views: [{ state: 'frozen', ySplit: 1 }] })
  sheet.columns = [
    ['所属项目', 30], ['任务名称', 36], ['制作阶段', 18], ['责任职能', 18],
    ['计划开始日', 14], ['计划结束日', 14], ['工期（工作日）', 16], ['人数', 9],
    ['人天', 9], ['前置任务', 35], ['交付物', 35],
  ].map(([header, width]) => ({ header, width }))
  sheet.addRows(rows)
  sheet.getRow(1).eachCell(cell => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF087E77' } }
  })
  sheet.getColumn(9).numFmt = '0.0'
  sheet.eachRow((row, index) => {
    if (index > 1) row.alignment = { vertical: 'top', wrapText: true }
  })
  const buffer = await workbook.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename + '.xlsx'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
