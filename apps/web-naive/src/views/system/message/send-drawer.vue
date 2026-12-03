<script lang="ts" setup>
import { ref, watch } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { NAlert, NInput, NSelect } from 'naive-ui';

import { message } from '#/adapter/naive';
import { messageApi, messageTemplateApi } from '#/api';

defineOptions({ name: 'MessageSendDrawer' });

interface DrawerData {
  onSuccess?: () => Promise<void> | void;
}

const CHANNELS = [
  { label: '站内信', value: 'inbox' },
  { label: '飞书', value: 'feishu' },
  { label: '企业微信', value: 'wechat_wecom' },
  { label: '短信', value: 'sms' },
];

const templateCode = ref('');
const templates = ref<{ label: string; value: string }[]>([]);
const recipients = ref('');
const channels = ref<string[]>([]);
const paramsJson = ref('{}');
const bizId = ref('');
const configId = ref('default');
const saving = ref(false);

const [Drawer, drawerApi] = useVbenDrawer<DrawerData>({
  class: 'w-[600px]',
  title: '发送消息',
  onConfirm: () => handleSubmit(),
});

watch(
  () => drawerApi.getData(),
  async (data) => {
    if (!data) {
      return;
    }
    try {
      const result = await messageTemplateApi.list({
        pageNum: 1,
        pageSize: 200,
        EQ_status: 1,
      });
      templates.value = result.list.map((t) => ({
        label: t.templateName || t.templateCode,
        value: t.templateCode,
      }));
    } catch {
      templates.value = [];
    }
  },
);

async function handleSubmit() {
  if (!templateCode.value) {
    message.error('请选择模板');
    return;
  }
  const recipientsList = recipients.value
    .split(/[,，\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (recipientsList.length === 0) {
    message.error('接收人不能为空');
    return;
  }
  let params: Record<string, any>;
  try {
    params = JSON.parse(paramsJson.value || '{}') as Record<string, any>;
  } catch {
    message.error('参数不是合法 JSON');
    return;
  }
  saving.value = true;
  try {
    const n = await messageApi.send({
      templateCode: templateCode.value,
      recipients: recipientsList,
      channels: channels.value.length > 0 ? channels.value : undefined,
      params,
      bizId: bizId.value || undefined,
      configId: configId.value || undefined,
    });
    message.success(`已入队 ${n} 条消息`);
    drawerApi.close();
    drawerApi.getData()?.onSuccess?.();
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Drawer :confirm-loading="saving">
    <NAlert type="info" :bordered="false" class="mb-4">
      消息先入队（待发送），由发送任务定时驱动；站内信即时可见。多个接收人用逗号或换行分隔。
    </NAlert>
    <div class="flex flex-col gap-4">
      <label class="flex flex-col gap-1">
        <span class="text-sm">消息模板 <span class="text-red-500">*</span></span>
        <NSelect
          v-model:value="templateCode"
          :options="templates"
          placeholder="选择启用的模板"
        />
      </label>
      <label class="flex flex-col gap-1">
        <span class="text-sm">接收人 <span class="text-red-500">*</span></span>
        <NInput
          v-model:value="recipients"
          type="textarea"
          :autosize="{ minRows: 3, maxRows: 6 }"
          placeholder="站内信填账号ID；第三方填手机号/openId。多个用逗号或换行分隔"
        />
      </label>
      <label class="flex flex-col gap-1">
        <span class="text-sm">发送渠道（不选则用模板默认渠道）</span>
        <NSelect
          v-model:value="channels"
          :options="CHANNELS"
          multiple
          clearable
          placeholder="默认渠道"
        />
      </label>
      <label class="flex flex-col gap-1">
        <span class="text-sm">模板参数（JSON）</span>
        <NInput
          v-model:value="paramsJson"
          type="textarea"
          :autosize="{ minRows: 3, maxRows: 8 }"
          placeholder="{ &quot;name&quot;: &quot;张三&quot; }"
        />
      </label>
      <div class="grid grid-cols-2 gap-4">
        <label class="flex flex-col gap-1">
          <span class="text-sm">业务流水号（幂等键）</span>
          <NInput v-model:value="bizId" placeholder="留空自动生成" />
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-sm">渠道配置标识</span>
          <NInput v-model:value="configId" placeholder="default" />
        </label>
      </div>
    </div>
  </Drawer>
</template>
