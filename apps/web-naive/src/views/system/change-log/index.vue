<script lang="ts" setup>
import type { ChangeLogVO } from '#/api/system/types';

import { ref } from 'vue';

import { Page, useVbenDrawer } from '@vben/common-ui';

import { NButton, NTag } from 'naive-ui';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { changeLogApi } from '#/api';

import DetailDrawerContent from './detail-drawer.vue';
import OperatorView from './operator-view.vue';
import TraceDrawerContent from './trace-drawer.vue';

defineOptions({ name: 'SystemChangeLog' });

type ViewMode = 'detail' | 'operator';
const viewMode = ref<ViewMode>('detail');

interface GridQueryParams {
  form?: {
    businessName?: string;
    tableName?: string;
    recordId?: string;
    operateType?: string;
    operator?: string;
    traceId?: string;
  };
  page: { currentPage: number; pageSize: number };
}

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

const [Grid, gridApi] = useVbenVxeGrid({
  formOptions: {
    schema: [
      {
        component: 'Input',
        componentProps: { placeholder: '业务对象包含…', clearable: true },
        fieldName: 'businessName',
        label: '业务对象',
      },
      {
        component: 'Input',
        componentProps: { placeholder: '表名包含…', clearable: true },
        fieldName: 'tableName',
        label: '表名',
      },
      {
        component: 'Input',
        componentProps: { placeholder: '记录ID', clearable: true },
        fieldName: 'recordId',
        label: '记录ID',
      },
      {
        component: 'Select',
        componentProps: {
          clearable: true,
          options: [
            { label: '新增', value: 'INSERT' },
            { label: '修改', value: 'UPDATE' },
            { label: '删除', value: 'DELETE' },
          ],
        },
        fieldName: 'operateType',
        label: '操作类型',
      },
      {
        component: 'Input',
        componentProps: { placeholder: '操作人 accountId', clearable: true },
        fieldName: 'operator',
        label: '操作人',
      },
      {
        component: 'Input',
        componentProps: { placeholder: '链路ID', clearable: true },
        fieldName: 'traceId',
        label: '链路ID',
      },
    ],
  },
  gridOptions: {
    columns: [
      {
        field: 'operateType',
        title: '类型',
        width: 90,
        slots: { default: 'operateType' },
      },
      { field: 'businessName', title: '业务对象', width: 130 },
      { field: 'tableName', title: '表名', width: 160 },
      { field: 'recordId', title: '记录ID', width: 180 },
      { field: 'operator', title: '操作人', width: 100 },
      {
        field: 'occurredAt',
        title: '发生时间',
        width: 175,
        slots: { default: 'occurredAt' },
      },
      {
        field: 'traceId',
        title: '链路ID',
        minWidth: 180,
        slots: { default: 'traceId' },
      },
      {
        field: 'actions',
        fixed: 'right',
        title: '操作',
        width: 100,
        slots: { default: 'actions' },
      },
    ],
    proxyConfig: {
      ajax: {
        query: async ({ form, page }: GridQueryParams) => {
          const params: Record<string, unknown> = {
            pageNum: page.currentPage,
            pageSize: page.pageSize,
            sort: 'occurredAt',
            order: 'desc',
          };
          if (form?.businessName) params.CN_businessName = form.businessName;
          if (form?.tableName) params.CN_tableName = form.tableName;
          if (form?.recordId) params.EQ_recordId = form.recordId;
          if (form?.operateType) params.EQ_operateType = form.operateType;
          if (form?.operator) params.EQ_operator = form.operator;
          if (form?.traceId) params.EQ_traceId = form.traceId;
          const result = await changeLogApi.list(params);
          return { items: result.list, total: result.total };
        },
      },
    },
    rowConfig: { keyField: 'id' },
  },
});

const [DetailDrawer, detailDrawerApi] = useVbenDrawer({
  connectedComponent: DetailDrawerContent,
});

const [TraceDrawer, traceDrawerApi] = useVbenDrawer({
  connectedComponent: TraceDrawerContent,
});

/** 按链路查看一次操作改了哪些记录——拉全量后交给抽屉按业务对象分组。 */
async function openTrace(row: ChangeLogVO) {
  if (!row.traceId) {
    return;
  }
  const result = await changeLogApi.list({
    EQ_traceId: row.traceId,
    pageNum: 1,
    pageSize: 200,
  });
  traceDrawerApi.setData({ traceId: row.traceId, records: result.list });
  traceDrawerApi.open();
}

async function openDetail(row: ChangeLogVO) {
  // 父组件负责取数并传完整数据，子组件纯渲染——避免 connectedComponent 下
  // 子组件 watch 来不及捕获 setData 的时序问题。
  const [detail, history] = await Promise.all([
    changeLogApi.get(String(row.id)),
    changeLogApi.history({
      tableName: row.tableName ?? '',
      recordId: row.recordId ?? '',
    }),
  ]);
  detailDrawerApi.setData({ record: detail, history });
  detailDrawerApi.open();
}
</script>

<template>
  <Page auto-content-height title="变更痕迹">
    <div class="flex gap-2 px-4 pt-3">
      <NButton
        size="small"
        :type="viewMode === 'detail' ? 'primary' : 'default'"
        @click="viewMode = 'detail'"
      >
        变更明细
      </NButton>
      <NButton
        size="small"
        :type="viewMode === 'operator' ? 'primary' : 'default'"
        @click="viewMode = 'operator'"
      >
        操作人视角
      </NButton>
    </div>
    <Grid v-show="viewMode === 'detail'">
      <template #toolbar-actions>
        <NButton size="small" @click="gridApi.query()">刷新</NButton>
      </template>
      <template #operateType="{ row }">
        <NTag
          size="small"
          :type="OPERATE_TYPES[row.operateType] ?? 'default'"
          :bordered="false"
          round
        >
          {{ OPERATE_LABELS[row.operateType] ?? row.operateType }}
        </NTag>
      </template>
      <template #occurredAt="{ row }">
        <span>{{ formatTime(row.occurredAt) }}</span>
      </template>
      <template #traceId="{ row }">
        <NButton
          v-if="row.traceId"
          size="tiny"
          quaternary
          type="primary"
          @click="openTrace(row as ChangeLogVO)"
        >
          {{ row.traceId }}
        </NButton>
        <span v-else>—</span>
      </template>
      <template #actions="{ row }">
        <NButton
          size="tiny"
          quaternary
          type="primary"
          @click="openDetail(row as ChangeLogVO)"
        >
          详情
        </NButton>
      </template>
    </Grid>
    <div
      v-show="viewMode === 'operator'"
      class="mx-4 mt-3 rounded-md border border-border"
    >
      <OperatorView />
    </div>
    <DetailDrawer />
    <TraceDrawer />
  </Page>
</template>
