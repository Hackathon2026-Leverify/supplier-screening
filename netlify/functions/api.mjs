// Netlify entry point for every /api call. The logic is in shared/app.js.
import { handleApi } from '../../shared/app.js';
import { Bad } from '../../shared/http.js';
import { ai, blobJobs, getAuth, openBlobs } from '../../shared/netlify.js';

export default async (req, context) => {
  const url = new URL(req.url);
  try {
    const auth = await getAuth();
    const r = await handleApi({ auth, open: openBlobs, jobs: blobJobs(url.origin, auth), ai, poll: { busy: 2500, idle: 60000 } }, {
      method: req.method, path: url.pathname, host: url.host, origin: req.headers.get('origin'), cookie: req.headers.get('cookie'), client: context.ip, secure: url.protocol === 'https:', body: () => req.text(),
    });
    return new Response(r.body, { status: r.status, headers: r.headers });
  } catch (e) {
    if (!(e instanceof Bad)) console.error(e);
    return Response.json({ error: e instanceof Bad ? e.message : 'Something went wrong on the server. See the function log in Netlify.' }, { status: e instanceof Bad ? e.code : 500, headers: { 'cache-control': 'no-store' } });
  }
};
export const config = { path: '/api/*' };
