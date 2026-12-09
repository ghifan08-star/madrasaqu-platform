import { createApp } from '../src/app.js';
import { authService } from '../src/services/auth.service.js';
async function main(){
 const columns=Array.from({length:60},(_,i)=>`C${i}`);
 const data=Array.from({length:60},(_,i)=>`X${String(i).padStart(2,'0')}${'a'.repeat(36)}`);
 const csv=[columns.join(','),...Array.from({length:2000},()=>data.join(','))].join('\n');
 const app=createApp();
 const login=await authService.login('DPA-DEL-001','rajesh.sharma','password123');
 const server=app.listen(0,'127.0.0.1');await new Promise<void>(resolve=>server.once('listening',resolve));
 const start=performance.now();
 try{
  const response=await fetch(`http://127.0.0.1:${(server.address() as any).port}/api/v1/smart-import/classes/parse`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${login.token}`},body:JSON.stringify({name:'capacity.csv',base64:Buffer.from(csv).toString('base64')})});
  const body=await response.json();if(response.status!==200||body.data?.rows?.length!==2000)throw new Error(`HTTP ${response.status}: ${JSON.stringify(body).slice(0,300)}`);
  console.log(JSON.stringify({kind:'HTTP CSV parse',fileBytes:Buffer.byteLength(csv),rows:body.data.rows.length,columns:body.data.headers.length,ms:Math.round(performance.now()-start),rssMb:Math.round(process.memoryUsage().rss/1048576)}));
 }finally{await new Promise<void>(resolve=>server.close(()=>resolve()));}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
