<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
const props=defineProps({file:{type:Object,required:true}})
const emit=defineEmits(['close'])
const dialog=ref(), url=ref(''), size=ref(''), info=ref({}), kind=ref('loading')
const cancel=new AbortController()
const ext=props.file.name.split('.').pop().toLowerCase()
const endpoint=props.file.id?'/api/workspace/attachments/'+encodeURIComponent(props.file.id)+'/':''
const format=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB'
const types={
  image:{jpg:'jpeg',jpeg:'jpeg',png:'png',gif:'gif',webp:'webp',bmp:'bmp',avif:'avif'},
  audio:{mp3:'mpeg',wav:'wav',ogg:'ogg',m4a:'mp4',aac:'aac',flac:'flac'},
  video:{mp4:'mp4',webm:'webm',mov:'quicktime',m4v:'mp4',ogv:'ogg'},
  application:{pdf:'pdf'}
}
onMounted(async()=>{
  dialog.value.showModal()
  try{
    let file=props.file
    if(endpoint){
      const response=await fetch(endpoint,{signal:cancel.signal})
      if(!response.ok)throw Error('读取失败')
      file=new File([await response.blob()],file.name)
    }
    if(cancel.signal.aborted)return
    size.value=format(file.size)
    const media=Object.keys(types).find(k=>Object.hasOwn(types[k],ext))
    const mime=media?media+'/'+types[media][ext]:'application/octet-stream'
    url.value=URL.createObjectURL(file.slice(0,file.size,mime))
    if(ext==='html'||ext==='htm'){
      const bytes=await file.arrayBuffer()
      let html
      try { html=new TextDecoder('utf-8',{fatal:true}).decode(bytes) }
      catch { html=new TextDecoder('gb18030').decode(bytes) }
      // Apply restrictions before any markup from the attachment is parsed.
      const policy="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; base-uri 'none'; form-action 'none'"
      const prefix=`<!doctype html><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="referrer" content="no-referrer">`
      info.value={html:prefix+html.replace(/^\s*<!doctype[^>]*>/i,''),label:'网页预览'}
      kind.value='html'
    }else if(media){
      kind.value=media
    }else if(/^(zip|rar|7z|tar|gz|tgz|bz2|xz|docx|pptx|xlsx)$/.test(ext)){
      const {inspectArchive}=await import('./archive-preview.js')
      if(cancel.signal.aborted)return
      info.value=await inspectArchive(file,ext,cancel.signal)
      kind.value='summary'
    }else if(/^(txt|md|csv|json|log|xml|css|js|ts|srt|vtt|yaml|yml|tsv)$/.test(ext)){
      const bytes=await file.slice(0,200000).arrayBuffer()
      let text=new TextDecoder().decode(bytes)
      if(text.includes('�'))text=new TextDecoder('gb18030').decode(bytes)
      info.value={text,label:file.size>200000?'仅显示前 200 KB':'文本预览'}
      kind.value='summary'
    }else kind.value='fallback'
  }catch{kind.value='fallback'}
})
onBeforeUnmount(()=>{
  cancel.abort()
  if(url.value)URL.revokeObjectURL(url.value)
})
</script>

<template>
 <dialog ref="dialog" :class="{webpage:kind==='html'}" aria-label="附件预览" @close="emit('close')" @click.stop @keydown.stop>
  <header>
   <div><strong>{{file.name}}</strong><small>{{size}} {{info.label}}</small></div>
   <a v-if="endpoint||url" :href="url||endpoint" :download="file.name">下载原文件</a>
   <button aria-label="关闭预览" @click="dialog.close()">✕</button>
  </header>
  <section>
   <p v-if="kind==='loading'">正在读取附件…</p>
   <img v-else-if="kind==='image'" :src="url" :alt="file.name" @error="kind='fallback'">
   <video v-else-if="kind==='video'" :src="url" controls @error="kind='fallback'"></video>
   <audio v-else-if="kind==='audio'" :src="url" controls @error="kind='fallback'"></audio>
   <iframe v-else-if="kind==='html'" sandbox="allow-scripts" referrerpolicy="no-referrer" :srcdoc="info.html" title="网页预览"></iframe>
   <iframe v-else-if="kind==='application'" :src="url" title="PDF 预览"></iframe>
   <div v-else-if="info.entries">
    <div v-for="entry in info.entries" class="entry"><span>{{entry.path}}</span><small>{{format(entry.size)}}</small></div>
   </div>
   <pre v-else-if="info.text">{{info.text}}</pre>
   <p v-else>{{url?'此文件暂时无法预览，请下载原文件查看。':'附件读取失败，请检查登录状态后重试。'}}</p>
  </section>
 </dialog>
</template>

<style scoped>
dialog{margin:auto;border:0;padding:0;width:min(920px,94vw);border-radius:16px;box-shadow:0 18px 70px #11243b40;color:#203643}
dialog.webpage{width:min(1480px,96vw)}
.webpage section,.webpage iframe{background:white;max-height:calc(92dvh - 90px);height:calc(92dvh - 90px)}
dialog::backdrop{background:#1426369c;backdrop-filter:blur(3px)}
header,.entry{display:flex;align-items:center;gap:14px;padding:16px 22px;background:white;border-bottom:1px solid #dfe8eb}
header div,.entry span{flex:1;min-width:0;overflow-wrap:anywhere}
small{display:block;color:#657884;font-size:12px;margin-top:3px}
a,button{color:#087e77;font-size:13px;text-decoration:none;font-weight:600;cursor:pointer}
button{background:#eff6f6;border:none;border-radius:8px;padding:8px 11px}
section{background:#f5f8fa;min-height:150px;max-height:72dvh;overflow:auto;overscroll-behavior:contain}
img,video,audio,iframe{display:block;margin:auto;max-width:100%;max-height:71dvh;border:none}
iframe{width:100%;height:70dvh}
audio{margin:44px auto}
p{text-align:center;color:#60717e;padding:44px 16px}
pre{margin:0;padding:22px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px;line-height:1.75}
.entry{padding-block:11px;font-size:13px}
</style>

