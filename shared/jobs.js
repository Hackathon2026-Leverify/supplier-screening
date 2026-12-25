// Long runs (scans and validations) on your own computer: in the background of the same program, tracked in memory.
// shared/netlify.js offers the same four functions for Netlify.
import { randomUUID } from 'node:crypto';
import { withStore } from './store.js';

/** Runs one job: gather the facts, then save them on whatever the data looks like by then. */
export async function execute(runner, input, open, job) {
  const { db } = await open(), facts = await runner.run(input, db, job); job.live();
  return withStore(open, async s => { const r = runner.commit(s.db, input, facts); await s.save(); return r; });
}
export const newJob = (type, name, key, stages) => ({ id: randomUUID(), type, name, key: `${type}:${key}`, status: 'running', stages, stage: 0, detail: '', startedAt: Date.now() });
/** What a runner uses to report progress; every call stops the run once it was cancelled. */
export function reporter(job, signal) {
  const live = () => { if (signal.aborted) throw new Error('cancelled'); };
  return { signal, live, stage: (i, d = '') => { live(); job.stage = i; job.detail = d; }, detail: d => { job.detail = d; } };
}

export function memoryJobs(open, runners) {
  const jobs = new Map(), view = ({ ctl, ...j }) => j;
  return {
    list: () => [...jobs.values()].map(view),
    get: id => jobs.has(id) ? view(jobs.get(id)) : null,
    cancel(id) { const j = jobs.get(id); if (j?.status === 'running') { j.ctl.abort(); j.status = 'cancelled'; j.finishedAt = Date.now(); } return !!j; },
    start(type, name, key, input) {
      for (const j of jobs.values()) if (j.status === 'running' && j.key === `${type}:${key}`) return j.id;
      const job = { ...newJob(type, name, key, runners[type].stages), ctl: new AbortController() }; jobs.set(job.id, job);
      execute(runners[type], input, open, reporter(job, job.ctl.signal))
        .then(r => { if (job.status === 'running') Object.assign(job, { status: 'done', result: r, stage: job.stages.length, finishedAt: Date.now() }); })
        .catch(e => { if (job.status === 'running') { console.error(e); Object.assign(job, { status: 'error', error: e.message || 'Unexpected error', finishedAt: Date.now() }); } });
      for (const [id, j] of jobs) if (j.finishedAt && Date.now() - j.finishedAt > 3600e3) jobs.delete(id);
      return job.id;
    },
  };
}
