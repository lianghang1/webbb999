<script lang="ts" setup>
import type { SysJobRunLog } from '#/api/system/types';

import { ref, watch } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { NEmpty, NSpin, NTag } from 'naive-ui';

import { jobApi } from '#/api';

defineOptions({ name: 'JobRunLogDrawer' });

interface DrawerData {
  jobKey?: string;
  jobName?: string;
}

const loading = ref(false);
const rows = ref<SysJobRunLog[]>([]);
const title = ref('执行日志');

const [Drawer, drawerApi] = useVbenDrawer<DrawerData>({
  class: 'w-[760px]',
});

const STATUS_LABELS: Record<string, string> = {
  RUNNING: '执行中',
  SUCCESS: '成功',
  FAIL: '失败',
};
type TagType = 'default' | 'error' | 'info' | 'success' | 'warning';
const STATUS_TYPES: Record<string, TagType> = {
  RUNNING: 'info',
  SUCCESS: 'success',
  FAIL: 'error',
};

watch(
  () => drawerApi.getData(),
  (data) => {
    if (!data?.jobKey) {
      return;
    }
    title.value = `执行日志 - ${data.jobName ?? data.jobKey}`;
    load(data.jobKey);
  },
);

async function load(jobKey: string) {
  loading.value = true;
  try {
    const result = await jobApi.runLog(jobKey, 1, 50);
    rows.value = result.list ?? [];
  } finally {
    loading.value = false;
  }
}

function formatTime(t?: string) {
  if (!t) {
    return '—';
  }
  return t.replace('T', ' ').slice(0, 19);
}
</script>

<template>
  <Drawer :title="title">
    <NSpin :show="loading">
      <div v-if="!rows.length" class="py-16">
        <NEmpty description="暂无执行记录" />
      </div>
      <div v-else class="flex flex-col gap-2">
        <div
          v-for="row in rows"
          :key="String(row.id)"
          class="rounded-md border border-border px-3 py-2 text-sm"
        >
          <div class="mb-1 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <NTag
                size="small"
                :type="STATUS_TYPES[row.status ?? ''] ?? 'default'"
                :bordered="false"
              >
                {{ STATUS_LABELS[row.status ?? ''] ?? row.status }}
              </NTag>
              <span class="text-xs text-gray-500">{{
                formatTime(row.startTime)
              }}</span>
            </div>
            <span class="text-xs text-gray-500">耗时 {{ row.costMillis ?? 0 }} ms</span>
          </div>
          <div
            v-if="row.errorMsg"
            class="mt-1 whitespace-pre-wrap break-all text-xs text-red-500"
          >
            {{ row.errorMsg.slice(0, 500) }}
          </div>
        </div>
      </div>
    </NSpin>
  </Drawer>
</template>
