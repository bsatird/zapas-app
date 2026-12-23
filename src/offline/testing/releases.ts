// Two releases of a very small app.
import type { Site } from './workerScope';

const JS = 'text/javascript';
const MP3 = 'audio/mpeg';
export const one: Site = {
  '/': { body: '<html>one</html>' },
  '/app-1.js': { body: 'app one', type: JS },
  '/words.db': { body: 'all the words', type: 'application/octet-stream' },
  '/correct.wav': { body: '0123456789', type: 'audio/wav' },
  '/words/2/7.mp3': { body: 'abcdefghij', type: MP3 },
};
export const two: Site = {
  ...one,
  '/': { body: '<html>two</html>' },
  '/app-2.js': { body: 'app two', type: JS },
};
delete two['/app-1.js'];
