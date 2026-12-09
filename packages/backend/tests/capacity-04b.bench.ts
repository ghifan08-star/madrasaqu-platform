import { zipSync, unzipSync, strToU8 } from 'fflate';
import { createSmartTemplate, parseSmartFile } from '../src/services/smart-import.service.js';
async function main(){
const cols=60, count=2000;
const headers=Array.from({length:cols},(_,i)=>`C${i}`);
const cells=Array.from({length:cols},(_,i)=>`X${String(i).padStart(2,'0')}${'a'.repeat(36)}`);
const csv=[headers.join(','),...Array.from({length:count},()=>cells.join(','))].join('\n');
if(process.argv[2]!=='xlsx'){
const start=performance.now();
const parsed=await parseSmartFile('classes','capacity.csv',Buffer.from(csv).toString('base64'));
console.log(JSON.stringify({kind:'CSV',bytes:Buffer.byteLength(csv),rows:parsed.rows.length,columns:parsed.headers.length,ms:Math.round(performance.now()-start),rssMb:Math.round(process.memoryUsage().rss/1048576)}));
}
if(process.argv[2]==='csv')return;
const template=unzipSync(createSmartTemplate('classes'));
const esc=(s:string)=>s.replace(/&/g,'&amp;');
const col=(n:number)=>{let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;};
const row=(values:string[],r:number)=>`<row r="${r}">${values.map((value,j)=>`<c r="${col(j)}${r}" t="inlineStr"><is><t>${esc(value)}</t></is></c>`).join('')}</row>`;
template['xl/worksheets/sheet1.xml']=strToU8(`<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${row(headers,1)}${Array.from({length:count},(_,i)=>row(cells,i+2)).join('')}</sheetData></worksheet>`);
const xlsx=Buffer.from(zipSync(template,{level:6}));
const startX=performance.now();
const parsedX=await parseSmartFile('classes','capacity.xlsx',xlsx.toString('base64'));
console.log(JSON.stringify({kind:'XLSX',bytes:xlsx.length,rows:parsedX.rows.length,columns:parsedX.headers.length,ms:Math.round(performance.now()-startX),rssMb:Math.round(process.memoryUsage().rss/1048576)}));

}
main().catch(error=>{console.error(error);process.exitCode=1;});
