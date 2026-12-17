import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ungroundedNumbers, validate, templateScript } from '../src/script.mjs';
const story = { format: 'asteroid', headline: '(2026 XH7)', facts: [['distance from Earth', '1,823,956 km'], ['distance in lunar distances', '4.74 times the Earth–Moon distance'], ['relative speed', '6.5 km/s (23,400 km/h)'], ['estimated size', '20–45 m'], ['speed vs airliner', 'about 26 times a typical airliner cruise speed of 900 km/h'], ['risk', 'safe flyby']], sources: [{ label: 'JPL' }] };
test('grounded numbers pass, invented numbers are caught', () => {
  assert.deepEqual(ungroundedNumbers('It passes 1,823,956 km away at 6.5 km/s, 26 times an airliner.', story.facts), []);
  assert.deepEqual(ungroundedNumbers('It weighs 50000 tonnes.', story.facts), [50000]);
});
test('validator rejects clickbait and wrong length', () => {
  const p = validate({ title: 'NASA warns!', hook: 'x', lines: ['a', 'b'], caption: '' }, story);
  assert.ok(p.some((x) => x.includes('clickbait')));
  assert.ok(p.some((x) => x.includes('4–9 lines')));
});
test('template script is always valid enough to ship and fully grounded', () => {
  const t = templateScript(story);
  assert.deepEqual(ungroundedNumbers([t.title, t.hook, ...t.lines].join(' '), story.facts), []);
});
