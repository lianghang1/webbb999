<script lang="ts" setup>
import type { CemeteryPlot, CemeterySection } from '#/api/cemetery/types';

import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import { Page, useVbenModal } from '@vben/common-ui';

import { NButton, NSpin } from 'naive-ui';

import { dialog, message } from '#/adapter/naive';
import { deleteSectionApi, getPlotListApi, getSectionListApi } from '#/api';
import { useCemeteryStore } from '#/store';

import GeneratePlotsModal from './generate-plots-modal.vue';
import SectionFormModal from './section-form-modal.vue';

defineOptions({ name: 'CemeterySections' });

const router = useRouter();
const store = useCemeteryStore();

interface SectionStat {
  built: number;
  children: SectionStat[];
  idle: number;
  maintenance: number;
  occupied: number;
  reserved: number;
  section: CemeterySection;
  sold: number;
  total: number;
}

const loading = ref(false);
const statTree = ref<SectionStat[]>([]);

function buildStats(
  sectionList: CemeterySection[],
  plotList: CemeteryPlot[],
): SectionStat[] {
  function statOf(section: CemeterySection): SectionStat {
    const own = plotList.filter((p) => p.sectionId === section.id);
    const children = sectionList
      .filter((item) => item.parentId === section.id)
      .map((item) => statOf(item));
    let total = own.length;
    let built = own.filter((p) => p.buildStatus === 'built').length;
    let idle = own.filter(
      (p) => p.buildStatus === 'built' && p.saleStatus === 'idle',
    ).length;
    let reserved = own.filter((p) => p.saleStatus === 'reserved').length;
    let sold = own.filter((p) => p.saleStatus === 'sold').length;
    let occupied = own.filter((p) => p.saleStatus === 'occupied').length;
    let maintenance = own.filter((p) => p.saleStatus === 'maintenance').length;
    for (const child of children) {
      total += child.total;
      built += child.built;
      idle += child.idle;
      reserved += child.reserved;
      sold += child.sold;
      occupied += child.occupied;
      maintenance += child.maintenance;
    }
    return {
      section,
      children,
      total,
      built,
      idle,
      reserved,
      sold,
      occupied,
      maintenance,
    };
  }
  return sectionList
    .filter((s) => !s.parentId || !sectionList.some((i) => i.id === s.parentId))
    .map((s) => statOf(s));
}

async function loadAll() {
  loading.value = true;
  try {
    await store.ensureParks();
    const parkId = store.currentParkId;
    const [sectionList, plotList] = await Promise.all([
      getSectionListApi(parkId),
      getPlotListApi({ parkId }),
    ]);
    statTree.value = buildStats(sectionList, plotList);
  } finally {
    loading.value = false;
  }
}

const hasAny = computed(() => statTree.value.length > 0);

function salesRatio(stat: SectionStat) {
  const built = Math.max(stat.built, 1);
  const soldTotal = stat.reserved + stat.sold + stat.occupied;
  return Math.min(100, Math.round((soldTotal / built) * 100));
}

function ringDash(ratio: number, r: number) {
  const c = 2 * Math.PI * r;
  return `${(c * ratio) / 100} ${c}`;
}

type StatusKey =
  | 'idle'
  | 'maintenance'
  | 'occupied'
  | 'reserved'
  | 'sold'
  | 'unbuilt';

const STATUS_COLORS: Record<StatusKey, string> = {
  idle: '#51cf66',
  maintenance: '#ff6b6b',
  occupied: '#9775fa',
  reserved: '#ffa94d',
  sold: '#4dabf7',
  unbuilt: '#ced4da',
};

const STATUS_LABELS: Record<StatusKey, string> = {
  idle: '可售',
  maintenance: '维护',
  occupied: '已安葬',
  reserved: '已预订',
  sold: '已售',
  unbuilt: '未建',
};

interface BarSeg {
  color: string;
  count: number;
  label: string;
  ratio: number;
}

