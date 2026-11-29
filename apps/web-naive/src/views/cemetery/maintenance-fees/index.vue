<script lang="ts" setup>
import type { CemeteryMaintenanceFee } from '#/api/cemetery/biz';

import { onMounted, ref, watch } from 'vue';

import { Page, useVbenModal } from '@vben/common-ui';

import { NButton, NInput, NTag } from 'naive-ui';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { getMaintenanceFeeListApi } from '#/api/cemetery/biz';
import { useCemeteryStore } from '#/store';

import FeePayModal from './fee-pay-modal.vue';

defineOptions({ name: 'CemeteryMaintenanceFees' });

const store = useCemeteryStore();
const keyword = ref('');

const METHOD_LABEL: Record<string, string> = {
  alipay: '支付宝',
  bank: '银行转账',
  cash: '现金',
  wechat: '微信支付',
};

const [Grid, gridApi] = useVbenVxeGrid({
  gridOptions: {
    columns: [
      { field: 'receiptNo', title: '收据号', width: 150 },
      { field: 'plotCode', title: '格位', width: 120 },
      {
        field: 'cycleYears',
        formatter: ({ cellValue }: any) => `管理周期 ${cellValue} 年`,
        title: '管理周期',
        width: 130,
      },
      {
        field: 'amount',
        formatter: ({ cellValue }: any) =>
          `¥${Number(cellValue ?? 0).toLocaleString('zh-CN')}`,
        title: '金额',
        width: 110,
      },
      {
        field: 'method',
        formatter: ({ cellValue }: any) => METHOD_LABEL[cellValue] ?? cellValue,
        title: '支付方式',
        width: 100,
      },
      { field: 'paidAt', title: '缴纳时间', width: 160 },
      {
        field: 'expireAt',
        slots: { default: 'expire' },
        title: '到期时间',
        width: 170,
      },
      {
        field: 'actions',
        fixed: 'right',
        slots: { default: 'actions' },
        title: '操作',
        width: 90,
      },
    ],
    proxyConfig: {
      ajax: {
        query: async () => {
          await store.ensureParks();
          const list = await getMaintenanceFeeListApi({
            keyword: keyword.value || undefined,
            parkId: store.currentParkId || undefined,
          });
          return { items: list, total: list.length };
        },
      },
    },
    rowConfig: { keyField: 'id' },
  },
});

const [PayModal, payModalApi] = useVbenModal({
  connectedComponent: FeePayModal,
});

function reload() {
  gridApi.query();
}

function openPay() {
  payModalApi.setData({ onSuccess: reload });
  payModalApi.open();
}

function quickPay(row: CemeteryMaintenanceFee) {
  payModalApi.setData({ onSuccess: reload, plotId: row.plotId });
  payModalApi.open();
}

onMounted(() => {
  reload();
});

watch(
  () => store.currentParkId,
  () => reload(),
);
</script>

<template>
  <Page auto-content-height title="维护费管理">
    <Grid>
      <template #toolbar-actions>
        <NButton size="small" type="primary" @click="openPay">
          收取维护费
        </NButton>
        <NInput
          v-model:value="keyword"
          clearable
          placeholder="格位号 / 收据号"
          size="small"
          style="width: 180px"
          @clear="reload"
          @keyup.enter="reload"
        />
      </template>
      <template #expire="{ row }">
        <span class="tabular-nums">{{ row.expireAt || '—' }}</span>
        <NTag
          v-if="row.dueSoon"
          class="ml-1"
          :bordered="false"
          size="tiny"
          type="warning"
        >
          即将到期
        </NTag>
      </template>
      <template #actions="{ row }">
        <NButton
          size="tiny"
          quaternary
          type="primary"
          @click="quickPay(row as CemeteryMaintenanceFee)"
        >
          续缴
        </NButton>
      </template>
    </Grid>
    <PayModal />
  </Page>
</template>
