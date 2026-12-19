import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'

const npmCli = process.env.npm_execpath
if (!npmCli) throw new Error('Run this command through npm so npm can locate its CLI.')
const pythonCandidate = process.platform === 'win32'
  ? join('cyber-ir-api', 'venv', 'Scripts', 'python.exe')
  : join('cyber-ir-api', 'venv', 'bin', 'python')
const python = existsSync(pythonCandidate) ? resolve(pythonCandidate) : (process.platform === 'win32' ? 'python' : 'python3')

const checks = [
  ['Security regression tests', process.execPath, [npmCli, 'run', 'test:security']],
  ['Dependency audit', process.execPath, [npmCli, 'audit']],
  ['Python dependency audit', python, ['-m', 'pip_audit', '-r', 'requirements.txt'], join(process.cwd(), 'cyber-ir-api')],
  ['Security static checks', process.execPath, [
    'node_modules/eslint/bin/eslint.js',
    'src/lib/api-security.ts', 'src/lib/llm.ts',
    'src/app/api/mentor/route.ts', 'src/app/api/playbook/generate/route.ts',
    'src/app/api/fir/generate/route.ts', 'src/app/api/pwned/route.ts',
    'src/app/api/video-gen/generate/route.ts', 'next.config.ts',
    'scripts/security-check.mjs', 'tests/security/api.security.test.mjs',
    'scripts/security-tests.mjs',
  ]],
]
let failed = false

for (const [label, command, args, cwd = process.cwd()] of checks) {
  console.log(`\n=== ${label} ===`)
  const result = spawnSync(command, args, { cwd, stdio: 'inherit' })
  if (result.error || result.status !== 0) {
    failed = true
    console.log(`RESULT: FAILED or COULD NOT VERIFY — ${label}`)
  } else {
    console.log(`RESULT: PASSED — ${label}`)
  }
}

console.log(`\nSecurity check complete: ${failed ? 'one or more checks failed or could not be verified' : 'all checks passed'}`)
process.exitCode = failed ? 1 : 0
