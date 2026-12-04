<script lang="ts" setup>
import type { ChangeLogVO } from '#/api/system/types';

import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { NButton, NEmpty, NModal, NTag } from 'naive-ui';

defineOptions({ name: 'ChangeLogDetailDrawer' });

interface DrawerData {
  record?: ChangeLogVO;
  history?: ChangeLogVO[];
}

const [Drawer, drawerApi] = useVbenDrawer<DrawerData>({
  class: 'w-[1250px]',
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

function isJsonText(v?: null | string) {
  if (!v) {
    return false;
  }
  const t = v.trim();
  return (
    (t.startsWith('{') && t.endsWith('}')) ||
    (t.startsWith('[') && t.endsWith(']'))
  );
}

const copiedKey = ref('');
async function copyText(text?: null | string, key = '') {
  if (!text) {
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    copiedKey.value = key;
    window.setTimeout(() => {
      copiedKey.value = '';
    }, 1500);
  } catch {
    copiedKey.value = '';
  }
}

/** 首条痕迹非 INSERT：存量数据，早于痕迹功能启用，最早状态不完整。 */
const historyIncomplete = computed(
  () => history.value.length > 0 && history.value[0]?.operateType !== 'INSERT',
);

type CellKind = 'carried' | 'changed' | 'deleted' | 'empty';

interface MatrixCell {
  kind: CellKind;
  oldValue?: string;
  newValue?: string;
  value?: string;
  json: boolean;
}

interface MatrixRow {
  item: ChangeLogVO;
  /** 正序索引（用于快照定位，展示时倒序） */
  index: number;
  cells: MatrixCell[];
}

/**
 * 变更矩阵：行=一次操作（时间倒序），列=字段全集。
 *
 * <p>按正序叠加出每一步执行后的完整状态：
 * <ul>
 *   <li>changed —— 该步改了这个字段，显示 旧值 → 新值（旧值灰、新值主题色）；新增无旧值只显示初值。</li>
 *   <li>carried —— 该步未改这个字段，只显示该步完成后的值（弱化，不重复新旧）。</li>
 *   <li>deleted —— 删除操作，显示删除前的完整值并标红。</li>
 *   <li>empty —— 该字段此时还不存在。</li>
 * </ul>
 * </p>
 */
const matrix = computed<{ fields: string[]; rows: MatrixRow[] }>(() => {
  const list = history.value;
  if (list.length === 0) {
    return { fields: [], rows: [] };
  }

  // 字段全集：按首次出现顺序（INSERT 通常带全量字段）
  const fields: string[] = [];
  for (const item of list) {
    for (const c of item.changes ?? []) {
      if (c.field && !fields.includes(c.field)) {
        fields.push(c.field);
      }
    }
  }

  // 正序叠加状态
  const state = new Map<string, null | string>();
  const rows: MatrixRow[] = [];
  list.forEach((item, index) => {
    const changes = item.changes ?? [];
    const isDelete = item.operateType === 'DELETE';
    const changedMap = new Map<string, { old?: string; cur?: string }>();
    for (const c of changes) {
      if (c.field) {
        changedMap.set(c.field, {
          old: c.oldValue ?? undefined,
          cur: c.newValue ?? undefined,
        });
      }
    }

    if (isDelete) {
      // 删除：不应用变更，用当前 state 作为「删除前完整值」
    } else {
      for (const c of changes) {
        if (c.field) {
          state.set(c.field, c.newValue ?? null);
        }
      }
    }

    const cells: MatrixCell[] = fields.map((f) => {
      if (isDelete) {
        const v = state.get(f);
        return {
          kind: 'deleted' as const,
          value: v ?? undefined,
          json: isJsonText(v),
        };
      }
      const ch = changedMap.get(f);
      if (ch) {
        return {
          kind: 'changed' as const,
          oldValue: ch.old,
          newValue: ch.cur,
          json: isJsonText(ch.cur),
        };
      }
      const v = state.get(f);
      return {
        kind:
          v === null || v === undefined
            ? ('empty' as const)
            : ('carried' as const),
        value: v ?? undefined,
        json: isJsonText(v),
      };
    });

    rows.push({ item, index, cells });
    if (isDelete) {
      state.clear();
    }
  });

  // 时间倒序：最新操作在最上方
  return { fields, rows: rows.toReversed() };
});

/** 点击某行 → 该步完成后的完整数据快照（正序叠加到 index）。 */
const snapshotIndex = ref<null | number>(null);
const snapshot = computed<null | {
  deleted: boolean;
  entries: { field: string; value?: null | string }[];
}>(() => {
  const idx = snapshotIndex.value;
  const list = history.value;
  if (idx === null || list.length === 0) {
    return null;
  }
  const state = new Map<string, null | string>();
  let deleted = false;
  for (let i = 0; i <= idx; i++) {
    const item = list[i];
    if (!item) {
      continue;
    }
    if (item.operateType === 'DELETE') {
      deleted = true;
      break;
    }
    for (const c of item.changes ?? []) {
      if (c.field) {
        state.set(c.field, c.newValue ?? null);
      }
    }
  }
  return {
    deleted,
    entries: [...state].map(([field, value]) => ({ field, value })),
  };
});
function toggleSnapshot(index: number) {
  snapshotIndex.value = snapshotIndex.value === index ? null : index;
}

/** JSON 等长值：弹窗格式化查看 */
const jsonModalShow = ref(false);
const jsonModalValue = ref<null | string>(null);
const jsonModalText = computed(() => {
  if (!jsonModalValue.value) {
    return '';
  }
  try {
    return JSON.stringify(JSON.parse(jsonModalValue.value), null, 2);
  } catch {
    return jsonModalValue.value;
  }
});
function openJson(v?: string) {
  jsonModalValue.value = v ?? null;
  jsonModalShow.value = true;
}
</script>

<template>
  <Drawer title="变更详情">
    <NEmpty v-if="!record" description="无痕迹数据" />
    <div v-else class="flex flex-col gap-4">
      <!-- 1. 记录基本信息 -->
      <div
        class="grid grid-cols-3 gap-x-4 gap-y-2 rounded-md border border-border p-4 text-sm"
      >
        <div>
          <span class="text-muted-foreground">业务对象：</span>{{ record.businessName ?? '—' }}
        </div>
        <div>
          <span class="text-muted-foreground">数据表：</span>{{ record.tableName ?? '—' }}
        </div>
        <div>
          <span class="text-muted-foreground">记录 ID：</span>{{ record.recordId ?? '—' }}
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
          <span class="text-muted-foreground">变更次数：</span>{{ history.length }}
        </div>
        <div>
          <span class="text-muted-foreground">涉及字段数：</span>{{ matrix.fields.length }}
        </div>
        <div class="col-span-3 flex items-center gap-1 break-all">
          <span class="shrink-0 text-muted-foreground">操作链路 ID：</span>
          <span>{{ record.traceId ?? '—' }}</span>
          <NButton
            v-if="record.traceId"
            size="tiny"
            quaternary
            @click="copyText(record.traceId, 'trace')"
          >
            {{ copiedKey === 'trace' ? '已复制' : '复制' }}
          </NButton>
        </div>
      </div>

      <!-- 2. 变更历史矩阵：行=操作(倒序)、列=字段 -->
      <div>
        <div class="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span class="text-sm font-medium">变更历史</span>
          <span class="flex items-center gap-1 text-xs text-muted-foreground">
            <i class="inline-block h-3 w-3 rounded-sm bg-primary/20"></i>本次变化
          </span>
          <span class="flex items-center gap-1 text-xs text-muted-foreground">
            <i class="inline-block h-2 w-2 rounded-full bg-muted-foreground"></i>沿用值
          </span>
          <span class="text-xs text-muted-foreground">点击任意行查看该次操作后的完整快照</span>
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
        <div
          v-else
          class="max-h-[56vh] overflow-auto rounded-md border border-border"
        >
          <table class="w-max min-w-full border-collapse text-xs">
            <thead class="sticky top-0 z-20 bg-muted/95">
              <tr>
                <th
                  class="sticky left-0 z-30 w-[88px] min-w-[88px] border-b border-r border-border bg-muted px-2 py-2 text-left font-medium"
                >
                  操作类型
                </th>
                <th
                  class="sticky left-[88px] z-30 w-[168px] min-w-[168px] border-b border-r border-border bg-muted px-2 py-2 text-left font-medium"
                >
                  修改时间
                </th>
                <th
                  class="sticky left-[256px] z-30 w-[110px] min-w-[110px] border-b border-r border-border bg-muted px-2 py-2 text-left font-medium"
                >
                  修改人
                </th>
                <th
                  v-for="field in matrix.fields"
                  :key="field"
                  class="min-w-[180px] border-b border-border bg-muted px-2 py-2 text-left font-medium"
                >
                  <span class="block max-w-[170px] truncate" :title="field">{{
                    field
                  }}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in matrix.rows"
                :key="row.item.id ?? row.index"
                class="cursor-pointer transition-colors hover:bg-primary/5"
                :class="snapshotIndex === row.index ? 'bg-primary/10' : ''"
                @click="toggleSnapshot(row.index)"
              >
                <!-- 固定列：操作类型 / 修改时间 / 修改人 -->
                <td
                  class="sticky left-0 z-10 border-b border-r border-border bg-background px-2 py-1.5"
                  :class="snapshotIndex === row.index ? 'bg-primary/10' : ''"
                >
                  <NTag
                    size="small"
                    :type="
                      OPERATE_TYPES[row.item.operateType ?? ''] ?? 'default'
                    "
                    :bordered="false"
                    round
                  >
                    {{
                      OPERATE_LABELS[row.item.operateType ?? ''] ??
                      row.item.operateType
                    }}
                  </NTag>
                  <span
                    v-if="row.item.id === record.id"
                    class="ml-1 text-primary"
                    >本次</span>
                </td>
                <td
                  class="sticky left-[88px] z-10 whitespace-nowrap border-b border-r border-border bg-background px-2 py-1.5"
                  :class="snapshotIndex === row.index ? 'bg-primary/10' : ''"
                >
                  {{ formatTime(row.item.occurredAt) }}
                </td>
                <td
                  class="sticky left-[256px] z-10 border-b border-r border-border bg-background px-2 py-1.5"
                  :class="snapshotIndex === row.index ? 'bg-primary/10' : ''"
                >
                  <span
                    class="block max-w-[104px] truncate"
                    :title="row.item.operator ?? ''"
                  >
                    {{ row.item.operator ?? '—' }}
                  </span>
                </td>

                <!-- 字段列 -->
                <td
                  v-for="(cell, ci) in row.cells"
                  :key="ci"
                  class="border-b border-border px-2 py-1.5 align-top"
                  :class="cell.kind === 'changed' ? 'bg-primary/5' : ''"
                >
                  <!-- 删除：展示删除前完整值 -->
                  <div v-if="cell.kind === 'deleted'" class="text-error">
                    <span
                      class="block max-w-[170px] truncate"
                      :title="displayValue(cell.value)"
                    >
                      删除前：{{ displayValue(cell.value) }}
                    </span>
                  </div>

                  <!-- 变化：旧 → 新（旧灰、新主题色） -->
                  <div
                    v-else-if="cell.kind === 'changed'"
                    class="flex flex-wrap items-center gap-1"
                  >
                    <template v-if="cell.oldValue">
                      <span
                        class="max-w-[76px] truncate text-muted-foreground line-through"
                        :title="cell.oldValue"
                        @click.stop="
                          copyText(cell.oldValue, `o-${row.index}-${ci}`)
                        "
                      >
                        {{ displayValue(cell.oldValue) }}
                      </span>
                      <span class="text-muted-foreground">→</span>
                    </template>
                    <span
                      class="max-w-[140px] truncate font-medium text-primary"
                      :title="cell.newValue ?? ''"
                      @click.stop="
                        copyText(cell.newValue, `n-${row.index}-${ci}`)
                      "
                    >
                      {{ displayValue(cell.newValue) }}
                    </span>
                    <NButton
                      v-if="cell.json"
                      size="tiny"
                      quaternary
                      @click.stop="openJson(cell.newValue)"
                    >
                      展开
                    </NButton>
                  </div>

                  <!-- 沿用值：只显示该步完成后的值 -->
                  <div
                    v-else-if="cell.kind === 'carried'"
                    class="flex items-center gap-1 text-muted-foreground"
                  >
                    <span
                      class="block max-w-[150px] truncate"
                      :title="cell.value ?? ''"
                      @click.stop="copyText(cell.value, `c-${row.index}-${ci}`)"
                    >
                      {{ displayValue(cell.value) }}
                    </span>
                    <NButton
                      v-if="cell.json"
                      size="tiny"
                      quaternary
                      @click.stop="openJson(cell.value)"
                    >
                      展开
                    </NButton>
                  </div>

                  <span v-else class="text-muted-foreground">—</span>
                  <span
                    v-if="
                      copiedKey === `o-${row.index}-${ci}` ||
                      copiedKey === `n-${row.index}-${ci}` ||
                      copiedKey === `c-${row.index}-${ci}`
                    "
                    class="ml-1 text-primary"
                  >
                    已复制
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- 3. 点击行 → 该次操作完成后的完整快照 -->
      <div v-if="snapshot" class="rounded-md border border-border p-4">
        <div class="mb-2 flex items-center gap-2 text-sm font-medium">
          第 {{ (snapshotIndex ?? 0) + 1 }} 步完成后的完整快照
          <span v-if="snapshot.deleted" class="text-error">（记录已删除，以下为删除前的值）</span>
        </div>
        <NEmpty
          v-if="!snapshot.entries.length"
          description="无字段快照"
          size="small"
        />
        <table v-else class="w-full border-collapse text-sm">
          <thead>
            <tr class="bg-muted/40 text-left">
              <th class="w-48 border border-border px-3 py-2">字段</th>
              <th class="border border-border px-3 py-2">当时的值</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="entry in snapshot.entries" :key="entry.field">
              <td class="border border-border px-3 py-2 font-medium">
                {{ entry.field }}
              </td>
              <td class="break-all border border-border px-3 py-2">
                {{ displayValue(entry.value) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- JSON 长值格式化查看 -->
    <NModal
      v-model:show="jsonModalShow"
      preset="card"
      title="字段完整内容"
      class="w-[720px]"
    >
      <pre
        class="max-h-[60vh] overflow-auto whitespace-pre-wrap break-all text-xs"
        >{{ jsonModalText }}</pre>
    </NModal>
  </Drawer>
</template>
