# API 명세와 자동 검사

기계 판독 원본은 [openapi.yaml](openapi.yaml)이다. OpenAPI 3.1로 Edge Function 4개와 마이그레이션 기준 authenticated 실행 가능 RPC 19개를 정리한다(2026-09-30). 실제 서버 배포 여부와는 별개다.

## Swagger UI 열기

저장소 루트에서 실행한다.

```powershell
npm ci
npm ci --prefix app
npm run api:docs
```

[Swagger UI 열기](http://127.0.0.1:4400). 종료는 Ctrl+C다. 포트 변경은 PowerShell에서 `$env:API_DOCS_PORT = '4401'`로 지정한다. 제품 앱 4200·테스트 앱 4300과 별도 서버다. npm에서 설치한 로컬 Swagger 자산만 사용하며 외부 validator와 Try it out은 끈다. 소스 YAML 수정 후 새로고침하면 반영된다.

## 검사

```powershell
npm run api:check
npm run api:test
npm run lint
```

- `api:check`: YAML 중복 키·OpenAPI 3.1 문법·내부 참조, RPC/Edge 목록 양방향 비교, RPC 오버로드 서명 비교.
- `api:test`: 실제 마이그레이션을 복사한 임시 fixture에서 API 추가·삭제·명세 누락을 확인하고, 권한 수명·훅·문서 서버를 검증한다.
- `lint`: 기존 경계·대비·페이지 폭 검사 후 `api:check`를 실행한다. 검사 스크립트 경로를 기준으로 저장소를 찾으므로 `app/`에서 실행해도 같은 명세를 읽는다.

## 검사 대상과 한계

마이그레이션 파일명을 정렬해 PostgreSQL AST를 순서대로 읽는다. CREATE OR REPLACE는 기존 권한을 유지하고 DROP은 제거하며, 함수별·스키마 전체 GRANT/REVOKE와 전역 기본 함수 권한을 반영한다. `public` 스키마에서 명시적 authenticated EXECUTE 또는 PUBLIC 기본 EXECUTE가 있는 함수를 대상으로 한다. `owns_trip`·`ledger_guard` 등 보조 함수도 이 기준에 포함되며 서비스 전용·트리거 함수는 제외한다.

`x-rpc-signatures`는 PostgreSQL 정규 타입 이름을 사용한다(예: integer → int4). 오버로드는 동일 경로의 서명 목록에 함께 기록한다. `_shared` 등 밑줄·점으로 시작하는 공용 폴더는 Edge API가 아니며, 다른 함수 폴더에는 `index.ts`가 있어야 한다.

권한 해석을 바꿀 수 있는 동적 DO, 역할 상속, 스키마 권한 변경, 역할·스키마별 기본 권한, CASCADE 삭제 등 지원하지 않는 SQL은 명시적으로 실패한다. 해당 SQL을 도입할 때 검사와 테스트를 함께 확장한다. 저장소 밖에서 설정한 DB 권한·노출 스키마는 자동으로 알 수 없다.

**중첩 JSON 필드나 응답 동작이 바뀌었는지까지 자동 증명하지 않는다.** 현재 강제 검사는 API 목록·서명과 명세 자체의 유효성이다. 같은 이름·서명의 내부 계약 변경은 개발자가 명세를 검토해야 한다. Claude 훅이 이를 알린다.

## 계약 작성 규칙

- Edge 요청·응답·HTTP 상태는 `supabase/functions/*/handler.ts`, 채팅 내용은 `ai-chat/contract.ts`를 따른다.
- RPC 인자·반환 타입·업무 오류는 누적 SQL을 따른다. 중첩 JSON 송신 모델은 `Trip`, `Expense` 등 앱 모델을 참조하며 SQL 기본값과 구분한다.
- `P0409`는 SQLSTATE 충돌 코드다. HTTP 409를 뜻하지 않는다. 원격 게이트웨이에서 확인하지 않은 RPC 상태를 단정하지 않도록 오류는 `default`, void 성공은 `2XX`로 기록한다.
- AI의 `content`는 문자열이다. ai-plan/receipt-scan은 서버가 파싱하지 않는 모델 문자열을 반환하므로 항상 유효한 JSON이라는 보장을 추가하지 않는다.
- `.mcp.json`은 API 경로가 아니다. 관련 설정 변경은 [HARNESS.md](../HARNESS.md)에 반영한다.

## Claude 알림 훅

`.claude/settings.json`의 PostToolUse 훅은 Edit·Write·MultiEdit의 파일 경로를 검사한다. Bash·PowerShell 이후에는 추적 중 변경과 미추적 파일 목록을 Git으로 확인한다. 관련 경로가 있으면 Claude 문맥에 명세·DATABASE·HARNESS 갱신 알림을 추가한다. 파일 내용과 키는 읽거나 출력하지 않는다.

셸 훅은 현재 작업 트리 변경을 기준으로 하므로 이전 수정에도 반복 알림이 생길 수 있다. 이미 커밋된 셸 수정, 도구 밖의 변경, Claude가 훅을 비활성화한 경우까지 보장하지 않는다. 직접 Edit/Write 알림과 `lint` 검사를 함께 사용한다. 기존 Claude 세션에서는 `/hooks`에서 프로젝트 훅을 확인하거나 세션을 다시 시작한다.

## 근거

- [OpenAPI 3.1](https://spec.openapis.org/oas/v3.1.0)
- [Swagger UI 설정](https://swagger.io/docs/open-source-tools/swagger-ui/usage/configuration/)
- [Claude Code 훅](https://code.claude.com/docs/en/hooks)
- [PostgREST 오류](https://postgrest.org/en/v14/references/errors.html)
- [PostgreSQL 파서](https://github.com/constructive-io/pgsql-parser)
