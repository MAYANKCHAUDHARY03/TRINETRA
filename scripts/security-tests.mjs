import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, resolve } from 'node:path'

const pythonCandidates = process.platform === 'win32'
  ? [join('cyber-ir-api', 'venv', 'Scripts', 'python.exe'), 'python']
  : [join('cyber-ir-api', 'venv', 'bin', 'python'), 'python3', 'python']
const python = pythonCandidates.map(candidate => candidate === 'python' || candidate === 'python3' ? candidate : resolve(candidate))
  .find(candidate => candidate === 'python' || candidate === 'python3' || existsSync(candidate))
const checks = [
  ['Next.js API security tests', process.execPath, ['--test', 'tests/security/api.security.test.mjs'], process.cwd()],
  ['FastAPI security tests', python, ['-m', 'unittest', 'test_security.py', '-v'], join(process.cwd(), 'cyber-ir-api')],
]
let failed = false

for (const [label, command, args, cwd] of checks) {
  console.log(`\n=== ${label} ===`)
  if (!command) {
    failed = true
    console.log(`RESULT: COULD NOT VERIFY — ${label} (Python is not installed)`)
    continue
  }
  const result = spawnSync(command, args, { cwd, stdio: 'inherit' })
  if (result.error || result.status !== 0) {
    failed = true
    console.log(`RESULT: FAILED or COULD NOT VERIFY — ${label}`)
  } else {
    console.log(`RESULT: PASSED — ${label}`)
  }
}

console.log(`\nSecurity tests complete: ${failed ? 'one or more suites failed or could not be verified' : 'all suites passed'}`)
process.exitCode = failed ? 1 : 0
