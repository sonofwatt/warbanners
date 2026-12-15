import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { HOME_STRIP_SIZE, HomeScene } from './HomeScene';

test('the Home scene is a hidden picture of a board island, sized before it loads', () => {
  const html = renderToStaticMarkup(<HomeScene />);
  expect(html).toMatch(/<img class="home-scene"/);
  expect(html).toContain('aria-hidden="true"');
  expect(html).toContain('alt=""');
  expect(html).toMatch(/src="[^"]*home-strip[^"]*\.webp"/);
  expect(html).toContain(`width="${HOME_STRIP_SIZE.width}"`);
  expect(html).toContain(`height="${HOME_STRIP_SIZE.height}"`);
});
