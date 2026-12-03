<script lang="ts" setup>
import type { SysMessageTemplate } from '#/api/system/types';

import { Page, useVbenDrawer } from '@vben/common-ui';

import { NButton, NDropdown, NTag } from 'naive-ui';

import { dialog, message } from '#/adapter/naive';
import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { messageTemplateApi } from '#/api';

import TemplateFormDrawer from '../template-form-drawer.vue';

defineOptions({ name: 'MessageTemplate' });

interface GridQueryParams {
  form?: {
    templateCode?: string;
    templateName?: string;
    templateType?: string;
  };
  page: { currentPage: number; pageSize: number };
}

const CHANNEL_LABELS: Record<string, string> = {
  inbox: '站内信',
  feishu: '飞书',
  wechat_wecom: '企业微信',
  wechat_mp: '微信公众号',
  wechat_mini: '微信小程序',
  alipay_mini: '支付宝小程序',
  alipay_public: '支付宝生活号',
  sms: '短信',
};

const TYPE_LABELS: Record<string, string> = {
  business: '业务通知',
  audit: '审计告警',
  alert: '系统告警',
  system: '系统消息',
};

const [Grid, gridApi] = useVbenVxeGrid({
  formOptions: {
    schema: [
      {
        component: 'Input',
        componentProps: { placeholder: '编码包含…', clearable: true },
        fieldName: 'templateCode',
        label: '模板编码',
      },
      {
        component: 'Input',
        componentProps: { placeholder: '名称包含…', clearable: true },
        fieldName: 'templateName',
        label: '模板名称',
      },
      {
        component: 'Select',
        componentProps: {
          clearable: true,
          options: [
            { label: '业务通知', value: 'business' },
            { label: '审计告警', value: 'audit' },
            { label: '系统告警', value: 'alert' },
            { label: '系统消息', value: 'system' },
          ],
        },
        fieldName: 'templateType',
        label: '分类',
      },
    ],
  },
  gridOptions: {
    columns: [
      { field: 'templateCode', title: '模板编码', width: 180 },
      { field: 'templateName', title: '模板名称', minWidth: 180 },
      {
        field: 'templateType',
        title: '分类',
        width: 110,
        slots: { default: 'templateType' },
      },
      {
        field: 'defaultChannel',
        title: '默认渠道',
        width: 130,
        slots: { default: 'defaultChannel' },
      },
      {
        field: 'status',
        title: '状态',
        width: 90,
        slots: { default: 'status' },
      },
      { field: 'updateTime', title: '更新时间', width: 170 },
      {
        field: 'actions',
        fixed: 'right',
        title: '操作',
        width: 130,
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
          if (form?.templateCode) params.CN_templateCode = form.templateCode;
          if (form?.templateName) params.CN_templateName = form.templateName;
          if (form?.templateType) params.EQ_templateType = form.templateType;
          const result = await messageTemplateApi.list(params);
          return { items: result.list, total: result.total };
        },
      },
    },
    rowConfig: { keyField: 'id' },
  },
});

const [Drawer, drawerApi] = useVbenDrawer({
  connectedComponent: TemplateFormDrawer,
});

function openCreate() {
  drawerApi.setData({ onSuccess: () => gridApi.query() });
  drawerApi.open();
}

function openEdit(row: SysMessageTemplate) {
  drawerApi.setData({ record: { ...row }, onSuccess: () => gridApi.query() });
  drawerApi.open();
}

function onDelete(row: SysMessageTemplate) {
  dialog.warning({
    title: '删除确认',
    content: `确定删除模板「${row.templateName}」吗？`,
    positiveText: '删除',
    negativeText: '取消',
    onPositiveClick: async () => {
      await messageTemplateApi.delete(row.id);
      message.success('删除成功');
      gridApi.query();
    },
  });
}
</script>

<template>
  <Page auto-content-height title="消息模板">
    <Grid>
      <template #toolbar-actions>
        <NButton size="small" type="primary" @click="openCreate">
          新增模板
        </NButton>
      </template>
      <template #templateType="{ row }">
        {{ TYPE_LABELS[String(row.templateType)] || row.templateType || '—' }}
      </template>
      <template #defaultChannel="{ row }">
        <NTag size="small" :bordered="false">
          {{
            CHANNEL_LABELS[String(row.defaultChannel)] ||
            row.defaultChannel ||
            '—'
          }}
        </NTag>
      </template>
      <template #status="{ row }">
        <NTag
          size="small"
          :bordered="false"
          :type="row.status === 1 ? 'success' : 'default'"
          round
        >
          {{ row.status === 1 ? '启用' : '停用' }}
        </NTag>
      </template>
      <template #actions="{ row }">
        <div class="flex items-center justify-center gap-1">
          <NButton
            size="tiny"
            quaternary
            type="primary"
            @click="openEdit(row as SysMessageTemplate)"
          >
            编辑
          </NButton>
          <NDropdown
            :options="[{ label: '删除', key: 'delete', danger: true }]"
            @select="() => onDelete(row as SysMessageTemplate)"
          >
            <NButton size="tiny" quaternary>更多 ▾</NButton>
          </NDropdown>
        </div>
      </template>
    </Grid>
    <Drawer />
  </Page>
</template>
