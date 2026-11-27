import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import swaggerUi from 'swagger-ui-dist';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
export function documentationServer() {
  const assets=swaggerUi.getAbsoluteFSPath();
  const routes=new Map([
    ['/',[join(root,'docs/api/index.html'),'text/html; charset=utf-8']],
    ['/openapi.yaml',[join(root,'docs/api/openapi.yaml'),'application/yaml; charset=utf-8']],
    ['/swagger-init.js',[join(root,'docs/api/swagger-init.js'),'text/javascript; charset=utf-8']],
    ['/swagger-ui.css',[join(assets,'swagger-ui.css'),'text/css; charset=utf-8']],
    ['/swagger-ui-bundle.js',[join(assets,'swagger-ui-bundle.js'),'text/javascript; charset=utf-8']],
  ]);
  return createServer((request,response)=>{
    if(!['GET','HEAD'].includes(request.method)) {response.writeHead(405,{Allow:'GET, HEAD'});response.end();return;}
    const route=routes.get(request.url?.split('?')[0]);
    if(!route) {response.writeHead(404);response.end('Not found');return;}
    try {
      const data=readFileSync(route[0]);
      response.writeHead(200,{'Content-Type':route[1],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      response.end(request.method==='HEAD'?undefined:data);
    } catch {response.writeHead(500);response.end('API documentation asset unavailable');}
  });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const port=Number(process.env.API_DOCS_PORT??4400);
  if(!Number.isInteger(port)||port<1||port>65535) throw new Error('API_DOCS_PORT must be 1..65535');
  documentationServer().listen(port,'127.0.0.1',()=>console.log(`Swagger UI: http://127.0.0.1:${port}`));
}