function barSegments(stat: SectionStat): BarSeg[] {
  const total = Math.max(stat.total, 1);
  const segs: BarSeg[] = [];
  const unbuilt = Math.max(stat.total - stat.built, 0);
  if (unbuilt > 0) {
    segs.push({
      color: STATUS_COLORS.unbuilt,
      count: unbuilt,
      label: STATUS_LABELS.unbuilt,
      ratio: unbuilt / total,
    });
  }
  if (stat.idle > 0) {
    segs.push({
      color: STATUS_COLORS.idle,
      count: stat.idle,
      label: STATUS_LABELS.idle,
      ratio: stat.idle / total,
    });
  }
  if (stat.reserved > 0) {
    segs.push({
      color: STATUS_COLORS.reserved,
      count: stat.reserved,
      label: STATUS_LABELS.reserved,
      ratio: stat.reserved / total,
    });
  }
  if (stat.sold > 0) {
    segs.push({
      color: STATUS_COLORS.sold,
      count: stat.sold,
      label: STATUS_LABELS.sold,
      ratio: stat.sold / total,
    });
  }
  if (stat.occupied > 0) {
    segs.push({
      color: STATUS_COLORS.occupied,
      count: stat.occupied,
      label: STATUS_LABELS.occupied,
      ratio: stat.occupied / total,
    });
  }
  if (stat.maintenance > 0) {
    segs.push({
      color: STATUS_COLORS.maintenance,
      count: stat.maintenance,
      label: STATUS_LABELS.maintenance,
      ratio: stat.maintenance / total,
    });
  }
  return segs;
}

function goPlotMap(section: CemeterySection) {
  router.push({ path: '/cemetery/plot-map', query: { section: section.code } });
}

function goSandbox() {
  router.push('/cemetery/sandbox');
}

const [SectionModal, sectionModalApi] = useVbenModal({
  connectedComponent: SectionFormModal,
});

const [GenerateModal, generateModalApi] = useVbenModal({
  connectedComponent: GeneratePlotsModal,
});

function reload() {
  void loadAll();
}

function openCreateRoot() {
  sectionModalApi.setData({ parentId: null, onSuccess: reload });
  sectionModalApi.open();
}

function openCreateChild(stat: SectionStat) {
  sectionModalApi.setData({ parentId: stat.section.id, onSuccess: reload });
  sectionModalApi.open();
}

function openEdit(stat: SectionStat) {
  sectionModalApi.setData({ record: { ...stat.section }, onSuccess: reload });
  sectionModalApi.open();
}

function openGenerate(stat: SectionStat) {
  generateModalApi.setData({
    onSuccess: reload,
    section: { ...stat.section },
  });
  generateModalApi.open();
}

function onDelete(stat: SectionStat) {
  dialog.warning({
    title: '删除确认',
    content: `确定删除墓区「${stat.section.name}」吗？`,
    positiveText: '删除',
    negativeText: '取消',
    onPositiveClick: async () => {
      const result = await deleteSectionApi(stat.section.id);
      if (result) {
        message.success('删除成功');
        reload();
      }
    },
  });
}

onMounted(() => {
  void loadAll();
});

watch(
  () => store.currentParkId,
  () => reload(),
);
</script>

