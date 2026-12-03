<script lang="ts" setup>
import type { SysMessageTemplate } from '#/api/system/types';

import { computed, ref, watch } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { NAlert, NInput, NSelect, NTag } from 'naive-ui';

import { message } from '#/adapter/naive';
import { messageTemplateApi } from '#/api';

defineOptions({ name: 'MessageTemplateFormDrawer' });

interface DrawerData {
  onSuccess?: () => Promise<void> | void;
  record?: SysMessageTemplate;
}

const CHANNELS = [
  { label: '站内信', value: 'inbox' },
  { label: '飞书', value: 'feishu' },
  { label: '企业微信', value: 'wechat_wecom' },
  { label: '微信公众号', value: 'wechat_mp' },
  { label: '微信小程序', value: 'wechat_mini' },
  { label: '支付宝小程序', value: 'alipay_mini' },
  { label: '短信', value: 'sms' },
];
const TYPES = [
  { label: '业务通知', value: 'business' },
  { label: '审计告警', value: 'audit' },
  { label: '系统告警', value: 'alert' },
  { label: '系统消息', value: 'system' },
];

// 默认渠道内容：模板字符串写多行；\${name} 转义为字面量占位符，供后端渲染
const DEFAULT_CHANNEL_CONTENTS = `{
  "inbox": {
    "title": "通知标题",
    "content": "您好 \${name}！"
  }
}`;

const templateCode = ref('');
const templateName = ref('');
const templateType = ref('business');
const defaultChannel = ref<null | string>('inbox');
const channelContents = ref(DEFAULT_CHANNEL_CONTENTS);
const variables = ref('{}');
const remark = ref('');
const editingId = ref<null | string>(null);
const saving = ref(false);

const isEdit = computed(() => !!editingId.value);

const [Drawer, drawerApi] = useVbenDrawer<DrawerData>({
  class: 'w-[640px]',
  onConfirm: () => handleSubmit(),
});

watch(
  () => drawerApi.getData(),
  (data) => {
    if (!data) {
      return;
    }
    editingId.value = data.record?.id ?? null;
    templateCode.value = data.record?.templateCode ?? '';
    templateName.value = data.record?.templateName ?? '';
    templateType.value = data.record?.templateType ?? 'business';
    defaultChannel.value = data.record?.defaultChannel ?? 'inbox';
    channelContents.value =
      data.record?.channelContents ?? DEFAULT_CHANNEL_CONTENTS;
    variables.value = data.record?.variables ?? '{}';
    remark.value = data.record?.remark ?? '';
  },
);

async function handleSubmit() {
  if (!templateCode.value.trim() || !templateName.value.trim()) {
    message.error('模板编码和名称必填');
    return;
  }
  for (const [label, raw] of [
    ['渠道内容', channelContents.value],
    ['变量说明', variables.value],
  ] as const) {
    if (raw && raw.trim()) {
      try {
        JSON.parse(raw);
      } catch {
        message.error(`${label}不是合法 JSON`);
        return;
      }
    }
  }
  saving.value = true;
  try {
    await messageTemplateApi.save({
      id: editingId.value ?? undefined,
      templateCode: templateCode.value.trim(),
      templateName: templateName.value.trim(),
      templateType: templateType.value,
      defaultChannel: defaultChannel.value ?? 'inbox',
      channelContents: channelContents.value,
      variables: variables.value,
      remark: remark.value,
    });
    message.success(isEdit.value ? '修改成功' : '新增成功');
    drawerApi.close();
    drawerApi.getData()?.onSuccess?.();
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Drawer :confirm-loading="saving" title="消息模板">
    <NAlert type="info" :bordered="false" class="mb-4">
      渠道内容用 JSON 配置，支持
      <NTag size="small">${变量名}</NTag>
      占位符；发送时按目标渠道取对应内容渲染。
    </NAlert>
    <div class="flex flex-col gap-4">
      <div class="grid grid-cols-2 gap-4">
        <label class="flex flex-col gap-1">
          <span class="text-sm">模板编码 <span class="text-red-500">*</span></span>
          <NInput
            v-model:value="templateCode"
            placeholder="如 USER_WELCOME"
            :disabled="isEdit"
          />
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-sm">模板名称 <span class="text-red-500">*</span></span>
          <NInput v-model:value="templateName" placeholder="如 用户欢迎通知" />
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-sm">模板分类</span>
          <NSelect v-model:value="templateType" :options="TYPES" />
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-sm">默认渠道</span>
          <NSelect
            v-model:value="defaultChannel"
            :options="CHANNELS"
            clearable
          />
        </label>
      </div>
      <label class="flex flex-col gap-1">
        <span class="text-sm">渠道内容（JSON）</span>
        <NInput
          v-model:value="channelContents"
          type="textarea"
          :autosize="{ minRows: 7, maxRows: 16 }"
          placeholder="{ &quot;inbox&quot;: { &quot;title&quot;: &quot;...&quot;, &quot;content&quot;: &quot;您好 ${name}！&quot; } }"
        />
        <span class="text-xs text-gray-500">键为渠道编码，value 含 title/content；变量用 ${var} 占位</span>
      </label>
      <label class="flex flex-col gap-1">
        <span class="text-sm">变量说明（JSON）</span>
        <NInput
          v-model:value="variables"
          type="textarea"
          :autosize="{ minRows: 2, maxRows: 6 }"
          placeholder="{ &quot;name&quot;: &quot;用户名&quot; }"
        />
      </label>
      <label class="flex flex-col gap-1">
        <span class="text-sm">备注</span>
        <NInput
          v-model:value="remark"
          type="textarea"
          :autosize="{ minRows: 2, maxRows: 4 }"
        />
      </label>
    </div>
  </Drawer>
</template>
