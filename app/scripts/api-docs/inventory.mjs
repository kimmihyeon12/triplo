import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'pgsql-parser';

const strings = values => (values ?? []).map(v => v.String.sval);
const qualified = values => { const parts=strings(values); return parts.length===1?['public',parts[0]]:parts; };
const typeName = type => strings(type.names).filter(n=>n!=='pg_catalog').join('.')+(type.arrayBounds?'[]':'');
const signature = (name, types) => `${name.join('.')}(${types.join(',')})`;
const functionKind = kind => ['OBJECT_FUNCTION','OBJECT_ROUTINE'].includes(kind);
const executable = grant => !grant.privileges || grant.privileges.some(p=>p.AccessPriv.priv_name==='execute');
function roles(grant) {
  return grant.grantees.map(({RoleSpec:r})=>{
    if(r.roletype==='ROLESPEC_PUBLIC') return 'public';
    if(r.roletype==='ROLESPEC_CSTRING') return r.rolename;
    throw new Error('지원하지 않는 상대 역할: '+r.roletype);
  });
}
function changePrivileges(target, grant) {
  if(grant.grant_option) throw new Error('지원하지 않는 GRANT OPTION 권한 추적');
  for(const role of roles(grant)) grant.is_grant?target.add(role):target.delete(role);
}

/** Parse only top-level PostgreSQL DDL. Function bodies stay opaque strings. */
export async function extractRpcs(migrations) {
  const functions=new Map();
  const defaults=new Set(['public']);
  const targets = object => {
    const q=qualified(object.objname);
    if(object.args_unspecified) return [...functions.values()].filter(f=>f.schema===q[0]&&f.name===q[1]);
    const key=signature(q,(object.objargs??[]).map(a=>typeName(a.TypeName)));
    return functions.has(key)?[functions.get(key)]:[];
  };
  for(const sql of migrations) {
    const tree=await parse(sql);
    for(const {stmt} of tree.stmts??[]) {
      if(stmt.DropStmt?.behavior==='DROP_CASCADE') throw new Error('지원하지 않는 DROP CASCADE: 종속 함수 추적이 필요합니다.');
      if(stmt.GrantStmt?.objtype==='OBJECT_SCHEMA') throw new Error('지원하지 않는 스키마 권한 변경: USAGE 권한 추적이 필요합니다.');
      if(stmt.CreateFunctionStmt) {
        const node=stmt.CreateFunctionStmt;
        if(node.is_procedure) throw new Error('지원하지 않는 PROCEDURE: RPC 검사를 확장하세요.');
        const q=qualified(node.funcname);
        const args=(node.parameters??[]).map(p=>p.FunctionParameter).filter(p=>!['FUNC_PARAM_OUT','FUNC_PARAM_TABLE'].includes(p.mode));
        const key=signature(q,args.map(p=>typeName(p.argType)));
        const existing=functions.get(key);
        functions.set(key,{schema:q[0],name:q[1],signature:key,
          args:args.map(p=>({name:p.name,type:typeName(p.argType),optional:!!p.defexpr})),
          returns:typeName(node.returnType), grants:existing?.grants??new Set(defaults)});
      } else if(stmt.GrantStmt && functionKind(stmt.GrantStmt.objtype)) {
        const node=stmt.GrantStmt;
        if(!executable(node)) continue;
        const selected=node.targtype==='ACL_TARGET_ALL_IN_SCHEMA'
          ? [...functions.values()].filter(f=>strings(node.objects).includes(f.schema))
          : node.objects.flatMap(o=>{
            const matches=targets(o.ObjectWithArgs);
            if(!matches.length) throw new Error('권한 대상 함수를 찾지 못함: '+strings(o.ObjectWithArgs.objname).join('.'));
            return matches;
          });
        for(const f of selected) changePrivileges(f.grants,node);
      } else if(stmt.DropStmt && functionKind(stmt.DropStmt.removeType)) {
        if(stmt.DropStmt.behavior==='DROP_CASCADE') throw new Error('지원하지 않는 함수 DROP CASCADE: 의존 함수 추적 필요');
        for(const o of stmt.DropStmt.objects) for(const f of targets(o.ObjectWithArgs)) functions.delete(f.signature);
      } else if(stmt.AlterDefaultPrivilegesStmt && functionKind(stmt.AlterDefaultPrivilegesStmt.action.objtype)) {
        const node=stmt.AlterDefaultPrivilegesStmt;
        if(node.options?.length) throw new Error('지원하지 않는 역할·스키마별 DEFAULT PRIVILEGES');
        if(executable(node.action)) changePrivileges(defaults,node.action);
      } else if(stmt.DoStmt || stmt.GrantRoleStmt || stmt.DropOwnedStmt || stmt.ReassignOwnedStmt || stmt.AlterOwnerStmt
        || (stmt.RenameStmt && functionKind(stmt.RenameStmt.renameType))
        || (stmt.AlterObjectSchemaStmt && functionKind(stmt.AlterObjectSchemaStmt.objectType))
        || (stmt.DropStmt && stmt.DropStmt.removeType==='OBJECT_SCHEMA')) {
        throw new Error('지원하지 않는 동적 SQL·권한·함수 식별자 변경: '+Object.keys(stmt)[0]);
      } else if(stmt.VariableSetStmt && /search_path|role|session_authorization/i.test(stmt.VariableSetStmt.name??'')) {
        throw new Error('지원하지 않는 세션 스키마·역할 변경');
      }
    }
  }
  return [...functions.values()].filter(f=>f.schema==='public'&&!['trigger','event_trigger'].includes(f.returns)&&(f.grants.has('public')||f.grants.has('authenticated'))).sort((a,b)=>a.signature.localeCompare(b.signature));
}

export function edgeFunctions(root) {
  return readdirSync(root,{withFileTypes:true}).filter(e=>e.isDirectory()&&!e.name.startsWith('_')&&!e.name.startsWith('.')).map(e=>{
    if(!existsSync(join(root,e.name,'index.ts'))) throw new Error(`Edge Function ${e.name}: index.ts가 없습니다.`);
    return e.name;
  }).sort();
}

export function compareInventory({rpcs,edges},doc) {
  const expected=new Set([...rpcs.map(r=>`/rest/v1/rpc/${r.name}`),...edges.map(e=>`/functions/v1/${e}`)]);
  const paths=doc.paths??{}; const errors=[];
  for(const path of expected) if(!paths[path]?.post) errors.push(`명세 누락: POST ${path}`);
  for(const path of Object.keys(paths)) {
    if(!expected.has(path)) errors.push(`구현에 없는 명세 경로: ${path}`);
    for(const method of Object.keys(paths[path])) if(['get','put','delete','patch','head','options','trace'].includes(method)) errors.push(`검사 대상은 POST입니다: ${method} ${path}`);
  }
  for(const name of new Set(rpcs.map(r=>r.name))) {
    const actual=rpcs.filter(r=>r.name===name).map(r=>r.signature).sort();
    const declared=paths[`/rest/v1/rpc/${name}`]?.post?.['x-rpc-signatures'];
    if(!Array.isArray(declared)||JSON.stringify([...declared].sort())!==JSON.stringify(actual)) errors.push(`RPC signature 불일치: ${name} → ${actual.join(', ')}`);
  }
  return errors;
}
