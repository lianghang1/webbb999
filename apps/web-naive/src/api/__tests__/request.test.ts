import { describe, expect, it, vi } from 'vitest';

import { logoutRequestClient, requestClient } from '../request';

/**
 * 白盒回归：logout 必须走「不注册认证拦截器」的独立 client。
 *
 * 死循环根因：业务 client 的 authenticateResponseInterceptor 在 401 时调用
 * doReAuthenticate → authStore.logout → logoutApi。若 logout 也走同一个 client，
 * logout 返回 401 会再次进入 doReAuthenticate，形成无限递归。
 * 因此 logoutRequestClient 绝不能注册 authenticateResponseInterceptor。
 */
const h = vi.hoisted(() => {
  const AUTH = Symbol('auth-interceptor');

  interface FakeClient {
    baseURL: string;
    response: any[];
    request: any[];
  }

  const clients: FakeClient[] = [];

  class RequestClient implements FakeClient {
    baseURL: string;
    request: any[] = [];
    response: any[] = [];

    constructor(opts: { baseURL?: string } = {}) {
      this.baseURL = opts.baseURL ?? '';
      clients.push(this);
    }

    addRequestInterceptor(interceptor: any) {
      this.request.push(interceptor);
    }

    addResponseInterceptor(interceptor: any) {
      this.response.push(interceptor);
    }
  }

  return {
    AUTH,
    clients,
    RequestClient,
    authenticateResponseInterceptor: vi.fn(() => ({ __kind: AUTH })),
    defaultResponseInterceptor: vi.fn((cfg: any) => ({
      __kind: 'default',
      cfg,
    })),
    errorMessageResponseInterceptor: vi.fn((fn: any) => ({
      __kind: 'error',
      fn,
    })),
    accessStore: { accessToken: 'test-token', setAccessToken: vi.fn() },
  };
});

vi.mock('@vben/request', () => ({
  RequestClient: h.RequestClient,
  authenticateResponseInterceptor: h.authenticateResponseInterceptor,
  defaultResponseInterceptor: h.defaultResponseInterceptor,
  errorMessageResponseInterceptor: h.errorMessageResponseInterceptor,
}));
vi.mock('@vben/hooks', () => ({ useAppConfig: () => ({ apiURL: '/api' }) }));
vi.mock('@vben/locales', () => ({
  i18n: { global: { locale: { value: 'zh-CN' } } },
}));
vi.mock('@vben/preferences', () => ({
  preferences: {
    app: {
      enableRefreshToken: false,
      locale: 'zh-CN',
      loginExpiredMode: 'page',
    },
  },
}));
vi.mock('@vben/stores', () => ({ useAccessStore: () => h.accessStore }));
vi.mock('#/adapter/naive', () => ({ message: { error: vi.fn() } }));
vi.mock('#/store', () => ({ useAuthStore: () => ({ logout: vi.fn() }) }));
vi.mock('../core', () => ({ refreshTokenApi: vi.fn() }));

describe('logout client 认证拦截器隔离', () => {
  it('业务 client 注册认证拦截器，logout client 不注册', () => {
    const req = h.clients.find((c) => c === (requestClient as any));
    const logout = h.clients.find((c) => c === (logoutRequestClient as any));

    expect(req).toBeDefined();
    expect(logout).toBeDefined();
    // 业务 client 具备 401 → 重新认证能力
    expect(req?.response.some((i) => i?.__kind === h.AUTH)).toBe(true);
    // logout client 必须隔离，否则 401 会递归触发重新认证 → logout 死循环
    expect(logout?.response.some((i) => i?.__kind === h.AUTH)).toBe(false);
    // logout client 仍注入 Authorization，保证后端能撤销服务端会话
    expect(logout?.request.length).toBeGreaterThan(0);
  });

  it('logout client 与业务 client 是不同实例', () => {
    expect(requestClient).not.toBe(logoutRequestClient);
  });
});
