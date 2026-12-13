import { test } from '@japa/runner'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  assertCandidatePath,
  readSuiteArchives,
  verifyCandidate,
  writeSuiteEvidence,
} from '../../bin/suite_artifacts.ts'

test('suite artifacts reject substitutes and identify the selected profile', async () => {
  const root = mkdtempSync(join(tmpdir(), 'origin-guard-suite-artifacts-'))
  const old = { ...process.env }
  const hash = (text: string) => createHash('sha256').update(text).digest('hex')
  try {
    const candidate = join(root, 'candidate.tgz')
    writeFileSync(candidate, 'candidate bytes')
    process.env.SUITE_CANDIDATE_TARBALL = candidate
    process.env.SUITE_CANDIDATE_SHA256 = hash('candidate bytes')
    process.env.SUITE_CONSUMER_EVIDENCE = join(root, 'evidence.json')
    const archives = Array.from({ length: 11 }, (_, index) => {
      const path = join(root, `archive-${index}.tgz`)
      writeFileSync(path, `archive ${index}`)
      return {
        name: `package-${index}`,
        repository: `repo-${index}`,
        version: '1.0.0',
        commit: 'deadbeef',
        sha256: hash(`archive ${index}`),
        path,
      }
    })
    const manifest = join(root, 'archives.json')
    writeFileSync(manifest, JSON.stringify({ archives }))
    process.env.SUITE_ARCHIVES = manifest
    assertCandidatePath(candidate)
    assert.throws(() => assertCandidatePath(join(root, 'substitute.tgz')), /Conflicting/)
    assert.equal(await verifyCandidate(candidate), hash('candidate bytes'))
    const loadedArchives = await readSuiteArchives()
    assert.equal(loadedArchives.length, 11)
    process.env.SUITE_CANDIDATE_SHA256 = hash('substitute')
    await assert.rejects(verifyCandidate(candidate), /digest mismatch/)
    process.env.SUITE_CANDIDATE_SHA256 = hash('candidate bytes')
    await writeSuiteEvidence(
      '@kevinjohn/adonisjs-origin-guard',
      '1.2.3',
      hash('candidate bytes'),
      'latest'
    )
    assert.deepEqual(JSON.parse(readFileSync(process.env.SUITE_CONSUMER_EVIDENCE!, 'utf8')), {
      name: '@kevinjohn/adonisjs-origin-guard',
      version: '1.2.3',
      sha256: hash('candidate bytes'),
      profile: 'latest',
      database: 'none',
      archives: { '@kevinjohn/adonisjs-origin-guard': hash('candidate bytes') },
    })
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in old)) delete process.env[key]
    Object.assign(process.env, old)
    rmSync(root, { recursive: true, force: true })
  }
})
