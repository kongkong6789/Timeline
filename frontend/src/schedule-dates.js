export const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
export const date = s => {const [y,m,d]=String(s).split("-").map(Number);return new Date(y,m-1,d,12);};
export const addDays=(s,n)=>{const d=date(s);d.setDate(d.getDate()+n);return iso(d);};
export const diff=(a,b)=>Math.round((date(b)-date(a))/86400000);

// 内置法定节假日：元旦 1/1 固定；春节/清明/劳动节/端午/中秋/国庆按年份表（与后端 schedule_import.DATED_HOLIDAYS 保持一致）。
export const BUILTIN_HOLIDAYS = ["01-01"];
export const DATED_HOLIDAYS = [
  // 2026
  "2026-02-17","2026-02-18","2026-02-19","2026-02-20","2026-02-23",
  "2026-04-06","2026-05-01","2026-06-19","2026-09-25",
  "2026-10-01","2026-10-02","2026-10-03","2026-10-04","2026-10-05","2026-10-06","2026-10-07",
  // 2027
  "2027-02-06","2027-02-07","2027-02-08","2027-02-09","2027-02-10","2027-02-11",
  "2027-04-05","2027-05-01","2027-06-09","2027-09-15",
  "2027-10-01","2027-10-02","2027-10-03","2027-10-04","2027-10-05","2027-10-06","2027-10-07",
  // 2028
  "2028-01-26","2028-01-27","2028-01-28","2028-01-29","2028-02-02",
  "2028-04-04","2028-05-01","2028-05-28","2028-10-03",
  "2028-10-01","2028-10-02","2028-10-04","2028-10-05","2028-10-06","2028-10-07",
];
export const isBuiltinHoliday = s => BUILTIN_HOLIDAYS.includes(String(s).slice(5)) || DATED_HOLIDAYS.includes(String(s).slice(0, 10));
export const isHoliday = (s, holidays = []) => holidays.includes(s) || isBuiltinHoliday(s);

export const isWorkday=(s,holidays=[])=>{const d=date(s);return d.getDay()!==0&&d.getDay()!==6&&!isHoliday(s,holidays);};
