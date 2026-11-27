## Why

API 설명과 실제 Edge Function·DB RPC 목록이 어긋나도 기존 lint는 발견하지 못한다. 사용자가 승인한 명세·검사·Claude 알림 설계를 구현해 누락과 삭제 후 잔존을 자동 검출한다.

## What Changes

- OpenAPI 3.1 YAML에 소스에서 확인한 요청·응답·SQLSTATE 오류를 기록한다.
- 로컬 Swagger UI 서버로 명세를 제공한다.
- PostgreSQL AST로 누적 함수와 실행 권한을 추적하고 Edge 진입점과 함께 명세 경로를 양방향 비교한다. 기존 lint에 연결한다.
- Claude PostToolUse 훅으로 SQL·서버 함수·MCP 설정 변경 시 관련 문서 갱신을 알린다.
- 별도 worktree에서 CRLF로 작업하고 문서 목차·개발 기준을 갱신한다.

## Capabilities

### New Capabilities
- `api-documentation`: 기계 판독 API 계약, API 목록 검사, 문서 갱신 알림.

### Modified Capabilities

없음.

## Impact

개발 도구·문서·프로젝트 Claude 설정에 한정한다. 제품 API·DB 스키마·외부 배포는 변경하지 않는다.
