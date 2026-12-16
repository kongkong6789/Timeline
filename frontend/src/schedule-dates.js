export const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
export const date = s => {const [y,m,d]=String(s).split("-").map(Number);return new Date(y,m-1,d,12);};
export const addDays=(s,n)=>{const d=date(s);d.setDate(d.getDate()+n);return iso(d);};
export const diff=(a,b)=>Math.round((date(b)-date(a))/86400000);

export const isWorkday=(s,holidays=[])=>{const d=date(s);return d.getDay()!==0&&d.getDay()!==6&&!holidays.includes(s);};
