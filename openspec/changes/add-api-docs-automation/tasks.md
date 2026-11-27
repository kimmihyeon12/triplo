## 1. 검사와 명세

- [x] 1.1 SQL 권한 수명·누락·잔존·주석·오버로드·Edge 추가/삭제 실패 테스트를 먼저 작성하고 실패 확인
- [x] 1.2 AST 기반 목록 추출과 양방향 검사, YAML·OpenAPI 검증 구현
- [x] 1.3 소스 기반 요청·응답·오류 명세 작성 및 전체 목록 통과 확인

## 2. UI와 알림

- [x] 2.1 Swagger UI 로컬 서버와 실행 명령 추가, 브라우저 표시 확인
- [x] 2.2 프로젝트 훅·경로 필터 구현, 관련/무관/Windows 경로와 JSON 입출력 테스트
- [x] 2.3 lint 연결과 문서 목차·기획안·개발 안내·HARNESS 갱신

## 3. 검증

- [x] 3.1 도구 테스트·lint·OpenSpec strict·CRLF·diff 검사
- [x] 3.2 별도 리뷰와 지적 수정, 검증 결과 기록

## 검증 기록 (2026-09-30)

- `npm run api:test`: 15개 통과. 처음에는 구현 파일 부재로 실패했고, 리뷰에서 찾은 CASCADE·트리거 예외도 실패 재현 후 수정했다.
- 실제 마이그레이션·명세를 임시 폴더에 복사해 RPC 추가/삭제·Edge 추가/삭제·명세 누락 시 실패를 확인했다.
- `npm run lint`: 경계·순환 214모듈, 대비 9조합, 페이지 폭, OpenAPI 3.1·RPC 19개·Edge 4개 통과.
- `openspec validate --all --strict`: 10개 통과. 기존 playful-chat-suggestions의 archive 관련 INFO는 별도 기존 상태다.
- Playwright CLI로 별도 문서 서버 4400에서 Swagger UI 23개 operation, 한글 표시, 명세 오류 0, 실행 버튼 비활성, 외부 validator 비활성을 확인했다. 캡처는 무시되는 `output/playwright/api-docs.png`에 있다.
- `.claude/settings.json`에 적힌 Git Bash 명령을 직접 실행해 stdin → additionalContext JSON 출력을 확인했다. 관련·무관·Windows·외부 경로 필터도 테스트했다.
- 변경 텍스트 24개 CRLF 검사 및 `git diff --check` 통과. `.gitattributes`로 해당 파일의 작업 트리 CRLF를 유지한다.
- 별도 리뷰에서 발견한 한글 인코딩, 간접 CASCADE 삭제, 스키마 권한, 트리거 함수 분류를 수정했고 후속 리뷰에서 중요 잔여 문제 없음.

## 미검증·범위 밖

- 실제 Claude 세션의 훅 등록·자동 실행은 미검증. 설정 명령·입출력은 검증했다.
- 원격 API·DB·배포는 변경하거나 검증하지 않았다. 제품 빌드·전체 제품 테스트는 실행하지 않았다(개발 도구·문서 변경).
- develop 작업 폴더에 합치지 않았다. 별도 worktree의 변경이다.
