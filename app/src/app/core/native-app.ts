/**
 * Play 스토어 앱(Capacitor) 안에서 실행 중인지와 앱 전용 주소를 한곳에 둔다.
 * 앱은 화면 파일을 기기 안(https://localhost)에서 열므로 location.origin을
 * 남에게 보내는 주소나 로그인 복귀 주소로 쓰면 안 된다(docs/CAPACITOR.md).
 */

/** 배포 사이트 주소. 초대 링크처럼 다른 사람이 여는 주소의 기준이다. */
export const PUBLIC_ORIGIN = 'https://triplo.pages.dev';

/** 소셜 로그인 뒤 앱으로 돌아오는 주소. AndroidManifest의 intent-filter와 같아야 한다. */
export const NATIVE_AUTH_CALLBACK = 'dev.pages.triplo.twa://auth/callback';

/**
 * 앱의 WebView는 페이지보다 먼저 `window.Capacitor`를 넣어 둔다. @capacitor/core를
 * 정적으로 가져오면 웹 첫 화면 번들이 10KB 늘어나므로 주입된 값으로만 판별한다.
 */
export function isNativeApp(): boolean {
  const bridge = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return bridge?.isNativePlatform?.() === true;
}

/** 다른 사람에게 보내는 링크의 기준 주소. 웹에서는 지금 주소, 앱에서는 배포 사이트다. */
export function shareOrigin(): string {
  return isNativeApp() ? PUBLIC_ORIGIN : location.origin;
}
