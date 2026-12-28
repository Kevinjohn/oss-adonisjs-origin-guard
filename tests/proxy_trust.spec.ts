import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import { defineConfig } from '@adonisjs/core/http'
import { RequestFactory } from '@adonisjs/core/factories/http'
import { test } from '@japa/runner'
import { createTrustProxy, isPrivatePeer, parseProxyTrust } from '../index.ts'
import type { ProxyTrustSetting } from '../index.ts'

const invalidEntries = [
  '',
  'uniquelocal',
  'true',
  '*',
  'proxy.example',
  '10.0.0',
  '010.0.0.1',
  '10.0.0.0/255.0.0.0',
  '10.0.0.0/',
  '10.0.0.0/08',
  '10.0.0.0/+8',
  '10.0.0.0/8/8',
  '10.0.0.0/0',
  '10.0.0.0/33',
  '::/0',
  '2001:db8::/129',
  'fe80::1%eth0',
  'fe80::%eth0/10',
  '[::1]',
  '::ffff:0:0/96',
  '::ffff:10.0.0.0/8',
]

test.group('parseProxyTrust', () => {
  test('keeps the named settings', ({ assert }) => {
    for (const setting of ['off', 'loopback', 'private']) {
      assert.equal(parseProxyTrust(setting), setting)
      assert.equal(parseProxyTrust(` ${setting} `), setting)
    }
  })

  test('lists literal addresses and decimal prefixes', ({ assert }) => {
    assert.deepEqual(
      parseProxyTrust('10.0.0.4/32, 172.18.0.0/16,::1/128,2001:DB8::/32,::ffff:10.0.0.0/104'),
      ['10.0.0.4/32', '172.18.0.0/16', '::1/128', '2001:DB8::/32', '::ffff:10.0.0.0/104']
    )
  })

  test('refuses {$self}')
    .with(invalidEntries)
    .run(({ assert }, entry) => {
      for (const [variable, position, run] of [
        ['TRUST_PROXY', 2, () => parseProxyTrust(`10.0.0.4,${entry}`, 'TRUST_PROXY')],
        ['Proxy trust setting', 1, () => createTrustProxy([entry])],
      ] as const) {
        let thrown: unknown
        try {
          run()
        } catch (error) {
          thrown = error
        }
        assert.instanceOf(thrown, InvalidArgumentsException)
        assert.equal(
          (thrown as InvalidArgumentsException).message,
          `${variable} must be off, loopback, private or a comma-separated list of IP addresses and CIDR ranges: invalid entry at position ${position}`
        )
      }
    })

  test('refuses a blank setting and a named setting inside a list', ({ assert }) => {
    for (const value of ['', ' ', 'private,10.0.0.4']) {
      assert.throws(() => parseProxyTrust(value), /^Proxy trust setting must be .+ position 1$/)
    }
  })
})

test.group('createTrustProxy', () => {
  const cases: { setting: ProxyTrustSetting; trusted: string[]; refused: string[] }[] = [
    { setting: 'off', trusted: [], refused: ['127.0.0.1', '::1', '10.0.0.1'] },
    { setting: [' ::1 '], trusted: ['::1'], refused: ['::2'] },
    { setting: [], trusted: [], refused: ['127.0.0.1', '::1', '10.0.0.1'] },
    {
      setting: 'loopback',
      trusted: ['127.0.0.1', '127.9.9.9', '::1', '::ffff:127.0.0.1', '::ffff:7f00:1'],
      refused: ['10.0.0.1', '128.0.0.1', '::2', 'fd00::1', '::ffff:10.0.0.1'],
    },
    {
      setting: ['10.0.0.4', '172.18.0.0/16'],
      trusted: ['10.0.0.4', '::ffff:10.0.0.4', '::ffff:a00:4', '172.18.255.1'],
      refused: ['10.0.0.5', '::ffff:10.0.0.5', '172.19.0.1', '127.0.0.1', '::10.0.0.4'],
    },
    {
      setting: ['::ffff:10.0.0.4', '::ffff:172.18.0.0/112'],
      trusted: ['10.0.0.4', '::ffff:10.0.0.4', '172.18.255.1'],
      refused: ['10.0.0.5', '172.19.0.1', '::1'],
    },
    {
      // The widest prefix an IPv4-mapped range may have: half of IPv4.
      setting: ['::ffff:10.0.0.0/97'],
      trusted: ['10.0.0.1', '127.255.255.255', '::ffff:10.0.0.1'],
      refused: ['128.0.0.0', '::1'],
    },
    {
      setting: ['2001:db8::/32'],
      trusted: ['2001:db8::1', '2001:0DB8:0:0::1'],
      refused: ['2001:db9::1', '::1', '10.0.0.4'],
    },
    {
      // An IPv6 range that covers the mapped block still trusts no IPv4 peer.
      setting: ['::/1'],
      trusted: ['::1', '2001:db8::1', '::fffe:0:0'],
      refused: [
        '203.0.113.5',
        '::ffff:203.0.113.5',
        '::ffff:cb00:7105',
        '::ffff:203.0.113.5%eth0',
        'fd00::1',
      ],
    },
    {
      // A peer's zone identifier is ignored, so a link-local entry matches on every interface.
      setting: ['fe80::1'],
      trusted: ['fe80::1', 'fe80::1%eth0'],
      refused: ['fe80::2%eth0'],
    },
  ]

  for (const { setting, trusted, refused } of cases) {
    test(`${JSON.stringify(setting)} trusts only its own peers`, ({ assert }) => {
      const trustProxy = createTrustProxy(setting)
      for (const address of trusted) assert.isTrue(trustProxy(address), address)
      for (const address of [...refused, 'unknown', '', '10.0.0.4:80']) {
        assert.isFalse(trustProxy(address), address)
      }
    })
  }

  test('takes a readonly list', ({ assert }) => {
    const peers = ['10.0.0.4'] as const
    assert.isTrue(createTrustProxy(peers)('10.0.0.4'))
  })

  test('private is isPrivatePeer', ({ assert }) => {
    assert.strictEqual(createTrustProxy('private'), isPrivatePeer)
  })

  test('decides which forwarded address AdonisJS reports', ({ assert }) => {
    const { trustProxy } = defineConfig({ trustProxy: createTrustProxy(['172.18.0.0/16']) })
    const clientIp = (peer: string) => {
      const req = new IncomingMessage(new Socket())
      Object.defineProperty(req.socket, 'remoteAddress', { value: peer })
      req.headers = { 'x-forwarded-for': '203.0.113.5, 172.18.0.9' }
      const res = new ServerResponse(req)
      return new RequestFactory().merge({ req, res, config: { trustProxy } }).create().ip()
    }
    assert.equal(clientIp('::ffff:172.18.0.3'), '203.0.113.5')
    assert.equal(clientIp('198.51.100.7'), '198.51.100.7')
  })
})
