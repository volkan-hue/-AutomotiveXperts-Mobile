function parseGermanDate(value) {
  const match=String(value||'').trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if(!match)return null;
  const [,day,month,year]=match.map(Number);
  if(year<1900||year>2199)return null;
  const date=new Date(year,month-1,day,12);
  return date.getFullYear()===year&&date.getMonth()===month-1&&date.getDate()===day?date:null;
}
const formatGermanDate = date => [String(date.getDate()).padStart(2,'0'),String(date.getMonth()+1).padStart(2,'0'),date.getFullYear()].join('.');
function nextCaseNumber(reports, date=new Date()) {
  const prefix=`AX-${date.getFullYear()}-`;
  let highest=0;
  for(const item of reports||[])for(const field of [item.assignedNumber,item.title]) {
    if(typeof field==='string'&&field.startsWith(prefix)&&/^\d{1,9}$/.test(field.slice(prefix.length))) highest=Math.max(highest,Number(field.slice(prefix.length)));
  }
  return prefix+String(highest+1).padStart(4,'0');
}
module.exports={parseGermanDate,formatGermanDate,nextCaseNumber};
