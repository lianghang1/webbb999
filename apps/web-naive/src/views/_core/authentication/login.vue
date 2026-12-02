<script lang="ts" setup>
import type { VbenFormSchema } from '@vben/common-ui';

import { computed, ref } from 'vue';

import { AuthenticationLogin, z } from '@vben/common-ui';

import { NButton, NInput, NModal, NSelect, NSpin } from 'naive-ui';

import { message } from '#/adapter/naive';
import { getCaptchaApi } from '#/api';
import { $t } from '#/locales';
import { useAuthStore } from '#/store';

defineOptions({ name: 'Login' });

const authStore = useAuthStore();

/** 纯账号密码输入，不再内置测试账号与自动填充 */
const formSchema = computed((): VbenFormSchema[] => [
  {
    component: 'VbenInput',
    componentProps: {
      placeholder: $t('authentication.usernameTip'),
      autocomplete: 'username',
    },
    fieldName: 'username',
    label: $t('authentication.username'),
    rules: z.string().min(1, { message: $t('authentication.usernameTip') }),
  },
  {
    component: 'VbenInputPassword',
    componentProps: {
      placeholder: $t('authentication.password'),
      autocomplete: 'current-password',
    },
    fieldName: 'password',
    label: $t('authentication.password'),
    rules: z.string().min(1, { message: $t('authentication.passwordTip') }),
  },
]);

// ===== 按需验证码：连续失败后后端要求，弹出验证码对话框 =====
const captchaVisible = ref(false);
const captchaId = ref('');
const captchaImage = ref('');
const captchaCode = ref('');
const captchaLoading = ref(false);

async function loadCaptcha() {
  captchaLoading.value = true;
  try {
    const data = await getCaptchaApi();
    captchaId.value = data.captchaId;
    captchaImage.value = data.imageBase64;
    captchaCode.value = '';
  } catch {
    message.error('验证码加载失败，请重试');
  } finally {
    captchaLoading.value = false;
  }
}

// ===== 多租户选择：后端第一步返回租户列表，弹窗让用户选 =====
interface TenantBrief {
  tenantCode: string;
  tenantId: string;
  tenantName: string;
}
const tenantVisible = ref(false);
const tenants = ref<TenantBrief[]>([]);
const selectedTenant = ref<null | string>(null);
/** 暂存首次登录凭证，选中租户后带 tenantCode 重新提交 */
const pendingCredentials = ref<Record<string, any>>({});

/** 判断错误是否表示"需要验证码" */
function isCaptchaRequired(err: any): boolean {
  const msg = String(err?.response?.data?.message ?? err?.message ?? '');
  return msg.includes('验证码');
}

/**
 * 统一登录入口：账号密码 -> （按需验证码）-> （按需选租户）-> token 装配跳转。
 * AuthenticationLogin 的 @submit 与验证码弹窗确认都走这里。
 */
async function handleSubmit(values: Record<string, any>) {
  try {
    const result = await authStore.authLogin({
      ...values,
      captchaId: captchaId.value || undefined,
      captchaCode: captchaCode.value || undefined,
    });

    if (result.needSelectTenant) {
      tenants.value = result.tenants;
      pendingCredentials.value = { ...values };
      selectedTenant.value = result.tenants[0]?.tenantCode ?? null;
      tenantVisible.value = true;
      return;
    }

    // 登录成功，验证码状态作废
    captchaVisible.value = false;
  } catch (error: any) {
    if (isCaptchaRequired(error)) {
      captchaVisible.value = true;
      await loadCaptcha();
    }
    // 其他错误由全局拦截器提示，这里不重复
  }
}

/** 验证码确认：带上验证码重新走登录 */
async function confirmCaptcha() {
  if (!captchaCode.value) {
    message.warning('请输入验证码');
    return;
  }
  await handleSubmit({
    username: lastValues.value.username,
    password: lastValues.value.password,
  });
}

/** 记住最近一次表单值，供验证码确认时复用 */
const lastValues = ref<Record<string, any>>({});
function onSubmit(values: Record<string, any>) {
  lastValues.value = { ...values };
  void handleSubmit(values);
}

/** 租户确认：带 tenantCode 重新登录 */
async function confirmTenant() {
  if (!selectedTenant.value) {
    message.warning('请选择租户');
    return;
  }
  tenantVisible.value = false;
  await authStore.authLogin({
    ...pendingCredentials.value,
    tenantCode: selectedTenant.value,
  });
}
</script>

<template>
  <div>
    <AuthenticationLogin
      title="欢迎回来"
      :form-schema="formSchema"
      :loading="authStore.loginLoading"
      :show-code-login="false"
      :show-qrcode-login="false"
      :show-register="false"
      :show-forget-password="false"
      :show-third-party-login="false"
      @submit="onSubmit"
    />

    <!-- 按需验证码对话框 -->
    <NModal
      v-model:show="captchaVisible"
      preset="card"
      title="安全验证"
      class="w-[360px]"
      :mask-closable="false"
      :closable="true"
    >
      <div class="flex flex-col gap-3">
        <p class="text-sm text-muted-foreground">
          连续登录失败次数过多，请输入验证码后重试。
        </p>
        <NSpin :show="captchaLoading">
          <img
            v-if="captchaImage"
            :src="captchaImage"
            alt="验证码"
            class="h-10 w-auto cursor-pointer select-none rounded border border-border"
            title="点击刷新验证码"
            @click="loadCaptcha"
          />
        </NSpin>
        <NInput
          v-model:value="captchaCode"
          placeholder="请输入图中结果"
          clearable
          @keyup.enter="confirmCaptcha"
        />
        <div class="flex justify-end gap-2">
          <NButton quaternary @click="captchaVisible = false">取消</NButton>
          <NButton
            type="primary"
            :loading="authStore.loginLoading"
            @click="confirmCaptcha"
          >
            确认登录
          </NButton>
        </div>
      </div>
    </NModal>

    <!-- 多租户选择对话框 -->
    <NModal
      v-model:show="tenantVisible"
      preset="card"
      title="选择租户"
      class="w-[420px]"
      :mask-closable="false"
      :closable="false"
    >
      <div class="flex flex-col gap-3">
        <p class="text-sm text-muted-foreground">
          该账号开通了多个租户，请选择要进入的租户。
        </p>
        <NSelect
          v-model:value="selectedTenant"
          :options="
            tenants.map((t) => ({ label: t.tenantName, value: t.tenantCode }))
          "
          placeholder="请选择租户"
        />
        <div class="flex justify-end">
          <NButton
            type="primary"
            :loading="authStore.loginLoading"
            @click="confirmTenant"
          >
            进入租户
          </NButton>
        </div>
      </div>
    </NModal>
  </div>
</template>
