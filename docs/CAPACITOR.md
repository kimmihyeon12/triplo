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
| 앱 안에서 안 되던 기존 기능 보완(2026-11-29): 지도 앱 버튼은 `intent://`를 WebView가 열지 못해 반응이 없었다. 앱에서는 지도 앱이 있으면 앱으로, 없으면 웹 지도로 연다. 일정 이미지 저장과 초대장 공유는 앱의 공유 시트로 넘긴다. 설치 안내 화면은 "이미 앱으로 보고 있어요"로, 알림 설정은 "앱 알림은 준비 중"으로 안내한다 | `core/native-actions.ts`, `map-link.ts`, `itinerary-export`, `invite`, `install`, `notification-settings`, `AndroidManifest.xml`(`<queries>`), 플러그인 `@capacitor/share`·`filesystem`·`app-launcher` |

### 실제 검증 결과

- 단위 테스트 115개 파일, 1033개 통과. `npm run lint` 통과. 운영 빌드 통과. 첫 화면 번들은 2KB 늘었고, 600KB 예산 경고는 이전부터 있던 것이다.
- JDK 21로 `assembleDebug`·`bundleRelease` 통과(서명하지 않은 AAB).
- 에뮬레이터(API 36), 앱 안에 묶는 방식: 로그인 화면 표시, 구글 로그인 버튼으로 맞춤 탭이 열리고 복귀 주소가 전달되는 것을 확인했다.
- 에뮬레이터, 배포 사이트를 여는 방식: 앱이 `https://triplo.pages.dev`를 불러와 로그인 화면을 표시하는 것을 확인했다. 이때 배포된 사이트는 이번 변경 전 버전(v0.13.4)이었다.
- 2026-11-29 에뮬레이터(API 36), 테스트 빌드(`ng build --configuration test` + `CAP_LOCAL=1`)를 앱에 넣고 WebView 개발자 도구로 조작: 플러그인 세 개 인식, 일정 화면 표시, 네이버 지도 버튼을 누르면 지도 앱이 없는 기기에서 Chrome으로 웹 지도가 열림, 초대 링크가 `https://triplo.pages.dev/join/…`으로 만들어지고 공유하기가 공유 시트를 열며 링크 복사 성공, 일정 이미지 저장이 이미지를 만들어 공유 시트로 넘김. 앱 안 설치·알림 안내는 `e2e/native-app.spec.ts`로 확인했다.
- 앱을 처음 열 때 기존 TWA 사용자는 한 번 다시 로그인해야 한다. TWA는 Chrome 저장소를 썼고 앱은 자기 저장소를 쓴다. 여행·가계부는 서버에 있어 그대로이며, 다크 모드처럼 기기에만 둔 설정은 처음 값으로 돌아간다.
- 2026-11-29 에뮬레이터(API 36), 배포 사이트를 여는 개발용 빌드를 실제 계정으로 확인: 구글 로그인 완료 후 실제 여행 목록 표시, 카카오 로그인 버튼 활성, 카카오 지도 표시, 카카오맵 버튼이 앱 없는 기기에서 카카오 웹 지도로 연결, 일정 이미지가 공유 시트로 넘어감, 초대 화면 열림(실제 계정이라 새 링크는 만들지 않음. 새 링크를 만들면 앞 링크가 무효가 된다), `https://triplo.pages.dev/join/…` 주소를 앱이 받아 합류 화면을 엶, 큰 지도에서 현재 위치 표시, 영수증 사진 고르기에서 사진 선택 화면이 열림, 설치·알림 안내 문구. 개발용 빌드는 디버그 키로 서명돼 App Links 확인은 실패로 나오며 Play 서명 앱에서 다시 확인해야 한다.
- 에뮬레이터는 위치 신호를 보낼 때만 GPS 위치를 내므로 현재 위치 버튼이 시간 초과로 실패할 수 있다. `adb emu geo fix`를 보내면서 확인한다.
- 같은 날 시작 화면을 브랜드 색이 화면 전체를 채우고 흰 로고만 보이게 바꿨고, 웹 화면을 불러올 때까지(최대 4초) 유지한다. 화면 끝을 당겼을 때 늘어나는 효과는 WebView에서 껐다(`MainActivity.java`). 웹의 `overscroll-behavior`로는 이 효과가 꺼지지 않았다.
- 2026-11-30 에뮬레이터에 네이버 지도·카카오맵을 Play에서 설치하고 확인: 업로드 키로 서명한 release APK에서 `pm get-app-links` 결과가 `verified`이고, 앱을 지정하지 않고 `https://triplo.pages.dev/join/…`을 열면 앱이 바로 합류 화면을 엶. 네이버 지도 버튼은 `nmap://search?query=…`로 네이버 지도 앱을, 카카오맵 버튼은 `kakaomap://search?q=…`로 카카오맵 앱을 엶. 영수증 사진을 골라 읽기를 누르면 항목 두 개(이름·금액·날짜)를 정확히 읽음(저장하지 않고 닫음). 초대 링크가 없던 여행에서 링크를 만들고 공유하기를 누르면 공유 시트에 링크가 넘어감(시험 뒤 링크 취소).
- 같은 날 카카오맵 앱은 '이름 + 도로명 주소 전체'로는 결과가 없고 '이름 + 시·군·구'로는 찾는 것을 확인해 카카오 검색어를 `kakaoQuery`로 바꿨다. 네이버는 주소 전체로도 찾아 그대로 둔다. 새로 설치한 앱의 첫 실행은 사이트를 4초 넘게 불러와 시작 화면 뒤에 흰 화면이 보여, 시작 화면 유지 한도를 8초로 늘렸다.
- **확인하지 못한 것:** 카카오 로그인 완료(카카오 계정 필요), 실기기 속도. 네이버 지도 앱은 에뮬레이터에서 첫 동의 화면을 불러오지 못해 검색 결과까지는 보지 못했다(앱이 열리고 검색어가 넘어간 것은 확인).

