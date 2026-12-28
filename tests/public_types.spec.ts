import type { Config } from '@adonisjs/core/config'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { test } from '@japa/runner'
import type { OriginGuardConfig as RootOriginGuardConfig } from '@kevinjohn/adonisjs-origin-guard'
import type { OriginGuardOptions as RootOriginGuardOptions } from '@kevinjohn/adonisjs-origin-guard'
import type { ProxyTrustSetting as RootProxyTrustSetting } from '@kevinjohn/adonisjs-origin-guard'
import type { defineConfig } from '@kevinjohn/adonisjs-origin-guard'
import type OriginGuardMiddleware from '@kevinjohn/adonisjs-origin-guard/origin_guard_middleware'
import type {
  OriginGuardConfig,
  OriginGuardOptions,
  ProxyTrustSetting,
} from '@kevinjohn/adonisjs-origin-guard/types'

test('public config and middleware types remain available to consumers', ({ expectTypeOf }) => {
  expectTypeOf<OriginGuardOptions>().toEqualTypeOf<{
    publicOrigin: string
    allowedOrigins?: string | readonly string[]
    environment: 'production' | 'development' | 'test'
  }>()
  expectTypeOf<OriginGuardConfig>().toEqualTypeOf<{
    publicOrigin: string
    allowedOrigins?: readonly string[]
  }>()
  expectTypeOf<RootOriginGuardConfig>().toEqualTypeOf<OriginGuardConfig>()
  expectTypeOf<RootOriginGuardOptions>().toEqualTypeOf<OriginGuardOptions>()

  expectTypeOf<ProxyTrustSetting>().toEqualTypeOf<'off' | 'loopback' | 'private' | string[]>()
  expectTypeOf<RootProxyTrustSetting>().toEqualTypeOf<ProxyTrustSetting>()

  expectTypeOf<typeof defineConfig>().parameter(0).toEqualTypeOf<OriginGuardOptions>()
  expectTypeOf<typeof defineConfig>().returns.toEqualTypeOf<OriginGuardConfig>()
  expectTypeOf<ConstructorParameters<typeof OriginGuardMiddleware>>().toEqualTypeOf<
    [config: Config]
  >()
  type MiddlewareHandle = InstanceType<typeof OriginGuardMiddleware>['handle']
  expectTypeOf<Parameters<MiddlewareHandle>>().toEqualTypeOf<[context: HttpContext, next: NextFn]>()
  expectTypeOf<ReturnType<MiddlewareHandle>>().toMatchTypeOf<Promise<unknown>>()
})
