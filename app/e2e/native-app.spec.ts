import { expect, test } from '@playwright/test';
import { resetApp } from './helpers';

/**
 * Play 스토어 앱(Capacitor) 안에서만 달라지는 화면(2026-11-29).
 * 앱의 WebView는 페이지보다 먼저 window.Capacitor를 넣는다. 여기서는 같은 값을 흉내 낸다.
 * 공유 시트·지도 앱 열기 같은 네이티브 동작은 에뮬레이터에서 확인했다(docs/CAPACITOR.md).
 */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    // 앱 화면이 @capacitor/core를 불러오면 이 객체에 웹용 함수를 덮어쓴다. 실제 앱에서는 덮어쓴 함수도
    // 네이티브로 판별하지만 브라우저에서는 웹으로 판별하므로, 이 두 함수만 바뀌지 않게 둔다.
    const fixed: Record<string, unknown> = { isNativePlatform: () => true, isPluginAvailable: () => false };
    (window as unknown as { Capacitor: object }).Capacitor = new Proxy(fixed, {
      set: (target, key, value) => {
        if (key !== 'isNativePlatform' && key !== 'isPluginAvailable') target[key as string] = value;
        return true;
      },
    });
  });
  await resetApp(page);
});

test('앱 안에서는 설치 안내 대신 이미 앱으로 보고 있다고 알린다', async ({ page }) => {
  await page.goto('/install');
  await expect(page.getByTestId('install-page').getByRole('heading', { level: 1 })).toHaveText('이미 앱으로 보고 있어요');
  await expect(page.getByTestId('install-now')).toHaveCount(0);
});

test('앱 안에서 알림을 켤 수 없으면 앱 알림이 준비 중이라고 알린다', async ({ page }) => {
  await page.goto('/account/notifications');
  await expect(page.getByTestId('push-device')).toBeVisible();
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.includes('.push.') && k.endsWith('.device'));
    localStorage.setItem(key ?? 'tc.test.trips.v1.push.trip-test-user.device', 'unsupported');
  });
  await page.reload();
  await expect(page.getByTestId('push-app-pending')).toContainText('앱 알림은 준비 중');
  await expect(page.getByTestId('push-unsupported')).toHaveCount(0);
});
