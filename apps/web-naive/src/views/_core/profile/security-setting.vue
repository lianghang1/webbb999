<script setup lang="ts">
import { NButton } from 'naive-ui';

defineOptions({ name: 'ProfileSecuritySetting' });

const emit = defineEmits<{ (e: 'goPassword'): void }>();

/**
 * 安全设置：只展示后端真实具备的能力。
 * 后端 /auth/me + /auth/change-password 仅提供账户密码管理，
 * 暂无密保手机/邮箱/MFA/密保问题接口，故不展示假的绑定信息，
 * 明确标注"暂未开放"，避免误导用户。
 */
const securityItems = [
  {
    label: '账户密码',
    desc: '已设置。定期更换密码可提升账号安全。',
    status: 'available',
  },
  {
    label: '密保手机',
    desc: '暂未开放',
    status: 'soon',
  },
  {
    label: '备用邮箱',
    desc: '暂未开放',
    status: 'soon',
  },
  {
    label: 'MFA 设备',
    desc: '暂未开放',
    status: 'soon',
  },
  {
    label: '密保问题',
    desc: '暂未开放',
    status: 'soon',
  },
];

function goPassword() {
  emit('goPassword');
}
</script>

<template>
  <div class="max-w-2xl">
    <p class="mb-4 text-sm text-muted-foreground">
      以下为当前账号已启用与规划中的安全措施。标记「暂未开放」的能力后端尚未提供，暂不可配置。
    </p>
    <div class="flex flex-col gap-3">
      <div
        v-for="item in securityItems"
        :key="item.label"
        class="flex items-center justify-between rounded-lg border border-border px-4 py-3"
      >
        <div>
          <div class="text-sm font-medium">{{ item.label }}</div>
          <div class="text-xs text-muted-foreground">{{ item.desc }}</div>
        </div>
        <NButton
          v-if="item.status === 'available'"
          size="tiny"
          quaternary
          type="primary"
          @click="goPassword"
        >
          前往修改
        </NButton>
        <span v-else class="text-xs text-muted-foreground">暂未开放</span>
      </div>
    </div>
  </div>
</template>
