import { FunctionError } from './function-error';
import { computed, DestroyRef, inject, Injectable } from '@angular/core';
import { patchState, signalState } from '@ngrx/signals';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { environment } from '../../../../environments/environment';
import { Router } from '@angular/router';
import { nicknameFrom, normalizeNickname } from '../util/nickname';
import { TripSaveError } from '../../trips/data/trip-data-client';
import { isNativeApp, NATIVE_AUTH_CALLBACK } from '../../../core/native-app';

/** Authentication only; travel drafts remain device data until the DB migration. */
@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly state = signalState({
    loading: true,
    busy: false,
    activity: null as 'login' | 'logout' | 'delete' | 'profile' | null,
    signingProvider: null as 'google' | 'kakao' | null,
    googleEnabled: true,
    kakaoEnabled: false,
    configured: false,
    deletionEnabled: false,
    deleted: false,
    /** True while a provider redirect is being consumed, whatever path it landed on. */
    resolvingCallback: false,
    user: null as User | null,
    error: null as string | null,
  });
  private client: SupabaseClient | null = null;
  private initialization: Promise<void> | null = null;
  readonly loading = this.state.loading;
  readonly designPreview = environment.designPreview;
  readonly busy = this.state.busy;
  readonly activity = this.state.activity;
  readonly signingProvider = this.state.signingProvider;
  readonly googleEnabled = this.state.googleEnabled;
  readonly kakaoEnabled = this.state.kakaoEnabled;
  readonly nickname = computed(() => nicknameFrom(this.state.user()?.user_metadata));
  /** 펭이가 안내하는 사용법을 본 적이 있는지. 계정 정보에 남겨 기기를 바꿔도 다시 뜨지 않는다. */
  readonly guideSeen = computed(() => this.state.user()?.user_metadata?.['travel_guide_seen'] === true);
  readonly user = this.state.user;
  readonly error = this.state.error;
  readonly deletionEnabled = this.state.deletionEnabled;
  readonly deleted = this.state.deleted;
  readonly resolvingCallback = this.state.resolvingCallback;
  readonly available = computed(
    () => this.state.configured() && !this.state.loading() && !this.state.busy(),
  );

  constructor() {
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) patchState(this.state, { busy: false, activity: null });
    };
    window.addEventListener('pageshow', restore);
    this.destroyRef.onDestroy(() => window.removeEventListener('pageshow', restore));
  }

  initialize(): Promise<void> {
    return (this.initialization ??= this.load());
  }

  clearError(): void {
    patchState(this.state, { error: null });
  }

  /** Called once the post-redirect route has been decided. */
  settleCallback(): void {
    if (this.state.resolvingCallback()) patchState(this.state, { resolvingCallback: false });
  }

  private async load(): Promise<void> {
    const callback = new URL(location.href);
    const fragment = new URLSearchParams(callback.hash.slice(1));
    const param = (name: string) => callback.searchParams.get(name) ?? fragment.get(name);
    // Supabase falls back to the Site URL when `redirectTo` is not allowed, so trust the
    // parameters rather than the path; otherwise a stray redirect discards the grant.
    const code = param('code');
    const providerError = param('error');
    if (providerError) {
      console.error('[auth] provider callback failed', {
        error: providerError,
        code: param('error_code'),
        description: param('error_description'),
      });
    }
    if (code || providerError) {
      // Hold the account/login surface back until the redirect resolves and routing settles.
      patchState(this.state, { resolvingCallback: true });
      history.replaceState(history.state, '', callback.pathname);
    }
    try {
      const file = environment.isTest ? '/supabase-config.test.json' : '/supabase-config.json';
      const response = await fetch(file, {
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error('config');
      const config = (await response.json()) as {
        url?: string;
        publishableKey?: string;
        accountDeletionEnabled?: boolean;
        kakaoLoginEnabled?: boolean;
      };
      const url = new URL(config.url ?? '');
      if (
        url.protocol !== 'https:' ||
        !config.publishableKey?.startsWith('sb_publishable_') ||
        config.publishableKey.includes('REPLACE_ME')
      )
        throw new Error('config');
      /*
        Supabase 묶음은 230KB로 첫 화면 번들에서 가장 크다. 설정 파일을 읽고
        값이 올바를 때만 필요하므로 여기서 불러온다. 위에서 정적으로 가져오면
        키가 없는 기기에서도 내려받게 되고, 첫 화면이 그만큼 늦어진다.
      */
      const { createClient } = await import('@supabase/supabase-js');
      this.client = createClient(url.origin, config.publishableKey, {
        auth: {
          flowType: 'pkce',
          detectSessionInUrl: false,
          persistSession: true,
          autoRefreshToken: true,
          storageKey: environment.isTest ? 'tc.test.auth.v1' : 'tc.auth.v1',
        },
      });
      const { data: listener } = this.client.auth.onAuthStateChange((_event, session) => {
        patchState(this.state, { user: session?.user ?? null });
        if (
          !environment.designPreview &&
          _event === 'SIGNED_OUT' &&
          /^\/(trips|account|onboarding|admin)(\/|\?|$)/.test(this.router.url)
        ) {
          void this.router.navigateByUrl('/login', { replaceUrl: true });
        }
      });
      this.destroyRef.onDestroy(() => {
        listener.subscription.unsubscribe();
        this.client?.auth.stopAutoRefresh();
      });
      patchState(this.state, {
        configured: true,
        deletionEnabled: config.accountDeletionEnabled === true,
      });
      if (environment.isTest) {
        patchState(this.state, { kakaoEnabled: config.kakaoLoginEnabled === true });
      } else {
        try {
          const settings = await fetch(`${url.origin}/auth/v1/settings`, {
            headers: { apikey: config.publishableKey },
            signal: AbortSignal.timeout(5_000),
          });
          if (settings.ok) {
            const value = (await settings.json()) as {
              external?: { google?: boolean; kakao?: boolean };
            };
            patchState(this.state, {
              googleEnabled: value.external?.google === true,
              kakaoEnabled: value.external?.kakao === true,
            });
          }
        } catch {
          /* Session restoration remains available when provider settings cannot be read. */
        }
      }
      if (isNativeApp())
        await this.listenNativeCallback().catch((cause) =>
          console.error('[auth] native callback listener failed', cause),
        );
      if (providerError) {
        patchState(this.state, { error: providerErrorMessage(providerError) });
      } else if (code) {
        const { error } = await this.client.auth.exchangeCodeForSession(code);
        if (error) {
          console.error('[auth] code exchange failed', error);
          patchState(this.state, {
            error: '로그인 확인에 실패했습니다. 로그인 버튼을 눌러 다시 시도해 주세요.',
          });
        }
      }
      const { data, error } = await this.client.auth.getSession();
      if (error)
        patchState(this.state, {
          error: '로그인 상태를 확인하지 못했습니다. 다시 로그인해 주세요.',
        });
      patchState(this.state, { user: data.session?.user ?? null });
    } catch (cause) {
      console.error('[auth] load() threw', cause);
      patchState(this.state, {
        error: this.state.configured()
          ? '로그인 연결에 실패했습니다. 새로고침 후 다시 시도해 주세요.'
          : '로그인 설정을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.',
      });
    } finally {
      patchState(this.state, { loading: false });
    }
  }

  async signIn(provider: 'google' | 'kakao'): Promise<void> {
    if (!this.available() || !this.client) return;
    if (provider === 'google' ? !this.state.googleEnabled() : !this.state.kakaoEnabled()) return;
    patchState(this.state, {
      busy: true,
      activity: 'login',
      signingProvider: provider,
      error: null,
      deleted: false,
    });
    try {
      const { data, error } = await this.client.auth.signInWithOAuth({
        provider,
        options: {
          // 앱은 화면을 기기 안에서 열므로 앱 전용 주소로 돌아온다(core/native-app.ts).
          redirectTo: isNativeApp() ? NATIVE_AUTH_CALLBACK : `${location.origin}/auth/callback`,
          skipBrowserRedirect: true,
          // `scopes` appends to Kakao defaults; singular `scope` replaces them.
          // Supabase's Kakao provider must allow users without an email.
          // prompt=select_account: 로그아웃한 뒤에도 제공자가 마지막 계정으로 묻지 않고
          // 로그인하면, 초대받은 친구가 여행을 만든 사람 계정으로 합류하게 된다(2026-09-29).
          queryParams:
            provider === 'kakao'
              ? { scope: 'profile_nickname', prompt: 'select_account' }
              : { prompt: 'select_account' },
        },
      });
      if (error || !data.url) throw error ?? new Error('No authorization URL');
      if (isNativeApp()) {
        // 구글은 앱 안 WebView 로그인을 막으므로 Chrome 맞춤 탭으로 연다.
        const { Browser } = await import('@capacitor/browser');
        await Browser.open({ url: data.url });
        return;
      }
      location.assign(data.url);
    } catch {
      patchState(this.state, {
        busy: false,
        activity: null,
        error: '로그인 화면을 열지 못했습니다. 다시 시도해 주세요.',
      });
    }
  }

  /**
   * 앱에서는 로그인이 맞춤 탭에서 끝나고 `dev.pages.triplo.twa://auth/callback?code=…`로
   * 돌아온다. 페이지가 새로 열리지 않으므로 load()의 주소 확인 대신 여기서 코드를 바꾼다.
   */
  private async listenNativeCallback(): Promise<void> {
    const [{ App }, { Browser }] = await Promise.all([
      import('@capacitor/app'),
      import('@capacitor/browser'),
    ]);
    const handled = new Set<string>();
    const consume = async (raw: string | undefined) => {
      if (!raw || !raw.startsWith(NATIVE_AUTH_CALLBACK) || handled.has(raw) || !this.client) return;
      handled.add(raw);
      void Browser.close().catch(() => undefined);
      const url = new URL(raw);
      const fragment = new URLSearchParams(url.hash.slice(1));
      const param = (name: string) => url.searchParams.get(name) ?? fragment.get(name);
      const providerError = param('error');
      const code = param('code');
      patchState(this.state, { busy: true, activity: 'login', error: null });
      try {
        if (providerError) {
          console.error('[auth] provider callback failed', {
            error: providerError,
            code: param('error_code'),
            description: param('error_description'),
          });
          patchState(this.state, { error: providerErrorMessage(providerError) });
        } else if (code) {
          const { data, error } = await this.client.auth.exchangeCodeForSession(code);
          if (error) {
            console.error('[auth] code exchange failed', error);
            patchState(this.state, {
              error: '로그인 확인에 실패했습니다. 로그인 버튼을 눌러 다시 시도해 주세요.',
            });
          } else patchState(this.state, { user: data.session?.user ?? null });
        }
      } finally {
        patchState(this.state, { busy: false, activity: null, signingProvider: null });
      }
    };
    const opened = await App.addListener('appUrlOpen', ({ url }) => void consume(url));
    // 맞춤 탭을 그냥 닫으면 돌아오는 주소가 없으므로 버튼만 다시 쓸 수 있게 한다.
    const finished = await Browser.addListener('browserFinished', () => {
      if (this.state.activity() === 'login' && !this.state.error())
        patchState(this.state, { busy: false, activity: null, signingProvider: null });
    });
    this.destroyRef.onDestroy(() => {
      void opened.remove();
      void finished.remove();
    });
    // 로그인 중 앱이 종료됐다가 돌아오는 주소로 다시 열린 경우.
    const launch = await App.getLaunchUrl().catch(() => undefined);
    await consume(launch?.url);
  }

  async signOut(): Promise<void> {
    if (!this.available() || !this.client) return;
    patchState(this.state, { busy: true, activity: 'logout', error: null });
    try {
      const { error } = await this.client.auth.signOut({ scope: 'local' });
      if (error) throw error;
      patchState(this.state, { user: null });
    } catch {
      patchState(this.state, {
        error: this.state.user()
          ? '로그아웃하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.'
          : '이 기기에서는 로그아웃했습니다. 서버의 세션 해제는 확인하지 못했습니다.',
      });
    } finally {
      patchState(this.state, { busy: false, activity: null });
    }
  }

  /**
   * Edge Function을 부른다. 로그인 토큰은 클라이언트가 알아서 실어 보낸다.
   * 서버가 돌려준 오류 코드를 그대로 던져 부르는 쪽이 사정을 구분하게 한다.
   */
  /**
   * 여행 저장소가 쓸 DB 클라이언트. 초기화(설정 읽기·세션 복원)를 기다린다.
   * 설정이 없으면 서버 저장을 쓸 수 없으므로 저장 실패로 알린다.
   */
  async dataClient(): Promise<SupabaseClient> {
    await this.initialize();
    if (!this.client)
      throw new TripSaveError('서버에 연결되지 않았어요. 잠시 후 다시 시도해 주세요.');
    return this.client;
  }

  async callFunction<T>(name: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
    if (!this.client) throw new Error('server_unavailable');
    const { data, error } = await this.client.functions.invoke(name, { body, signal });
    if (!error) return data as T;
    // 상태 코드가 400대·500대면 응답 본문에 우리가 정한 코드가 들어 있다.
    // 그것을 꺼내 던져야 '하루 한도'와 '그 밖의 실패'를 나눌 수 있다.
    const response = (error as { context?: Response }).context;
    if (response instanceof Response) {
      const parsed = (await response.json().catch(() => null)) as Record<string, unknown> | null;
      if (typeof parsed?.['error'] === 'string') throw new FunctionError(parsed['error'], parsed);
    }
    throw new Error('function_failed');
  }

  /**
   * 인자 없는 데이터베이스 함수를 부른다. 로그인 토큰은 클라이언트가 실어 보낸다.
   * 서버 오류의 내용은 부르는 쪽이 구분할 필요가 없어 하나의 코드로 던진다.
   */
  async callRpc<T>(name: string): Promise<T> {
    if (!this.client) throw new Error('server_unavailable');
    const { data, error } = await this.client.rpc(name);
    if (error) throw new Error('rpc_failed');
    return data as T;
  }

  /** 탈퇴 확인 화면의 요약. 지울 여행(혼자 쓰는 것)과 넘길 여행(함께 쓰는 것)의 수. 읽지 못하면 null. */
  async deletionSummary(): Promise<{ deleteTrips: number; handOverTrips: number } | null> {
    if (!this.client || !this.state.user()) return null;
    const { data, error } = await this.client.rpc('account_deletion_summary');
    if (error || !data) return null;
    const value = data as { deleteTrips?: unknown; handOverTrips?: unknown };
    return { deleteTrips: Number(value.deleteTrips ?? 0), handOverTrips: Number(value.handOverTrips ?? 0) };
  }

  async deleteAccount(confirmation: string): Promise<boolean> {
    if (
      !this.available() ||
      !this.state.user() ||
      !this.state.deletionEnabled() ||
      confirmation !== '탈퇴' ||
      !this.client
    )
      return false;
    patchState(this.state, { busy: true, activity: 'delete', error: null });
    try {
      const { data, error } = await this.client.functions.invoke('delete-account', {
        body: { confirmation: 'DELETE' },
      });
      if (error || data?.deleted !== true) throw error ?? new Error('Deletion not confirmed');
      // The user no longer exists; clear this browser's session without touching device trips.
      const userId = this.state.user()?.id ?? '';
      await this.client.auth.signOut({ scope: 'local' });
      clearAccountDevice(userId);
      patchState(this.state, { user: null, deleted: true });
      return true;
    } catch {
      patchState(this.state, {
        error: '회원탈퇴를 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.',
      });
      return false;
    } finally {
      patchState(this.state, { busy: false, activity: null });
    }
  }

  /**
   * 사용법을 봤다고 남긴다. 실패해도 안내를 다시 강요하지 않는다(내 정보에서 언제든 다시 본다).
   */
  async markGuideSeen(): Promise<void> {
    if (!this.client || !this.state.user() || this.guideSeen()) return;
    try {
      const { data, error } = await this.client.auth.updateUser({ data: { travel_guide_seen: true } });
      if (!error && data.user) patchState(this.state, { user: data.user });
    } catch {
      // 남기지 못해도 화면은 넘어간다.
    }
  }

  async saveNickname(value: string): Promise<boolean> {
    if (!this.available() || !this.client || !this.state.user()) return false;
    const nickname = normalizeNickname(value);
    if (!nickname) {
      patchState(this.state, { error: '닉네임은 2~20자로 입력해 주세요.' });
      return false;
    }
    patchState(this.state, { busy: true, activity: 'profile', error: null });
    try {
      const { data, error } = await this.client.auth.updateUser({
        data: { travel_nickname: nickname },
      });
      if (error || !data.user || nicknameFrom(data.user.user_metadata) !== nickname)
        throw error ?? new Error('Nickname not saved');
      patchState(this.state, { user: data.user });
      return true;
    } catch {
      patchState(this.state, { error: '닉네임을 저장하지 못했습니다. 다시 시도해 주세요.' });
      return false;
    } finally {
      patchState(this.state, { busy: false, activity: null });
    }
  }
}

/**
 * 탈퇴한 계정의 기기 저장(대화·문의·알림 설정 등 계정별 열쇠)을 지운다(2026-10-01).
 * 열쇠에 계정 id가 들어 있는 것만 지우고 다른 계정의 기록은 건드리지 않는다.
 */
function clearAccountDevice(userId: string): void {
  if (!userId) return;
  try {
    const store = globalThis.localStorage;
    for (const key of Object.keys(store)) if (key.includes(userId)) store.removeItem(key);
  } catch {
    // 저장소 접근이 막힌 브라우저에서도 탈퇴는 끝난다.
  }
}

function providerErrorMessage(providerError: string): string {
  if (providerError === 'access_denied') return '로그인을 취소했습니다. 다시 로그인할 수 있습니다.';
  // `server_error` means the provider rejected the exchange; retrying cannot help.
  if (providerError === 'server_error')
    return '소셜 로그인 연동에 문제가 있어 로그인하지 못했습니다. 다른 방법으로 로그인해 주세요.';
  return '로그인을 완료하지 못했습니다. 다시 시도해 주세요.';
}
