/**
 * Play 스토어 앱(Capacitor)에서만 쓰는 공유·파일·지도 앱 열기.
 * 앱 안의 WebView는 웹 공유(navigator.share), blob 파일 내려받기, intent:// 주소를 처리하지 못한다
 * (2026-11-29 확인). 그래서 앱에서는 네이티브 플러그인으로 같은 일을 한다.
 *
 * 앱은 배포 사이트를 직접 열기 때문에 플러그인이 없는 옛 앱이 새 웹 코드를 받을 수 있다.
 * 그래서 쓰기 전에 플러그인이 있는지 확인하고, 없으면 false를 돌려 웹 방식으로 처리하게 한다.
 * 플러그인은 동적으로 불러와 웹 첫 화면 번들에 넣지 않는다.
 */
import { isNativeApp } from './native-app';

function hasPlugin(name: string): boolean {
  if (!isNativeApp()) return false;
  const bridge = (globalThis as { Capacitor?: { isPluginAvailable?: (n: string) => boolean } }).Capacitor;
  return bridge?.isPluginAvailable?.(name) === true;
}

/** 앱에서 공유 시트를 쓸 수 있는지. */
export function canNativeShare(): boolean {
  return hasPlugin('Share');
}

/** 앱의 공유 시트로 링크를 보낸다. 사용자가 닫아도 오류로 보지 않는다. */
export async function nativeShareLink(title: string, url: string): Promise<void> {
  const { Share } = await import('@capacitor/share');
  await Share.share({ title, url }).catch(() => undefined);
}

/** 앱에서 이미지 파일을 공유 시트로 넘길 수 있는지. */
export function canNativeShareFile(): boolean {
  return hasPlugin('Share') && hasPlugin('Filesystem');
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error ?? new Error('파일을 읽지 못했습니다.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * 이미지를 앱 임시 폴더에 쓰고 공유 시트를 연다. 사용자는 갤러리·파일·메신저 중에서 고른다.
 * 공유 시트를 그냥 닫으면 아무 일도 하지 않는다.
 */
export async function nativeShareFile(blob: Blob, filename: string, title: string): Promise<void> {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([
    import('@capacitor/filesystem'),
    import('@capacitor/share'),
  ]);
  const { uri } = await Filesystem.writeFile({
    path: filename.replace(/[\\/:*?"<>|]/g, '_'),
    data: await blobToBase64(blob),
    directory: Directory.Cache,
  });
  await Share.share({ title, files: [uri] }).catch((e: unknown) => {
    // 공유 시트를 닫으면 플러그인이 취소 오류를 낸다. 그 밖의 오류만 알린다.
    if (!/cancel/i.test(e instanceof Error ? e.message : String(e))) throw e;
  });
}

/**
 * 지도 앱을 연다. 앱이 설치되어 있지 않으면 웹 지도를 바깥 브라우저로 연다.
 * 플러그인이 없는 옛 앱이면 false를 돌려 기존 방식으로 처리하게 한다.
 */
export async function nativeOpenMapApp(appUrl: string, webUrl: string): Promise<boolean> {
  if (!hasPlugin('AppLauncher')) return false;
  const { AppLauncher } = await import('@capacitor/app-launcher');
  const { value } = await AppLauncher.canOpenUrl({ url: appUrl }).catch(() => ({ value: false }));
  // 배포 사이트가 아닌 주소는 Capacitor가 바깥 브라우저로 넘긴다.
  if (value) await AppLauncher.openUrl({ url: appUrl });
  else location.href = webUrl;
  return true;
}
