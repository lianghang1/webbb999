<script lang="ts" setup>
import { ref } from 'vue';

import { NTag } from 'naive-ui';

/**
 * 数字标签输入：输入数字回车添加，点 × 删除。
 * 调号规则里的「跳过含…的号」「跳过指定号」共用，值始终为正整数。
 */
const props = withDefaults(
  defineProps<{
    /** 标签前缀，如「含 」 */
    prefix?: string;
    placeholder?: string;
    values: number[];
  }>(),
  {
    prefix: '',
    placeholder: '输入数字后回车',
  },
);

const emit = defineEmits<{ 'update:values': [values: number[]] }>();

const inputRef = ref<HTMLInputElement | null>(null);

function setValues(next: number[]) {
  emit(
    'update:values',
    [...new Set(next)].toSorted((a, b) => a - b),
  );
}

function onKeydown(e: KeyboardEvent) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const input = e.target as HTMLInputElement;
  const added = input.value
    .split(/[\s,，、;；]+/)
    .map((text) => Number.parseInt(text, 10))
    .filter((n) => Number.isInteger(n) && n > 0);
  if (added.length > 0) {
    setValues([...props.values, ...added]);
  }
  input.value = '';
}

function remove(value: number) {
  setValues(props.values.filter((item) => item !== value));
}
</script>

<template>
  <div class="chips" @click="inputRef?.focus()">
    <NTag
      v-for="item in values"
      :key="item"
      closable
      round
      size="small"
      @close="remove(item)"
    >
      {{ prefix }}{{ item }}
    </NTag>
    <input
      ref="inputRef"
      class="chips-input"
      :placeholder="values.length > 0 ? '＋' : placeholder"
      type="text"
      @keydown="onKeydown"
    />
  </div>
</template>

<style scoped>
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 6px;
  align-items: center;
  min-height: 30px;
  padding: 3px 8px;
  cursor: text;
  border: 1px solid rgb(0 0 0 / 12%);
  border-radius: 6px;
  transition: border-color 0.15s ease;
}

.chips:hover,
.chips:focus-within {
  border-color: #1971c2;
}

.chips-input {
  flex: 1;
  min-width: 70px;
  height: 22px;
  font-size: 13px;
  outline: none;
  border: none;
}

.chips-input::placeholder {
  color: #adb5bd;
}
</style>
