<script lang="ts" setup>
import { useVbenModal } from '@vben/common-ui';

import { useVbenForm } from '#/adapter/form';
import { message } from '#/adapter/naive';
import {
  createCustomerApi,
  createSaleApi,
  getCustomerListApi,
} from '#/api/cemetery/biz';
import { getPlotListApi } from '#/api/cemetery/plot';
import { useCemeteryStore } from '#/store';

defineOptions({ name: 'SaleCreateModal' });

interface ModalData {
  onSuccess?: () => Promise<void> | void;
  /** 从格位档案发起：预选格位 */
  plotId?: string;
}

const NEW_CUSTOMER = '__new__';

const store = useCemeteryStore();

const [Form, formApi] = useVbenForm({
  commonConfig: { componentProps: { class: 'w-full' } },
  handleSubmit: async (values) => {
    const data = modalApi.getData();
    // 快速建档：选择「新建客户」时先创建客户再下单
    let customerId = values.customerId;
    if (customerId === NEW_CUSTOMER) {
      if (!values.quickName || !values.quickPhone) {
        message.warning('请填写新客户的姓名与手机号');
        return;
      }
      const customer = await createCustomerApi({
        name: String(values.quickName),
        phone: String(values.quickPhone),
      } as never);
      customerId = customer.id;
      message.success(`已建档：${customer.name}`);
    }
    const order = await createSaleApi({
      ...values,
      customerId,
      parkId: store.currentParkId,
    } as never);
    message.success(`预订成功，单号 ${order.orderNo}`);
    modalApi.close();
    await data?.onSuccess?.();
  },
  schema: [
    {
      component: 'Select',
      componentProps: { options: [], placeholder: '请选择可售格位' },
      fieldName: 'plotId',
      label: '格位',
      rules: 'required',
    },
    {
      component: 'Select',
      componentProps: { options: [], placeholder: '请选择客户' },
      fieldName: 'customerId',
      label: '购买人',
      rules: 'required',
    },
    {
      component: 'Input',
      componentProps: { placeholder: '新客户姓名' },
      dependencies: {
        show: (values) => values.customerId === NEW_CUSTOMER,
        triggerFields: ['customerId'],
      },
      fieldName: 'quickName',
      label: '客户姓名',
    },
    {
      component: 'Input',
      componentProps: { placeholder: '新客户手机号' },
      dependencies: {
        show: (values) => values.customerId === NEW_CUSTOMER,
        triggerFields: ['customerId'],
      },
      fieldName: 'quickPhone',
      label: '手机号',
    },
    {
      component: 'InputNumber',
      componentProps: { min: 0, step: 100 },
      fieldName: 'deposit',
      label: '定金(元)',
    },
    {
      component: 'Input',
      componentProps: { placeholder: '备注' },
      fieldName: 'remark',
      label: '备注',
    },
  ],
  showDefaultActions: false,
  wrapperClass: 'grid-cols-1',
});

const [Modal, modalApi] = useVbenModal<ModalData>({
  fullscreenButton: false,
  onCancel() {
    modalApi.close();
  },
  onConfirm: async () => {
    await formApi.validateAndSubmit();
  },
  async onOpenChange(isOpen) {
    if (!isOpen) return;
    modalApi.setState({ title: '新建预订' });
    const [plots, customers] = await Promise.all([
      getPlotListApi({ parkId: store.currentParkId, saleStatus: 'idle' }),
      getCustomerListApi(),
    ]);
    await formApi.updateSchema([
      {
        componentProps: {
          options: plots.map((p) => ({ label: p.code, value: p.id })),
          placeholder: '仅显示可售格位',
        },
        fieldName: 'plotId',
      },
      {
        componentProps: {
          options: [
            { label: '＋ 新建客户…', value: NEW_CUSTOMER },
            ...customers.map((c) => ({
              label: `${c.name}（${c.phone}）`,
              value: c.id,
            })),
          ],
          placeholder: '请选择客户（可快速新建）',
        },
        fieldName: 'customerId',
      },
    ]);
    const preselect = modalApi.getData()?.plotId;
    await formApi.setValues({
      customerId: undefined,
      deposit: undefined,
      plotId: preselect ?? undefined,
      quickName: undefined,
      quickPhone: undefined,
    });
  },
});
</script>

<template>
  <Modal>
    <Form />
  </Modal>
</template>
