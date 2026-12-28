/**
 * Public exports available from the package root.
 *
 * @module origin-guard
 */
export { configure } from './configure.ts'
export { stubsRoot } from './stubs/main.ts'
export { defineConfig } from './src/define_config.ts'
export { E_ORIGIN_GUARD_REJECTED, OriginGuardRejectedException } from './src/errors.ts'
export * as errors from './src/errors.ts'
export { parseOrigins, resolvePublicOrigin } from './src/origins.ts'
export { isTrustedUnsafeOrigin } from './src/origin_check.ts'
export { isPrivatePeer } from './src/private_peer.ts'
export { createTrustProxy, parseProxyTrust } from './src/proxy_trust.ts'
export type {
  OriginGuardConfig,
  OriginGuardOptions,
  ProxyTrustSetting,
  PublicOrigin,
  UnsafeRequestHeaders,
} from './src/types.ts'