<template>
  <Page title="墓区管理">
    <div class="sec-toolbar">
      <NButton size="small" type="primary" @click="openCreateRoot">
        新增一级墓区
      </NButton>
      <NButton size="small" secondary @click="goSandbox"> 数字沙盘 </NButton>
      <span class="sec-dim">点击卡片直达该墓区工作平面图</span>
    </div>

    <NSpin :show="loading">
      <div v-if="!hasAny" class="sec-empty">还没有墓区，先新增一级墓区</div>

      <div v-for="root in statTree" :key="root.section.id" class="group-block">
        <!-- 组头（有子墓区时） -->
        <div v-if="root.children.length > 0" class="group-head">
          <div class="group-head-main">
            <span class="group-name">{{ root.section.name }}</span>
            <span class="group-code">{{ root.section.code }}</span>
            <span class="group-dim">
              {{ root.total }} 位 · 建成 {{ root.built }} · 子墓区
              {{ root.children.length }}
            </span>
          </div>
          <div class="group-head-actions">
            <NButton
              size="tiny"
              quaternary
              type="primary"
              @click="openEdit(root)"
            >
              编辑
            </NButton>
            <NButton
              size="tiny"
              quaternary
              type="primary"
              @click="openCreateChild(root)"
            >
              新增子墓区
            </NButton>
            <NButton
              size="tiny"
              quaternary
              type="error"
              @click="onDelete(root)"
            >
              删除
            </NButton>
          </div>
        </div>

        <!-- 子卡片网格 -->
        <div v-if="root.children.length > 0" class="card-grid">
          <div
            v-for="child in root.children"
            :key="child.section.id"
            class="sec-card"
            @click="goPlotMap(child.section)"
          >
            <div class="card-top">
              <div class="card-ring">
                <svg height="52" viewBox="0 0 52 52" width="52">
                  <circle
                    cx="26"
                    cy="26"
                    fill="none"
                    r="21"
                    stroke="#e9ecef"
                    stroke-width="6"
                  />
                  <circle
                    cx="26"
                    cy="26"
                    fill="none"
                    r="21"
                    stroke="#18a058"
                    stroke-linecap="round"
                    stroke-width="6"
                    transform="rotate(-90 26 26)"
                    :stroke-dasharray="ringDash(salesRatio(child), 21)"
                  />
                  <text
                    fill="#343a40"
                    font-size="12"
                    font-weight="600"
                    text-anchor="middle"
                    x="26"
                    y="30"
                  >
                    {{ salesRatio(child) }}%
                  </text>
                </svg>
                <span class="card-ring-label">销售率</span>
              </div>
              <div class="card-title">
                <div class="card-name">{{ child.section.name }}</div>
                <div class="card-code">
                  {{ child.section.code }} · {{ child.built }}/{{
                    child.total
                  }}
                  位
                </div>
                <div v-if="child.section.remark" class="card-remark">
                  {{ child.section.remark }}
                </div>
              </div>
            </div>

            <!-- 状态分布条 -->
            <div class="status-bar">
              <div
                v-for="(seg, i) in barSegments(child)"
                :key="i"
                :style="{ background: seg.color, width: `${seg.ratio * 100}%` }"
              ></div>
            </div>
            <div class="status-legend">
              <span
                v-for="(seg, i) in barSegments(child)"
                :key="`lg-${i}`"
                class="status-legend-item"
              >
                <i :style="{ background: seg.color }"></i>
                {{ seg.label }} {{ seg.count }}
              </span>
            </div>

            <!-- 操作 -->
            <div class="card-actions" @click.stop>
              <NButton
                size="tiny"
                type="primary"
                @click="goPlotMap(child.section)"
              >
                平面图
              </NButton>
              <NButton
                size="tiny"
                quaternary
                type="primary"
                @click="openEdit(child)"
              >
                编辑
              </NButton>
              <NButton
                :disabled="child.children.length > 0 || child.total > 0"
                size="tiny"
                quaternary
                type="warning"
                @click="openGenerate(child)"
              >
                规划格位
              </NButton>
              <NButton
                size="tiny"
                quaternary
                type="error"
                @click="onDelete(child)"
              >
                删除
              </NButton>
            </div>
          </div>

          <!-- 新增子墓区占位卡 -->
          <div class="sec-card add-card" @click="openCreateChild(root)">
            <span class="add-icon">＋</span>
            <span>新增子墓区</span>
          </div>
        </div>

        <!-- 一级墓区本身是叶子：直接渲染成大卡 -->
        <div v-else class="sec-card card-solo" @click="goPlotMap(root.section)">
          <div class="card-top">
            <div class="card-ring">
              <svg height="52" viewBox="0 0 52 52" width="52">
                <circle
                  cx="26"
                  cy="26"
                  fill="none"
                  r="21"
                  stroke="#e9ecef"
                  stroke-width="6"
                />
                <circle
                  cx="26"
                  cy="26"
                  fill="none"
                  r="21"
                  stroke="#18a058"
                  stroke-linecap="round"
                  stroke-width="6"
                  transform="rotate(-90 26 26)"
                  :stroke-dasharray="ringDash(salesRatio(root), 21)"
                />
                <text
                  fill="#343a40"
                  font-size="12"
                  font-weight="600"
                  text-anchor="middle"
                  x="26"
                  y="30"
                >
                  {{ salesRatio(root) }}%
                </text>
              </svg>
              <span class="card-ring-label">销售率</span>
            </div>
            <div class="card-title">
              <div class="card-name">{{ root.section.name }}</div>
              <div class="card-code">
                {{ root.section.code }} · {{ root.built }}/{{ root.total }} 位
              </div>
            </div>
          </div>
          <div class="status-bar">
            <div
              v-for="(seg, i) in barSegments(root)"
              :key="`s-${i}`"
              :style="{ background: seg.color, width: `${seg.ratio * 100}%` }"
            ></div>
          </div>
          <div class="card-actions" @click.stop>
            <NButton
              size="tiny"
              type="primary"
              @click="goPlotMap(root.section)"
            >
              平面图
            </NButton>
            <NButton
              :disabled="root.total > 0"
              size="tiny"
              quaternary
              type="warning"
              @click="openGenerate(root)"
            >
              规划格位
            </NButton>
            <NButton
              size="tiny"
              quaternary
              type="primary"
              @click="openEdit(root)"
            >
              编辑
            </NButton>
            <NButton
              size="tiny"
              quaternary
              type="error"
              @click="onDelete(root)"
            >
              删除
            </NButton>
          </div>
        </div>
      </div>
    </NSpin>

    <SectionModal />
    <GenerateModal />
  </Page>
