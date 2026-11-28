import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Play 스토어 앱 설정. appId는 TWA로 Play Console에 올린 패키지 이름과 같아야
 * 같은 앱(비공개 테스트 기록 포함)을 이어서 갱신할 수 있다. 한 번 올리면 바꿀 수 없다.
 *
 * 앱은 배포 사이트를 직접 연다(server.url). 그래서 웹에 배포하면 앱에도 바로 반영된다.
 * 앱 안에 묶인 화면 파일은 사이트를 열지 못할 때 보여 줄 offline.html에만 쓴다.
 * 로컬 빌드를 앱에 넣어 시험할 때만 CAP_LOCAL=1로 sync한다(docs/CAPACITOR.md).
 */
const local = process.env['CAP_LOCAL'] === '1';

const config: CapacitorConfig = {
  appId: 'dev.pages.triplo.twa',
  appName: '트립플로',
  webDir: 'dist/travel-companion-app/browser',
  server: local
    ? undefined
    : {
        url: 'https://triplo.pages.dev',
        errorPath: 'offline.html',
      },
  android: {
    // 사용자 콘텐츠를 http로 섞어 읽지 않는다.
    allowMixedContent: false,
  },
};

export default config;
