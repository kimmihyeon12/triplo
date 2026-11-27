## Context

기존 lint는 경계·대비·페이지 폭을 검사한다. 함수는 여러 마이그레이션에서 CREATE OR REPLACE, GRANT, REVOKE로 갱신된다. 단순 함수 이름 검색으로 최종 공개 목록을 정할 수 없다. 상세 요구와 구현 승인은 사용자 요청에 있다.

## Goals / Non-Goals

**Goals:** 양방향 API 목록 검사, 읽을 수 있는 3.1 명세, 로컬 Swagger UI, 변경 알림, CRLF 유지.

**Non-Goals:** DB나 외부 API 호출, 운영 배포, 실제 응답과 모든 중첩 JSON 제약의 자동 동치 증명.

## Decisions

- 정규식 전용 추출 대신 pgsql-parser AST로 함수 식별자·인자·GRANT/REVOKE를 시간순 처리한다. PUBLIC 기본 EXECUTE도 포함한다. 앱이 사용하지 않는 호출 가능 보조 함수도 문서화한다.
- 함수 오버로드는 스키마·이름·인자 타입으로 구분한다. OpenAPI POST operation의 x-rpc-signatures에 대응시킨다. 해석하지 못한 권한·동적 DDL은 실패시켜 조용히 누락하지 않는다.
- YAML 파서와 OpenAPI validator로 문법·참조도 검사한다. 외부 참조는 허용하지 않아 lint가 네트워크에 의존하지 않는다.
- Swagger UI 배포 파일은 npm 개발 의존성으로 고정한다. 127.0.0.1 별도 문서 서버가 허용된 파일만 제공한다. 제품 앱 번들에 포함하지 않으며 외부 validator와 Try it out은 끈다.
- 훅은 기존 프로젝트 설정을 보존하며 PostToolUse의 Edit/Write/MultiEdit 경로와 Bash/PowerShell 이후 git 변경 목록을 검사한다. 파일 내용을 출력하지 않는다. 셸 경로 탐지는 알림 용도이며 lint가 최종 강제 검사다.
- 기존 develop 작업은 건드리지 않고 별도 worktree에서 실행한다. OpenSpec 작업표를 구현 계획으로 사용해 문서 절차를 중복하지 않는다.

## Risks / Trade-offs

- 외부에서 설정한 DB 기본 권한은 저장소만으로 알 수 없음 → 로컬 마이그레이션 기준임을 명시한다.
- 새로운 SQL 권한 패턴을 지원하지 못할 수 있음 → 명시적 오류와 회귀 테스트 후 확장한다.
- 훅은 Claude 도구 실행에 의존함 → 실제 CLI 활성화와 JSON 입출력 테스트를 구분한다.
- JSON 내부 필드 변경은 목록 비교만으로 검출 불가 → 훅으로 계약 재검토를 알리고 자동 검사의 한계를 문서화한다.
