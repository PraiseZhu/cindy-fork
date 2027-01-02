import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  parseToolTaskFollowRegistration, parseToolTaskFollowStatus, parseToolTaskOutput,
  type GhostHostFeatureFlags,
} from '../index.js';

const job = { callId: 'call-1', taskId: '42', title: 'Export', queryTool: 'lookup', queryArgs: { id: '42' } };
const image = { kind: 'image', url: 'https://example.org/result.png', width: 200, height: 100 };

describe('tool task registration', () => {
  it('leaves the host feature optional', () => {
    expectTypeOf<Pick<GhostHostFeatureFlags, 'tasks.followToolTasks'>>()
      .toEqualTypeOf<{ 'tasks.followToolTasks'?: boolean }>();
  });

  it('defaults to six hours and accepts the inclusive limits', () => {
    expect(parseToolTaskFollowRegistration(job)).toEqual({ ...job, initialDelayMs: 0, maxDurationMs: 21_600_000 });
    const limit = { ...job, taskId: '😀'.repeat(128), title: '图'.repeat(80),
      queryArgs: { x: '图'.repeat(1362) + 'aa' }, initialDelayMs: 3000, maxDurationMs: 86_400_000 };
    expect(parseToolTaskFollowRegistration(limit)).toEqual(limit);
  });

  it.each([
    { taskId: undefined }, { callId: undefined }, { title: undefined }, { queryTool: undefined },
    { queryTool: '  ' }, { queryTool: 1 }, { taskId: 'x'.repeat(129) }, { title: '字'.repeat(81) },
    { queryArgs: { x: '图'.repeat(1363) } }, { queryArgs: [] }, { queryArgs: { bad: NaN } },
    { initialDelayMs: -1 }, { maxDurationMs: 86_400_001 }, { maxDurationMs: 0 },
  ])('rejects invalid registration %#', patch => {
    expect(parseToolTaskFollowRegistration({ ...job, ...patch })).toBeNull();
  });
});

describe('query results', () => {
  it.each(['running', 'succeeded', 'failed', 'cancelled', 'unknown'])('accepts %s', status => {
    expect(parseToolTaskFollowStatus({ status })).toEqual({ status });
  });

  it.each([[0, 2000], [5000, 5000], [61000, 60000]])('clamps %i ms to %i ms', (nextPollMs, expected) => {
    expect(parseToolTaskFollowStatus({ status: 'running', nextPollMs, progress: 0 }))
      .toEqual({ status: 'running', nextPollMs: expected, progress: 0 });
  });

  it.each([{ status: 'done' }, { status: 'running', progress: 101 }, { status: 'running', nextPollMs: NaN }])(
    'rejects invalid status %#', value => expect(parseToolTaskFollowStatus(value)).toBeNull(),
  );

  it('keeps media links and dimensions', () => {
    const result = { status: 'succeeded', output: { text: 'Done', media: [image] } };
    expect(parseToolTaskFollowStatus(result)).toEqual(result);
  });

  it.each([{ base64: 'AQ==' }, { bytes: new Uint8Array([1]) }, { url: 'data:image/png;base64,AQ==' },
    { url: 'file:///tmp/image' }, { width: -1 }])('rejects unsafe media %#', patch => {
    const output = { media: [{ ...image, ...patch }] };
    expect(parseToolTaskOutput(output)).toBeNull();
    expect(parseToolTaskFollowStatus({ status: 'succeeded', output })).toBeNull();
  });
});
