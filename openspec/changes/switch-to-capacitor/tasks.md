# 작업

## 구현 (2026-11-28 완료)

- [x] Capacitor 8.6 설치, `capacitor.config.ts`, `app/android/` 생성
- [x] 앱 로그인 복귀(맞춤 탭 + 커스텀 스킴 + 코드 교환), 맞춤 탭 닫힘 처리
- [x] 초대 링크 주소를 배포 사이트 기준으로, `/join` App Links
- [x] 앱에서 서비스 워커 끄기, 상태 표시줄 겹침 해결, 위치 권한, 아이콘·시작 화면
- [x] release 서명 설정(`keystore.properties`), `npm run build:android`

## 검증

- [x] 단위 테스트 1033개 통과, lint 통과, 운영 빌드 통과
- [x] `assembleDebug`·`bundleRelease` 통과(JDK 21)
- [x] 에뮬레이터(API 36): 로그인 화면 표시, 맞춤 탭 열림과 복귀 주소 전달 확인
- [x] 에뮬레이터: `server.url`로 배포 사이트를 불러와 로그인 화면 표시
- [ ] 실기기: 구글·카카오 로그인 완료, 지도, 초대 링크 앱 열기, 지도 앱 링크, 영수증 사진, 위치 권한
- [ ] 비공개 테스트 트랙 업로드와 테스터 집계 확인

## 사용자 작업

[docs/CAPACITOR.md](../../../docs/CAPACITOR.md)의 '사용자 할 일' 1~9번.