## 사용자 할 일 (순서대로)

- [x] **1. 웹 배포.** 2026-11-29 v0.14.0으로 배포했다.
- [x] **2. Supabase 복귀 주소 등록.** 2026-11-29 `supabase/config.toml`의 `[auth]`에 원격과 같은 주소와 `dev.pages.triplo.twa://auth/callback`을 적고 `supabase config push`로 적용했다. 다시 비교한 결과 차이가 0건이다. 카카오 로그인은 Supabase 콜백을 거치므로 카카오 콘솔은 바꾸지 않는다.
- [ ] **3. 업로드 키 재설정 요청.** 2026-12-04 사용자가 Play Console에서 요청했다고 알려 왔다. 승인되면 체크한다. 기존 업로드 키는 2026-11-27 바탕화면 정리 때 `triplo-android` 폴더와 함께 지워져 휴지통에도 없다. 2026-11-29 새 업로드 키를 저장소 밖 `Desktop/project/keys/triplo/`에 만들었다(`upload.jks`, 비밀번호는 같은 폴더의 `README.txt`, SHA-256 `31:E2:A9:…:E3:8F`). 같은 파일을 Google Drive `내 드라이브/백업/트립플로-Play-업로드키/`에 백업했다(2026-11-29, 해시 일치 확인). Play Console > 앱 무결성 > 앱 서명 > **업로드 키 재설정 요청**에서 같은 폴더의 `upload_certificate.pem`을 올린다. 승인까지 보통 며칠 걸리며, 승인 전에는 새 키로 서명한 AAB를 받지 않는다. `assetlinks.json`의 업로드 키 지문은 이미 새 키로 바꿔 배포했다.
- [x] **4. 서명 설정 파일.** `app/android/keystore.properties`를 새 키로 만들었다(커밋하지 않음).
- [x] **5. versionCode.** 2026-12-04 사용자가 Play Console에서 마지막 TWA 값이 2임을 확인해 3으로 맞추고 AAB를 다시 만들었다(versionName 0.14.0, 새 업로드 키 지문 일치 확인). 처음에는 값을 몰라 100으로 두었었다.
- [x] **6. AAB 만들기.** 2026-11-29 위 보완을 넣어 새 키로 서명한 AAB를 다시 만들었다. 다시 만들 때는 아래 명령을 쓴다.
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
