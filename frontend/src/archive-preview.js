import { Archive } from 'libarchive.js'
import workerUrl from 'libarchive.js/dist/worker-bundle.js?url'

// Read a flat directory without constructing objects from untrusted path names.
export async function inspectArchive(file, ext, signal) {
  const worker = new Worker(workerUrl, {type:'module'})
  Archive.init({getWorker:()=>worker})
  let timeout
  const stop = () => worker.terminate()
  const fail = new Promise((_,reject)=>{
    timeout=setTimeout(()=>reject(Error('读取超时')),12000)
    worker.onerror=()=>reject(Error('读取失败'))
    signal.onabort=()=>reject(Error('已关闭'))
  })
  async function read(){
    const reader = await Archive.open(file)
    const entries = (await reader.client.listFiles()).filter(e=>e.type==='FILE')
    if(!entries.length) throw Error('无可读取内容')
    if(!['docx','pptx','xlsx'].includes(ext)) return {
      label:'压缩包目录 · '+entries.length+' 个文件'+(entries.length>500?'（仅显示前 500 个）':''),
      entries:entries.slice(0,500).map(({path,size})=>({path,size}))
    }
    let remaining = 6*1024*1024
    async function xml(path){
      const entry=entries.find(e=>e.path===path)
      if(!entry || entry.size<0 || entry.size>remaining) throw Error('内容过大')
      remaining-=entry.size
      const raw=await (await reader.extractSingleFile(path)).text()
      if(/<!DOCTYPE/i.test(raw)) throw Error('不支持的文档')
      return new DOMParser().parseFromString(raw,'application/xml')
    }
    const nodes=(root,tag)=>Array.from(root.getElementsByTagNameNS('*',tag))
    const lines=[]
    if(ext==='xlsx'){
      const strings=entries.some(e=>e.path==='xl/sharedStrings.xml')
        ? nodes(await xml('xl/sharedStrings.xml'),'si').map(n=>n.textContent) : []
      const first=entries.find(e=>/^xl\/worksheets\/sheet\d+\.xml$/.test(e.path))
      for(const row of nodes(await xml(first.path),'row').slice(0,100)){
        const cells=[]
        for(const cell of nodes(row,'c').slice(0,30)){
          const value=nodes(cell,'v')[0]?.textContent ?? cell.textContent
          cells.push(cell.getAttribute('t')==='s'?strings[Number(value)]:value)
        }
        lines.push(cells.join('   |   '))
      }
    }else{
      const paths=ext==='docx'?['word/document.xml']:entries.map(e=>e.path)
        .filter(p=>/^ppt\/slides\/slide\d+\.xml$/.test(p)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true})).slice(0,30)
      for(const path of paths){
        if(ext==='pptx')lines.push('第 '+(paths.indexOf(path)+1)+' 页')
        for(const para of nodes(await xml(path),'p').slice(0,1000)){
          lines.push(nodes(para,'t').map(n=>n.textContent).join(''))
        }
      }
    }
    const text=lines.join('\n').trim().slice(0,80000)
    if(!text)throw Error('没有可预览文字')
    return {text,label:ext==='xlsx'?'首张表数据摘要 · 最多 100 行、30 列':'文档文字摘要'}
  }
  try{return await Promise.race([read(),fail])}
  finally{clearTimeout(timeout);signal.onabort=null;stop()}
}
