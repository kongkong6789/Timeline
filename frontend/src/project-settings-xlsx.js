import ExcelJS from 'exceljs'

export async function downloadProjectSettings(project, filename, phaseName, roleName) {
  const workbook = new ExcelJS.Workbook()
  const settings = workbook.addWorksheet('项目设置')
  settings.columns = [{ header: '字段', width: 20 }, { header: '内容', width: 46 }]
  settings.addRows([
    ['项目名称', project.name], ['客户 / 品牌', project.client],
    ['项目类型', project.type], ['项目状态', project.status],
    ['确认状态', project.confirmed ? '确认项目' : '未确认项目'],
    ['项目启动日', project.startDate], ['目标交付日', project.deadline],
    ...project.holidays.map(day => ['额外假期', day]),
    ...(project.sourceFiles || []).map(file => ['排期资料', file]),
  ])
  const tasks = workbook.addWorksheet('任务明细', { views: [{ state: 'frozen', ySplit: 1 }] })
  tasks.columns = [
    ['任务名称', 36], ['制作阶段', 18], ['责任职能', 18], ['开始日期', 14], ['结束日期', 14],
    ['工期（工作日）', 16], ['人数', 10], ['前置任务', 36], ['交付物', 36], ['任务说明', 45],
  ].map(([header, width]) => ({ header, width }))
  const names = new Map(project.tasks.map(task => [task.id, task.name]))
  tasks.addRows(project.tasks.map(task => [
    task.name, phaseName(task), roleName(task), task.start, task.end, task.duration, task.headcount,
    (task.deps || []).map(id => names.get(id) || id).join('、'),
    (task.deliverables || []).join('\n'), task.note || '',
  ]))
  for (const sheet of [settings, tasks]) {
    sheet.getRow(1).eachCell(cell => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF087E77' } }
    })
    sheet.eachRow((row, index) => {
      if (index > 1) row.alignment = { vertical: 'top', wrapText: true }
    })
  }
  const buffer = await workbook.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename + '.xlsx'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
