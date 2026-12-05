import { afterEach, describe, expect, it } from 'vitest'
import { isSensitiveEnvEntry, scrubbedParentEnv } from '../src/index.ts'

// Synthetic values only: none of these is a real credential.
const PROBES: Record<string, string> = {
  SCRUB_PROBE_MEMORY_DSN: 'postgresql://probe:synthetic@127.0.0.1:5432/probe',
  scrub_probe_lower_dsn: 'host=127.0.0.1 dbname=probe',
  DSN: 'host=127.0.0.1',
  SCRUB_PROBE_DATABASE_URL: 'postgres://probe:synthetic@db.invalid:5432/probe',
  SCRUB_PROBE_REDIS: 'redis://default:synthetic@cache.invalid:6379',
  SCRUB_PROBE_PLAIN_URL: 'https://example.invalid/path?q=1',
  SCRUB_PROBE_USER_ONLY_URL: 'postgres://probe@db.invalid/probe',
  SCRUB_PROBE_DSNX: 'kept: the suffix must be exactly DSN',
  SCRUB_PROBE_EMAIL: 'probe@example.invalid',
  HTTPS_PROXY: 'http://probe:synthetic@proxy.invalid:8080',
}

describe('scrubbedParentEnv connection strings', () => {
  const saved = new Map<string, string | undefined>()
  afterEach(() => {
    for (const [name, value] of saved) {
      if (value === undefined) Reflect.deleteProperty(process.env, name)
      else process.env[name] = value
    }
    saved.clear()
  })
  const set = (values: Record<string, string>) => {
    for (const [name, value] of Object.entries(values)) {
      if (!saved.has(name)) saved.set(name, process.env[name])
      process.env[name] = value
    }
  }

  it('drops *_DSN names and URL values that carry a password, keeps the rest', () => {
    set(PROBES)
    const env = scrubbedParentEnv()
    expect(env.SCRUB_PROBE_MEMORY_DSN).toBeUndefined()
    expect(env.scrub_probe_lower_dsn).toBeUndefined()
    expect(env.DSN).toBeUndefined()
    expect(env.SCRUB_PROBE_DATABASE_URL).toBeUndefined()
    expect(env.SCRUB_PROBE_REDIS).toBeUndefined()
    expect(env.SCRUB_PROBE_PLAIN_URL).toBe(PROBES.SCRUB_PROBE_PLAIN_URL)
    expect(env.SCRUB_PROBE_USER_ONLY_URL).toBe(PROBES.SCRUB_PROBE_USER_ONLY_URL)
    expect(env.SCRUB_PROBE_DSNX).toBe(PROBES.SCRUB_PROBE_DSNX)
    expect(env.SCRUB_PROBE_EMAIL).toBe(PROBES.SCRUB_PROBE_EMAIL)
    expect(env.PATH ?? env.Path).toBeDefined()
  })

  it('keeps an authenticated proxy so a child routes like its parent', () => {
    set({ HTTPS_PROXY: PROBES.HTTPS_PROXY })
    expect(isSensitiveEnvEntry('HTTPS_PROXY', PROBES.HTTPS_PROXY)).toBe(false)
    expect(isSensitiveEnvEntry('https_proxy', PROBES.HTTPS_PROXY)).toBe(false)
    expect(isSensitiveEnvEntry('SOME_URL', PROBES.HTTPS_PROXY)).toBe(true)
  })

  it('still drops the names the original pattern covers', () => {
    expect(isSensitiveEnvEntry('SCRUB_PROBE_TOKEN', 'x')).toBe(true)
    expect(isSensitiveEnvEntry('scrub_probe_api_key', 'x')).toBe(true)
    expect(isSensitiveEnvEntry('SCRUB_PROBE_PASSWORD', 'x')).toBe(true)
    expect(isSensitiveEnvEntry('SCRUB_PROBE_SECRET', 'x')).toBe(true)
    expect(isSensitiveEnvEntry('SCRUB_PROBE_PLAIN', 'visible')).toBe(false)
  })
})
