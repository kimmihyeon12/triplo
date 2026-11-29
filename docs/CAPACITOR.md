# Play 앱 Capacitor 전환과 남은 할 일

2026-11-28 사용자 결정으로 Play 스토어 앱을 TWA(배포 사이트를 Chrome으로 띄우는 방식)에서 Capacitor 앱으로 바꾼다. 비공개 테스트의 테스터 집계가 잘 되지 않는 것이 계기였다. 다만 Play Console은 TWA와 Capacitor를 구분하지 않고 같은 기준으로 테스터를 집계하므로, 전환만으로 집계 문제가 풀린다고 확인된 것은 아니다. 집계 확인은 아래 할 일로 따로 진행한다.

## 동작 방식

- **앱은 배포 사이트를 직접 연다**(`capacitor.config.ts`의 `server.url = https://triplo.pages.dev`). 그래서 웹에 배포하면 앱에도 바로 반영된다(같은 날 사용자 요청).
- 사이트를 열지 못하면 앱 안에 묶인 `offline.html`("인터넷에 연결되지 않았어요")을 보여 준다.
- **AAB를 다시 올려야 하는 경우**는 네이티브 쪽이 바뀔 때뿐이다: Capacitor 플러그인 추가, `AndroidManifest.xml`·권한·아이콘 변경, Capacitor 버전 업그레이드. 이때는 `build.gradle`의 `versionCode`를 올려 다시 빌드한다.
- 웹 코드가 앱에 없는 플러그인을 부르면 오래된 앱에서는 동작하지 않는다. 새 플러그인을 쓰는 코드는 앱을 먼저 갱신한 뒤 배포하거나, 플러그인이 없을 때를 처리한다.
- 패키지 이름은 TWA와 같은 `dev.pages.triplo.twa`다. 같은 Play 앱을 이어서 갱신하므로 비공개 테스트 트랙과 테스터 목록이 유지된다.
- 앱 안에서는 서비스 워커를 켜지 않는다. 그래서 앱에서는 웹 푸시 알림이 오지 않는다.
- 로컬 빌드를 앱에 넣어 시험할 때는 `CAP_LOCAL=1 npm run build:android`로 동기화한다. 이때 앱 주소는 `https://localhost`이며 카카오 지도는 이 도메인을 등록해야 동작한다.

## 구현한 것 (2026-11-28)

| 항목 | 위치 |
| --- | --- |
| Capacitor 8.6 설치, 설정, Android 프로젝트 | `app/package.json`, `app/capacitor.config.ts`, `app/android/` |
| 소셜 로그인: 앱에서는 Chrome 맞춤 탭으로 열고 `dev.pages.triplo.twa://auth/callback`으로 돌아와 세션을 만든다. 맞춤 탭을 그냥 닫으면 버튼을 다시 쓸 수 있다 | `auth-store.ts`, `AndroidManifest.xml` |
| 초대 링크를 `https://triplo.pages.dev` 기준으로 만들고 복사한다 | `core/native-app.ts`, `invite.ts`, `join.ts` |
| 앱이 설치된 기기에서 `https://triplo.pages.dev/join/…` 링크를 누르면 앱의 합류 화면이 열린다(App Links) | `core/native-links.ts`, `AndroidManifest.xml`, `public/.well-known/assetlinks.json` |
| 앱에서 서비스 워커를 끈다 | `app.config.ts` |
| 상단 바가 상태 표시줄과 겹치지 않게 하고, 상태 표시줄·제스처 막대 뒤를 흰색으로 칠한다 | `src/index.html`, `res/values/styles.xml` |
| 위치 권한, 트립플로 아이콘·시작 화면, 연결 실패 화면 | `AndroidManifest.xml`, `scripts/render-native-assets.mjs`, `app/resources/`, `public/offline.html` |
| release 서명 설정(`android/keystore.properties`가 있으면 그 키로 서명), `npm run build:android` | `android/app/build.gradle`, `android/keystore.properties.example`, `app/package.json` |

### 실제 검증 결과

