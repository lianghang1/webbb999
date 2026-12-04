<script lang="ts" setup>
import type { ChangeLogVO } from '#/api/system/types';

import { ref, watch } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { NEmpty, NSpin, NTag } from 'naive-ui';

import { changeLogApi } from '#/api';

defineOptions({ name: 'ChangeLogDetailDrawer' });

interface DrawerData {
  id?: string;
}

const loading = ref(false);
const record = ref<ChangeLogVO | null>(null);

const [Drawer, drawerApi] = useVbenDrawer<DrawerData>({
  class: 'w-[760px]',
});

const OPERATE_LABELS: Record<string, string> = {
  INSERT: '新增',
  UPDATE: '修改',
  DELETE: '删除',
};
type TagType = 'default' | 'error' | 'info' | 'success' | 'warning';
const OPERATE_TYPES: Record<string, TagType> = {
  INSERT: 'success',
  UPDATE: 'info',
  DELETE: 'error',
};

function formatTime(t?: string) {
  return t ? t.replace('T', ' ').slice(0, 19) : '—';
}

function displayValue(v?: null | string) {
  if (v === null || v === undefined || v === '') {
    return '—';
  }
  return v;
}

watch(
  () => drawerApi.getData(),
  (data) => {
    if (!data?.id) {
      return;
    }
    load(data.id);
  },
);

async function load(id: string) {
  loading.value = true;
  try {
    record.value = await changeLogApi.get(id);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <Drawer title="变更详情">
    <NSpin :show="loading">
      <NEmpty v-if="!record" description="无痕迹数据" />
      <div v-else class="flex flex-col gap-4">
        <!-- 概要 -->
        <div
          class="grid grid-cols-2 gap-x-4 gap-y-2 rounded-md border border-border p-4 text-sm"
        >
          <div>
            <span class="text-muted-foreground">业务对象：</span>{{ record.businessName ?? '—' }}
          </div>
          <div>
            <span class="text-muted-foreground">操作类型：</span>
            <NTag
              size="small"
              :type="OPERATE_TYPES[record.operateType ?? ''] ?? 'default'"
              :bordered="false"
              round
            >
              {{
                OPERATE_LABELS[record.operateType ?? ''] ?? record.operateType
              }}
            </NTag>
          </div>
          <div>
            <span class="text-muted-foreground">表名：</span>{{ record.tableName ?? '—' }}
          </div>
          <div>
            <span class="text-muted-foreground">记录ID：</span>{{ record.recordId ?? '—' }}
          </div>
          <div>
            <span class="text-muted-foreground">操作人：</span>{{ record.operator ?? '—' }}
          </div>
          <div>
            <span class="text-muted-foreground">发生时间：</span>{{ formatTime(record.occurredAt) }}
          </div>
          <div class="col-span-2 break-all">
            <span class="text-muted-foreground">链路ID：</span>{{ record.traceId ?? '—' }}
          </div>
        </div>

        <!-- 字段级 diff -->
        <div>
          <div class="mb-2 text-sm font-medium">字段变更</div>
          <NEmpty
            v-if="!record.changes || record.changes.length === 0"
            description="无字段明细"
            size="small"
          />
          <table v-else class="w-full border-collapse text-sm">
            <thead>
              <tr class="bg-muted/40 text-left">
                <th class="border border-border px-3 py-2">字段</th>
                <th class="border border-border px-3 py-2">变更前</th>
                <th class="border border-border px-3 py-2">变更后</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(change, index) in record.changes" :key="index">
                <td class="border border-border px-3 py-2 font-medium">
                  {{ change.field ?? '—' }}
                </td>
                <td class="border border-border px-3 py-2 break-all">
                  {{ displayValue(change.oldValue) }}
                </td>
                <td class="border border-border px-3 py-2 break-all">
                  {{ displayValue(change.newValue) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </NSpin>
  </Drawer>
</template>
