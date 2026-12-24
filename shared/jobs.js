// Runs long jobs in the background and tracks their progress
import { randomUUID } from 'node:crypto';

const jobs = new Map();
export const listJobs = () => [...jobs.values()].map(({ ctl, ...j }) => j);
export const getJob = id => { const j = jobs.get(id); if (!j) return null; const { ctl, ...x } = j; return x; };
export function cancelJob(id) { const j = jobs.get(id); if (j?.status === 'running') { j.ctl.abort(); j.status = 'cancelled'; j.finishedAt = Date.now(); } return !!j; }
export function startJob(type, name, key, stages, fn) {
  for (const j of jobs.values()) if (j.status === 'running' && j.key === `${type}:${key}`) return j.id;
  const job = { id: randomUUID(), type, name, key: `${type}:${key}`, status: 'running', stages, stage: 0, detail: '', startedAt: Date.now(), ctl: new AbortController() };
  jobs.set(job.id, job);
  const live = () => { if (job.ctl.signal.aborted) throw new Error('cancelled'); };
  fn({ signal: job.ctl.signal, stage: (i, d = '') => { live(); job.stage = i; job.detail = d; }, detail: d => { job.detail = d; }, live })
    .then(r => { if (job.status === 'running') Object.assign(job, { status: 'done', result: r, stage: stages.length, finishedAt: Date.now() }); })
    .catch(e => { if (job.status === 'running') { console.error(e); Object.assign(job, { status: 'error', error: e.message || 'Unexpected error', finishedAt: Date.now() }); } });
  for (const [id, j] of jobs) if (j.finishedAt && Date.now() - j.finishedAt > 3600e3) jobs.delete(id);
  return job.id;
}
