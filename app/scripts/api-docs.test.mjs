import test from 'node:test';
import assert from 'node:assert/strict';
import { extractRpcs, compareInventory, edgeFunctions } from './api-docs/inventory.mjs';
import { reminderFor } from '../../.claude/hooks/api-docs-reminder.mjs';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, cpSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { checkApiDocs } from './check-api-docs.mjs';
import YAML from 'yaml';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { documentationServer } from './serve-api-docs.mjs';

const create = (name='f', type='text') => `create function public.${name}(p ${type}) returns text language sql as $$select 'grant execute on function fake() to authenticated;';$$;`;
test('default PUBLIC execute and explicit grants count; service-only does not', async () => {
  const rows = await extractRpcs([create()+create('secret')+'revoke all on function secret(text) from public, anon, authenticated; grant execute on function secret(text) to service_role;']);
  assert.deepEqual(rows.map(r=>r.signature), ['public.f(text)']);
});
test('replace preserves revoke, later grant restores, drop removes', async () => {
  const rows = await extractRpcs([create()+'revoke execute on function f(text) from public;', create().replace('create function','create or replace function'), 'grant execute on function f(text) to authenticated;', create('gone')+'drop function gone(text);']);
  assert.deepEqual(rows.map(r=>r.signature), ['public.f(text)']);
  assert.equal((await extractRpcs([create()+'revoke execute on function f(text) from public;',create().replace('create function','create or replace function')])).length,0);
});
test('comments, function bodies and service-only functions are not endpoints', async () => {
  assert.equal((await extractRpcs(['-- create function ghost() returns void;\n'+create()])).length,1);
});
test('overloads and quoted names remain distinct', async () => {
  const rows=await extractRpcs([create('f','text')+create('f','integer')+create('"Mixed"')]);
  assert.deepEqual(rows.map(r=>r.signature).sort(),['public.Mixed(text)','public.f(int4)','public.f(text)'].sort());
});
test('schema-wide revoke and grant reflect final state', async () => {
  const rows=await extractRpcs([create()+'revoke all on all functions in schema public from public; grant execute on all functions in schema public to authenticated;']);
  assert.equal(rows.length,1);
});
test('global default privileges apply to future functions only', async () => {
  const rows=await extractRpcs([create('before')+'alter default privileges revoke execute on functions from public;'+create('after')]);
  assert.deepEqual(rows.map(r=>r.name),['before']);
});
test('unsupported role defaults and dynamic SQL fail visibly', async () => {
  await assert.rejects(extractRpcs(['alter default privileges for role custom grant execute on functions to authenticated;']),/지원하지|unsupported/i);
  await assert.rejects(extractRpcs([`do $$begin execute 'create function f() returns void'; end$$;`]),/지원하지|unsupported/i);
});
test('unmodeled cascade and schema privileges fail instead of keeping stale APIs', async () => {
  await assert.rejects(extractRpcs(["create type public.mood as enum ('ok');"+create('f','public.mood')+'drop type public.mood cascade;']),/지원하지/);
  await assert.rejects(extractRpcs([create()+'revoke usage on schema public from public, authenticated;']),/지원하지/);
});
test('trigger and event-trigger functions are not HTTP RPC endpoints', async () => {
  const rows=await extractRpcs(["create function audit() returns trigger language plpgsql as $$begin return new; end$$; create function event_audit() returns event_trigger language plpgsql as $$begin end$$;"]);
  assert.deepEqual(rows,[]);
});
test('RPC and Edge paths compared in both directions; signatures checked', () => {
  const inventory={rpcs:[{name:'f',signature:'public.f(text)'}],edges:['ai-chat']};
  const doc={paths:{'/rest/v1/rpc/f':{post:{'x-rpc-signatures':['public.f(text)']}},'/functions/v1/ai-chat':{post:{}}}};
  assert.deepEqual(compareInventory(inventory,doc),[]);
  const broken=structuredClone(doc); delete broken.paths['/functions/v1/ai-chat']; broken.paths['/functions/v1/gone']={post:{}};
  assert.match(compareInventory(inventory,broken).join('\n'),/ai-chat/);
  assert.match(compareInventory(inventory,broken).join('\n'),/gone/);
  broken.paths['/rest/v1/rpc/f'].post['x-rpc-signatures']=['public.f(integer)'];
  assert.match(compareInventory(inventory,broken).join('\n'),/signature/);
  delete broken.paths['/rest/v1/rpc/f'];
  assert.match(compareInventory(inventory,broken).join('\n'),/누락.*rpc\/f/);
});
test('Edge inventory excludes shared directories but rejects a new folder without entrypoint', () => {
  const root=mkdtempSync(join(tmpdir(),'api-docs-'));
  try {
    for(const name of ['_shared','ai-chat']) mkdirSync(join(root,name));
    writeFileSync(join(root,'ai-chat','index.ts'),'');
    assert.deepEqual(edgeFunctions(root),['ai-chat']);
    mkdirSync(join(root,'new-api'));
    assert.throws(()=>edgeFunctions(root),/index.ts/);
    rmSync(join(root,'new-api'),{recursive:true}); rmSync(join(root,'ai-chat'),{recursive:true});
    assert.deepEqual(edgeFunctions(root),[]);
  } finally {rmSync(root,{recursive:true,force:true});}
});
test('hook detects repo paths, Windows paths and MCP without printing content', () => {
  const root='C:/projects/travel';
  for(const path of ['supabase/migrations/new.sql','C:\\projects\\travel\\supabase\\functions\\ai-chat\\handler.ts','.mcp.json']) {
    const result=reminderFor({tool_name:'Edit',tool_input:{file_path:path}},root);
    assert.match(result.hookSpecificOutput.additionalContext,/openapi.yaml/);
    assert.equal(result.hookSpecificOutput.hookEventName,'PostToolUse');
  }
  assert.equal(reminderFor({tool_name:'Write',tool_input:{file_path:'app/a.ts'}},root),null);
  assert.equal(reminderFor({tool_name:'Edit',tool_input:{file_path:'C:/elsewhere/supabase/functions/a.ts'}},root),null);
  assert.equal(reminderFor({tool_name:'Edit',tool_input:{file_path:'../other/.mcp.json'}},root),null);
  assert.ok(reminderFor({tool_name:'Bash'},root,['supabase/functions/deleted/index.ts']));
});
test('docs server serves local UI/spec/assets and rejects filesystem exposure and writes', async () => {
  const server=documentationServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${server.address().port}`;
  try {
    assert.match(await (await fetch(base+'/')).text(),/swagger-ui/);
    assert.match(await (await fetch(base+'/openapi.yaml')).text(),/openapi: 3.1.0/);
    assert.equal((await fetch(base+'/swagger-ui-bundle.js')).status,200);
    assert.equal((await fetch(base+'/.mcp.json')).status,404);
    assert.equal((await fetch(base+'/%2e%2e/package.json')).status,404);
    assert.equal((await fetch(base+'/',{method:'POST'})).status,405);
  } finally { await new Promise(resolve=>server.close(resolve)); }
});
test('real repository spec validates; missing/stale RPC and Edge mutations fail', async () => {
  const source=fileURLToPath(new URL('../..',import.meta.url));
  const root=mkdtempSync(join(tmpdir(),'api-contract-'));
  try {
    cpSync(join(source,'supabase'),join(root,'supabase'),{recursive:true});
    cpSync(join(source,'docs/api'),join(root,'docs/api'),{recursive:true});
    assert.equal((await checkApiDocs(root)).edges,4);
    const file=join(root,'docs/api/openapi.yaml');
    const raw=readFileSync(file,'utf8');
    assert.match(raw,/여행/); assert.doesNotMatch(raw,/\?\?/);
    const doc=YAML.parse(raw);
    delete doc.paths['/functions/v1/ai-chat'];
    writeFileSync(file,YAML.stringify(doc));
    await assert.rejects(checkApiDocs(root),/누락.*ai-chat/);
    writeFileSync(file,raw);
    const extra=join(root,'supabase/migrations/99999999999999_fixture.sql');
    writeFileSync(extra,create('new_endpoint'));
    await assert.rejects(checkApiDocs(root),/누락.*new_endpoint/);
    writeFileSync(extra,'drop function public.save_trip(jsonb, integer);');
    await assert.rejects(checkApiDocs(root),/구현에 없는.*save_trip/);
    rmSync(extra);
    rmSync(join(root,'supabase/functions/ai-chat'),{recursive:true});
    await assert.rejects(checkApiDocs(root),/구현에 없는.*ai-chat/);
    mkdirSync(join(root,'supabase/functions/new-edge'));
    writeFileSync(join(root,'supabase/functions/new-edge/index.ts'),'');
    await assert.rejects(checkApiDocs(root),/누락.*new-edge/);
  } finally {rmSync(root,{recursive:true,force:true});}
});
test('hook executable reads stdin and emits only valid additionalContext JSON', () => {
  const hook=fileURLToPath(new URL('../../.claude/hooks/api-docs-reminder.mjs',import.meta.url));
  const result=spawnSync(process.execPath,[hook],{input:JSON.stringify({tool_name:'Edit',tool_input:{file_path:'supabase/migrations/new.sql'}}),encoding:'utf8'});
  assert.equal(result.status,0); assert.equal(result.stderr,'');
  assert.match(JSON.parse(result.stdout).hookSpecificOutput.additionalContext,/HARNESS.md/);
});
