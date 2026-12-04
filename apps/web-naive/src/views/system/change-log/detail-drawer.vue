<script lang="ts" setup>
import type { ChangeLogVO } from '#/api/system/types';

import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { NButton, NEmpty, NTag } from 'naive-ui';

defineOptions({ name: 'ChangeLogDetailDrawer' });

interface DrawerData {
  record?: ChangeLogVO;
  history?: ChangeLogVO[];
}

const [Drawer, drawerApi] = useVbenDrawer<DrawerData>({
  class: 'w-[860px]',
});

// 父组件取数后 setData 传完整 record/history，这里纯渲染，不受 watch 时序影响
const record = computed<ChangeLogVO | null>(
  () => drawerApi.getData()?.record ?? null,
);
const history = computed<ChangeLogVO[]>(
  () => drawerApi.getData()?.history ?? [],
);

const activeView = ref<'current' | 'timeline'>('current');
const snapshotIndex = ref(-1);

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

interface SnapshotEntry {
  field: string;
  value?: null | string;
}
interface Snapshot {
  deleted: boolean;
  entries: SnapshotEntry[];
}

/** 快照回溯：叠加到选中节点（含）为止。INSERT/UPDATE 用 newValue 覆盖，DELETE 清空。 */
const snapshot = computed<null | Snapshot>(() => {
  const idx = snapshotIndex.value;
  const list = history.value;
  if (idx < 0 || list.length === 0) {
    return null;
  }
  const map = new Map<string, null | string>();
  let deleted = false;
  for (let i = 0; i <= Math.min(idx, list.length - 1); i++) {
    const item = list[i];
    if (!item) {
      continue;
    }
    if (item.operateType === 'DELETE') {
      map.clear();
      deleted = true;
      continue;
    }
    deleted = false;
    for (const c of item.changes ?? []) {
      if (c.field) {
        map.set(c.field, c.newValue ?? null);
      }
    }
  }
  return {
    deleted,
    entries: [...map].map(([field, value]) => ({ field, value })),
  };
});

/** 首条痕迹非 INSERT：存量数据，早于痕迹功能启用，最早状态不完整。 */
const historyIncomplete = computed(
  () => history.value.length > 0 && history.value[0]?.operateType !== 'INSERT',
);

interface ValueChain {
  field: string;
  values: { step: number; value?: null | string }[];
}

/**
 * 字段值演变链：把同一字段在每次变更后的新值串成 a → b → c → d。
 * UPDATE 只带变化的字段，因此某字段不在某一步出现时保持原值、链条跳过该步。
 */
const valueChains = computed<ValueChain[]>(() => {
  const map = new Map<string, { step: number; value?: null | string }[]>();
  history.value.forEach((item, idx) => {
    if (item.operateType === 'DELETE') {
      return;
    }
    (item.changes ?? []).forEach((c) => {
      if (!c.field) {
        return;
      }
      const values = map.get(c.field) ?? [];
      values.push({ step: idx + 1, value: c.newValue });
      map.set(c.field, values);
    });
  });
  return [...map].map(([field, values]) => ({ field, values }));
});
</script>

<template>
  <Drawer title="变更详情">
    <NEmpty v-if="!record" description="无痕迹数据" />
    <div v-else class="flex flex-col gap-4">
      <div class="flex gap-2">
        <NButton
          size="small"
          :type="activeView === 'current' ? 'primary' : 'default'"
          @click="activeView = 'current'"
        >
          本次变更
        </NButton>
        <NButton
          size="small"
          :type="activeView === 'timeline' ? 'primary' : 'default'"
          @click="activeView = 'timeline'"
        >
          演变时间线
        </NButton>
      </div>

      <!-- 本次变更：概要 + 单条 diff -->
      <div v-if="activeView === 'current'" class="flex flex-col gap-4">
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

      <!-- 演变时间线：全量痕迹 + 快照回溯 -->
      <div v-else class="flex flex-col gap-3">
        <div
          v-if="historyIncomplete"
          class="rounded-md border border-warning bg-warning/10 p-2 text-xs text-warning"
        >
          该记录的首条痕迹不是「新增」，说明它早于痕迹功能启用，最早状态无法回溯。
        </div>
        <NEmpty v-if="!history.length" description="无历史痕迹" size="small" />

        <!-- 字段值演变链：直观看到同一字段从 a → b → c → d 的变化轨迹 -->
        <div
          v-if="valueChains.length"
          class="rounded-md border border-border p-4"
        >
          <div class="mb-3 text-sm font-medium">
            字段值演变（共 {{ history.length }} 步）
          </div>
          <div class="flex flex-col gap-2">
            <div
              v-for="chain in valueChains"
              :key="chain.field"
              class="flex flex-wrap items-center gap-2 text-sm"
            >
              <span class="w-44 shrink-0 font-medium text-muted-foreground">
                {{ chain.field }}
              </span>
              <template v-for="(v, i) in chain.values" :key="v.step">
                <NTag
                  size="small"
                  :type="i === chain.values.length - 1 ? 'primary' : 'default'"
                  :bordered="false"
                >
                  {{ displayValue(v.value) }}
                </NTag>
                <span
                  v-if="i < chain.values.length - 1"
                  class="text-muted-foreground"
                  >→</span>
              </template>
            </div>
          </div>
        </div>

        <div
          v-for="(item, idx) in history"
          :key="item.id ?? idx"
          class="cursor-pointer rounded-md border p-3 text-sm transition-colors"
          :class="
            snapshotIndex === idx
              ? 'border-primary bg-primary/5'
              : 'border-border hover:border-primary/50'
          "
          @click="snapshotIndex = snapshotIndex === idx ? -1 : idx"
        >
          <div class="flex items-center gap-2">
            <span class="font-medium">#{{ idx + 1 }}</span>
            <NTag
              size="small"
              :type="OPERATE_TYPES[item.operateType ?? ''] ?? 'default'"
              :bordered="false"
              round
            >
              {{ OPERATE_LABELS[item.operateType ?? ''] ?? item.operateType }}
            </NTag>
            <span>{{ formatTime(item.occurredAt) }}</span>
            <span>{{ item.operator ?? '—' }}</span>
            <span class="ml-auto text-muted-foreground">{{ item.changes?.length ?? 0 }} 个字段</span>
          </div>
        </div>

        <div v-if="snapshot" class="rounded-md border border-border p-4">
          <div class="mb-2 text-sm font-medium">
            第 {{ snapshotIndex + 1 }} 步时刻的完整值（叠加前
            {{ snapshotIndex + 1 }} 条）
          </div>
          <div v-if="snapshot.deleted" class="text-sm text-muted-foreground">
            该时刻记录已删除。
          </div>
          <NEmpty
            v-else-if="!snapshot.entries.length"
            description="无字段快照"
            size="small"
          />
          <table v-else class="w-full border-collapse text-sm">
            <thead>
              <tr class="bg-muted/40 text-left">
                <th class="border border-border px-3 py-2">字段</th>
                <th class="border border-border px-3 py-2">当时的值</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="entry in snapshot.entries" :key="entry.field">
                <td class="border border-border px-3 py-2 font-medium">
                  {{ entry.field }}
                </td>
                <td class="border border-border px-3 py-2 break-all">
                  {{ displayValue(entry.value) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </Drawer>
</template>
