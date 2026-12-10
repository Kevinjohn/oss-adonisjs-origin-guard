import { open, readFile, rm } from 'node:fs/promises'

/** Whether a process with this id is still running. */
function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/**
 * Takes the lock file for this process and returns its release. A lock whose recorded process has
 * ended, such as one left by a killed run, is replaced; a lock held by a running process throws.
 */
export async function acquireBuildLock(lock: string): Promise<() => Promise<void>> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const handle = await open(lock, 'wx')
      try {
        await handle.writeFile(String(process.pid))
      } finally {
        await handle.close()
      }
      return () => rm(lock, { force: true })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
      // The holder may release the lock between the failed open and this read.
      const recorded = await readFile(lock, 'utf8').catch((readError: NodeJS.ErrnoException) => {
        if (readError.code === 'ENOENT') return ''
        throw readError
      })
      const owner = Number(recorded.trim())
      if (Number.isSafeInteger(owner) && owner > 0 && isRunning(owner))
        throw new Error(
          `Another consumer run (process ${owner}) is building this checkout (${lock})`
        )
      if (attempt === 0) await rm(lock, { force: true })
    }
  }
  throw new Error(`Could not take the consumer build lock ${lock}`)
}
