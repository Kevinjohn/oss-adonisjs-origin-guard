import 'reflect-metadata'
import { test } from '@japa/runner'
import { HttpContextFactory, RequestFactory } from '@adonisjs/core/factories/http'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { Config } from '@adonisjs/core/config'
import { RuntimeException } from '@adonisjs/core/exceptions'
import type { Logger } from '@adonisjs/core/logger'
import {
  E_ORIGIN_GUARD_REJECTED,
  OriginGuardRejectedException,
  errors,
  isPrivatePeer,
  isTrustedUnsafeOrigin,
} from '../index.ts'
import OriginGuardMiddleware from '../src/origin_guard_middleware.ts'

const config = {
  publicOrigin: 'https://wayne.example',
  allowedOrigins: ['http://localhost:5173'],
}

const cases: { name: string; headers: Record<string, string>; trusted: boolean }[] = [
  { name: 'admits the public origin', headers: { origin: 'https://wayne.example' }, trusted: true },
  {
    name: 'admits an allowed origin',
    headers: { origin: 'http://localhost:5173' },
    trusted: true,
  },
  {
    name: 'admits a same-origin fetch without Origin',
    headers: { 'sec-fetch-site': 'same-origin' },
    trusted: true,
  },
  { name: 'refuses a write with neither Origin nor Sec-Fetch-Site', headers: {}, trusted: false },
  {
    name: 'refuses a same-site write without Origin',
    headers: { 'sec-fetch-site': 'same-site' },
    trusted: false,
  },
  {
    name: 'treats an empty Origin as absent and admits a same-origin fetch',
    headers: { 'origin': '', 'sec-fetch-site': 'same-origin' },
    trusted: true,
  },
  {
    name: 'treats an empty Origin as absent and refuses it without Sec-Fetch-Site',
    headers: { origin: '' },
    trusted: false,
  },
  {
    name: 'refuses the opaque Origin null despite Sec-Fetch-Site same-origin',
    headers: { 'origin': 'null', 'sec-fetch-site': 'same-origin' },
    trusted: false,
  },
  {
    name: 'refuses an Origin that only matches after normalising',
    headers: { origin: 'HTTPS://WAYNE.EXAMPLE/' },
    trusted: false,
  },
  {
    name: 'refuses a mismatched Origin despite Sec-Fetch-Site same-origin',
    headers: { 'origin': 'https://lexcorp.example', 'sec-fetch-site': 'same-origin' },
    trusted: false,
  },
  {
    name: 'refuses a hostile Origin matched by a spoofed Host',
    headers: { origin: 'https://lexcorp.example', host: 'lexcorp.example' },
    trusted: false,
  },
  {
    name: 'refuses an http Origin for the https public host',
    headers: { origin: 'http://wayne.example' },
    trusted: false,
  },
]

function makeRequestContext(method: string, headers: Record<string, string>, peer?: string) {
  const req = new IncomingMessage(new Socket())
  if (peer) Object.defineProperty(req.socket, 'remoteAddress', { value: peer })
  req.method = method
  req.url = '/heroes'
  req.headers = headers
  const res = new ServerResponse(req)
  return new HttpContextFactory()
    .merge({
      request: new RequestFactory()
        .merge({ req, res, config: { trustProxy: isPrivatePeer } })
        .create(),
    })
    .create()
}

test.group('isTrustedUnsafeOrigin', () => {
  test('{name}')
    .with(cases)
    .run(({ assert }, { headers, trusted }) => {
      assert.equal(
        isTrustedUnsafeOrigin(
          { origin: headers.origin, fetchSite: headers['sec-fetch-site'] },
          config
        ),
        trusted
      )
    })

  test('trusts only the public origin when no allowed origins are configured', ({ assert }) => {
    const only = { publicOrigin: 'https://wayne.example' }
    assert.isTrue(isTrustedUnsafeOrigin({ origin: 'https://wayne.example' }, only))
    assert.isFalse(isTrustedUnsafeOrigin({ origin: 'http://localhost:5173' }, only))
  })

  test('trusts no additional origin from an unvalidated allowedOrigins string', ({ assert }) => {
    const raw = {
      publicOrigin: 'https://app.example',
      allowedOrigins: 'https://admin.example.com' as unknown as readonly string[],
    }
    assert.isFalse(isTrustedUnsafeOrigin({ origin: 'https://admin.example.co' }, raw))
    assert.isFalse(isTrustedUnsafeOrigin({ origin: 'https://admin.example.com' }, raw))
    assert.isTrue(isTrustedUnsafeOrigin({ origin: 'https://app.example' }, raw))
  })

  test('never trusts Origin null, even when a config lists it', ({ assert }) => {
    assert.isFalse(
      isTrustedUnsafeOrigin(
        { origin: 'null' },
        { publicOrigin: 'https://app.example', allowedOrigins: ['null'] }
      )
    )
    assert.isFalse(isTrustedUnsafeOrigin({ origin: 'null' }, { publicOrigin: 'null' }))
  })
})

