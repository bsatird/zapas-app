// Only the test address sends people to the permanent one (docs/21-pwa-release.md).
import { ADDRESS, movedTo } from './moved';

it.each(['zapas-pwa-test.pages.dev', '2df807ae.zapas-pwa-test.pages.dev'])('sends to the permanent address from %s', (host) => {
  expect(movedTo(host)).toBe(ADDRESS);
});

it.each([ADDRESS, `2df807ae.${ADDRESS}`, 'localhost', 'not-zapas-pwa-test.pages.dev', ''])('says nothing at «%s»', (host) => {
  expect(movedTo(host)).toBeNull();
});
