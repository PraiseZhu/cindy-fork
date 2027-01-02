export interface ToolTaskFollowRegistration {
  callId: string;
  taskId: string;
  title: string;
  queryTool: string;
  queryArgs: Record<string, unknown>;
  initialDelayMs?: number;
  maxDurationMs?: number;
}

export interface ToolTaskOutput {
  text?: string;
  media?: Array<{
    kind: 'image' | 'video' | 'model';
    url: string;
    width?: number;
    height?: number;
  }>;
}

export interface ToolTaskFollowStatus {
  status: 'running' | 'succeeded' | 'failed' | 'cancelled' | 'unknown';
  nextPollMs?: number;
  progress?: number;
  output?: ToolTaskOutput;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

function text(value: unknown, limit = Infinity): value is string {
  return typeof value === 'string' && value.trim() !== '' && Array.from(value).length <= limit;
}

function integer(value: unknown, minimum: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum;
}

function queryArgs(value: unknown): Record<string, unknown> | null {
  if (!record(value)) return null;
  try {
    const json = JSON.stringify(value, (_, item) => {
      if (item === null || typeof item === 'boolean' || typeof item === 'string' ||
          Number.isFinite(item) || Array.isArray(item) || record(item)) return item;
      throw new TypeError('Expected JSON');
    });
    if (new TextEncoder().encode(json).length > 4096) return null;
    const parsed: unknown = JSON.parse(json);
    return record(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

const HOUR_MS = 3_600_000;

export function parseToolTaskFollowRegistration(value: unknown): Required<ToolTaskFollowRegistration> | null {
  if (!record(value)) return null;
  const { callId, taskId, title, queryTool, initialDelayMs = 0, maxDurationMs = 6 * HOUR_MS } = value;
  if (!text(callId) || !text(taskId, 128) || !text(title, 80) || !text(queryTool) ||
      !integer(maxDurationMs, 1) || maxDurationMs > 24 * HOUR_MS ||
      !integer(initialDelayMs, 0) || initialDelayMs >= maxDurationMs) return null;
  const args = queryArgs(value.queryArgs);
  return args && { callId, taskId, title, queryTool, queryArgs: args, initialDelayMs, maxDurationMs };
}

function mediaLink(value: unknown): value is NonNullable<ToolTaskOutput['media']>[number] {
  if (!record(value) || Object.keys(value).some(key => !['kind', 'url', 'width', 'height'].includes(key))) return false;
  const { kind, url, width, height } = value;
  if ((kind !== 'image' && kind !== 'video' && kind !== 'model') ||
      !text(url) || (width !== undefined && !integer(width, 1)) ||
      (height !== undefined && !integer(height, 1))) return false;
  try {
    const link = new URL(url);
    return (link.protocol === 'https:' || link.protocol === 'http:') && !link.username && !link.password;
  } catch {
    return false;
  }
}

export function parseToolTaskOutput(value: unknown): ToolTaskOutput | null {
  if (!record(value) || Object.keys(value).some(key => key !== 'text' && key !== 'media')) return null;
  const { text: summary, media } = value;
  if (summary !== undefined && !text(summary)) return null;
  if (media !== undefined && (!Array.isArray(media) || !media.every(mediaLink))) return null;
  if (!summary && !media?.length) return null;
  return { ...(summary && { text: summary }), ...(media && { media }) };
}

export function parseToolTaskFollowStatus(value: unknown): ToolTaskFollowStatus | null {
  if (!record(value)) return null;
  const { status, nextPollMs, progress } = value;
  if (status !== 'running' && status !== 'succeeded' && status !== 'failed' &&
      status !== 'cancelled' && status !== 'unknown') return null;
  if (nextPollMs !== undefined && (typeof nextPollMs !== 'number' || !Number.isFinite(nextPollMs))) return null;
  if (progress !== undefined && (typeof progress !== 'number' || !Number.isFinite(progress) ||
      progress < 0 || progress > 100)) return null;
  const output = value.output === undefined ? undefined : parseToolTaskOutput(value.output);
  if (output === null) return null;
  return {
    status,
    ...(nextPollMs !== undefined && { nextPollMs: Math.max(2000, Math.min(60000, nextPollMs)) }),
    ...(progress !== undefined && { progress }),
    ...(output && { output }),
  };
}
