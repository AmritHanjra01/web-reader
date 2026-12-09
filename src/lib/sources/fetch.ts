import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export const defaultUserAgentString =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/113.0.0.0 Mobile Safari/537.36';

interface FetchParams {
  url: string;
  init?: RequestInit;
  sourceId?: number; // Ignored in web version, kept for API compatibility
}

export const fetchApi = async ({ url, init }: FetchParams): Promise<Response> => {
  const headers = new Headers({
    'User-Agent': defaultUserAgentString,
    ...init?.headers,
  });
  return fetch(url, { ...init, headers });
};

export const fetchHtml = async (params: FetchParams): Promise<string> => {
  const res = await fetchApi(params);
  const html = await res.text();

  if (
    html.includes('Enable JavaScript and cookies to continue') ||
    html.includes('Checking if the site connection is secure') ||
    html.includes('Verify below to continue reading') ||
    html.includes('Cloudflare')
  ) {
    try {
      const { stdout } = await execAsync(`curl -s -A "${defaultUserAgentString}" "${params.url}"`);
      if (stdout && !stdout.includes('Enable JavaScript and cookies to continue')) {
        return stdout;
      }
    } catch (err) {
      console.error("Curl fallback failed:", err);
    }
    throw Error("Cloudflare protection blocked the request.");
  }

  return html;
};
