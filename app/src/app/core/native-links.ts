import { DestroyRef, inject } from '@angular/core';
import { Router } from '@angular/router';
import { isNativeApp, PUBLIC_ORIGIN } from './native-app';

/**
 * 앱이 설치된 기기에서 초대 링크(https://triplo.pages.dev/join/…)를 누르면 앱이 열린다
 * (AndroidManifest의 App Links). 받은 주소의 경로로 화면을 옮긴다. 로그인 복귀 주소는
 * auth-store.ts가 따로 처리한다.
 */
export function startNativeLinks(): void {
  if (!isNativeApp()) return;
  const router = inject(Router);
  const destroyRef = inject(DestroyRef);
  const open = (raw: string | undefined) => {
    if (!raw?.startsWith(`${PUBLIC_ORIGIN}/`)) return;
    const url = new URL(raw);
    void router.navigateByUrl(url.pathname + url.search);
  };
  void import('@capacitor/app').then(async ({ App }) => {
    const handle = await App.addListener('appUrlOpen', ({ url }) => open(url));
    destroyRef.onDestroy(() => void handle.remove());
    open((await App.getLaunchUrl().catch(() => undefined))?.url);
  });
}
