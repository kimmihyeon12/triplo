import { readFileSync,readdirSync } from 'node:fs';
import { resolve,dirname,join } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import SwaggerParser from '@apidevtools/swagger-parser';
import { extractRpcs,edgeFunctions,compareInventory } from './api-docs/inventory.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
export async function checkApiDocs(root) {
  const file=join(root,'docs/api/openapi.yaml');
  const parsed=YAML.parseDocument(readFileSync(file,'utf8'),{uniqueKeys:true});
  if(parsed.errors.length) throw new Error(parsed.errors.map(e=>e.message).join('\n'));
  const doc=parsed.toJS();
  if(!/^3\.1\./.test(doc.openapi??'')) throw new Error('OpenAPI 3.1 명세가 필요합니다.');
  const refs=JSON.stringify(doc).matchAll(/"\$ref":"([^"]+)"/g);
  for(const [,ref] of refs) if(!ref.startsWith('#/')) throw new Error('외부 $ref는 지원하지 않습니다: '+ref);
  await SwaggerParser.validate(structuredClone(doc),{resolve:{external:false}});
  const dir=join(root,'supabase/migrations');
  const files=readdirSync(dir).filter(f=>f.endsWith('.sql')).sort();
  const rpcs=await extractRpcs(files.map(f=>readFileSync(join(dir,f),'utf8')));
  const edges=edgeFunctions(join(root,'supabase/functions'));
  const errors=compareInventory({rpcs,edges},doc);
  if(errors.length) throw new Error(errors.join('\n'));
  return {rpcs:rpcs.length,edges:edges.length,version:doc.openapi};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const result=await checkApiDocs(root);
    console.log(`API 명세 검사 통과: RPC ${result.rpcs}개 서명, Edge Function ${result.edges}개, OpenAPI ${result.version}`);
  } catch(error) {
    console.error('API 명세 검사 실패:\n'+error.message);
    process.exitCode=1;
  }
}