</template>

<style scoped>
.sec-toolbar {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-bottom: 14px;
}

.sec-dim {
  font-size: 12px;
  color: #868e96;
}

.sec-empty {
  padding: 60px 0;
  font-size: 13px;
  color: #adb5bd;
  text-align: center;
}

.group-block {
  margin-bottom: 22px;
}

.group-head {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  margin-bottom: 10px;
  background: linear-gradient(100deg, #f4f8f1, #eef4ec);
  border: 1px solid #dcead8;
  border-radius: 10px;
}

.group-head-main {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: baseline;
}

.group-name {
  font-size: 15px;
  font-weight: 700;
  color: #2b3a2a;
}

.group-code {
  padding: 1px 8px;
  font-size: 11px;
  color: #5f7459;
  background: rgb(24 160 88 / 8%);
  border-radius: 999px;
}

.group-dim {
  font-size: 12px;
  color: #868e96;
}

.group-head-actions {
  display: flex;
  gap: 4px;
}

.card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 12px;
}

.sec-card {
  padding: 14px;
  cursor: pointer;
  background: #fff;
  border: 1px solid #ececec;
  border-radius: 12px;
  transition:
    box-shadow 0.15s ease,
    transform 0.15s ease;
}

.sec-card:hover {
  box-shadow: 0 8px 22px rgb(9 42 20 / 10%);
  transform: translateY(-2px);
}

.card-solo {
  margin-top: 10px;
}

.add-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  color: #868e96;
  cursor: pointer;
  background: #fafbfa;
  border-style: dashed;
}

.add-card:hover {
  color: #18a058;
  border-color: #18a058;
}

.add-icon {
  font-size: 22px;
}

.card-top {
  display: flex;
  gap: 12px;
  align-items: center;
}

.card-ring {
  display: flex;
  flex-shrink: 0;
  flex-direction: column;
  gap: 2px;
  align-items: center;
}

.card-ring-label {
  font-size: 10px;
  color: #adb5bd;
}

.card-title {
  flex: 1;
  min-width: 0;
}

.card-name {
  font-size: 15px;
  font-weight: 700;
  color: #212529;
}

.card-code {
  margin-top: 3px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: #868e96;
}

.card-remark {
  margin-top: 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 11px;
  color: #adb5bd;
  white-space: nowrap;
}

/* ---- 状态分布条 ---- */
.status-bar {
  display: flex;
  gap: 2px;
  height: 8px;
  margin-top: 12px;
  overflow: hidden;
  background: #f1f3f5;
  border-radius: 999px;
}

.status-bar > div {
  min-width: 2px;
  transition: width 0.3s ease;
}

.status-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 7px;
}

.status-legend-item {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  font-size: 11px;
  color: #868e96;
}

.status-legend-item i {
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

/* ---- 操作 ---- */
.card-actions {
  display: flex;
  gap: 2px;
  align-items: center;
  padding-top: 8px;
  margin-top: 10px;
  border-top: 1px dashed #ececec;
}
</style>
