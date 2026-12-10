import { test } from '@japa/runner'
import {
  assertPeerFloor,
  resolveGreatestAccepted,
  resolveRangeMinimum,
} from '../../bin/helpers/peer_ranges.ts'

test.group('peer ranges', () => {
  test('the range minimum is the lowest version any alternative accepts', ({ assert }) => {
    assert.equal(resolveRangeMinimum('typescript', '^5.9.3 || ^6.0.3'), '5.9.3')
    assert.equal(resolveRangeMinimum('typescript', '^6.0.3 || ~5.9.3'), '5.9.3')
    assert.equal(resolveRangeMinimum('@adonisjs/core', '^7.0.0'), '7.0.0')
  })

  test('unsupported range forms are refused rather than guessed', ({ assert }) => {
    for (const range of ['>=7.0.0', '^0.4.0', '7.x', '*'])
      assert.throws(
        () => resolveRangeMinimum('example', range),
        `Unsupported example peer range: ${range}`
      )
  })

  test('the greatest accepted version ignores prereleases, other majors and dist-tag order', ({
    assert,
  }) => {
    const listed = ['5.9.2', '5.9.3', '6.0.3', '6.1.0', '6.2.0-beta', '7.0.0', '5.10.1']
    assert.equal(resolveGreatestAccepted('typescript', '^5.9.3 || ^6.0.3', listed), '6.1.0')
    assert.equal(resolveGreatestAccepted('typescript', '^5.9.3', listed), '5.10.1')
    assert.equal(resolveGreatestAccepted('typescript', '~5.9.3', listed), '5.9.3')
    assert.equal(resolveGreatestAccepted('typescript', '^6.0.3', '6.0.3'), '6.0.3')
    assert.throws(
      () => resolveGreatestAccepted('typescript', '^8.0.0', listed),
      'The registry lists no stable typescript version for ^8.0.0'
    )
  })

  test('the packed peers must be exactly the floor table at each range minimum', ({ assert }) => {
    const floor = { '@adonisjs/core': '7.0.0', 'typescript': '5.9.3' }
    assertPeerFloor(floor, { '@adonisjs/core': '^7.0.0', 'typescript': '^5.9.3 || ^6.0.3' })
    assert.throws(
      () =>
        assertPeerFloor(floor, { '@adonisjs/core': '^7.0.0 || ^6.0.0', 'typescript': '^5.9.3' }),
      'Peer floor mismatch for @adonisjs/core: 7.0.0 vs declared 6.0.0'
    )
    assert.throws(
      () =>
        assertPeerFloor(floor, {
          '@adonisjs/core': '^7.0.0',
          'typescript': '^5.9.3',
          '@vinejs/vine': '^4.0.0',
        }),
      'Packed peers @adonisjs/core,typescript,@vinejs/vine differ from the consumer floor table'
    )
    assert.throws(
      () => assertPeerFloor(floor, { '@adonisjs/core': '^7.0.0' }),
      'Packed peers @adonisjs/core differ from the consumer floor table'
    )
  })
})
