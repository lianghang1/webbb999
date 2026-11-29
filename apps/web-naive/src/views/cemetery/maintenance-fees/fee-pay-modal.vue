<script lang="ts" setup>
import type { CemeteryPlot } from '#/api/cemetery/types';

import { onMounted } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import { useVbenForm } from '#/adapter/form';
import { message } from '#/adapter/naive';
import { createMaintenanceFeeApi } from '#/api/cemetery/biz';
import { getPlotListApi } from '#/api/cemetery/plot';
import { useCemeteryStore } from '#/store';

defineOptions({ name: 'FeePayModal' });

interface ModalData {
  onSuccess?: () => Promise<void> | void;
  /** 续缴：预选格位 */
  plotId?: string;
}

const store = useCemeteryStore();

const [Form, formApi] = useVbenForm({
  commonConfig: { componentProps: { class: 'w-full' } },
  handleSubmit: async (values) => {
    const data = modalApi.getData();
    const fee = await createMaintenanceFeeApi({
      amount: values.amount ? Number(values.amount) : undefined,
      cycleYears: Number(values.cycleYears),
      method: values.method,
      plotId: values.plotId,
    });
    message.success(
      `维护费收取成功：${moneyText(fee.amount)}，收据 ${fee.receiptNo}`,
    );
    modalApi.close();
    await data?.onSuccess?.();
  },
  schema: [
    {
      component: 'Select',
      componentProps: {
        options: [],
        placeholder: '请选择格位（已建成已定价）',
      },
      fieldName: 'plotId',
      label: '格位',
      rules: 'required',
    },
    {
      component: 'Select',
      componentProps: {
        options: [
          { label: '5 年', value: 5 },
          { label: '10 年', value: 10 },
          { label: '20 年', value: 20 },
        ],
        placeholder: '管理周期',
      },
      defaultValue: 20,
      fieldName: 'cycleYears',
      label: '管理周期',
      rules: 'required',
    },
    {
      component: 'InputNumber',
      componentProps: {
        min: 0,
        placeholder: '留空则按 格位价 × 0.1% × 周期 自动计算',
        precision: 0,
      },
      fieldName: 'amount',
      label: '金额（元）',
    },
    {
      component: 'Select',
      componentProps: {
        options: [
          { label: '微信支付', value: 'wechat' },
          { label: '支付宝', value: 'alipay' },
          { label: '银行转账', value: 'bank' },
          { label: '现金', value: 'cash' },
        ],
        placeholder: '支付方式',
      },
      defaultValue: 'cash',
      fieldName: 'method',
      label: '支付方式',
      rules: 'required',
    },
  ],
  showDefaultActions: false,
  wrapperClass: 'grid-cols-1',
});

function moneyText(n: number) {
  return `¥${Number(n ?? 0).toLocaleString('zh-CN')}`;
}

const [Modal, modalApi] = useVbenModal<ModalData>({
  fullscreenButton: false,
  onCancel() {
    modalApi.close();
  },
  onConfirm: async () => {
    await formApi.validateAndSubmit();
  },
  onOpenChange(isOpen) {
    if (!isOpen) return;
    modalApi.setState({ title: '收取维护费' });
    formApi.resetForm();
  },
});

onMounted(async () => {
  await store.ensureParks();
  const plots = (await getPlotListApi({
    parkId: store.currentParkId,
  })) as CemeteryPlot[];
  const priced = plots.filter((p) => p.buildStatus === 'built' && !!p.price);
  const preselect = modalApi.getData()?.plotId;
  await formApi.updateSchema([
    {
      componentProps: {
        options: priced.map((p) => ({
          label: `${p.code} · ¥${Number(p.price).toLocaleString('zh-CN')}`,
          value: p.id,
        })),
        placeholder: '请选择格位（已建成已定价）',
      },
      defaultValue: preselect,
      fieldName: 'plotId',
    },
  ]);
});
</script>

<template>
  <Modal>
    <Form />
  </Modal>
</template>
