import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from '@japa/runner'
import { acquireBuildLock } from '../../bin/helpers/build_lock.ts'

test.group('consumer build lock', (group) => {
  let lock = ''
  group.each.setup(async () => {
    const directory = await mkdtemp(join(tmpdir(), 'origin-guard-build-lock-'))
    lock = join(directory, 'consumer-build.lock')
    return () => rm(directory, { recursive: true, force: true })
  })

  test('records this process and removes the lock on release', async ({ assert }) => {
    const release = await acquireBuildLock(lock)
    assert.equal(await readFile(lock, 'utf8'), String(process.pid))
    await release()
    await assert.rejects(() => readFile(lock, 'utf8'), /ENOENT/)
  })

  test('refuses a lock held by a running process', async ({ assert }) => {
    await writeFile(lock, String(process.pid))
    await assert.rejects(
      () => acquireBuildLock(lock),
      `Another consumer run (process ${process.pid}) is building this checkout (${lock})`
    )
    assert.equal(await readFile(lock, 'utf8'), String(process.pid))
  })

  test('replaces a lock left by a process that has ended', async ({ assert }) => {
    const ended = spawnSync(process.execPath, ['-e', ''])
    await writeFile(lock, String(ended.pid))
    const release = await acquireBuildLock(lock)
    assert.equal(await readFile(lock, 'utf8'), String(process.pid))
    await release()
  })
})
