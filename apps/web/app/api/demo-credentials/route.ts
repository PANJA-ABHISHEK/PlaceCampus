import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (process.env.NODE_ENV !== 'development') {
    return Response.json({ error: 'Unavailable' }, { status: 404 });
  }

  const host = request.headers.get('host');
  const origin = request.headers.get('origin');
  if (!host || !origin) {
    return Response.json({ error: 'Unavailable' }, { status: 403 });
  }

  let originUrl: URL;
  let hostUrl: URL;
  try {
    originUrl = new URL(origin);
    hostUrl = new URL(`http://${host}`);
  } catch {
    return Response.json({ error: 'Unavailable' }, { status: 403 });
  }
  if (
    originUrl.host !== host ||
    !['localhost', '127.0.0.1', '::1'].includes(hostUrl.hostname)
  ) {
    return Response.json({ error: 'Unavailable' }, { status: 403 });
  }

  // The API loads the workspace-root .env file; the web app normally does not.
  // Read only this key so the password never enters the client bundle.
  let password = process.env.DEMO_ACCOUNT_PASSWORD;
  if (!password) {
    try {
      const envFile = await readFile(resolve(process.cwd(), '../../.env'), 'utf8');
      const assignment = envFile.match(/^\s*(?:export\s+)?DEMO_ACCOUNT_PASSWORD\s*=\s*(.*)\s*$/m);
      password = assignment?.[1]?.trim();
      if (password?.startsWith('"') && password.endsWith('"')) {
        password = JSON.parse(password) as string;
      } else if (password?.startsWith("'") && password.endsWith("'")) {
        password = password.slice(1, -1);
      } else {
        password = password?.replace(/\s+#.*$/, '').trim();
      }
    } catch {
      // Handled as an unconfigured local demo password below.
    }
  }
  if (!password) {
    return Response.json({ error: 'Local demo password is not configured' }, { status: 503 });
  }

  return Response.json(
    { password },
    { headers: { 'Cache-Control': 'no-store, private' } },
  );
}
