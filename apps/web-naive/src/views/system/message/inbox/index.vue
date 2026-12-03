<script lang="ts" setup>
import type { SysUserMessage } from '#/api/system/types';

import { onMounted, ref } from 'vue';

import { Page } from '@vben/common-ui';

import { NButton, NCard, NEmpty, NSpin, NTabPane, NTabs, NTag } from 'naive-ui';

import { message } from '#/adapter/naive';
import { noticeApi, userMessageApi } from '#/api';

defineOptions({ name: 'MessageInbox' });

const loading = ref(false);
const list = ref<SysUserMessage[]>([]);
const noticeList = ref<SysUserMessage[]>([]);
const unread = ref(0);
const activeTab = ref('inbox');

async function load() {
  loading.value = true;
  try {
    const [rows, count, notices] = await Promise.all([
      userMessageApi.list(),
      userMessageApi.unreadCount(),
      noticeApi.myList(),
    ]);
    list.value = rows;
    unread.value = count;
    noticeList.value = notices;
  } finally {
    loading.value = false;
  }
}

async function markRead(row: SysUserMessage) {
  if (row.readFlag) {
    return;
  }
  await userMessageApi.read(row.id);
  message.success('已标记为已读');
  load();
}

async function markAll() {
  await userMessageApi.readAll();
  message.success('已全部标记为已读');
  load();
}

function formatTime(t?: string) {
  if (!t) {
    return '';
  }
  return t.replace('T', ' ').slice(0, 19);
}

onMounted(load);
</script>

<template>
  <Page auto-content-height title="站内信">
    <div class="mb-4 flex items-center justify-between">
      <div class="flex items-center gap-2">
        <span class="text-base">我的消息</span>
        <NTag v-if="unread > 0" type="error" size="small" round>
          {{ unread }} 条未读
        </NTag>
      </div>
      <div class="flex items-center gap-2">
        <NButton size="small" @click="load">刷新</NButton>
        <NButton size="small" :disabled="unread === 0" @click="markAll">
          全部已读
        </NButton>
      </div>
    </div>
    <NSpin :show="loading">
      <NTabs v-model:value="activeTab" type="line" animated>
        <NTabPane name="inbox" tab="站内信">
          <div v-if="!list.length" class="py-20">
            <NEmpty description="暂无站内信" />
          </div>
          <div v-else class="flex flex-col gap-3">
            <NCard
              v-for="row in list"
              :key="row.id"
              size="small"
              :class="row.readFlag ? 'opacity-70' : 'cursor-pointer'"
              @click="markRead(row)"
            >
              <template #header>
                <div class="flex items-center gap-2">
                  <NTag
                    v-if="!row.readFlag"
                    type="error"
                    size="small"
                    :bordered="false"
                  >
                    未读
                  </NTag>
                  <span class="font-medium">{{ row.title }}</span>
                </div>
              </template>
              <template #header-extra>
                <span class="text-xs text-gray-500">{{
                  formatTime(row.createTime)
                }}</span>
              </template>
              <div class="whitespace-pre-wrap text-sm">{{ row.content }}</div>
            </NCard>
          </div>
        </NTabPane>
        <NTabPane name="notice" tab="公告">
          <div v-if="!noticeList.length" class="py-20">
            <NEmpty description="暂无公告" />
          </div>
          <div v-else class="flex flex-col gap-3">
            <NCard
              v-for="row in noticeList"
              :key="row.id"
              size="small"
              :class="row.readFlag ? 'opacity-70' : 'cursor-pointer'"
              @click="markRead(row)"
            >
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
                    v-if="!row.readFlag"
                    type="error"
                    size="small"
                    :bordered="false"
                  >
                    未读
                  </NTag>
                  <span class="font-medium">{{ row.title }}</span>
                </div>
              </template>
              <template #header-extra>
                <span class="text-xs text-gray-500">{{
                  formatTime(row.createTime)
                }}</span>
              </template>
              <div class="whitespace-pre-wrap text-sm">{{ row.content }}</div>
            </NCard>
          </div>
        </NTabPane>
      </NTabs>
    </NSpin>
  </Page>
</template>
