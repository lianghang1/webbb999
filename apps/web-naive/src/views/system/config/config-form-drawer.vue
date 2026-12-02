<script lang="ts" setup>
import type { SysConfig } from '#/api/system/types';

import { computed, ref, watch } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { NAlert, NInput, NInputNumber, NSelect, NSwitch, NTag } from 'naive-ui';

import { message } from '#/adapter/naive';
import { configApi } from '#/api';

import JsonEditor from './json-editor.vue';

defineOptions({ name: 'ConfigFormDrawer' });

interface DrawerData {
  onSuccess?: () => Promise<void> | void;
  record?: SysConfig;
}

const VALUE_TYPES = [
  { label: '字符串 STRING', value: 'STRING' },
  { label: '数字 NUMBER', value: 'NUMBER' },
  { label: '布尔 BOOLEAN', value: 'BOOLEAN' },
  { label: 'JSON 对象', value: 'JSON' },
];

// 表单状态（独立维护，避免 vben 表单对自定义 JSON 编辑器难以控制）
const configKey = ref('');
const configGroup = ref('DEFAULT');
const valueType = ref('STRING');
const needEncrypt = ref(false);
const remark = ref('');
const strValue = ref('');
const numValue = ref<null | number>(0);
const boolValue = ref(false);
const jsonValue = ref('{}');

const editingId = ref<null | string>(null);
const isSecret = ref(false);
const saving = ref(false);

const isJson = computed(() => valueType.value === 'JSON');

function currentValue(): string {
  switch (valueType.value) {
    case 'NUMBER': {
      return String(numValue.value ?? 0);
    }
    case 'BOOLEAN': {
      return boolValue.value ? 'true' : 'false';
    }
    case 'JSON': {
      return jsonValue.value || '{}';
    }
    default: {
      return strValue.value ?? '';
    }
  }
}

function loadValue(raw: string) {
  strValue.value = raw;
  numValue.value = raw === '' ? 0 : Number(raw) || 0;
  boolValue.value = raw === 'true';
  jsonValue.value = raw || '{}';
}

const [Drawer, drawerApi] = useVbenDrawer<DrawerData>({
  class: 'w-[560px]',
  onConfirm: () => handleSubmit(),
});

watch(
  () => drawerApi.getData(),
  (data) => {
    if (!data) {
      return;
    }
    editingId.value = data.record?.id ?? null;
    isSecret.value = !!data.record?.needEncrypt;
    drawerApi.setState({ title: editingId.value ? '编辑参数' : '新增参数' });
    if (data.record) {
      configKey.value = data.record.configKey ?? '';
      configGroup.value = data.record.configGroup ?? 'DEFAULT';
      valueType.value = data.record.valueType ?? 'STRING';
      needEncrypt.value = !!data.record.needEncrypt;
      remark.value = data.record.remark ?? '';
      // 敏感参数不回显明文
      loadValue(
        data.record.needEncrypt ? '' : String(data.record.configValue ?? ''),
      );
    } else {
      configKey.value = '';
      configGroup.value = 'DEFAULT';
      valueType.value = 'STRING';
      needEncrypt.value = false;
      remark.value = '';
      loadValue('');
    }
  },
  { immediate: true },
);

async function handleSubmit() {
  if (!configKey.value.trim()) {
    message.warning('请输入参数键');
    return;
  }
  if (isJson.value) {
    try {
      const parsed = JSON.parse(jsonValue.value || '{}');
      jsonValue.value = JSON.stringify(parsed, null, 2);
    } catch {
      message.error('JSON 格式不正确，请检查后再保存');
      return;
    }
  }
  saving.value = true;
  try {
    const data = drawerApi.getData();
    if (editingId.value) {
      const payload: Record<string, unknown> = {
        id: editingId.value,
        remark: remark.value,
        valueType: valueType.value,
      };
      // 敏感值只能通过 /config/secret 修改
      if (!data?.record?.needEncrypt) {
        payload.configValue = currentValue();
      }
      await configApi.update(payload as any);
    } else {
      await configApi.create({
        configGroup: configGroup.value || 'DEFAULT',
        configKey: configKey.value,
        configValue: currentValue(),
        needEncrypt: needEncrypt.value,
        remark: remark.value,
        valueType: valueType.value,
      });
    }
    message.success('保存成功');
    drawerApi.close();
    await data?.onSuccess?.();
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <Drawer>
    <div class="flex flex-col gap-4 px-1">
      <NAlert v-if="isSecret" type="warning" :bordered="false">
        <NTag type="error" size="small" :bordered="false">敏感参数</NTag>
        值不会在此处回显，请使用列表页「敏感」操作查看明文或修改。
      </NAlert>

      <div class="grid grid-cols-2 gap-4">
        <div>
          <label class="mb-1 block text-sm">参数键</label>
          <NInput
            v-model:value="configKey"
            placeholder="如 wechat.pay.appId"
            :disabled="!!editingId"
          />
        </div>
        <div>
          <label class="mb-1 block text-sm">分组</label>
          <NInput v-model:value="configGroup" placeholder="留空为 DEFAULT" />
        </div>
      </div>

      <div class="grid grid-cols-2 gap-4">
        <div>
          <label class="mb-1 block text-sm">值类型</label>
          <NSelect v-model:value="valueType" :options="VALUE_TYPES" />
        </div>
        <div>
          <label class="mb-1 block text-sm">敏感参数</label>
          <div class="flex h-34px items-center">
            <NSwitch v-model:value="needEncrypt" :disabled="!!editingId" />
            <span class="ml-2 text-xs text-muted-foreground">开启后对外不展示真实值</span>
          </div>
        </div>
      </div>

      <div v-if="!isSecret">
        <label class="mb-1 block text-sm">参数值</label>
        <NInput
          v-if="valueType === 'STRING'"
          v-model:value="strValue"
          placeholder="请输入参数值"
        />
        <NInputNumber
          v-else-if="valueType === 'NUMBER'"
          v-model:value="numValue"
          class="w-full"
        />
        <NSwitch
          v-else-if="valueType === 'BOOLEAN'"
          v-model:value="boolValue"
        />
        <JsonEditor v-else v-model="jsonValue" />
      </div>

      <div>
        <label class="mb-1 block text-sm">备注</label>
        <NInput
          v-model:value="remark"
          type="textarea"
          placeholder="参数用途说明"
          :autosize="{ minRows: 2, maxRows: 4 }"
        />
      </div>
    </div>
  </Drawer>
</template>
