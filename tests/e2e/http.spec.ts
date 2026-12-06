import { test, expect } from '@playwright/test';
import { demoExamples } from '../../shared/demo';

test('HTTP proxy accepts same-origin demos and returns verified evidence', async ({ request }) => {
  const example = demoExamples.find(example => example.id === 'specific')!;
  const response = await request.post('/api/analyse', {
    headers: { Origin: 'http://127.0.0.1:5173', 'x-forwarded-for': '10.2.1.1' },
    data: { source: example.source, mode: 'demo', exampleId: example.id },
  });
  expect(response.status()).toBe(200);
  expect(response.headers()['cache-control']).toContain('no-store');
  const result = await response.json();
  expect(result.mode).toBe('demo');
  for (const item of result.requirements) for (const span of item.evidence) expect(result.source.slice(span.start, span.end)).toBe(span.quote);
});

test('HTTP rejects cross-origin requests, wrong methods, MIME types and malformed JSON', async ({ request }) => {
  expect((await request.get('/api/analyse')).status()).toBe(405);
  expect((await request.post('/api/analyse', { headers: { 'Content-Type': 'application/jsonbad' }, data: '{}' })).status()).toBe(415);
  expect((await request.post('/api/analyse', { headers: { 'Content-Type': 'application/json', Origin: 'https://untrusted.example' }, data: '{}' })).status()).toBe(403);
  expect((await request.post('/api/analyse', { headers: { 'Content-Type': 'application/json' }, data: '{malformed' })).status()).toBe(400);
});

test('HTTP rejects oversized input and keeps configuration free of secrets', async ({ request }) => {
  expect((await request.post('/api/analyse', { data: { source: 'a'.repeat(8001), mode: 'live' } })).status()).toBe(400);
  expect((await request.post('/api/analyse', { headers: { 'Content-Type': 'application/json' }, data: JSON.stringify({ source: 'a'.repeat(65000), mode: 'live' }) })).status()).toBe(413);
  const config = await request.get('/api/config');
  expect(config.status()).toBe(200);
  expect(Object.keys(await config.json())).toEqual(['liveAvailable']);
});
