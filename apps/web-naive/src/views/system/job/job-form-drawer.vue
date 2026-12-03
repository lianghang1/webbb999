<script lang="ts" setup>
import type { JobVO } from '#/api/system/types';

import { ref, watch } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { NAlert, NInput, NSwitch } from 'naive-ui';

import { message } from '#/adapter/naive';
import { jobApi } from '#/api';

import JsonEditor from '../config/json-editor.vue';

defineOptions({ name: 'JobFormDrawer' });

interface DrawerData {
  onSuccess?: () => Promise<void> | void;
  record?: JobVO;
}

const cron = ref('');
const description = ref('');
const enabled = ref(true);
const params = ref('{}');
const jobKey = ref('');
const jobName = ref('');
const saving = ref(false);

const [Drawer, drawerApi] = useVbenDrawer<DrawerData>({
  class: 'w-[640px]',
  onConfirm: () => handleSubmit(),
});

watch(
  () => drawerApi.getData(),
  (data) => {
    if (!data?.record) {
      return;
    }
    const row = data.record;
    jobKey.value = row.jobKey;
    jobName.value = row.jobName;
    cron.value = row.cron ?? row.codeCron ?? '';
    description.value = row.description ?? '';
    enabled.value = row.enabled ?? true;
    params.value = JSON.stringify(row.params ?? {}, null, 2);
  },
);

async function handleSubmit() {
  if (!cron.value.trim()) {
    message.error('cron 表达式不能为空');
    return;
  }
  try {
    JSON.parse(params.value || '{}');
  } catch {
    message.error('参数不是合法 JSON');
    return;
  }
  saving.value = true;
  try {
    await jobApi.save({
      jobKey: jobKey.value,
      cron: cron.value.trim(),
      enabled: enabled.value,
      description: description.value,
      params: JSON.parse(params.value || '{}'),
    });
    message.success('保存成功，配置已即时生效');
    drawerApi.close();
    drawerApi.getData()?.onSuccess?.();
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Drawer :confirm-loading="saving" :title="`任务配置 - ${jobName}`">
    <NAlert type="info" :bordered="false" class="mb-4">
      保存后通过 <b>JobRegistrar.apply()</b> 即时生效（取消旧调度并按新 cron
      重排），无需重启。 表无配置时任务自动使用代码注解默认 cron。
    </NAlert>
    <div class="flex flex-col gap-4">
      <label class="flex flex-col gap-1">
        <span class="text-sm">Cron 表达式 <span class="text-red-500">*</span></span>
        <NInput v-model:value="cron" placeholder="如 0/10 * * * * ?" />
        <span class="text-xs text-gray-500">Spring cron：秒 分 时 日 月 周，如 0 0/5 * * * ? 每5分钟</span>
      </label>
      <div class="grid grid-cols-2 gap-4">
        <label class="flex flex-col gap-1">
          <span class="text-sm">任务标识</span>
          <NInput :value="jobKey" disabled />
        </label>
        <label class="flex items-center gap-3 pt-6">
          <span class="text-sm">启用调度</span>
          <NSwitch v-model:value="enabled" />
        </label>
      </div>
      <label class="flex flex-col gap-1">
        <span class="text-sm">参数（运行时注入 JobContext）</span>
        <JsonEditor v-model="params" />
      </label>
      <label class="flex flex-col gap-1">
        <span class="text-sm">说明</span>
        <NInput
          v-model:value="description"
          type="textarea"
          :autosize="{ minRows: 2, maxRows: 4 }"
        />
      </label>
    </div>
  </Drawer>
</template>
