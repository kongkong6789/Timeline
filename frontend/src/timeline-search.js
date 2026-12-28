const normalize=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[\s./·_-]+/g,'')
export function matches(search,fields){
  if(!search.trim())return true
  const values=fields.map(normalize)
  return search.trim().split(/\s+/).every(word=>{
    const term=normalize(word)
    return values.some(value=>{
      if(value.includes(term))return true
      let pos=0
      for(const char of term){
        pos=value.indexOf(char,pos)+1
        if(!pos)return false
      }
      return true
    })
  })
}
