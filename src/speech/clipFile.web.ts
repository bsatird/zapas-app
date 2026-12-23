// The file of a recorded word: its address and how it is fetched (docs/19-pwa-speech.md).
import clips from './clips.json';

export const urlOfClip = (id: number): string => `/words/${clips.version}/${id}.mp3`;

const isPage = (response: Response) => !!response.headers.get('content-type')?.includes('text/html');

/** For a missing file Cloudflare Pages sends index.html with 200, and so it does for a new one in the
 * first minute after publishing. The browser would keep that page for a year (public/_headers). */
export async function fetchClip(url: string, init?: RequestInit): Promise<Response> {
  let response = await fetch(url, init);
  if (isPage(response)) response = await fetch(url, { cache: 'reload' });
  if (!response.ok || isPage(response)) throw new Error(`no such file, HTTP ${response.status}`);
  return response;
}
