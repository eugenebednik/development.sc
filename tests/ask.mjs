// Asks the site for an address.
//
//   SITE_ORIGIN=http://127.0.0.1:8910   one server on this computer; the name goes in the Host header
//   SITE_ORIGIN=live                    the live addresses, over https
import http from 'node:http';
import https from 'node:https';

export const HOME = 'development.sc';
export const MCP = 'blackbox.development.sc';
/** The setup site's first name: it only redirects to MCP now. */
export const MCP_OLD = 'mcp.development.sc';
export const WWW = 'www.development.sc';
export const FLY = 'development-sc.fly.dev';

const origin = process.env.SITE_ORIGIN;
if (!origin) {
  throw new Error('Set SITE_ORIGIN to the local server (for example http://127.0.0.1:8910) or to "live".');
}
export const live = origin === 'live';
export const localPort = live ? null : new URL(origin).port;

/** One request; redirects are not followed. `plain` asks the live site over http instead of https. */
export function ask(host, path = '/', { method = 'GET', headers = {}, plain = false } = {}) {
  const target = new URL(path, live ? `${plain ? 'http' : 'https'}://${host}` : origin);
  const lib = target.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const request = lib.request(
      target,
      { method, timeout: 20000, headers: { 'user-agent': 'development.sc-checks', ...headers, ...(live ? {} : { host }) } },
      (response) => {
        const parts = [];
        response.on('data', (part) => parts.push(part));
        response.on('end', () => {
          const body = Buffer.concat(parts);
          resolve({ status: response.statusCode, headers: response.headers, body, text: body.toString('utf8') });
        });
      },
    );
    request.on('timeout', () => request.destroy(new Error(`${target} did not answer within 20 seconds`)));
    request.on('error', reject);
    request.end();
  });
}
