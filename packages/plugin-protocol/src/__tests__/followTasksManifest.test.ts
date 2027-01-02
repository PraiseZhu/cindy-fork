import { expect, it } from 'vitest';
import { validateGhostManifest } from '../manifest.js';

const base = { schemaVersion: 3, minCindyVersion: '0.1.0', id: 'job-demo', name: 'Jobs', version: '1.0.0', entry: 'main.js' };

it('preserves the entire legacy manifest without followTasks', () => {
  const legacy = validateGhostManifest({ ...base, agent: { tasks: true, hiddenTasks: true } });
  expect(legacy.ok).toBe(true);
  expect(JSON.stringify(legacy)).toMatchInlineSnapshot(`"{"ok":true,"manifest":{"schemaVersion":3,"id":"job-demo","name":"Jobs","version":"1.0.0","minCindyVersion":"0.1.0","kind":"chip","entry":"main.js","agent":{"tasks":true,"hiddenTasks":true}}}"`);
});

it.each([true, false])('preserves explicit followTasks: %s independently of tasks', followTasks => {
  const parsed = validateGhostManifest({ ...base, agent: { followTasks } });
  expect(parsed.ok && parsed.manifest.agent).toStrictEqual({ followTasks });
});

it.each([null, 1, 'true', {}, []])('rejects non-boolean followTasks: %j', followTasks => {
  const parsed = validateGhostManifest({ ...base, agent: { tasks: true, followTasks } });
  expect(parsed).toMatchObject({ ok: false, reason: expect.stringContaining('followTasks') });
});
