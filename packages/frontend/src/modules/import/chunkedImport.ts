import { api } from '../../api/client.js';
type Row=Record<string,string>;
type Check={row:number;values:Row;errors:string[]};
export async function previewImport(endpoint:string,rows:Row[],mapping:Row,identifier:string):Promise<Check[]>{
  const checks:Check[]=[];
  for(let offset=0;offset<rows.length;offset+=50){
    const result=await api.post<{checks:Check[]}>(endpoint,{rows:rows.slice(offset,offset+50),mapping});
    checks.push(...result.checks.map(c=>({...c,row:c.row+offset})));
  }
  const seen=new Set<string>();
  for(const check of checks){const key=(check.values[identifier]||'').trim().toLocaleLowerCase('id-ID');if(!key)continue;if(seen.has(key))check.errors.push('Identifier duplikat dalam file');seen.add(key);}
  return checks;
}
export async function executeImport(endpoint:string,rows:Row[],mapping:Row){
  const result:{row:number;status:string;errors:string[]}[]=[];
  for(let offset=0;offset<rows.length;offset+=25){
    const response=await api.post<{result:typeof result}>(endpoint,{rows:rows.slice(offset,offset+25),mapping});
    result.push(...response.result.map(r=>({...r,row:r.row+offset})));
  }
  return result;
}
