import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function relevant(file,root) {
  const paths=/^[A-Za-z]:[\\/]/.test(root)?path.win32:path;
  const rel=paths.relative(paths.resolve(root),paths.resolve(root,file)).replaceAll('\\','/');
  return rel==='.mcp.json'||rel.startsWith('supabase/migrations/')||rel.startsWith('supabase/functions/');
}
export function reminderFor(input,root,changed=[]) {
  const files=['Bash','PowerShell'].includes(input.tool_name)?changed:
    [input.tool_input?.file_path,...(input.tool_input?.edits??[]).map(e=>e.file_path)].filter(f=>typeof f==='string');
  if(!files.some(f=>relevant(f,root))) return null;
  return {hookSpecificOutput:{hookEventName:'PostToolUse',additionalContext:
    'API/DB/연동 설정 변경을 확인하세요. docs/api/openapi.yaml, docs/architecture/DATABASE.md, docs/HARNESS.md를 실제 변경에 맞게 함께 검토·갱신하고 npm run api:check를 실행하세요. .mcp.json은 API 명세 대상이 아니므로 HARNESS.md 연동 안내를 갱신하세요. 비밀 키나 설정 값을 문서에 복사하지 마세요.'}};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    let raw=''; for await(const chunk of process.stdin) raw+=chunk;
    const input=JSON.parse(raw);
    const root=process.env.CLAUDE_PROJECT_DIR||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
    let changed=[];
    if(['Bash','PowerShell'].includes(input.tool_name)) {
      // Includes staged/unstaged deletions and untracked files. No file contents are read.
      const run=args=>execFileSync('git',args,{cwd:root,encoding:'utf8',windowsHide:true}).split('\0').filter(Boolean);
      changed=[...run(['diff','--name-only','-z','HEAD','--','supabase/migrations','supabase/functions','.mcp.json']),
        ...run(['ls-files','--others','--exclude-standard','-z','--','supabase/migrations','supabase/functions','.mcp.json'])];
    }
    const result=reminderFor(input,root,changed);
    if(result) process.stdout.write(JSON.stringify(result));
  } catch { process.stderr.write('API 문서 알림 훅 입력을 처리하지 못했습니다. npm run api:check로 확인하세요.\n'); }
}
