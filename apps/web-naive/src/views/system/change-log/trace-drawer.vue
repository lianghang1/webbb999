<script lang="ts" setup>
import type { ChangeLogVO } from '#/api/system/types';

import { computed } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { NEmpty, NTag } from 'naive-ui';

defineOptions({ name: 'ChangeLogTraceDrawer' });

interface DrawerData {
  traceId?: string;
  records?: ChangeLogVO[];
}

const [Drawer, drawerApi] = useVbenDrawer<DrawerData>({
  class: 'w-[860px]',
});

const traceId = computed(() => drawerApi.getData()?.traceId ?? '');
const records = computed<ChangeLogVO[]>(
  () => drawerApi.getData()?.records ?? [],
);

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

/** 按业务对象（表名+业务名）分组，组内按时间升序。 */
interface Group {
  key: string;
  tableName: string;
  businessName: string;
  records: ChangeLogVO[];
}
const groups = computed<Group[]>(() => {
  const map = new Map<string, Group>();
  const sorted = records.value.toSorted((a, b) =>
    (a.occurredAt ?? '').localeCompare(b.occurredAt ?? ''),
  );
  for (const r of sorted) {
    const tableName = r.tableName ?? '—';
    const businessName = r.businessName ?? '—';
    const key = `${tableName}|${businessName}`;
    let g = map.get(key);
    if (!g) {
      g = { key, tableName, businessName, records: [] };
      map.set(key, g);
    }
    g.records.push(r);
  }
  return [...map.values()];
});

const totalRecords = computed(() => records.value.length);
const totalTables = computed(() => groups.value.length);
</script>

<template>
  <Drawer title="链路操作全景">
    <div class="flex flex-col gap-4">
      <div class="rounded-md border border-border p-3 text-sm">
        <div class="break-all">
          <span class="text-muted-foreground">链路ID：</span>{{ traceId || '—' }}
        </div>
        <div class="mt-1">
          <span class="text-muted-foreground">影响面：</span>
          共 {{ totalTables }} 个业务对象、{{ totalRecords }} 条变更
        </div>
      </div>

      <NEmpty
        v-if="!groups.length"
        description="该链路无变更痕迹"
        size="small"
      />
      <div
        v-for="g in groups"
        :key="g.key"
        class="rounded-md border border-border p-3"
      >
        <div class="mb-2 flex items-center gap-2 text-sm font-medium">
          <span>{{ g.businessName }}</span>
          <span class="text-xs text-muted-foreground">{{ g.tableName }}</span>
          <span class="ml-auto text-xs text-muted-foreground">{{ g.records.length }} 条</span>
        </div>
        <table class="w-full border-collapse text-sm">
          <thead>
            <tr class="bg-muted/40 text-left">
              <th class="border border-border px-3 py-2">类型</th>
              <th class="border border-border px-3 py-2">记录ID</th>
              <th class="border border-border px-3 py-2">字段变更</th>
              <th class="border border-border px-3 py-2">操作人</th>
              <th class="border border-border px-3 py-2">时间</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in g.records" :key="r.id ?? r.recordId">
              <td class="border border-border px-3 py-2">
                <NTag
                  size="small"
                  :type="OPERATE_TYPES[r.operateType ?? ''] ?? 'default'"
                  :bordered="false"
                  round
                >
                  {{ OPERATE_LABELS[r.operateType ?? ''] ?? r.operateType }}
                </NTag>
              </td>
              <td class="border border-border px-3 py-2 break-all">
                {{ r.recordId ?? '—' }}
              </td>
              <td class="border border-border px-3 py-2">
                <span v-if="!r.changes?.length" class="text-muted-foreground">—</span>
                <span v-else class="break-all">
                  {{ r.changes.map((c) => c.field).join('、') }}
                </span>
              </td>
              <td class="border border-border px-3 py-2">
                {{ r.operator ?? '—' }}
              </td>
              <td class="border border-border px-3 py-2">
                {{ formatTime(r.occurredAt) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </Drawer>
</template>
