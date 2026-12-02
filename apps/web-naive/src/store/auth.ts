import type { Recordable, UserInfo } from '@vben/types';

import { ref } from 'vue';
import { useRouter } from 'vue-router';

import { LOGIN_PATH } from '@vben/constants';
import { preferences } from '@vben/preferences';
import { resetAllStores, useAccessStore, useUserStore } from '@vben/stores';

import { defineStore } from 'pinia';

import { notification } from '#/adapter/naive';
import {
  enterTenantApi,
  getAccessCodesApi,
  getUserInfoApi,
  loginApi,
  logoutApi,
  switchTenantApi,
} from '#/api';
import { $t } from '#/locales';

export const useAuthStore = defineStore('auth', () => {
  const accessStore = useAccessStore();
  const userStore = useUserStore();
  const router = useRouter();

  const loginLoading = ref(false);

  /** 登录阶段产出：租户待选（第一步返回租户列表，由页面弹窗让用户选） */
  interface LoginTenantSelect {
    needSelectTenant: true;
    tenants: Array<{
      tenantCode: string;
      tenantId: string;
      tenantName: string;
    }>;
  }

  /**
   * 异步处理登录操作。
   *
   * 对齐后端两步登录：
   * - 第一步不传 tenantCode，后端若返回 needSelectTenant，本方法原样返回租户列表，
   *   由页面弹窗让用户选择租户后，带 tenantCode 再次调用本方法；
   * - 带 tenantCode 后签发 token，装配用户信息与权限，跳转首页。
   *
   * 登录失败（凭证错、需验证码、账号锁定等）时错误原样抛出，页面据此决定
   * 是否展示验证码输入框；不在这里吞错误、不自动选第一个租户。
   *
   * @param params 登录表单数据，可含 captchaId/captchaCode/tenantCode
   */
  async function authLogin(
    params: Recordable<any>,
    onSuccess?: () => Promise<void> | void,
  ) {
    let userInfo: null | UserInfo = null;
    try {
      loginLoading.value = true;

      // 只透传后端 LoginRequest 认识的字段
      const loginParams = {
        username: params.username,
        password: params.password,
        authType: 'PASSWORD',
        ...(params.captchaId ? { captchaId: params.captchaId } : {}),
        ...(params.captchaCode ? { captchaCode: params.captchaCode } : {}),
        ...(params.tenantCode ? { tenantCode: params.tenantCode } : {}),
      };
      const result = await loginApi(loginParams);

      // 第一步：后端要求选择租户，交由页面弹窗处理，不自动登录
      if (result.needSelectTenant) {
        return {
          userInfo: null,
          needSelectTenant: true as const,
          tenants: result.tenants ?? [],
        } satisfies LoginTenantSelect & { userInfo: null };
      }

      const accessToken = result.token ?? null;

      // 如果成功获取到 token
      if (accessToken) {
        // 将 token 存储到 accessStore 中
        accessStore.setAccessToken(accessToken);

        // 获取用户信息并存储到 accessStore 中
        const [fetchUserInfoResult, accessCodes] = await Promise.all([
          fetchUserInfo(),
          getAccessCodesApi(),
        ]);

        userInfo = fetchUserInfoResult;

        userStore.setUserInfo(userInfo);
        accessStore.setAccessCodes(accessCodes);

        if (accessStore.loginExpired) {
          accessStore.setLoginExpired(false);
        } else {
          onSuccess
            ? await onSuccess?.()
            : await router.push(
                userInfo.homePath || preferences.app.defaultHomePath,
              );
        }

        if (userInfo?.realName) {
          notification.success({
            content: $t('authentication.loginSuccess'),
            description: `${$t('authentication.loginSuccessDesc')}:${userInfo?.realName}`,
            duration: 3000,
          });
        }
      }
    } finally {
      loginLoading.value = false;
    }

    return {
      userInfo,
      needSelectTenant: false as const,
    };
  }

  /**
   * 切换当前租户（switch）或平台超管进入业务租户（enter）。
   * 后端返回全新 token 与权限集合，前端整体替换并刷新页面以重建菜单路由。
   */
  async function switchTenant(
    tenantCode: string,
    mode: 'enter' | 'switch' = 'switch',
  ) {
    loginLoading.value = true;
    try {
      const result =
        mode === 'enter'
          ? await enterTenantApi({ tenantCode })
          : await switchTenantApi({ tenantCode });
      if (!result.token) {
        throw new Error('租户切换失败：未获取到访问令牌');
      }
      accessStore.setAccessToken(result.token);
      const [info, accessCodes] = await Promise.all([
        fetchUserInfo(),
        getAccessCodesApi(),
      ]);
      accessStore.setAccessCodes(accessCodes);
      notification.success({
        content: `已进入租户 ${tenantCode}`,
        description: info.realName,
        duration: 2500,
      });
      // 权限与菜单随租户变化，整页刷新以重建路由
      window.location.reload();
      return info;
    } finally {
      loginLoading.value = false;
    }
  }

  async function logout(redirect: boolean = true) {
    try {
      await logoutApi();
    } catch {
      // 不做任何处理
    }
    resetAllStores();
    accessStore.setLoginExpired(false);

    // 已经在登录页时不能再带 redirect：此时 currentRoute.fullPath 就是登录页本身，
    // 再编码一层会得到「登录页?redirect=编码后的登录页」，下一次又在这个基础上再包一层，
    // 反复登出会让 URL 逐跳变长，且没有上限。
    // On the login page the current route is the login page itself, so carrying it as
    // `redirect` would nest one more encoded layer on every repeat.
    const currentRoute = router.currentRoute.value;
    const alreadyOnLogin = currentRoute.path === LOGIN_PATH;

    // 回登录页带上当前路由地址
    await router.replace({
      path: LOGIN_PATH,
      query:
        redirect && !alreadyOnLogin
          ? { redirect: encodeURIComponent(currentRoute.fullPath) }
          : {},
    });
  }

  async function fetchUserInfo() {
    const userInfo = await getUserInfoApi();
    userStore.setUserInfo(userInfo);
    return userInfo;
  }

  function $reset() {
    loginLoading.value = false;
  }

  return {
    $reset,
    authLogin,
    fetchUserInfo,
    loginLoading,
    logout,
    switchTenant,
  };
});
