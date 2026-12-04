<script lang="ts" setup>
import type { ChangeLogVO } from '#/api/system/types';

import { computed } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { NEmpty, NTag } from 'naive-ui';

defineOptions({ name: 'ChangeLogDetailDrawer' });

interface DrawerData {
  record?: ChangeLogVO;
  history?: ChangeLogVO[];
}

const [Drawer, drawerApi] = useVbenDrawer<DrawerData>({
  class: 'w-[1150px]',
});

// 父组件取数后 setData 传完整 record/history，这里纯渲染，不受 watch 时序影响
const record = computed<ChangeLogVO | null>(
  () => drawerApi.getData()?.record ?? null,
);
const history = computed<ChangeLogVO[]>(
  () => drawerApi.getData()?.history ?? [],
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

function displayValue(v?: null | string) {
  if (v === null || v === undefined || v === '') {
    return '—';
  }
  return v;
}

/** 首条痕迹非 INSERT：存量数据，早于痕迹功能启用，最早状态不完整。 */
const historyIncomplete = computed(
  () => history.value.length > 0 && history.value[0]?.operateType !== 'INSERT',
);

interface MatrixCell {
  /** 该步执行后该字段的值 */
  value?: null | string;
  /** 该步变更前的值（仅变化格有） */
  oldValue?: null | string;
  /** 该步是否改动了这个字段 */
  changed: boolean;
  /** 该字段此时是否还不存在 */
  absent: boolean;
}

interface MatrixRow {
  field: string;
  cells: MatrixCell[];
}

interface MatrixCol {
  index: number;
  item: ChangeLogVO;
  /** 是否用户点开的那条痕迹 */
  isCurrent: boolean;
}

/**
 * 演变矩阵：行=字段、列=每次痕迹。每格是「该步执行后该字段的值」，
 * 用累积状态叠加得到；变化格额外带 oldValue → newValue。
 *
 * <p>一次铺开全部痕迹，无需逐个点击，直接看出每个字段在哪一步从什么变成什么。</p>
 */
const matrix = computed<{ cols: MatrixCol[]; rows: MatrixRow[] }>(() => {
  const list = history.value;
  if (list.length === 0) {
    return { cols: [], rows: [] };
  }

  // 字段按首次出现顺序收集（INSERT 通常带全量字段，顺序即插入顺序）
  const fields: string[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    for (const c of item.changes ?? []) {
      if (c.field && !seen.has(c.field)) {
        seen.add(c.field);
        fields.push(c.field);
      }
    }
  }

  const cols: MatrixCol[] = list.map((item, idx) => ({
    index: idx + 1,
    item,
    isCurrent: item.id === record.value?.id,
  }));

  // 逐步叠加状态，为每个字段生成每一列的单元格
  const state = new Map<string, null | string>();
  const cellsByField = new Map<string, MatrixCell[]>(
    fields.map((f) => [f, []]),
  );
  let deleted = false;

  list.forEach((item) => {
    const changes = item.changes ?? [];
    const changedMap = new Map<string, null | string>();
    for (const c of changes) {
      if (c.field) {
        changedMap.set(c.field, c.oldValue ?? null);
      }
    }
    if (item.operateType === 'DELETE') {
      deleted = true;
      state.clear();
    } else {
      deleted = false;
      for (const c of changes) {
        if (c.field) {
          state.set(c.field, c.newValue ?? null);
        }
      }
    }
    for (const f of fields) {
      const cells = cellsByField.get(f);
      if (!cells) {
        continue;
      }
      cells.push({
        value: deleted ? undefined : state.get(f),
        oldValue: changedMap.get(f),
        changed: !deleted && changedMap.has(f),
        absent: !deleted && !state.has(f),
      });
    }
  });

  const rows: MatrixRow[] = fields
    .map((f) => ({ field: f, cells: cellsByField.get(f) }))
    .filter((row): row is MatrixRow => Boolean(row.cells));
  return { cols, rows };
});

function cellClass(cell: MatrixCell, col: MatrixCol) {
  const cls: string[] = ['border', 'border-border', 'px-2', 'py-1.5'];
  if (cell.changed) {
    cls.push('bg-primary/10');
  }
  if (col.isCurrent) {
    cls.push('ring-1', 'ring-inset', 'ring-primary/40');
  }
  return cls;
}
</script>

<template>
  <Drawer title="变更详情">
    <NEmpty v-if="!record" description="无痕迹数据" />
    <div v-else class="flex flex-col gap-4">
      <!-- 本次记录：概要 + 本次 diff -->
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
            {{ OPERATE_LABELS[record.operateType ?? ''] ?? record.operateType }}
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

      <!-- 完整变化过程：字段 × 步骤矩阵，一次铺开全部痕迹 -->
      <div>
        <div class="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span class="text-sm font-medium">
            完整变化过程（{{ history.length }} 次变更 ·
            {{ matrix.rows.length }} 个字段）
          </span>
          <span class="flex items-center gap-1 text-xs text-muted-foreground">
            <i class="inline-block h-3 w-3 rounded-sm bg-primary/20"></i>高亮=该步发生了变化
          </span>
          <span class="flex items-center gap-1 text-xs text-muted-foreground">
            <i
              class="inline-block h-3 w-3 rounded-sm ring-1 ring-primary/40"
            ></i>本次点开的痕迹
          </span>
        </div>

        <div
          v-if="historyIncomplete"
          class="mb-2 rounded-md border border-warning bg-warning/10 p-2 text-xs text-warning"
        >
          该记录的首条痕迹不是「新增」，说明它早于痕迹功能启用，最早状态无法回溯。
        </div>

        <NEmpty
          v-if="!matrix.rows.length"
          description="无字段痕迹"
          size="small"
        />
        <div v-else class="overflow-x-auto rounded-md border border-border">
          <table class="w-max border-collapse text-xs">
            <thead>
              <tr class="bg-muted/40">
                <th
                  class="sticky left-0 z-10 min-w-[140px] border border-border bg-muted/40 px-3 py-2 text-left font-medium"
                >
                  字段 \ 步骤
                </th>
                <th
                  v-for="col in matrix.cols"
                  :key="col.index"
                  class="min-w-[150px] border border-border px-2 py-2 text-left align-top"
                  :class="col.isCurrent ? 'bg-primary/10' : ''"
                >
                  <div class="flex items-center gap-1">
                    <span class="font-medium">#{{ col.index }}</span>
                    <NTag
                      size="small"
                      :type="
                        OPERATE_TYPES[col.item.operateType ?? ''] ?? 'default'
                      "
                      :bordered="false"
                      round
                    >
                      {{
                        OPERATE_LABELS[col.item.operateType ?? ''] ??
                        col.item.operateType
                      }}
                    </NTag>
                    <span v-if="col.isCurrent" class="font-medium text-primary">本次</span>
                  </div>
                  <div class="mt-1 text-muted-foreground">
                    {{ formatTime(col.item.occurredAt) }}
                  </div>
                  <div class="text-muted-foreground">
                    {{ col.item.operator ?? '—' }}
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in matrix.rows" :key="row.field">
                <td
                  class="sticky left-0 z-10 whitespace-nowrap border border-border bg-background px-3 py-1.5 font-medium"
                >
                  {{ row.field }}
                </td>
                <td
                  v-for="(cell, i) in row.cells"
                  :key="i"
                  :class="cellClass(cell, matrix.cols[i]!)"
                >
                  <span
                    v-if="matrix.cols[i]?.item.operateType === 'DELETE'"
                    class="text-error"
                  >
                    已删除
                  </span>
                  <template v-else-if="cell.changed">
                    <div class="break-all font-medium">
                      {{ displayValue(cell.value) }}
                    </div>
                    <div
                      v-if="cell.oldValue"
                      class="break-all text-muted-foreground"
                    >
                      {{ displayValue(cell.oldValue) }} →
                    </div>
                    <div v-else class="text-muted-foreground">新增</div>
                  </template>
                  <div v-else class="break-all text-muted-foreground">
                    {{ cell.absent ? '—' : displayValue(cell.value) }}
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </Drawer>
</template>
