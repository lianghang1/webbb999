<script lang="ts" setup>
import type { NoticeVO } from '#/api/system/types';

import { onMounted, ref } from 'vue';

import { Page, useVbenDrawer } from '@vben/common-ui';

import { NButton, NCard, NEmpty, NPopconfirm, NSpin, NTag } from 'naive-ui';

import { dialog, message } from '#/adapter/naive';
import { noticeApi } from '#/api';

import PublishDrawer from './publish-drawer.vue';

defineOptions({ name: 'SystemNotice' });

const loading = ref(false);
const list = ref<NoticeVO[]>([]);

const [Drawer, drawerApi] = useVbenDrawer({
  connectedComponent: PublishDrawer,
});

async function load() {
  loading.value = true;
  try {
    list.value = await noticeApi.list();
  } finally {
    loading.value = false;
  }
}

function openPublish() {
  drawerApi.setData({ onSuccess: load });
  drawerApi.open();
}

async function toggleTop(row: NoticeVO) {
  await noticeApi.top(row.bizId, !row.topFlag);
  message.success(row.topFlag ? '已取消置顶' : '已置顶');
  load();
}

function withdraw(row: NoticeVO) {
  dialog.warning({
    title: '撤回确认',
    content: `确定撤回公告「${row.title}」吗？用户端将不再展示。`,
    positiveText: '撤回',
    negativeText: '取消',
    onPositiveClick: async () => {
      await noticeApi.withdraw(row.bizId);
      message.success('已撤回');
      load();
    },
  });
}

function remove(row: NoticeVO) {
  dialog.warning({
    title: '删除确认',
    content: `确定删除公告「${row.title}」吗？`,
    positiveText: '删除',
    negativeText: '取消',
    onPositiveClick: async () => {
      await noticeApi.delete(row.bizId);
      message.success('已删除');
      load();
    },
  });
}

function formatTime(t?: string) {
  if (!t) {
    return '—';
  }
  return t.replace('T', ' ').slice(0, 19);
}

onMounted(load);
</script>

<template>
  <Page auto-content-height title="通知公告">
    <div class="mb-4 flex items-center justify-between">
      <span class="text-sm text-gray-500">共 {{ list.length }} 条公告</span>
      <div class="flex items-center gap-2">
        <NButton size="small" @click="load">刷新</NButton>
        <NButton size="small" type="primary" @click="openPublish">
          发布公告
        </NButton>
      </div>
    </div>
    <NSpin :show="loading">
      <div v-if="!list.length" class="py-20">
        <NEmpty description="暂无公告" />
      </div>
      <div v-else class="flex flex-col gap-3">
        <NCard v-for="row in list" :key="row.bizId" size="small">
          <template #header>
            <div class="flex items-center gap-2">
              <NTag
                v-if="row.topFlag"
                type="warning"
                size="small"
                :bordered="false"
              >
                置顶
              </NTag>
              <NTag
                v-if="row.publishStatus === 'WITHDRAWN'"
                type="error"
                size="small"
                :bordered="false"
              >
                已撤回
              </NTag>
              <span class="font-medium">{{ row.title }}</span>
            </div>
          </template>
          <template #header-extra>
            <span class="text-xs text-gray-500">{{
              formatTime(row.publishTime)
            }}</span>
          </template>
          <div class="whitespace-pre-wrap text-sm">{{ row.content }}</div>
          <div class="mt-2 flex items-center gap-4 text-xs text-gray-500">
            <span>范围：{{ row.scopeType }}</span>
            <span>接收 {{ row.receiverCount ?? 0 }} 人</span>
            <span>已读 {{ row.readCount ?? 0 }} 人</span>
          </div>
          <template #footer>
            <div class="flex items-center justify-end gap-1">
              <NButton
                size="tiny"
                quaternary
                type="primary"
                @click="toggleTop(row)"
              >
                {{ row.topFlag ? '取消置顶' : '置顶' }}
              </NButton>
              <NPopconfirm title="确认撤回？" @positive-click="withdraw(row)">
                <template #trigger>
                  <NButton
                    size="tiny"
                    quaternary
                    type="warning"
                    :disabled="row.publishStatus === 'WITHDRAWN'"
                  >
                    撤回
                  </NButton>
                </template>
              </NPopconfirm>
              <NPopconfirm title="确认删除？" @positive-click="remove(row)">
                <template #trigger>
                  <NButton size="tiny" quaternary type="error">删除</NButton>
                </template>
              </NPopconfirm>
            </div>
          </template>
        </NCard>
      </div>
    </NSpin>
    <Drawer />
  </Page>
</template>
