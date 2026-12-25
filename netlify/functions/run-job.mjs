// Runs one scan or validation in the background (up to 15 minutes). Only the api function can start it.
import { getAuth, runJob } from '../../shared/netlify.js';

export default async req => {
  try {
    const { id, sig } = await req.json(), auth = await getAuth();
    if (typeof id === 'string' && auth.matches('job:' + id, sig)) await runJob(id); else console.warn('Refused a run without a valid signature');
  } catch (e) { console.error(e); }
};
export const config = { path: '/internal/run-job', method: 'POST', background: true };
