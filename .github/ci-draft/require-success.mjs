// Run this job with always(); only explicit success may pass the gate.
let jobs
try {
  jobs = JSON.parse(process.env.NEEDS_JSON ?? '')
} catch {
  console.error('CI job results are missing or are not valid JSON.')
  process.exit(1)
}

const names = new Set(['configure', 'check', ...Object.keys(jobs ?? {})])
const failed = [...names].filter(
  name => jobs?.[name]?.result !== 'success'
)
if (failed.length > 0) {
  for (const name of failed) {
    console.error(`${name}: ${jobs?.[name]?.result ?? 'missing'}`)
  }
  process.exit(1)
}
console.log('All required engineering checks succeeded.')
