// __tests__/helpers/axiosMock.ts
//
// Mock HTTP layer for axios. The src code builds apiClient (src/service/api.ts)
// with its own interceptors, so instead of stubbing axios itself we swap the
// ADAPTER — every request goes through the real interceptor chain (envelope
// unwrap, 401 refresh, error mapping) and only the network is fake.
//
// Usage:
//   const adapter = makeAdapter((config) => statusBodyFor(config));
//   apiClient.defaults.adapter = adapter;
//   // ... call service methods, inspect adapter.mock.calls

import { InternalAxiosRequestConfig } from 'axios';
import { AxiosRequestConfig } from 'axios';

export interface MockReply {
  status: number;
  data?: unknown;
  headers?: Record<string, string>;
}

export type RouteHandler = (
  config: InternalAxiosRequestConfig
) => MockReply | Promise<MockReply>;

export interface RecordedRequest {
  method: string;
  url: string;
  fullUrl?: string;
  body: unknown;
  params: unknown;
  headers: Record<string, unknown>;
}

/** Record each request in an easily-inspectable shape. */
export function toRequest(config: InternalAxiosRequestConfig): RecordedRequest {
  let body: unknown = config.data;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      /* leave as string */
    }
  }
  const headers: Record<string, unknown> = {};
  const h = config.headers as unknown as Record<string, unknown> | undefined;
  if (h) {
    for (const key of ['Authorization', 'Content-Type', 'Accept']) {
      if (h[key] !== undefined) headers[key] = h[key];
    }
  }
  return {
    method: (config.method ?? 'get').toLowerCase(),
    url: config.url ?? '',
    fullUrl: config.baseURL ? `${config.baseURL}${config.url ?? ''}` : (config.url ?? ''),
    body,
    params: config.params,
    headers,
  };
}

/** Build an axios adapter function backed by a route handler. */
export function makeAdapter(handler: RouteHandler) {
  return jest.fn(async (config: InternalAxiosRequestConfig) => {
    const reply = await handler(config);
    return {
      status: reply.status,
      statusText: reply.status < 400 ? 'HTTP OK' : 'HTTP Error',
      data: reply.data ?? '',
      headers: reply.headers ?? {},
      config,
    };
  });
}

/** Install an adapter on an axios instance and return the jest mock. */
export function installAdapter(
  client: { defaults: { adapter?: unknown } },
  handler: RouteHandler
) {
  const adapter = makeAdapter(handler);
  (client.defaults as { adapter?: unknown }).adapter = adapter;
  return adapter;
}

/** A request that never matches — used to assert no network call escapes. */
export function blockAll(): RouteHandler {
  return () => ({ status: 500, data: { message: 'unexpected request' } });
}

// Re-export for convenience in test files
export type { AxiosRequestConfig };