- 단위 테스트 115개 파일, 1033개 통과. `npm run lint` 통과. 운영 빌드 통과. 첫 화면 번들은 2KB 늘었고, 600KB 예산 경고는 이전부터 있던 것이다.
- JDK 21로 `assembleDebug`·`bundleRelease` 통과(서명하지 않은 AAB).
- 에뮬레이터(API 36), 앱 안에 묶는 방식: 로그인 화면 표시, 구글 로그인 버튼으로 맞춤 탭이 열리고 복귀 주소가 전달되는 것을 확인했다.
- 에뮬레이터, 배포 사이트를 여는 방식: 앱이 `https://triplo.pages.dev`를 불러와 로그인 화면을 표시하는 것을 확인했다. 이때 배포된 사이트는 이번 변경 전 버전(v0.13.4)이었다.
- **확인하지 못한 것:** 실제 로그인 완료, 지도, 초대 링크로 앱 열기, 지도 앱 링크, 영수증 사진, 위치 권한, 실기기 속도.

## 사용자 할 일 (순서대로)

- [x] **1. 웹 배포.** 2026-11-29 v0.14.0으로 배포했다.
- [x] **2. Supabase 복귀 주소 등록.** 2026-11-29 `supabase/config.toml`의 `[auth]`에 원격과 같은 주소와 `dev.pages.triplo.twa://auth/callback`을 적고 `supabase config push`로 적용했다. 다시 비교한 결과 차이가 0건이다. 카카오 로그인은 Supabase 콜백을 거치므로 카카오 콘솔은 바꾸지 않는다.
- [ ] **3. 업로드 키 재설정 요청.** 기존 업로드 키는 2026-11-27 바탕화면 정리 때 `triplo-android` 폴더와 함께 지워져 휴지통에도 없다. 2026-11-29 새 업로드 키를 저장소 밖 `Desktop/project/keys/triplo/`에 만들었다(`upload.jks`, 비밀번호는 같은 폴더의 `README.txt`, SHA-256 `31:E2:A9:…:E3:8F`). 같은 파일을 Google Drive `내 드라이브/백업/트립플로-Play-업로드키/`에 백업했다(2026-11-29, 해시 일치 확인). Play Console > 앱 무결성 > 앱 서명 > **업로드 키 재설정 요청**에서 같은 폴더의 `upload_certificate.pem`을 올린다. 승인까지 보통 며칠 걸리며, 승인 전에는 새 키로 서명한 AAB를 받지 않는다. `assetlinks.json`의 업로드 키 지문은 이미 새 키로 바꿔 배포했다.
- [x] **4. 서명 설정 파일.** `app/android/keystore.properties`를 새 키로 만들었다(커밋하지 않음).
- [x] **5. versionCode.** 마지막 TWA 값을 확인할 수 없어 넉넉하게 100으로 올렸다(versionName 0.14.0). 업로드할 때 더 작다고 거부되면 Play Console > App bundle 탐색기의 값보다 크게 바꾼다.
- [x] **6. AAB 만들기.** 2026-11-29 새 키로 서명한 AAB를 만들었다. 다시 만들 때는 아래 명령을 쓴다.
  ```powershell
  cd app
  npm run build:android
  cd android
  $env:JAVA_HOME="C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot"
  .\gradlew bundleRelease
  ```
  결과: `app/android/app/build/outputs/bundle/release/app-release.aab`.
- [ ] **7. 비공개 테스트 트랙에 업로드.** 같은 앱의 비공개 테스트 트랙에 올린다. 위치 권한이 새로 들어갔으므로 Play Console이 위치 사용 목적을 물으면 "내 위치 주변 장소 찾기·방문 지도"로 답한다.
- [ ] **8. 실기기 확인.** Play에서 설치한 앱으로 구글·카카오 로그인, 지도·장소 검색, 메신저의 초대 링크로 앱 열기, 일정의 지도 앱 링크, 영수증 사진, 위치 권한, 뒤로 가기를 확인한다. 문제가 있으면 알려 주면 고친다.
- [ ] **9. 테스터 집계 확인.** 테스터마다 Play Console의 **웹 참여 링크**에서 "테스터 되기"를 눌렀는지, 참여 계정과 휴대폰 Play 스토어 계정이 같은지, Play 스토어에서 설치했는지, 14일 동안 참여를 유지했는지 확인한다.

## 이어서 할 수 있는 일 (아직 안 함)

- 앱 푸시 알림(Firebase 프로젝트와 `google-services.json` 필요, `@capacitor/push-notifications`와 서버 함수 `push-dispatch` FCM 발송).
- 다크 모드일 때 상태 표시줄·제스처 막대 색 바꾸기.
- `/install` 등 웹앱 설치 안내를 앱 사용자에게 숨기거나 Play 링크로 바꾸기, 사용법(`guide.ts`) 갱신.
- iOS 앱(Mac과 Apple 개발자 계정 필요, 웹사이트만 띄우는 앱은 App Store 심사에서 거절될 수 있음).
