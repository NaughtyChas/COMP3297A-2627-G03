// Missing, skipped and cancelled jobs must fail just like failed jobs.
const jobs = JSON.parse(process.env.NEEDS_JSON || '{}')
if (['check', 'docker'].some(name => jobs[name]?.result !== 'success') ||
    Object.values(jobs).some(job => job.result !== 'success')) {
  console.error('Every mandatory CI job must succeed.')
  process.exit(1)
}
console.log('All mandatory CI jobs succeeded.')
