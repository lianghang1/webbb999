import { LOGIN_PATH } from '@vben/constants';

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '../auth';

const mocks = vi.hoisted(() => ({
  accessStore: {
    setAccessCodes: vi.fn(),
    setAccessToken: vi.fn(),
    setIsAccessChecked: vi.fn(),
    setLoginExpired: vi.fn(),
  },
  currentRoute: { value: { fullPath: '/dashboard', path: '/dashboard' } },
  logoutApi: vi.fn().mockResolvedValue(undefined),
  resetAllStores: vi.fn(),
  routerReplace: vi.fn(),
  userStore: { setUserInfo: vi.fn() },
}));

vi.mock('vue-router', () => ({
  useRouter: () => ({
    currentRoute: mocks.currentRoute,
    replace: mocks.routerReplace,
  }),
}));

vi.mock('@vben/stores', () => ({
  resetAllStores: mocks.resetAllStores,
  useAccessStore: () => mocks.accessStore,
  useUserStore: () => mocks.userStore,
}));

vi.mock('@vben/preferences', () => ({
  preferences: { app: { defaultHomePath: '/dashboard' } },
}));

vi.mock('#/adapter/naive', () => ({
  notification: { success: vi.fn() },
}));

vi.mock('#/api', () => ({
  getAccessCodesApi: vi.fn(),
  getUserInfoApi: vi.fn(),
  loginApi: vi.fn(),
  logoutApi: mocks.logoutApi,
}));

vi.mock('#/locales', () => ({ $t: (key: string) => key }));

describe('authStore.logout', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('adds no redirect when the current route is already the login page', async () => {
    mocks.currentRoute.value = {
      fullPath: `${LOGIN_PATH}?redirect=%2Fdashboard`,
      path: LOGIN_PATH,
    };

    await useAuthStore().logout();

    expect(mocks.routerReplace).toHaveBeenCalledWith({
      path: LOGIN_PATH,
      query: {},
    });
  });

  it('still carries the return path when logging out from a business page', async () => {
    mocks.currentRoute.value = {
      fullPath: '/dashboard',
      path: '/dashboard',
    };

    await useAuthStore().logout();

    expect(mocks.routerReplace).toHaveBeenCalledWith({
      path: LOGIN_PATH,
      query: { redirect: encodeURIComponent('/dashboard') },
    });
  });

  it('still cleans up when logoutApi rejects with 401', async () => {
    // 回归用例：logout 接口返回 401 时必须被吞掉，仍完成本地清理与跳转。
    // 否则错误向外抛出会被认证拦截器再次接管，形成 401 → logout → 401 死循环。
    mocks.currentRoute.value = {
      fullPath: '/dashboard',
      path: '/dashboard',
    };
    mocks.logoutApi.mockRejectedValueOnce(new Error('401'));

    await expect(useAuthStore().logout()).resolves.toBeUndefined();

    expect(mocks.logoutApi).toHaveBeenCalledTimes(1);
    expect(mocks.resetAllStores).toHaveBeenCalledTimes(1);
    expect(mocks.routerReplace).toHaveBeenCalledWith({
      path: LOGIN_PATH,
      query: { redirect: encodeURIComponent('/dashboard') },
    });
  });

  it('keeps the URL bounded when logout runs repeatedly on the login page', async () => {
    // Regression test: logout used to nest the previous fullPath into `redirect`
    // again, so repeated logouts grew the URL without bound.
    let fullPath = LOGIN_PATH;

    for (let i = 0; i < 5; i += 1) {
      mocks.currentRoute.value = { fullPath, path: LOGIN_PATH };
      mocks.routerReplace.mockClear();

      await useAuthStore().logout();

      const navigated = mocks.routerReplace.mock.calls[0]?.[0] as {
        query?: Record<string, string>;
      };
      const redirect = navigated.query?.redirect;

      // vue-router encodes the query value once more when writing the URL
      fullPath =
        redirect === undefined
          ? LOGIN_PATH
          : `${LOGIN_PATH}?redirect=${encodeURIComponent(redirect)}`;
    }

    expect(fullPath).toBe(LOGIN_PATH);
  });
});
