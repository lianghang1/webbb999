<script lang="ts" setup>
import { ref, watch } from 'vue';

import { NButton, NInput, NInputNumber, NSelect, NSwitch } from 'naive-ui';

/**
 * JSON 可视化编辑器：把 JSON 对象拆成动态键值对行，支持增删/类型切换，
 * 免去手写 JSON 的括号与引号负担。同时提供「源码」模式切换，
 * 复杂场景仍可直接编辑 JSON 文本。
 */
interface KVRow {
  key: string;
  type: 'boolean' | 'json' | 'number' | 'string';
  value: any;
}

const props = defineProps<{ modelValue: string }>();
const emit = defineEmits<{ 'update:modelValue': [value: string] }>();

const mode = ref<'source' | 'visual'>('visual');
const sourceText = ref('');
const rows = ref<KVRow[]>([]);
const parseError = ref('');

const typeOptions = [
  { label: '字符串', value: 'string' },
  { label: '数字', value: 'number' },
  { label: '布尔', value: 'boolean' },
  { label: 'JSON', value: 'json' },
];

function parseJson(text: string): Record<string, any> {
  const obj = JSON.parse(text || '{}');
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new Error('根节点必须是 JSON 对象');
  }
  return obj;
}

function valueToRow(key: string, value: any): KVRow {
  if (typeof value === 'number') {
    return { key, type: 'number', value };
  }
  if (typeof value === 'boolean') {
    return { key, type: 'boolean', value };
  }
  if (value !== null && typeof value === 'object') {
    return { key, type: 'json', value: JSON.stringify(value, null, 2) };
  }
  return {
    key,
    type: 'string',
    value: value === null || value === undefined ? '' : String(value),
  };
}

function loadFromSource() {
  try {
    const obj = parseJson(sourceText.value);
    rows.value = Object.entries(obj).map(([k, v]) => valueToRow(k, v));
    parseError.value = '';
    mode.value = 'visual';
  } catch (error: any) {
    parseError.value = error?.message || 'JSON 格式不正确';
  }
}

function toSource(): string {
  const obj: Record<string, any> = {};
  for (const row of rows.value) {
    if (!row.key.trim()) {
      continue;
    }
    switch (row.type) {
      case 'number': {
        obj[row.key] = Number(row.value) || 0;
        break;
      }
      case 'boolean': {
        obj[row.key] = !!row.value;
        break;
      }
      case 'json': {
        try {
          obj[row.key] = JSON.parse(row.value || '{}');
        } catch {
          obj[row.key] = row.value;
        }
        break;
      }
      default: {
        obj[row.key] = row.value ?? '';
      }
    }
  }
  return JSON.stringify(obj, null, 2);
}

function syncOut() {
  emit('update:modelValue', toSource());
}

function addRow() {
  rows.value.push({ key: '', type: 'string', value: '' });
  syncOut();
}

function removeRow(index: number) {
  rows.value.splice(index, 1);
  syncOut();
}

function changeType(row: KVRow, nextType: string) {
  row.type = nextType as KVRow['type'];
  if (nextType === 'number') {
    row.value = 0;
  } else if (nextType === 'boolean') {
    row.value = false;
  } else if (nextType === 'json') {
    row.value = '{}';
  } else {
    row.value = '';
  }
  syncOut();
}

function switchToSource() {
  sourceText.value = toSource();
  parseError.value = '';
  mode.value = 'source';
}

function onSourceInput(value: string) {
  sourceText.value = value;
  try {
    parseJson(value);
    parseError.value = '';
    emit('update:modelValue', JSON.stringify(JSON.parse(value), null, 2));
  } catch (error: any) {
    parseError.value = error?.message || 'JSON 格式不正确';
  }
}

watch(
  () => props.modelValue,
  (val) => {
    if (mode.value === 'source') {
      sourceText.value = val || '{}';
      return;
    }
    try {
      const obj = parseJson(val || '{}');
      rows.value = Object.entries(obj).map(([k, v]) => valueToRow(k, v));
      parseError.value = '';
    } catch {
      // 外部值非法时不清空用户正在编辑的内容
    }
  },
  { immediate: true },
);
</script>

<template>
  <div class="rounded-lg border border-border">
    <div
      class="flex items-center justify-between border-b border-border px-3 py-2"
    >
      <span class="text-xs text-muted-foreground">
        {{ mode === 'visual' ? '可视化键值编辑' : '源码模式' }}
      </span>
      <NButton
        size="tiny"
        quaternary
        type="primary"
        @click="mode === 'visual' ? switchToSource() : loadFromSource()"
      >
        {{ mode === 'visual' ? '切换源码' : '切换可视化' }}
      </NButton>
    </div>

    <div v-if="mode === 'visual'" class="flex flex-col gap-2 p-3">
      <div
        v-for="(row, index) in rows"
        :key="index"
        class="flex items-start gap-2"
      >
        <NInput
          v-model:value="row.key"
          placeholder="键名"
          size="small"
          class="w-1/3"
          @update:value="syncOut"
        />
        <NSelect
          :value="row.type"
          :options="typeOptions"
          size="small"
          class="w-24"
          @update:value="(v: string) => changeType(row, v)"
        />
        <NInput
          v-if="row.type === 'string'"
          v-model:value="row.value"
          placeholder="字符串值"
          size="small"
          class="flex-1"
          @update:value="syncOut"
        />
        <NInputNumber
          v-else-if="row.type === 'number'"
          v-model:value="row.value"
          size="small"
          class="flex-1"
          @update:value="syncOut"
        />
        <NSwitch
          v-else-if="row.type === 'boolean'"
          v-model:value="row.value"
          size="small"
          @update:value="syncOut"
        />
        <NInput
          v-else
          v-model:value="row.value"
          type="textarea"
          placeholder="JSON 值"
          size="small"
          class="flex-1"
          :autosize="{ minRows: 2, maxRows: 6 }"
          @update:value="syncOut"
        />
        <NButton size="tiny" quaternary type="error" @click="removeRow(index)">
          删除
        </NButton>
      </div>
      <div
        v-if="!rows.length"
        class="py-4 text-center text-xs text-muted-foreground"
      >
        暂无键值对，点击下方按钮添加
      </div>
      <NButton size="small" dashed block @click="addRow">+ 添加键值对</NButton>
    </div>

    <div v-else class="p-3">
      <NInput
        :value="sourceText"
        type="textarea"
        :autosize="{ minRows: 8, maxRows: 20 }"
        placeholder="例如 {&quot;enabled&quot;: true, &quot;timeout&quot;: 30}"
        @update:value="onSourceInput"
      />
      <p v-if="parseError" class="mt-2 text-xs text-error">{{ parseError }}</p>
    </div>
  </div>
</template>
