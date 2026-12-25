import {
  HttpBackend,
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { FakeApi, ok, type Reply } from '../../testing/fake-api';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

const user = { id: 1, username: 'alice', role: 'AGENT' };
const refreshed = ok({ token: 'fresh-token', user });
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('session handling in the HTTP client', () => {
  let api: FakeApi;
  let auth: AuthService;

  beforeEach(async () => {
    api = new FakeApi().on('POST /auth/login', ok({ token: 'stale-token', user }));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        { provide: HttpBackend, useValue: api },
      ],
    });
    auth = TestBed.inject(AuthService);
    await auth.login({ username: 'alice', password: 'secret' });
    api.requests.length = 0;
  });

  afterEach(() => vi.unstubAllGlobals());

  const get = (path: string) => firstValueFrom(TestBed.inject(HttpClient).get(`/api${path}`));
  const post = (path: string, body: unknown) =>
    firstValueFrom(TestBed.inject(HttpClient).post(`/api${path}`, body));

  /** Accepts only `fresh-token`, which is what a refresh hands out. */
  function serveExpiredToken(refresh: () => Reply | Promise<Reply>) {
    api
      .on('POST /auth/refresh', refresh)
      .onAny((request) =>
        request.headers.get('Authorization') === 'Bearer fresh-token'
          ? ok(request.body ?? 'ok')
          : { status: 401 },
      );
  }

  it('refreshes once on 401 and repeats the request with the new token and same body', async () => {
    serveExpiredToken(() => refreshed);

    expect(await post('/tickets', { title: 'VPN' })).toEqual({ title: 'VPN' });

    expect(api.log).toEqual([
      'POST /tickets Bearer stale-token',
      'POST /auth/refresh Bearer stale-token',
      'POST /tickets Bearer fresh-token',
    ]);
    expect(auth.user()).toEqual(user);
  });

  it('shares one refresh between parallel requests', async () => {
    serveExpiredToken(async () => {
      await pause(20);
      return refreshed;
    });

    expect(await Promise.all([get('/a'), get('/b'), get('/c')])).toEqual(['ok', 'ok', 'ok']);
    expect(api.sent('POST /auth/refresh')).toHaveLength(1);
  });

  it('does not refresh again for a 401 that arrives after the token was replaced', async () => {
    let answerSlowCall = () => {};
    const slowCallAnswered = new Promise<void>((resolve) => {
      answerSlowCall = resolve;
    });
    api.on('POST /auth/refresh', refreshed).onAny(async (request) => {
      if (request.headers.get('Authorization') === 'Bearer fresh-token') {
        return ok();
      }
      if (request.url === '/api/slow') {
        await slowCallAnswered;
      }
      return { status: 401 };
    });

    const slow = get('/slow');
    await get('/fast');
    answerSlowCall();
    await slow;

    expect(api.sent('POST /auth/refresh')).toHaveLength(1);
  });

  it.each([401, 503])('ends the session when the refresh fails with %i', async (status) => {
    serveExpiredToken(() => ({ status }));

    const results = await Promise.allSettled([get('/a'), get('/b')]);

    expect(results.map((result) => result.status)).toEqual(['rejected', 'rejected']);
    expect(api.sent('POST /auth/refresh')).toHaveLength(1);
    expect(auth.getToken()).toBeNull();
    expect(auth.user()).toBeNull();
  });

  it('gives up after one repeat if the new token is rejected too', async () => {
    api.on('POST /auth/refresh', refreshed).onAny(() => ({ status: 401 }));

    await expect(get('/tickets')).rejects.toBeInstanceOf(HttpErrorResponse);

    expect(api.requests).toHaveLength(3);
    expect(auth.getToken()).toBeNull();
  });

  it('does not refresh when the login call itself is rejected', async () => {
    api.on('POST /auth/login', { status: 401 });

    await expect(auth.login({ username: 'alice', password: 'wrong' })).rejects.toBeInstanceOf(
      HttpErrorResponse,
    );

    expect(api.requests).toHaveLength(1);
    expect(auth.getToken()).toBe('stale-token');
  });

  it('keeps the session on other errors', async () => {
    api.onAny(() => ({ status: 500 }));

    await expect(get('/tickets')).rejects.toBeInstanceOf(HttpErrorResponse);

    expect(api.requests).toHaveLength(1);
    expect(auth.getToken()).toBe('stale-token');
  });

  it('sends the CSRF header on refresh and logout', async () => {
    api.on('POST /auth/refresh', refreshed).on('POST /auth/logout', { status: 204 });

    await auth.refresh();
    await auth.logout();

    expect(api.requests.map((request) => request.headers.get('X-Requested-With'))).toEqual([
      'XMLHttpRequest',
      'XMLHttpRequest',
    ]);
  });

  it('lets a running refresh finish before logging out', async () => {
    const events: string[] = [];
    const answerSlowly = (name: string) => async () => {
      events.push(`${name} received`);
      await pause(10);
      events.push(`${name} answered`);
      return refreshed;
    };
    api
      .on('POST /auth/refresh', answerSlowly('refresh'))
      .on('POST /auth/logout', answerSlowly('logout'));

    await Promise.all([auth.refresh(), auth.logout()]);

    expect(events).toEqual([
      'refresh received',
      'refresh answered',
      'logout received',
      'logout answered',
    ]);
    expect(auth.getToken()).toBeNull();
  });

  it('takes the lock shared with other tabs for login, refresh and logout', async () => {
    const request = vi.fn((_name: string, action: () => Promise<unknown>) => action());
    vi.stubGlobal('navigator', { locks: { request } });
    api.on('POST /auth/refresh', refreshed).on('POST /auth/logout', { status: 204 });

    await auth.login({ username: 'alice', password: 'secret' });
    await auth.refresh();
    await auth.logout();

    expect(request.mock.calls.map(([name]) => name)).toEqual(Array(3).fill('opsdesk-auth'));
  });
});