test.group('OriginGuardMiddleware', () => {
  const middleware = new OriginGuardMiddleware(new Config({ origin_guard: config }))

  test('throws RuntimeException when configuration is absent', ({ assert }) => {
    assert.throws(
      () => new OriginGuardMiddleware(new Config({})),
      RuntimeException,
      'Missing config/origin_guard.ts configuration'
    )
  })

  test('throws RuntimeException for a {name}')
    .with([
      {
        name: 'raw allowedOrigins string',
        origins: {
          publicOrigin: 'https://app.example',
          allowedOrigins: 'https://admin.example.com',
        },
        key: 'allowedOrigins',
      },
      {
        name: 'listed Origin null',
        origins: { publicOrigin: 'https://app.example', allowedOrigins: ['null'] },
        key: 'allowedOrigins',
      },
      {
        name: 'public origin with a trailing slash',
        origins: { publicOrigin: 'https://app.example/' },
        key: 'publicOrigin',
      },
      {
        name: 'public origin that is not a string',
        origins: { publicOrigin: 42 },
        key: 'publicOrigin',
      },
    ])
    .run(({ assert }, { origins, key }) => {
      assert.throws(
        () => new OriginGuardMiddleware(new Config({ origin_guard: origins })),
        RuntimeException,
        `config/origin_guard.ts ${key}`
      )
    })

  test('accepts a validated config without allowed origins', ({ assert }) => {
    assert.doesNotThrow(
      () =>
        new OriginGuardMiddleware(
          new Config({ origin_guard: { publicOrigin: 'https://wayne.example' } })
        )
    )
  })

  test('POST {name}')
    .with(cases)
    .run(async ({ assert }, { headers, trusted }) => {
      const ctx = makeRequestContext('POST', headers)
      let reached = false
      if (trusted) {
        await middleware.handle(ctx, async () => {
          reached = true
        })
        assert.isTrue(reached)
      } else {
        const error = await middleware
          .handle(ctx, async () => {
            reached = true
          })
          .catch((caught: unknown) => caught)
        assert.isFalse(reached)
        assert.instanceOf(error, E_ORIGIN_GUARD_REJECTED)
        const rejected = error as OriginGuardRejectedException
        assert.equal(rejected.status, 403)
        assert.equal(rejected.code, 'E_ORIGIN_GUARD_REJECTED')
        ctx.response.type('html').header('Cache-Control', 'public')
        await rejected.handle(rejected, ctx)
        assert.equal(ctx.response.getStatus(), 403)
        assert.equal(ctx.response.getHeader('cache-control'), 'no-store')
        assert.equal(ctx.response.getHeader('content-type'), 'application/json; charset=utf-8')
        assert.deepEqual(ctx.response.getBody(), {
          errors: [{ code: 'E_ORIGIN_GUARD_REJECTED', message: 'Cross-site request rejected.' }],
        })
      }
    })

  test('forwarding by {peer} never changes the configured origin')
    .with([
      { peer: '172.31.255.255', trusted: true },
      { peer: '172.32.0.0', trusted: false },
      { peer: '::ffff:192.168.255.255', trusted: true },
      { peer: '::ffff:192.169.0.0', trusted: false },
      { peer: 'fc00::', trusted: true },
      { peer: 'fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff', trusted: true },
      { peer: 'fe00::', trusted: false },
    ])
    .run(async ({ assert }, { peer, trusted }) => {
      const headers = {
        'host': 'internal.example',
        'x-forwarded-host': 'other.example',
        'x-forwarded-proto': 'https',
        'x-forwarded-for': '203.0.113.1',
        'sec-fetch-site': 'same-origin',
      }
      const ctx = makeRequestContext('POST', { ...headers, origin: 'https://other.example' }, peer)
      assert.equal(ctx.request.host(), trusted ? 'other.example' : 'internal.example')
      assert.equal(ctx.request.protocol(), trusted ? 'https' : 'http')
      assert.equal(ctx.request.ip(), trusted ? '203.0.113.1' : peer)

      let writes = 0
      const write = async () => {
        writes++
      }
      const error = await middleware.handle(ctx, write).catch((caught: unknown) => caught)
      assert.instanceOf(error, E_ORIGIN_GUARD_REJECTED)
      assert.equal((error as OriginGuardRejectedException).code, 'E_ORIGIN_GUARD_REJECTED')
      assert.equal((error as OriginGuardRejectedException).status, 403)
      assert.equal(writes, 0)
      await middleware.handle(
        makeRequestContext('POST', { ...headers, origin: config.publicOrigin }, peer),
        write
      )
      assert.equal(writes, 1)
    })

  test('lets {$self} through without checking headers')
    .with(['GET', 'HEAD', 'OPTIONS'])
    .run(async ({ assert }, method) => {
      let reached = false
      await middleware.handle(
        makeRequestContext(method, { origin: 'https://lexcorp.example' }),
        async () => {
          reached = true
        }
      )
      assert.isTrue(reached)
    })

  test('checks {$self}')
    .with(['PUT', 'PATCH', 'DELETE'])
    .run(async ({ assert }, method) => {
      const ctx = makeRequestContext(method, { origin: 'https://lexcorp.example' })
      let reached = false
      const error = await middleware
        .handle(ctx, async () => {
          reached = true
        })
        .catch((caught: unknown) => caught)
      assert.instanceOf(error, E_ORIGIN_GUARD_REJECTED)
      assert.equal((error as OriginGuardRejectedException).status, 403)
      assert.equal((error as OriginGuardRejectedException).code, 'E_ORIGIN_GUARD_REJECTED')
      assert.isFalse(reached)
    })
})

