## ADDED Requirements

### Requirement: Source-grounded API contract
시스템은 SHALL OpenAPI 3.1 명세에 배포 가능한 Edge Function과 마이그레이션 기준 authenticated 실행 가능 RPC를 요청·응답·오류와 함께 기록한다.

#### Scenario: Browse API contract
- **WHEN** 개발자가 문서 서버 명령을 실행한다
- **THEN** Swagger UI에서 로컬 명세를 읽으며 제품 서버나 원격 API를 호출하지 않는다

### Requirement: Bidirectional inventory validation
시스템은 SHALL npm run lint에서 최종 RPC 권한·Edge 진입점과 명세 경로를 양방향 대조한다.

#### Scenario: Missing or stale endpoint
- **WHEN** API가 추가·삭제되었으나 명세에 반영되지 않는다
- **THEN** 검사 종료 코드는 0이 아니며 누락·잔존 경로를 알린다

#### Scenario: Grant lifecycle
- **WHEN** 함수가 교체·삭제되거나 실행 권한이 회수된다
- **THEN** 최종 누적 상태로 검사하고 주석·함수 본문 속 SQL은 최상위 선언으로 세지 않는다

### Requirement: Documentation reminder
시스템은 SHALL Claude 프로젝트 훅에서 SQL·서버 함수·MCP 설정 변경 후 관련 문서 갱신 알림을 제공한다.

#### Scenario: Relevant file edited
- **WHEN** supabase/migrations, supabase/functions 또는 루트 .mcp.json이 수정된다
- **THEN** openapi.yaml, DATABASE.md, HARNESS.md 검토 알림을 추가하고 MCP 설정이 API 명세 대상은 아님을 구분한다

#### Scenario: Unrelated file edited
- **WHEN** 다른 일반 소스 파일만 Edit 또는 Write로 수정된다
- **THEN** 문서 알림은 추가하지 않는다
