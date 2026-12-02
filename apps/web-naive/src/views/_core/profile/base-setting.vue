<script setup lang="ts">
import { onMounted, ref } from 'vue';

import { getUserInfoApi } from '#/api';

defineOptions({ name: 'ProfileBaseSetting' });

/**
 * 基本设置：后端 /auth/me 只提供账号/姓名/角色/租户/账号类型，
 * 且暂无"更新本人资料"接口，因此以只读方式展示真实身份信息，
 * 不提供假的编辑能力，避免误导用户。
 */
interface ProfileInfo {
  username: string;
  realName: string;
  rolesText: string;
  tenantId: string;
  accountType: string;
}
const info = ref<ProfileInfo>({
  username: '-',
  realName: '-',
  rolesText: '-',
  tenantId: '-',
  accountType: '-',
});

const fields = [
  { key: 'username', label: '账号' },
  { key: 'realName', label: '姓名' },
  { key: 'rolesText', label: '角色' },
  { key: 'tenantId', label: '租户 ID' },
  { key: 'accountType', label: '账号类型' },
] as const;

onMounted(async () => {
  const data = await getUserInfoApi();
  info.value = {
    username: data.username ?? '-',
    realName: data.realName ?? '-',
    rolesText: (data.roles ?? []).join('、') || '未分配角色',
    tenantId: data.tenantId ?? '-',
    accountType: data.accountType ?? '-',
  };
});
</script>

<template>
  <div class="max-w-2xl">
    <p class="mb-4 text-sm text-muted-foreground">
      以下身份信息来自登录账号，暂不支持自行修改；如需变更请联系管理员。
    </p>
    <div class="flex flex-col gap-3">
      <div
        v-for="field in fields"
        :key="field.key"
        class="flex items-center gap-4 rounded-lg border border-border px-4 py-3"
      >
        <span class="w-24 flex-none text-sm text-muted-foreground">{{
          field.label
        }}</span>
        <span class="text-sm">{{ info[field.key] }}</span>
      </div>
    </div>
  </div>
</template>
