import { afterEach, describe, expect, it, vi } from 'vitest';
import { canNativeShare, canNativeShareFile, nativeOpenMapApp } from './native-actions';

const canOpenUrl = vi.fn();
const openUrl = vi.fn();
vi.mock('@capacitor/app-launcher', () => ({ AppLauncher: { canOpenUrl, openUrl } }));

function stubApp(plugins: string[]): void {
  vi.stubGlobal('Capacitor', {
    isNativePlatform: () => true,
    isPluginAvailable: (name: string) => plugins.includes(name),
  });
}

describe('native-actions', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    canOpenUrl.mockReset();
    openUrl.mockReset();
  });

  it('웹에서는 앱 공유를 쓰지 않는다', () => {
    expect(canNativeShare()).toBe(false);
    expect(canNativeShareFile()).toBe(false);
  });

  it('플러그인이 있는 앱에서만 공유 시트를 쓴다', () => {
    stubApp(['Share']);
    expect(canNativeShare()).toBe(true);
    // 파일 공유는 파일을 쓸 플러그인도 있어야 한다.
    expect(canNativeShareFile()).toBe(false);
    stubApp(['Share', 'Filesystem']);
    expect(canNativeShareFile()).toBe(true);
  });

  it('플러그인이 없는 옛 앱이면 지도 앱 열기를 맡지 않는다', async () => {
    stubApp([]);
    expect(await nativeOpenMapApp('nmap://search?query=a', 'https://map.naver.com/p/search/a')).toBe(false);
    expect(canOpenUrl).not.toHaveBeenCalled();
  });

  it('지도 앱이 설치돼 있으면 앱 주소를 연다', async () => {
    stubApp(['AppLauncher']);
    canOpenUrl.mockResolvedValue({ value: true });
    openUrl.mockResolvedValue({ completed: true });
    expect(await nativeOpenMapApp('nmap://search?query=a', 'https://map.naver.com/p/search/a')).toBe(true);
    expect(openUrl).toHaveBeenCalledWith({ url: 'nmap://search?query=a' });
  });

  it('지도 앱이 없으면 웹 지도로 보낸다', async () => {
    stubApp(['AppLauncher']);
    canOpenUrl.mockResolvedValue({ value: false });
    const location = { href: '' };
    vi.stubGlobal('location', location);
    expect(await nativeOpenMapApp('nmap://search?query=a', 'https://map.naver.com/p/search/a')).toBe(true);
    expect(openUrl).not.toHaveBeenCalled();
    expect(location.href).toBe('https://map.naver.com/p/search/a');
  });
});