test.group('OriginGuardRejectedException', () => {
  async function reportRejection(headers: Record<string, string>) {
    const middleware = new OriginGuardMiddleware(new Config({ origin_guard: config }))
    const req = new IncomingMessage(new Socket())
    req.method = 'POST'
    req.url = '/heroes'
    req.headers = headers
    const res = new ServerResponse(req)
    const logged: { level: string; args: unknown[] }[] = []
    const logger = Object.fromEntries(
      ['trace', 'debug', 'info', 'warn', 'error', 'fatal', 'log'].map((level) => [
        level,
        (...args: unknown[]) => logged.push({ level, args }),
      ])
    ) as unknown as Logger
    const ctx = new HttpContextFactory()
      .merge({ request: new RequestFactory().merge({ req, res }).create(), logger })
      .create()

    const error = await middleware.handle(ctx, async () => {}).catch((caught: unknown) => caught)
    if (!(error instanceof E_ORIGIN_GUARD_REJECTED)) throw new Error('expected a rejection')
    const rejected: OriginGuardRejectedException = error
    rejected.report(rejected, ctx)
    return logged
  }

  test('translates the message through ctx.i18n with the English fallback', async ({ assert }) => {
    const seen: unknown[] = []
    const ctx = Object.assign(new HttpContextFactory().create(), {
      i18n: {
        t(...args: unknown[]) {
          seen.push(args)
          return 'Requête refusée.'
        },
      },
    })
    const error = new E_ORIGIN_GUARD_REJECTED()
    await error.handle(error, ctx)
    assert.equal(ctx.response.getStatus(), 403)
    assert.equal(ctx.response.getHeader('cache-control'), 'no-store')
    assert.deepEqual(ctx.response.getBody(), {
      errors: [{ code: 'E_ORIGIN_GUARD_REJECTED', message: 'Requête refusée.' }],
    })
    assert.deepEqual(seen, [['errors.E_ORIGIN_GUARD_REJECTED', {}, 'Cross-site request rejected.']])
  })

  test('reports the rejected Origin and Sec-Fetch-Site at warn', async ({ assert }) => {
    const logged = await reportRejection({
      'origin': 'https://www.wayne.example',
      'sec-fetch-site': 'same-origin',
    })
    assert.deepEqual(logged, [
      {
        level: 'warn',
        args: [
          { origin: 'https://www.wayne.example', fetchSite: 'same-origin' },
          'Cross-site request rejected.',
        ],
      },
    ])
  })

  test('caps oversized header values in the report', async ({ assert }) => {
    const origin = `https://${'a'.repeat(10_000)}.example`
    const fetchSite = 'x'.repeat(10_000)
    const logged = await reportRejection({ 'origin': origin, 'sec-fetch-site': fetchSite })
    assert.deepEqual(logged[0]?.args[0], {
      origin: origin.slice(0, 512),
      fetchSite: fetchSite.slice(0, 512),
    })
  })
})

test.group('errors namespace', () => {
  test('exports the rejection exception from the package root', ({ assert }) => {
    assert.strictEqual(errors.E_ORIGIN_GUARD_REJECTED, E_ORIGIN_GUARD_REJECTED)
    assert.strictEqual(errors.OriginGuardRejectedException, OriginGuardRejectedException)
  })
})
