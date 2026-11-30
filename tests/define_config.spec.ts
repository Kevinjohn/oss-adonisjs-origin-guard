import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import { test } from '@japa/runner'
import { defineConfig } from '../index.ts'

test.group('defineConfig', () => {
  const options = { publicOrigin: 'https://app.example', environment: 'production' } as const

  test('defaults to trusting no additional origins', ({ assert }) => {
    assert.deepEqual(defineConfig(options), {
      publicOrigin: 'https://app.example',
      allowedOrigins: [],
    })
  })

  test('normalizes the additional trusted origins from a string or an array', ({ assert }) => {
    assert.deepEqual(
      defineConfig({
        ...options,
        allowedOrigins: ' HTTPS://ADMIN.EXAMPLE:443/, ,https://portal.example:8443 ',
      }),
      {
        publicOrigin: 'https://app.example',
        allowedOrigins: ['https://admin.example', 'https://portal.example:8443'],
      }
    )
    assert.deepEqual(
      defineConfig({
        ...options,
        allowedOrigins: [' HTTPS://ADMIN.EXAMPLE:443/ ', '', 'https://portal.example:8443'],
      }),
      {
        publicOrigin: 'https://app.example',
        allowedOrigins: ['https://admin.example', 'https://portal.example:8443'],
      }
    )
  })

  test('requires HTTPS for every additional origin in production', ({ assert }) => {
    for (const allowedOrigins of [
      'https://admin.example, ,http://portal.example',
      ['https://admin.example', '', 'http://localhost:5173'],
    ]) {
      assert.throws(
        () => defineConfig({ ...options, allowedOrigins }),
        InvalidArgumentsException,
        'config/origin_guard.ts allowedOrigins origin at position 3 must use HTTPS in production'
      )
    }
  })

  test('permits HTTP additional origins in development and test', ({ assert }) => {
    const allowedOrigins = [
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://[::1]:5173',
      'http://portal.example',
    ]
    for (const environment of ['development', 'test'] as const) {
      assert.deepEqual(
        defineConfig({ ...options, environment, allowedOrigins }).allowedOrigins,
        allowedOrigins
      )
    }
  })

  test('rejects additional origins containing a query or a path', ({ assert }) => {
    for (const invalid of ['https://portal.example?', 'https://portal.example/catalog/..']) {
      assert.throws(
        () => defineConfig({ ...options, allowedOrigins: ['https://admin.example', invalid] }),
        InvalidArgumentsException,
        'config/origin_guard.ts allowedOrigins has an invalid origin at position 2: expected a bare HTTP(S) origin'
      )
    }
  })

  test('rejects non-object options', ({ assert }) => {
    for (const invalid of [null, undefined, 'https://app.example', ['https://app.example']]) {
      assert.throws(
        () => {
          // @ts-expect-error JavaScript callers can supply a non-object options value.
          defineConfig(invalid)
        },
        InvalidArgumentsException,
        'config/origin_guard.ts options must be an object'
      )
    }
  })

  test('rejects an unsupported environment', ({ assert }) => {
    assert.throws(
      () => {
        // @ts-expect-error JavaScript callers can supply an unsupported environment.
        defineConfig({ ...options, environment: 'staging' })
      },
      InvalidArgumentsException,
      'config/origin_guard.ts environment must be development, production or test'
    )
  })

  test('rejects an allowlist that is neither a string nor an array of strings', ({ assert }) => {
    for (const invalid of [123, ['https://admin.example', 42]]) {
      assert.throws(
        () => {
          // @ts-expect-error JavaScript callers can supply the wrong type.
          defineConfig({ ...options, allowedOrigins: invalid })
        },
        InvalidArgumentsException,
        'config/origin_guard.ts allowedOrigins must be a string or an array of strings'
      )
    }
  })

  test('uses origin-guard wording for invalid and wildcard allowedOrigins', ({ assert }) => {
    assert.throws(
      () => defineConfig({ ...options, allowedOrigins: ['https://admin.example', '*'] }),
      InvalidArgumentsException,
      'config/origin_guard.ts allowedOrigins does not allow wildcard origins'
    )
    assert.throws(
      () => defineConfig({ ...options, allowedOrigins: 'https://admin.example,not-an-origin' }),
      InvalidArgumentsException,
      'config/origin_guard.ts allowedOrigins has an invalid origin at position 2: expected a bare HTTP(S) origin'
    )
  })
})
