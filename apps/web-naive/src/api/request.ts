/**
 * 该文件可自行根据业务逻辑进行调整
 */
import type { RequestClientOptions } from '@vben/request';

import { useAppConfig } from '@vben/hooks';
import { i18n } from '@vben/locales';
import { preferences } from '@vben/preferences';
import {
  authenticateResponseInterceptor,
  defaultResponseInterceptor,
  errorMessageResponseInterceptor,
  RequestClient,
} from '@vben/request';
import { useAccessStore } from '@vben/stores';

import { message } from '#/adapter/naive';
import { useAuthStore } from '#/store';

import { refreshTokenApi } from './core';

const { apiURL } = useAppConfig(import.meta.env, import.meta.env.PROD);

function formatToken(token: null | string) {
  return token ? `Bearer ${token}` : null;
}

/** 物理设备标识：就地生成并持久化，多点登录按它限流 */
function deviceId() {
  const key = 'matrix_device_id';
  let id = localStorage.getItem(key);
  if (!id) {
    // HTTP 明文（非安全上下文）下 crypto.randomUUID 不可用，用时间戳+随机数生成
    id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(key, id);
  }
  return id;
}

/**
 * 重新认证（清 token + 登出 + 跳登录页）的幂等守卫。
 * 多个并发请求同时收到 401，或 logout 自身失败再次触发认证流程时，
 * 只允许真正执行一次，避免重复登出 / 重复跳转 / 自我递归。
 */
let reAuthenticating = false;

function createRequestClient(baseURL: string, options?: RequestClientOptions) {
  const client = new RequestClient({
    ...options,
    baseURL,
  });

  /**
   * 重新认证逻辑
   */
  async function doReAuthenticate() {
    // 幂等：并发 401 或递归触发只处理一次，防止重复登出与跳转
    if (reAuthenticating) {
      return;
    }
    reAuthenticating = true;
    try {
      console.warn('Access token or refresh token is invalid or expired. ');
      const accessStore = useAccessStore();
      const authStore = useAuthStore();
      accessStore.setAccessToken(null);
      if (
        preferences.app.loginExpiredMode === 'modal' &&
        accessStore.isAccessChecked
      ) {
        accessStore.setLoginExpired(true);
      } else {
        await authStore.logout();
      }
    } finally {
      reAuthenticating = false;
    }
  }

  /**
   * 刷新token逻辑
   */
  async function doRefreshToken() {
    const accessStore = useAccessStore();
    const resp = await refreshTokenApi();
    const newToken = resp.data;
    accessStore.setAccessToken(newToken);
    return newToken;
  }

  // 请求头处理
  client.addRequestInterceptor({
    fulfilled: async (config) => {
      const accessStore = useAccessStore();

      config.headers.Authorization = formatToken(accessStore.accessToken);
      config.headers['X-Device-Id'] = deviceId();
      config.headers['Accept-Language'] =
        i18n.global.locale.value || preferences.app.locale;
      return config;
    },
  });

  // 处理返回的响应数据格式
  client.addResponseInterceptor(
    defaultResponseInterceptor({
      codeField: 'code',
      dataField: 'data',
      successCode: 0,
    }),
  );

  // token过期的处理
  client.addResponseInterceptor(
    authenticateResponseInterceptor({
      client,
      doReAuthenticate,
      doRefreshToken,
      enableRefreshToken: preferences.app.enableRefreshToken,
      formatToken,
    }),
  );

  // 通用的错误处理,如果没有进入上面的错误处理逻辑，就会进入这里
  client.addResponseInterceptor(
    errorMessageResponseInterceptor((msg: string, error) => {
      // 这里可以根据业务进行定制,你可以拿到 error 内的信息进行定制化处理，根据不同的 code 做不同的提示，而不是直接使用 message.error 提示 msg
      // 当前mock接口返回的错误字段是 error 或者 message
      const responseData = error?.response?.data ?? {};
      const errorMessage = responseData?.error ?? responseData?.message ?? '';
      // 如果没有错误信息，则会根据状态码进行提示
      message.error(errorMessage || msg);
    }),
  );

  return client;
}

export const requestClient = createRequestClient(apiURL, {
  responseReturn: 'data',
});

/**
 * 退出登录专用 client。
 *
 * logout 是「会话终止」动作：无论返回 200 还是 401，前端都只做本地清理并跳登录页。
 * 它绝不能注册 authenticateResponseInterceptor —— 否则 logout 自身返回 401 时会被
 * doReAuthenticate 接管，再次调用 logout，形成「401 → 重新认证 → logout → 401」死循环。
 *
 * 这里仍注入 Authorization，让后端能撤销服务端 token 会话（正常退出路径）；
 * 但 401 不再触发任何重新认证，错误交由调用方 authStore.logout 的 try/catch 吞掉。
 */
function createLogoutClient(baseURL: string) {
  const client = new RequestClient({ baseURL, responseReturn: 'data' });

  client.addRequestInterceptor({
    fulfilled: (config) => {
      const accessStore = useAccessStore();
      config.headers.Authorization = formatToken(accessStore.accessToken);
      config.headers['X-Device-Id'] = deviceId();
      return config;
    },
  });

  // 仅统一解包，不注册认证拦截 / 刷新拦截 / 错误提示拦截
  client.addResponseInterceptor(
    defaultResponseInterceptor({
      codeField: 'code',
      dataField: 'data',
      successCode: 0,
    }),
  );

  return client;
}

export const logoutRequestClient = createLogoutClient(apiURL);

export const baseRequestClient = new RequestClient({ baseURL: apiURL });
