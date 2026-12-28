import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import { BlockList, isIP } from 'node:net'
import { isPrivatePeer } from './private_peer.ts'
import type { ProxyTrustSetting } from './types.ts'

interface AddressRange {
  address: string
  prefix: number
  family: 'ipv4' | 'ipv6'
}

// Holds every IPv4 address, whether written as IPv4 or as IPv4-mapped IPv6.
const ipv4Addresses = new BlockList()
ipv4Addresses.addSubnet('::ffff:0:0', 96, 'ipv6')

function addressFamily(address: string): AddressRange['family'] | undefined {
  const version = isIP(address)
  if (version === 0) return undefined
  return version === 4 ? 'ipv4' : 'ipv6'
}

function parseRange(entry: string): AddressRange | undefined {
  // `isIP` accepts an IPv6 zone identifier, which matching would ignore, so `%` is refused here.
  const match = /^([\da-f.:]+)(?:\/([1-9]\d{0,2}))?$/i.exec(entry)
  if (!match) return undefined
  const address = match[1]
  const family = addressFamily(address)
  if (!family) return undefined

  const longest = family === 'ipv4' ? 32 : 128
  // A mapped prefix of 96 or less reaches past the IPv4 network the entry names.
  const shortest = family === 'ipv6' && ipv4Addresses.check(address, family) ? 97 : 1
  const prefix = match[2] === undefined ? longest : Number(match[2])
  if (prefix < shortest || prefix > longest) return undefined
  return { address, prefix, family }
}

function parseRanges(entries: readonly string[], variable: string): AddressRange[] {
  return entries.map((entry, index) => {
    const range = parseRange(entry.trim())
    if (!range) {
      throw new InvalidArgumentsException(
        `${variable} must be off, loopback, private or a comma-separated list of IP addresses and CIDR ranges: invalid entry at position ${index + 1}`
      )
    }
    return range
  })
}

/**
 * Parses an operator's proxy trust setting: `off`, `loopback`, `private`, or a comma-separated list
 * of literal IPv4 and IPv6 addresses, each with an optional decimal prefix. Pass the result to
 * `createTrustProxy`. The application names its environment variable and chooses the default for an
 * unset one. `variable` names the setting in error messages.
 * @throws InvalidArgumentsException when an entry is blank, a range name such as `uniquelocal`, has
 * a dotted netmask, an IPv6 zone identifier, a `/0` prefix, an IPv4-mapped prefix below `/97` or a
 * prefix out of range. The message reports its one-based list position without echoing the entry.
 *
 * @example
 * ```ts
 * import { parseProxyTrust } from '@kevinjohn/adonisjs-origin-guard'
 *
 * parseProxyTrust('private', 'TRUST_PROXY') // 'private'
 * parseProxyTrust('10.0.0.4, 2001:db8::/32', 'TRUST_PROXY') // ['10.0.0.4', '2001:db8::/32']
 * ```
 */
export function parseProxyTrust(
  value: string,
  variable: string = 'Proxy trust setting'
): ProxyTrustSetting {
  const setting = value.trim()
  if (setting === 'off' || setting === 'loopback' || setting === 'private') return setting
  const entries = setting.split(',').map((entry) => entry.trim())
  parseRanges(entries, variable)
  return entries
}

/**
 * Creates the predicate for AdonisJS's `trustProxy` option. `off` trusts no peer, `loopback` trusts
 * 127/8 and `::1`, `private` is `isPrivatePeer`, and a list trusts exactly its addresses and ranges.
 * IPv4 and IPv4-mapped IPv6 are the same address, in an entry or a peer, and any other IPv6 range
 * never matches an IPv4 peer. A peer that is not an IP address is not trusted. Addresses do not prove a proxy's identity: restrict
 * network access to the trusted peers.
 * @throws InvalidArgumentsException when a list has an entry `parseProxyTrust` refuses.
 *
 * @example
 * ```ts
 * import env from '#start/env'
 * import { createTrustProxy, parseProxyTrust } from '@kevinjohn/adonisjs-origin-guard'
 * import { defineConfig } from '@adonisjs/core/http'
 *
 * export const http = defineConfig({
 *   trustProxy: createTrustProxy(parseProxyTrust(env.get('TRUST_PROXY', 'off'), 'TRUST_PROXY')),
 * })
 * ```
 */
export function createTrustProxy(
  setting: ProxyTrustSetting | readonly string[]
): (address: string) => boolean {
  if (setting === 'off') return () => false
  if (setting === 'private') return isPrivatePeer

  // `BlockList` lets a wide IPv6 range such as `::/1` match every IPv4 address, so IPv4 and IPv6
  // peers are each checked against their own ranges only.
  const ipv4Ranges = new BlockList()
  const ipv6Ranges = new BlockList()
  const rangesFor = (address: string, family: AddressRange['family']) =>
    ipv4Addresses.check(address, family) ? ipv4Ranges : ipv6Ranges

  const entries = setting === 'loopback' ? ['127.0.0.0/8', '::1'] : setting
  for (const { address, prefix, family } of parseRanges(entries, 'Proxy trust setting')) {
    rangesFor(address, family).addSubnet(address, prefix, family)
  }

  return (address) => {
    const family = addressFamily(address)
    return family !== undefined && rangesFor(address, family).check(address, family)
  }
}
