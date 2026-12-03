<script lang="ts" setup>
import type { SysMessage } from '#/api/system/types';

import { Page, useVbenDrawer } from '@vben/common-ui';

import { NButton, NTag, NTooltip } from 'naive-ui';

import { message } from '#/adapter/naive';
import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { messageApi } from '#/api';

import SendDrawer from '../send-drawer.vue';

defineOptions({ name: 'MessageRecord' });

interface GridQueryParams {
  form?: {
    status?: string;
    channelCode?: string;
    templateCode?: string;
    bizId?: string;
  };
  page: { currentPage: number; pageSize: number };
}

const STATUS_LABELS: Record<string, string> = {
  PENDING: '待发送',
  SENDING: '发送中',
  SUCCESS: '成功',
  FAILED: '失败',
};
const STATUS_TYPES: Record<string, string> = {
  PENDING: 'warning',
  SENDING: 'info',
  SUCCESS: 'success',
  FAILED: 'error',
};
const CHANNEL_LABELS: Record<string, string> = {
  inbox: '站内信',
  feishu: '飞书',
  wechat_wecom: '企业微信',
  sms: '短信',
};

const [Grid, gridApi] = useVbenVxeGrid({
  formOptions: {
    schema: [
      {
        component: 'Select',
        componentProps: {
          clearable: true,
          options: [
            { label: '待发送', value: 'PENDING' },
            { label: '发送中', value: 'SENDING' },
            { label: '成功', value: 'SUCCESS' },
            { label: '失败', value: 'FAILED' },
          ],
        },
        fieldName: 'status',
        label: '状态',
      },
      {
        component: 'Input',
        componentProps: { placeholder: '渠道编码', clearable: true },
        fieldName: 'channelCode',
        label: '渠道',
      },
      {
        component: 'Input',
        componentProps: { placeholder: '模板编码', clearable: true },
        fieldName: 'templateCode',
        label: '模板',
      },
      {
        component: 'Input',
        componentProps: { placeholder: '业务流水号', clearable: true },
        fieldName: 'bizId',
        label: '流水号',
      },
    ],
  },
  gridOptions: {
    columns: [
      { field: 'bizId', title: '业务流水号', width: 180 },
      { field: 'templateCode', title: '模板', width: 140 },
      {
        field: 'channelCode',
        title: '渠道',
        width: 120,
        slots: { default: 'channelCode' },
      },
      { field: 'recipient', title: '接收人', width: 140 },
      { field: 'title', title: '标题', minWidth: 160 },
      {
        field: 'status',
        title: '状态',
        width: 100,
        slots: { default: 'status' },
      },
      { field: 'retryCount', title: '重试', width: 70 },
      { field: 'sentTime', title: '发送时间', width: 170 },
      {
        field: 'failReason',
        title: '失败原因',
        minWidth: 160,
        slots: { default: 'failReason' },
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
          };
          if (form?.status) params.EQ_status = form.status;
          if (form?.channelCode) params.EQ_channelCode = form.channelCode;
          if (form?.templateCode) params.EQ_templateCode = form.templateCode;
          if (form?.bizId) params.EQ_bizId = form.bizId;
          const result = await messageApi.list(params);
          return { items: result.list, total: result.total };
        },
      },
    },
    rowConfig: { keyField: 'id' },
  },
});

const [Drawer, drawerApi] = useVbenDrawer({
  connectedComponent: SendDrawer,
});

function openSend() {
  drawerApi.setData({ onSuccess: () => gridApi.query() });
  drawerApi.open();
}

async function trigger() {
  const n = await messageApi.trigger(100);
  message.success(`已处理 ${n} 条`);
  gridApi.query();
}

async function retry(row: SysMessage) {
  await messageApi.retry(row.id);
  message.success('已重置为待发送');
  gridApi.query();
}
</script>

<template>
  <Page auto-content-height title="消息记录">
    <Grid>
      <template #toolbar-actions>
        <div class="flex items-center gap-2">
          <NButton size="small" type="primary" @click="openSend">
            发送消息
          </NButton>
          <NButton size="small" @click="trigger">立即发送</NButton>
        </div>
      </template>
      <template #channelCode="{ row }">
        {{ CHANNEL_LABELS[String(row.channelCode)] || row.channelCode || '—' }}
      </template>
      <template #status="{ row }">
        <NTag
          size="small"
          :bordered="false"
          :type="(STATUS_TYPES[String(row.status)] as any) || 'default'"
          round
        >
          {{ STATUS_LABELS[String(row.status)] || row.status }}
        </NTag>
      </template>
      <template #failReason="{ row }">
        <NTooltip :disabled="!row.failReason">
          <template #trigger>
            <span class="text-xs">{{
              row.failReason ? row.failReason.slice(0, 30) : '—'
            }}</span>
          </template>
          {{ row.failReason }}
        </NTooltip>
      </template>
      <template #actions="{ row }">
        <NButton
          v-if="row.status === 'FAILED'"
          size="tiny"
          quaternary
          type="primary"
          @click="retry(row as SysMessage)"
        >
          重发
        </NButton>
        <span v-else>—</span>
      </template>
    </Grid>
    <Drawer />
  </Page>
</template>
