<script lang="ts" setup>
import { ref, watch } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { NAlert, NInput, NSelect, NSwitch } from 'naive-ui';

import { message } from '#/adapter/naive';
import { noticeApi } from '#/api';

defineOptions({ name: 'NoticePublishDrawer' });

interface DrawerData {
  onSuccess?: () => Promise<void> | void;
}

const SCOPE_OPTIONS = [
  { label: '全员（当前租户）', value: 'ALL' },
  { label: '指定角色', value: 'ROLE' },
  { label: '指定部门', value: 'DEPT' },
  { label: '指定账号', value: 'SPECIFIED' },
];

const title = ref('');
const content = ref('');
const scopeType = ref('ALL');
const scopeValueText = ref('');
const topFlag = ref(false);
const saving = ref(false);

const [Drawer, drawerApi] = useVbenDrawer<DrawerData>({
  class: 'w-[680px]',
  onConfirm: () => handleSubmit(),
});

watch(
  () => drawerApi.getData(),
  (data) => {
    if (!data) {
      return;
    }
    title.value = '';
    content.value = '';
    scopeType.value = 'ALL';
    scopeValueText.value = '';
    topFlag.value = false;
  },
);

async function handleSubmit() {
  if (!title.value.trim() || !content.value.trim()) {
    message.error('标题和正文必填');
    return;
  }
  const scopeValue = scopeValueText.value
    .split(/[,，\s]+/)
    .map((v) => v.trim())
    .filter(Boolean);
  if (scopeType.value !== 'ALL' && scopeValue.length === 0) {
    message.error('请填写范围值（多个用逗号分隔）');
    return;
  }
  saving.value = true;
  try {
    const count = await noticeApi.publish({
      title: title.value.trim(),
      content: content.value.trim(),
      scopeType: scopeType.value,
      scopeValue,
      topFlag: topFlag.value,
    });
    message.success(`发布成功，已入队 ${count} 条`);
    drawerApi.close();
    drawerApi.getData()?.onSuccess?.();
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Drawer :confirm-loading="saving" title="发布公告">
    <NAlert type="info" :bordered="false" class="mb-4">
      公告入队后由定时任务驱动发送到站内信（约 10 秒内），复用消息中心链路。
      接收范围按当前租户解析：全员/角色/部门/指定账号。
    </NAlert>
    <div class="flex flex-col gap-4">
      <label class="flex flex-col gap-1">
        <span class="text-sm">公告标题 <span class="text-red-500">*</span></span>
        <NInput v-model:value="title" placeholder="如 系统维护通知" />
      </label>
      <label class="flex flex-col gap-1">
        <span class="text-sm">公告正文 <span class="text-red-500">*</span></span>
        <NInput
          v-model:value="content"
          type="textarea"
          :autosize="{ minRows: 6, maxRows: 14 }"
          placeholder="输入公告内容…"
        />
      </label>
      <div class="grid grid-cols-2 gap-4">
        <label class="flex flex-col gap-1">
          <span class="text-sm">接收范围</span>
          <NSelect v-model:value="scopeType" :options="SCOPE_OPTIONS" />
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-sm">范围值（多个用逗号分隔）</span>
          <NInput
            v-model:value="scopeValueText"
            :disabled="scopeType === 'ALL'"
            :placeholder="
              scopeType === 'ROLE'
                ? '角色ID，如 1,2'
                : scopeType === 'DEPT'
                  ? '部门ID，如 3,4'
                  : scopeType === 'SPECIFIED'
                    ? '账号ID，如 100,101'
                    : '全员无需填写'
            "
          />
        </label>
      </div>
      <label class="flex items-center gap-3">
        <span class="text-sm">置顶公告</span>
        <NSwitch v-model:value="topFlag" />
      </label>
    </div>
  </Drawer>
</template>
