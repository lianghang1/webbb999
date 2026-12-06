<script lang="ts" setup>
import type { ChangeLogVO } from '#/api/system/types';

import { computed, ref } from 'vue';

import { NButton, NEmpty, NInput, NSpin, NTag } from 'naive-ui';

import { changeLogApi } from '#/api';

defineOptions({ name: 'ChangeLogOperatorView' });

interface OperatorStat {
  operator: string;
  count: number;
  tables: string[];
  firstAt?: string;
  lastAt?: string;
  records: ChangeLogVO[];
}

const keyword = ref('');
const loading = ref(false);
const loaded = ref(false);
const stats = ref<OperatorStat[]>([]);

function formatTime(t?: string) {
  return t ? t.replace('T', ' ').slice(0, 19) : '—';
}

async function load() {
  loading.value = true;
  try {
    // 复用现有 operator_eq 过滤；pageSize 取上限，尽量覆盖该操作人的痕迹
    const params: Record<string, any> = {
      pageNo: 1,
      pageSize: 200,
      sort: 'occurredAt',
      order: 'desc',
    };
    if (keyword.value.trim()) {
      params.operator_eq = keyword.value.trim();
    }
    const result = await changeLogApi.list(params);
    stats.value = aggregate(result.list ?? []);
    loaded.value = true;
  } finally {
    loading.value = false;
  }
}

function aggregate(list: ChangeLogVO[]): OperatorStat[] {
  const map = new Map<string, OperatorStat>();
  for (const r of list) {
    const op = r.operator || '匿名';
    let s = map.get(op);
    if (!s) {
      s = { operator: op, count: 0, tables: [], records: [] };
      map.set(op, s);
    }
    s.count++;
    s.records.push(r);
    if (r.tableName && !s.tables.includes(r.tableName)) {
      s.tables.push(r.tableName);
    }
    if (r.occurredAt) {
      if (!s.firstAt || r.occurredAt < s.firstAt) {
        s.firstAt = r.occurredAt;
      }
      if (!s.lastAt || r.occurredAt > s.lastAt) {
        s.lastAt = r.occurredAt;
      }
    }
  }
  return [...map.values()].toSorted((a, b) => b.count - a.count);
}

const expanded = ref<Set<string>>(new Set());
function toggle(op: string) {
  const next = new Set(expanded.value);
  if (next.has(op)) {
    next.delete(op);
  } else {
    next.add(op);
  }
  expanded.value = next;
}

const grandTotal = computed(() => {
  let sum = 0;
  for (const s of stats.value) {
    sum += s.count;
  }
  return sum;
});
</script>

<template>
  <div class="flex flex-col gap-4 p-4">
    <div class="flex items-center gap-2">
      <NInput
        v-model:value="keyword"
        placeholder="操作人 accountId（留空统计全部）"
        clearable
        size="small"
        class="w-72"
        @keyup.enter="load"
      />
      <NButton size="small" type="primary" :loading="loading" @click="load">
        统计
      </NButton>
      <span v-if="loaded" class="text-sm text-muted-foreground">
        共 {{ stats.length }} 人 / {{ grandTotal }} 条变更
      </span>
    </div>

    <NSpin :show="loading">
      <NEmpty
        v-if="loaded && !stats.length"
        description="该时间范围无变更痕迹"
      />
      <div
        v-for="s in stats"
        :key="s.operator"
        class="rounded-md border border-border p-3"
      >
        <div
          class="flex cursor-pointer items-center gap-3 text-sm"
          @click="toggle(s.operator)"
        >
          <NTag size="small" round :bordered="false">{{ s.operator }}</NTag>
          <span class="font-medium">{{ s.count }} 次变更</span>
          <span class="text-muted-foreground">涉及 {{ s.tables.length }} 张表</span>
          <span class="text-xs text-muted-foreground">
            {{ formatTime(s.firstAt) }} ~ {{ formatTime(s.lastAt) }}
          </span>
          <span class="ml-auto text-muted-foreground">
            {{ expanded.has(s.operator) ? '收起' : '展开' }}
          </span>
        </div>
        <div v-if="expanded.has(s.operator)" class="mt-2 flex flex-wrap gap-1">
          <NTag
            v-for="t in s.tables"
            :key="t"
            size="small"
            :bordered="false"
            type="info"
          >
            {{ t }}
          </NTag>
        </div>
      </div>
    </NSpin>
  </div>
</template>
