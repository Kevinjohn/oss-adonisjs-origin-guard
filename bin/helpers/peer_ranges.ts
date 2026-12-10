type Version = [number, number, number]
const parseVersion = (version: string) => version.split('.').map(Number) as Version
const compareVersions = (a: Version, b: Version) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]

/** The alternatives of a peer range; only `^x.y.z` and `~x.y.z` joined by `||` are supported. */
function parseRange(name: string, range: string) {
  return range.split('||').map((alternative) => {
    const match = /^\s*([\^~])(\d+)\.(\d+)\.(\d+)\s*$/.exec(alternative)
    if (!match || (match[1] === '^' && match[2] === '0'))
      throw new Error(`Unsupported ${name} peer range: ${range}`)
    return { operator: match[1], minimum: match.slice(2).map(Number) as Version }
  })
}

/** The lowest version a peer range accepts. */
export function resolveRangeMinimum(name: string, range: string): string {
  const [lowest] = parseRange(name, range)
    .map(({ minimum }) => minimum)
    .sort(compareVersions)
  return lowest.join('.')
}

/** The greatest stable version in a registry version list that a peer range accepts. */
export function resolveGreatestAccepted(name: string, range: string, listed: unknown): string {
  const alternatives = parseRange(name, range)
  const accepted = (Array.isArray(listed) ? listed : [listed])
    .filter((version): version is string => /^\d+\.\d+\.\d+$/.test(String(version)))
    .map(parseVersion)
    .filter((version) =>
      alternatives.some(
        ({ operator, minimum }) =>
          compareVersions(version, minimum) >= 0 &&
          version[0] === minimum[0] &&
          (operator === '^' || version[1] === minimum[1])
      )
    )
    .sort(compareVersions)
  const latest = accepted.at(-1)
  if (!latest) throw new Error(`The registry lists no stable ${name} version for ${range}`)
  return latest.join('.')
}

/** Throws unless the packed peers are exactly the floor table, each at its range's minimum. */
export function assertPeerFloor(floor: Record<string, string>, peerRanges: Record<string, string>) {
  if (Object.keys(peerRanges).sort().join() !== Object.keys(floor).sort().join())
    throw new Error(`Packed peers ${Object.keys(peerRanges)} differ from the consumer floor table`)
  for (const [name, version] of Object.entries(floor)) {
    const declared = resolveRangeMinimum(name, peerRanges[name])
    if (declared !== version)
      throw new Error(`Peer floor mismatch for ${name}: ${version} vs declared ${declared}`)
  }
}
