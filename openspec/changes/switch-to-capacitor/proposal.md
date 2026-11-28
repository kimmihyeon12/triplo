# Play 앱을 Capacitor로 전환

2026-11-28 사용자 결정. Play 비공개 테스트의 테스터 집계가 잘 되지 않아 TWA 대신 Capacitor 앱으로 바꾼다. 집계 기준은 앱 방식과 무관할 수 있으므로 테스터 참여 상태 점검을 함께 진행한다.

## 범위

- 패키지 이름 `dev.pages.triplo.twa`를 유지해 같은 Play 앱과 비공개 테스트 트랙을 이어서 쓴다.
- 앱은 배포 사이트(`https://triplo.pages.dev`)를 직접 연다(`server.url`). 웹 배포가 앱에 바로 반영되며, AAB는 네이티브 변경 때만 다시 올린다. 연결 실패 시 앱 안의 `offline.html`을 보여 준다.
- 소셜 로그인은 Chrome 맞춤 탭으로 열고 `dev.pages.triplo.twa://auth/callback`으로 돌아와 PKCE 코드를 세션으로 바꾼다.
- 다른 사람에게 보내는 링크(초대 링크)는 항상 `https://triplo.pages.dev`를 쓴다(로컬 묶음 시험 시 앱 주소는 `https://localhost`).
- 초대 링크(`/join`)는 App Links로 앱에서 연다.
- 앱에서는 서비스 워커를 켜지 않는다.

## 범위 밖

- 앱 푸시 알림(FCM), 다크 모드 시스템 막대 색, 라이브 업데이트, iOS 앱.

상세 결정·검증·사용자 할 일은 [docs/CAPACITOR.md](../../../docs/CAPACITOR.md).
