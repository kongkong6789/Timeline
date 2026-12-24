const ExcelJS = require('exceljs')
const path = require('node:path')

// node read-project-sheet.cjs <项目单.xlsx>  — 输出供排期审核的节点，不直接覆盖项目。
async function read(file) {
  const book = await new ExcelJS.Workbook().xlsx.readFile(file)
  const sheet = book.worksheets.find(s => s.getCell('A1').text.trim() === '品牌名称')
  if (!sheet || sheet.getCell('A2').text.trim() !== '项目名称') throw Error('未找到项目单')
  const value = key => sheet.getCell(key).text.trim()
  const dateRow = n => ['B','C','D'].map(c => value(c+n).padStart(2,'0')).join('-')
  const nodes = [], skipped = []
  let section = ''
  sheet.eachRow((row, n) => {
    const [a,b,c,d] = [1,2,3,4].map(i => row.getCell(i))
    const name = a.text.trim()
    if (!name || n < 8 || name === '类目') return
    if (a.isMerged && b.master === a) {
      section = name.split('（')[0].trim()
      return
    }
    if (!section) return
    const fill = a.fill?.fgColor
    if (fill?.theme === 1 && (fill.tint || 0) <= .5 ||
        /^(000000|808080|7F7F7F|404040)$/.test(fill?.argb?.slice(-6)) ||
        [0,8,23,63].includes(fill?.indexed)) {
      skipped.push(n)
      return
    }
    const color = c.fill?.fgColor
    const milestone = color?.argb?.endsWith('FFFF00') || [5,13].includes(color?.indexed)
    const raw = c.result ?? c.value
    const day = typeof raw === 'number' ? new Date((raw - (book.properties.date1904 ? 24107 : 25569))*86400000) : raw
    nodes.push({n, section, name, milestone, duration: b.text.trim() || null,
      date: day instanceof Date ? day.toISOString().slice(0,10) : day || null, remark:d.text.trim()})
  })
  console.log(JSON.stringify({file:path.basename(file), brand:value('B1'), name:value('B2'),
    start:dateRow(3), shoot:dateRow(4), video:value('B6'), photo:value('C6'), skipped, nodes}))
}
read(process.argv[2]).catch(e => { console.error(e); process.exitCode = 1 })
