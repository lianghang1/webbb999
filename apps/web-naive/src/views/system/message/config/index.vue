<script lang="ts" setup>
import { Page } from '@vben/common-ui';

import { NAlert, NTag } from 'naive-ui';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { messageApi } from '#/api';

defineOptions({ name: 'MessageConfig' });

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

const [Grid] = useVbenVxeGrid({
  formOptions: { schema: [] },
  gridOptions: {
    columns: [
      { field: 'configGroup', title: '配置标识', width: 220 },
      {
        field: 'configKey',
        title: '渠道',
        width: 140,
        slots: { default: 'channel' },
      },
      {
        field: 'configValue',
        title: '配置内容',
        minWidth: 320,
        slots: { default: 'value' },
      },
      {
        field: 'needEncrypt',
        title: '敏感',
        width: 80,
        slots: { default: 'sensitive' },
      },
      { field: 'remark', title: '备注', minWidth: 180 },
    ],
    proxyConfig: {
      ajax: {
        query: async () => {
          const rows = await messageApi.configList();
          return { items: rows, total: rows.length };
        },
      },
    },
    rowConfig: { keyField: 'id' },
  },
});
</script>

<template>
  <Page auto-content-height title="消息配置">
    <NAlert type="info" :bordered="false" class="mb-4">
      渠道凭证与文件配置一样存放在数据库参数（分组
      <code>conflux.notify.{configId}</code>，键为渠道编码）。 敏感凭证显示为
      ******，请在「参数配置」页面按分组修改。站内信无需渠道凭证。
    </NAlert>
    <Grid>
      <template #channel="{ row }">
        <NTag size="small" :bordered="false">
          {{ CHANNEL_LABELS[String(row.configKey)] || row.configKey }}
        </NTag>
      </template>
      <template #value="{ row }">
        <span class="font-mono text-xs">{{
          row.needEncrypt ? '••••••••（敏感，已隐藏）' : row.configValue || '—'
        }}</span>
      </template>
      <template #sensitive="{ row }">
        <NTag
          size="small"
          :bordered="false"
          :type="row.needEncrypt ? 'error' : 'default'"
        >
          {{ row.needEncrypt ? '是' : '否' }}
        </NTag>
      </template>
    </Grid>
  </Page>
</template>
