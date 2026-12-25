import { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { logout } from '../api/authApi'
import { http, refreshSession } from '../api/http'
import {
  clearSession,
  getToken,
  onSessionCleared,
  onSessionRefreshed,
  setToken,
} from '../auth/authStorage'

type Reply = { status: number; data?: unknown }

const user = { id: 1, username: 'alice', role: 'AGENT' }

/** Every request that reached the fake server, as `METHOD url authorization`. */
let calls: string[] = []

function serve(handler: (config: InternalAxiosRequestConfig) => Reply | Promise<Reply>) {
  http.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const authorization = config.headers.get('Authorization') ?? '-'
    calls.push(`${config.method} ${config.url} ${String(authorization)}`)

    const { status, data = {} } = await handler(config)
    const response = { config, data, headers: {}, status, statusText: String(status) }

    if (status >= 400) {
      throw new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, null, response)
    }

    return response
  }
}

/** Accepts only `fresh-token`, which is what a refresh hands out. */
function serveExpiredToken(refresh: () => Reply | Promise<Reply>) {
  serve((config) => {
    if (config.url === '/auth/refresh') {
      return refresh()
    }

    return config.headers.get('Authorization') === 'Bearer fresh-token'
      ? { status: 200, data: config.data ?? 'ok' }
      : { status: 401 }
  })
}

const refreshed: Reply = { status: 200, data: { token: 'fresh-token', user } }
const refreshCalls = () => calls.filter((call) => call.includes('/auth/refresh'))

describe('http client', () => {
  const cleared = vi.fn()
  let unsubscribe: () => void

  beforeEach(() => {
    calls = []
    cleared.mockClear()
    setToken('stale-token')
    unsubscribe = onSessionCleared(cleared)
  })

  afterEach(() => {
    unsubscribe()
    clearSession()
  })

  it('refreshes once on 401 and repeats the request with the new token and same body', async () => {
    const onRefreshed = vi.fn()
    const stop = onSessionRefreshed(onRefreshed)
    serveExpiredToken(() => refreshed)

    const response = await http.post('/tickets', { title: 'VPN' })

    expect(response.data).toEqual({ title: 'VPN' })
    expect(calls).toEqual([
      'post /tickets Bearer stale-token',
      'post /auth/refresh Bearer stale-token',
      'post /tickets Bearer fresh-token',
    ])
    expect(onRefreshed).toHaveBeenCalledWith(user)
    expect(cleared).not.toHaveBeenCalled()
    stop()
  })

  it('shares one refresh between parallel requests', async () => {
    serveExpiredToken(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
      return refreshed
    })

    const responses = await Promise.all([http.get('/a'), http.get('/b'), http.get('/c')])

    expect(responses.map((response) => response.status)).toEqual([200, 200, 200])
    expect(refreshCalls()).toHaveLength(1)
  })

  it('does not refresh again for a 401 that arrives after the token was replaced', async () => {
    let answerSlowCall = () => {}
    const slowCallAnswered = new Promise<void>((resolve) => {
      answerSlowCall = resolve
    })
    serve(async (config) => {
      if (config.url === '/auth/refresh') {
        return refreshed
      }
      if (config.headers.get('Authorization') === 'Bearer fresh-token') {
        return { status: 200 }
      }
      if (config.url === '/slow') {
        await slowCallAnswered
      }
      return { status: 401 }
    })

    const slow = http.get('/slow')
    await http.get('/fast')
    answerSlowCall()
    await slow

    expect(refreshCalls()).toHaveLength(1)
  })

  it.each([401, 503])('ends the session when the refresh fails with %i', async (status) => {
    serveExpiredToken(() => ({ status }))

    const results = await Promise.allSettled([http.get('/a'), http.get('/b')])

    expect(results.map((result) => result.status)).toEqual(['rejected', 'rejected'])
    expect(refreshCalls()).toHaveLength(1)
    expect(getToken()).toBeNull()
    expect(cleared).toHaveBeenCalled()
  })

  it('gives up after one repeat if the new token is rejected too', async () => {
    serve((config) => (config.url === '/auth/refresh' ? refreshed : { status: 401 }))

    await expect(http.get('/tickets')).rejects.toBeInstanceOf(AxiosError)

    expect(calls).toHaveLength(3)
    expect(getToken()).toBeNull()
  })

  it('does not refresh when the login call itself is rejected', async () => {
    serve(() => ({ status: 401 }))

    await expect(http.post('/auth/login', {})).rejects.toBeInstanceOf(AxiosError)

    expect(calls).toHaveLength(1)
    expect(cleared).not.toHaveBeenCalled()
  })

  it('keeps the session on other errors', async () => {
    serve(() => ({ status: 500 }))

    await expect(http.get('/tickets')).rejects.toBeInstanceOf(AxiosError)

    expect(calls).toHaveLength(1)
    expect(getToken()).toBe('stale-token')
  })

  it('sends the CSRF header on refresh and logout', async () => {
    const seen: unknown[] = []
    serve((config) => {
      seen.push(config.headers.get('X-Requested-With'))
      return refreshed
    })

    await refreshSession()
    await logout()

    expect(seen).toEqual(['XMLHttpRequest', 'XMLHttpRequest'])
  })

  it('lets a running refresh finish before logging out', async () => {
    serve(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
      calls.push('answered')
      return refreshed
    })

    await Promise.all([refreshSession(), logout()])

    expect(calls.map((call) => call.split(' ')[1] ?? call)).toEqual([
      '/auth/refresh',
      'answered',
      '/auth/logout',
      'answered',
    ])
  })
})
