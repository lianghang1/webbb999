<script lang="ts" setup>
import type { JobVO } from '#/api/system/types';

import { Page, useVbenDrawer } from '@vben/common-ui';

import { NButton, NPopconfirm, NTag } from 'naive-ui';

import { message } from '#/adapter/naive';
import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { jobApi } from '#/api';

import JobFormDrawer from './job-form-drawer.vue';
import RunLogDrawer from './run-log-drawer.vue';

defineOptions({ name: 'SystemJob' });

const STATUS_LABELS: Record<string, string> = {
  RUNNING: '执行中',
  SUCCESS: '成功',
  FAIL: '失败',
};

const [Grid, gridApi] = useVbenVxeGrid({
  gridOptions: {
    columns: [
      { field: 'jobName', title: '任务名称', minWidth: 160 },
      { field: 'jobKey', title: '任务标识', width: 150 },
      { field: 'cron', title: 'Cron 表达式', width: 150 },
      {
        field: 'enabled',
        title: '状态',
        width: 90,
        slots: { default: 'enabled' },
      },
      {
        field: 'source',
        title: '配置来源',
        width: 100,
        slots: { default: 'source' },
      },
      {
        field: 'lastRunStatus',
        title: '上次执行',
        width: 110,
        slots: { default: 'lastRunStatus' },
      },
      { field: 'lastRunTime', title: '上次执行时间', width: 170 },
      {
        field: 'actions',
        fixed: 'right',
        title: '操作',
        width: 300,
        slots: { default: 'actions' },
      },
    ],
    proxyConfig: {
      ajax: {
        query: async () => {
          const rows = await jobApi.list();
          return { items: rows, total: rows.length };
        },
      },
    },
    rowConfig: { keyField: 'jobKey' },
  },
});

const [FormDrawer, formDrawerApi] = useVbenDrawer({
  connectedComponent: JobFormDrawer,
});

const [LogDrawer, logDrawerApi] = useVbenDrawer({
  connectedComponent: RunLogDrawer,
});

function openConfig(row: JobVO) {
  formDrawerApi.setData({
    record: { ...row },
    onSuccess: () => gridApi.query(),
  });
  formDrawerApi.open();
}

function openLog(row: JobVO) {
  logDrawerApi.setData({ jobKey: row.jobKey, jobName: row.jobName });
  logDrawerApi.open();
}

async function toggle(row: JobVO) {
  if (row.enabled) {
    await jobApi.disable(row.jobKey);
    message.success('已停用');
  } else {
    await jobApi.enable(row.jobKey);
    message.success('已启用');
  }
  gridApi.query();
}

async function trigger(row: JobVO) {
  await jobApi.trigger(row.jobKey);
  message.success('已触发一次，稍后可在执行日志查看结果');
  setTimeout(() => gridApi.query(), 1500);
}
</script>

<template>
  <Page auto-content-height title="定时任务">
    <Grid>
      <template #toolbar-actions>
        <NButton size="small" @click="gridApi.query()">刷新</NButton>
      </template>
      <template #enabled="{ row }">
        <NTag
          size="small"
          :type="row.enabled ? 'success' : 'default'"
          :bordered="false"
          round
        >
          {{ row.enabled ? '启用' : '停用' }}
        </NTag>
      </template>
      <template #source="{ row }">
        <NTag
          size="small"
          :type="row.source === 'DB' ? 'info' : 'default'"
          :bordered="false"
        >
          {{ row.source === 'DB' ? '已覆盖' : '代码默认' }}
        </NTag>
      </template>
      <template #lastRunStatus="{ row }">
        <NTag
          v-if="row.lastRunStatus"
          size="small"
          :type="
            row.lastRunStatus === 'SUCCESS'
              ? 'success'
              : row.lastRunStatus === 'FAIL'
                ? 'error'
                : 'info'
          "
          :bordered="false"
        >
          {{ STATUS_LABELS[row.lastRunStatus] ?? row.lastRunStatus }}
        </NTag>
        <span v-else class="text-gray-400">—</span>
      </template>
      <template #actions="{ row }">
        <div class="flex items-center justify-center gap-1">
          <NButton
            size="tiny"
            quaternary
            type="primary"
            @click="openConfig(row as JobVO)"
          >
            配置
          </NButton>
          <NButton size="tiny" quaternary @click="openLog(row as JobVO)">
            日志
          </NButton>
          <NPopconfirm
            :title="row.enabled ? '确认停用该任务？' : '确认启用该任务？'"
            @positive-click="toggle(row as JobVO)"
          >
            <template #trigger>
              <NButton
                size="tiny"
                quaternary
                :type="row.enabled ? 'warning' : 'success'"
              >
                {{ row.enabled ? '停用' : '启用' }}
              </NButton>
            </template>
          </NPopconfirm>
          <NPopconfirm
            title="立即触发一次执行？"
            @positive-click="trigger(row as JobVO)"
          >
            <template #trigger>
              <NButton size="tiny" quaternary type="primary">触发</NButton>
            </template>
          </NPopconfirm>
        </div>
      </template>
    </Grid>
    <FormDrawer />
    <LogDrawer />
  </Page>
</template>
