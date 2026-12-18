// Serves the CRM API from the same address as the app when CRM_API_PROXY_TARGET is set
// (e.g. http://127.0.0.1:5005). Browsers then talk to one origin only, which also suits
// a single public domain for hosting and the Claude connector.
import { proxyRequest, getRequestIP } from 'h3';

const PREFIXES = ['/api/', '/uploads/', '/socket.io/', '/oauth/', '/.well-known/oauth-', '/.well-known/openid-configuration'];
const EXACT = ['/api', '/mcp'];

export default defineEventHandler((event) => {
  const target = process.env.CRM_API_PROXY_TARGET;
  if (!target) return;
  const path = event.path || '/';
  const pathname = path.split('?')[0];
  if (!EXACT.includes(pathname) && !PREFIXES.some(prefix => pathname.startsWith(prefix))) return;
  const ip = getRequestIP(event, { xForwardedFor: false });
  return proxyRequest(event, `${target.replace(/\/+$/, '')}${path}`, {
    streamRequest: true,
    headers: ip ? { 'x-forwarded-for': ip } : undefined
  });
});
