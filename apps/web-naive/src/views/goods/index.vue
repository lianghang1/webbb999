<script lang="ts" setup>
import type { Goods } from '#/api/goods/types';

import { onMounted, ref } from 'vue';

import { Page, useVbenModal } from '@vben/common-ui';

import { NButton, NTag } from 'naive-ui';

import { dialog, message } from '#/adapter/naive';
import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { goodsApi, goodsCategoryApi } from '#/api';

import GoodsEditModal from './goods-edit-modal.vue';

defineOptions({ name: 'GoodsList' });

const TYPE_LABELS: Record<string, string> = {
  GOODS: '实物商品',
  SERVICE: '服务',
};

const [Grid, gridApi] = useVbenVxeGrid({
  formOptions: {
    schema: [
      {
        component: 'Input',
        componentProps: { placeholder: '商品编码 / 名称' },
        fieldName: 'goodsName_il',
        label: '搜索',
      },
    ],
  },
  gridOptions: {
    columns: [
      {
        field: 'cover',
        slots: { default: 'cover' },
        title: '封面',
        width: 76,
      },
      { field: 'goodsCode', title: '商品编码', width: 130 },
      { field: 'goodsName', minWidth: 180, title: '商品名称' },
      {
        field: 'goodsType',
        slots: { default: 'type' },
        title: '类型',
        width: 110,
      },
      {
        field: 'categoryName',
        title: '分类',
        width: 120,
      },
      {
        field: 'price',
        formatter: ({ cellValue }: { cellValue: any }) => `¥${cellValue}`,
        title: '售价',
        width: 100,
      },
      {
        field: 'status',
        slots: { default: 'status' },
        title: '状态',
        width: 90,
      },
      {
        field: 'actions',
        fixed: 'right',
        slots: { default: 'actions' },
        title: '操作',
        width: 170,
      },
    ],
    proxyConfig: {
      ajax: {
        query: async ({
          page,
          form,
        }: {
          page?: any;
          form?: Record<string, any>;
        }) => {
          const res = await goodsApi.list({
            pageNo: page?.currentPage ?? 1,
            pageSize: page?.pageSize ?? 10,
            ...form,
          });
          return {
            items: (res.list ?? []).map((item) => ({
              ...item,
              cover: item.coverFileId,
              categoryName:
                categories.value.find(
                  (c) => String(c.id) === String(item.categoryId),
                )?.name ?? '-',
            })),
            total: res.total ?? 0,
          };
        },
      },
    },
    rowConfig: { keyField: 'id' },
  },
});

const categories = ref<{ id: number | string; name: string }[]>([]);

const [EditModal, editModalApi] = useVbenModal({
  connectedComponent: GoodsEditModal,
});

function openCreate() {
  editModalApi.setData({ onSuccess: () => gridApi.query() });
  editModalApi.open();
}

async function openEdit(row: Goods) {
  // 聚合编辑契约：先取聚合详情（含子表），再一次性回填编辑表单
  const detail = await goodsApi.detail(row.id);
  editModalApi.setData({ detail, onSuccess: () => gridApi.query() });
  editModalApi.open();
}

function onDelete(row: Goods) {
  dialog.warning({
    content: `确定删除商品「${row.goodsName}」吗？`,
    negativeText: '取消',
    onPositiveClick: async () => {
      await goodsApi.delete(row.id);
      message.success('删除成功');
      gridApi.query();
    },
    title: '删除确认',
  });
}

onMounted(async () => {
  const res = await goodsCategoryApi.list();
  categories.value = res.list ?? [];
  gridApi.query();
});
</script>

<template>
  <Page auto-content-height title="商品管理">
    <Grid>
      <template #toolbar-actions>
        <NButton size="small" type="primary" @click="openCreate">
          新增商品
        </NButton>
      </template>
      <template #cover="{ row }">
        <img
          v-if="row.cover"
          :src="`/api/mock/goods/file/${row.cover}`"
          alt="封面"
          class="h-10 w-10 rounded object-cover"
        />
        <span v-else class="text-gray-400">—</span>
      </template>
      <template #type="{ row }">
        <NTag
          size="small"
          :type="row.goodsType === 'SERVICE' ? 'warning' : 'info'"
        >
          {{ TYPE_LABELS[row.goodsType] ?? row.goodsType }}
        </NTag>
      </template>
      <template #status="{ row }">
        <NTag size="small" :type="row.status === 1 ? 'success' : 'default'">
          {{ row.status === 1 ? '上架' : '下架' }}
        </NTag>
      </template>
      <template #actions="{ row }">
        <NButton
          size="tiny"
          quaternary
          type="primary"
          @click="openEdit(row as Goods)"
        >
          编辑
        </NButton>
        <NButton
          size="tiny"
          quaternary
          type="error"
          @click="onDelete(row as Goods)"
        >
          删除
        </NButton>
      </template>
    </Grid>
    <EditModal />
  </Page>
</template>
