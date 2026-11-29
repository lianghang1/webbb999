<script lang="ts" setup>
import type {
  CemeteryCamera,
  CemeteryPlot,
  CemeterySection,
} from '#/api/cemetery/types';

import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import { Page } from '@vben/common-ui';

import { NButton, NSwitch, NTag } from 'naive-ui';

import {
  getCameraListApi,
  getMaintenanceFeeListApi,
  getPlotListApi,
  getSaleListApi,
  getSectionListApi,
} from '#/api';
import { useCemeteryStore } from '#/store';

defineOptions({ name: 'CemeterySandbox' });

const router = useRouter();
const store = useCemeteryStore();

const loading = ref(true);
const sections = ref<CemeterySection[]>([]);
const plots = ref<CemeteryPlot[]>([]);
const cameras = ref<CemeteryCamera[]>([]);
const dueSoonCount = ref(0);
const saleCount = ref(0);

/** 每个叶子的沙盘统计 */
interface LeafStat {
  built: number;
  idle: number;
  maintenance: number;
  occupied: number;
  reserved: number;
  section: CemeterySection;
  sold: number;
  total: number;
}

const leaves = ref<LeafStat[]>([]);

// ---------------------------------------------------------------- 图层开关

const layerHeat = ref(true);
const layerCameras = ref(true);
const layerFlow = ref(false);
const layerAlarm = ref(true);

// ---------------------------------------------------------------- 等距投影

/** 沙盘网格 → SVG 坐标（等距 2.5D） */
const ISO_S = 46;
const ORIGIN_X = 600;
const ORIGIN_Y = 70;

function isoPoint(x: number, y: number, z = 0) {
  return {
    x: ORIGIN_X + (x - y) * ISO_S * 0.866,
    y: ORIGIN_Y + (x + y) * ISO_S * 0.5 - z * ISO_S * 0.7,
  };
}

function poly(points: Array<{ x: number; y: number }>) {
  return points.map((p) => `${p.x},${p.y}`).join(' ');
}

/** 平台棱柱三面 */
interface Prism {
  left: string;
  right: string;
  top: string;
}

function prismPoints(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  h: number,
): Prism {
  const a = isoPoint(x0, y0, h);
  const b = isoPoint(x1, y0, h);
  const c = isoPoint(x1, y1, h);
  const d = isoPoint(x0, y1, h);
  const b0 = isoPoint(x1, y0, 0);
  const c0 = isoPoint(x1, y1, 0);
  const d0 = isoPoint(x0, y1, 0);
  return {
    left: poly([d, c, c0, d0]),
    right: poly([b, c, c0, b0]),
    top: poly([a, b, c, d]),
  };
}

/** 沿 y=y1 前缘的状态分布灯带（返回每段多边形） */
function edgeSegments(
  x0: number,
  x1: number,
  y1: number,
  parts: Array<{ color: string; ratio: number }>,
) {
  const segs: Array<{ color: string; points: string }> = [];
  const zTop = 0.18;
  const zBottom = 0.02;
  let cursor = x0;
  const span = x1 - x0;
  for (const part of parts) {
    if (part.ratio <= 0) continue;
    const next = cursor + span * part.ratio;
    const p1 = isoPoint(cursor, y1, zTop);
    const p2 = isoPoint(next, y1, zTop);
    const p3 = isoPoint(next, y1, zBottom);
    const p4 = isoPoint(cursor, y1, zBottom);
    segs.push({ color: part.color, points: poly([p1, p2, p3, p4]) });
    cursor = next;
  }
  return segs;
}

// ---------------------------------------------------------------- 布局

interface Platform extends LeafStat {
  cx: number;
  cy: number;
  h: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

const platforms = computed<Platform[]>(() => {
  const list: Platform[] = [];
  // 固定编排：后排 A-1 / A-2，前排 B-1 / 生态区（数据驱动，按叶子顺序铺）
  const slots = [
    { x0: 0.4, y0: 0.4, w: 5.6, d: 4.6 },
    { x0: 7.2, y0: 0.4, w: 4.2, d: 4.2 },
    { x0: 1.2, y0: 8.4, w: 4.6, d: 4.2 },
    { x0: 8.6, y0: 8.6, w: 4.4, d: 3.8 },
  ];
  leaves.value.forEach((leaf, index) => {
    const slot = slots[index];
    if (!slot) return;
    const h = 0.52;
    list.push({
      ...leaf,
      x0: slot.x0,
      y0: slot.y0,
      x1: slot.x0 + slot.w,
      y1: slot.y0 + slot.d,
      h,
      cx: slot.x0 + slot.w / 2,
      cy: slot.y0 + slot.d / 2,
    });
  });
  return list;
});

/** 生态区平台（弧形/有机形状） */
function isEco(section: CemeterySection) {
  return section.code.includes('ST') || section.name.includes('生态');
}

function ecoTopPoints(cx: number, cy: number, rx: number, ry: number) {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= 24; i++) {
    const t = (i / 24) * Math.PI * 2;
    const px = cx + Math.cos(t) * rx;
    const py = cy + Math.sin(t) * ry;
    pts.push(isoPoint(px, py, 0.22));
  }
  return pts;
}

function ecoPrism(cx: number, cy: number, rx: number, ry: number) {
  const topPts = ecoTopPoints(cx, cy, rx, ry);
  // 靠观察者的前半圈作为侧缘
  const frontPts: Array<{ x: number; y: number }> = [];
  for (let i = 6; i <= 18; i++) {
    const t = (i / 24) * Math.PI * 2;
    frontPts.push(isoPoint(cx + Math.cos(t) * rx, cy + Math.sin(t) * ry, 0));
  }
  const top = poly(topPts);
  const front = poly(frontPts);
  return { front, top };
}

/** 平台投影椭圆（地面阴影） */
function shadowEllipse(p: Platform) {
  const c = isoPoint((p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2, 0);
  return {
    cx: c.x + 4,
    cy: c.y + 8,
    rx: ((p.x1 - p.x0) / 2) * ISO_S * 1.5,
    ry: ((p.y1 - p.y0) / 2) * ISO_S * 0.62,
  };
}

/** 平台顶面内缩的「碑位区」虚线框 */
function innerTop(x0: number, y0: number, x1: number, y1: number) {
  const inset = 0.55;
  return poly([
    isoPoint(x0 + inset, y0 + inset, 0.52),
    isoPoint(x1 - inset, y0 + inset, 0.52),
    isoPoint(x1 - inset, y1 - inset, 0.52),
    isoPoint(x0 + inset, y1 - inset, 0.52),
  ]);
}

// ---------------------------------------------------------------- 状态配色

const STATUS_COLORS: Record<
  | 'building'
  | 'idle'
  | 'maintenance'
  | 'occupied'
  | 'reserved'
  | 'sold'
  | 'unbuilt',
  string
> = {
  building: '#fcc419',
  idle: '#51cf66',
  maintenance: '#ff6b6b',
  occupied: '#9775fa',
  reserved: '#ffa94d',
  sold: '#4dabf7',
  unbuilt: '#ced4da',
};

function statusParts(leaf: LeafStat) {
  const total = Math.max(leaf.total, 1);
  return [
    { color: STATUS_COLORS.idle, ratio: leaf.idle / total },
    { color: STATUS_COLORS.reserved, ratio: leaf.reserved / total },
    { color: STATUS_COLORS.sold, ratio: leaf.sold / total },
    { color: STATUS_COLORS.occupied, ratio: leaf.occupied / total },
    { color: STATUS_COLORS.maintenance, ratio: leaf.maintenance / total },
  ];
}

function salesRatio(leaf: LeafStat) {
  const built = Math.max(leaf.built, 1);
  const soldTotal = leaf.reserved + leaf.sold + leaf.occupied;
  return Math.min(100, Math.round((soldTotal / built) * 100));
}

function ringDash(ratio: number, r: number) {
  const c = 2 * Math.PI * r;
  return `${(c * ratio) / 100} ${c}`;
}

// ---------------------------------------------------------------- 树木 / 水体 / 道路 / 摄像头

const TREES: Array<[number, number]> = [
  [-1.2, 4.6],
  [-1.6, 6.2],
  [6.3, 0.9],
  [12.2, 1.1],
  [12.9, 2.6],
  [-0.6, 12.4],
  [6.6, 13.2],
  [7.3, 14.1],
  [13.6, 10.2],
  [14.1, 11.8],
  [3.4, 6.4],
  [9.9, 6.9],
  [0.6, 7.2],
  [11.3, 12.9],
];

function treeAt(x: number, y: number) {
  const base = isoPoint(x, y, 0.22);
  const mid = isoPoint(x, y, 0.5);
  return { base, mid, top: isoPoint(x, y, 0.78) };
}

const POND = { cx: 14.1, cy: 12.3, rx: 1.6, ry: 1.1 };

function pondPoints() {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= 32; i++) {
    const t = (i / 32) * Math.PI * 2;
    pts.push(
      isoPoint(
        POND.cx + Math.cos(t) * POND.rx,
        POND.cy + Math.sin(t) * POND.ry,
        0.02,
      ),
    );
  }
  return pts;
}

/** 行间道路带 */
const roadBand = computed(() => {
  const y0 = 5.2;
  const y1 = 7.6;
  return poly([
    isoPoint(-1.4, y0, 0.05),
    isoPoint(15, y0, 0.05),
    isoPoint(15, y1, 0.05),
    isoPoint(-1.4, y1, 0.05),
  ]);
});

/** 摄像头视图：定位到所属平台或固定点位 */
interface CamView {
  cone: string;
  feature: string;
  name: string;
  online: boolean;
  tipX: number;
  tipY: number;
  x: number;
  y: number;
}

const camViews = computed<CamView[]>(() => {
  return cameras.value.map((cam, index) => {
    const host = platforms.value.find((p) => p.section.id === cam.sectionId);
    const gridX = host
      ? host.cx + (index % 2 === 0 ? -1.5 : 1.6)
      : -0.8 + index * 2.4;
    const gridY = host ? host.y0 - 0.35 : -1.3;
    const base = isoPoint(gridX, gridY, 0.1);
    const top = isoPoint(gridX, gridY, 1.05);
    const coneEnd = isoPoint(gridX + 1.05, gridY + 0.85, 0.14);
    const coneSide = isoPoint(gridX + 0.25, gridY + 1.35, 0.14);
    return {
      name: cam.name,
      feature: cam.feature,
      online: cam.status === 'online',
      x: base.x,
      y: base.y,
      tipX: top.x,
      tipY: top.y,
      cone: poly([top, coneEnd, coneSide]),
    };
  });
});

/** 人流模拟路径（沿道路） */
const flowPaths = computed(() => {
  const pathA = poly([
    isoPoint(-1.2, 6.4, 0.12),
    isoPoint(5.8, 6.4, 0.12),
    isoPoint(8.4, 6.4, 0.12),
    isoPoint(14.6, 6.4, 0.12),
  ]);
  const pathB = poly([
    isoPoint(6.4, 0.2, 0.12),
    isoPoint(6.4, 6.4, 0.12),
    isoPoint(6.4, 13.4, 0.12),
  ]);
  return [pathA, pathB];
});

// ---------------------------------------------------------------- 指挥舱数据

function sumBy(list: LeafStat[], pick: (p: LeafStat) => number) {
  let sum = 0;
  for (const item of list) {
    sum += pick(item);
  }
  return sum;
}

const todayVisit = computed(() => {
  const day = new Date().getDate();
  const built = sumBy(platforms.value, (p) => p.built);
  return 900 + day * 17 + built * 3;
});

const builtRatio = computed(() => {
  const total = sumBy(platforms.value, (p) => p.total);
  const built = sumBy(platforms.value, (p) => p.built);
  if (total === 0) return 0;
  return Math.round((built / total) * 100);
});

const soldRatioAll = computed(() => {
  const built = sumBy(platforms.value, (p) => p.built);
  const sold = sumBy(platforms.value, (p) => p.reserved + p.sold + p.occupied);
  if (built === 0) return 0;
  return Math.round((sold / built) * 100);
});

const alarmCount = computed(() => sumBy(platforms.value, (p) => p.maintenance));

// ---------------------------------------------------------------- AI 事件流

interface AiEvent {
  id: number;
  level: 'info' | 'warn';
  text: string;
  time: string;
  type: string;
}

const aiEvents = ref<AiEvent[]>([]);
const aiPanelOpen = ref(true);
let eventTimer: null | ReturnType<typeof setInterval> = null;
let eventSeq = 0;

function pushEvent() {
  const pool = [
    { level: 'info' as const, text: '园区大门人车识别通行正常', type: '通行' },
    { level: 'info' as const, text: 'A-1 区域祭扫人流密度平稳', type: '人流' },
    {
      level: 'warn' as const,
      text: '检测到 A-3 平台周边疑似烟火特征',
      type: '烟火',
    },
    {
      level: 'warn' as const,
      text: '生态区边缘发现异物滞留，请保洁跟进',
      type: '异物',
    },
    {
      level: 'info' as const,
      text: 'B-1 摄像头视野遮挡已自动校准',
      type: '设备',
    },
    {
      level: 'warn' as const,
      text: 'A-2 出现人群聚集趋势，建议疏导',
      type: '聚集',
    },
  ];
  const item = pool[eventSeq % pool.length];
  if (!item) return;
  eventSeq += 1;
  const stamp = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  aiEvents.value.unshift({
    id: eventSeq,
    ...item,
    time: `${pad(stamp.getHours())}:${pad(stamp.getMinutes())}:${pad(stamp.getSeconds())}`,
  });
  if (aiEvents.value.length > 18) {
    aiEvents.value.pop();
  }
}

// ---------------------------------------------------------------- 交互

function goPlotMap(section?: CemeterySection) {
  router.push({
    path: '/cemetery/plot-map',
    query: section ? { section: section.code } : undefined,
  });
}

function goSection(section: CemeterySection) {
  router.push({
    path: '/cemetery/plot-map',
    query: { section: section.code },
  });
}

/** HUD 卡片下钻 */
function goPlotMapStatus(status: string) {
  router.push({
    path: '/cemetery/plot-map',
    query: { status },
  });
}

function goSales() {
  router.push('/cemetery/sales');
}

function goFees() {
  router.push('/cemetery/maintenance-fees');
}

async function loadAll() {
  loading.value = true;
  try {
    await store.ensureParks();
    const parkId = store.currentParkId;
    const [sectionList, plotList, cameraList, sales, fees] = await Promise.all([
      getSectionListApi(parkId),
      getPlotListApi({ parkId }),
      getCameraListApi(parkId),
      getSaleListApi({ parkId }),
      getMaintenanceFeeListApi({ parkId }),
    ]);
    sections.value = sectionList;
    plots.value = plotList;
    cameras.value = cameraList;
    saleCount.value = sales.length;
    dueSoonCount.value = fees.filter((fee) => fee.dueSoon).length;

    const childIds = new Set(sectionList.map((s) => s.parentId));
    const leafList = sectionList.filter((s) => !childIds.has(s.id));
    leaves.value = leafList.map((section) => {
      const own = plotList.filter((p) => p.sectionId === section.id);
      return {
        section,
        total: own.length,
        built: own.filter((p) => p.buildStatus === 'built').length,
        idle: own.filter(
          (p) => p.buildStatus === 'built' && p.saleStatus === 'idle',
        ).length,
        reserved: own.filter((p) => p.saleStatus === 'reserved').length,
        sold: own.filter((p) => p.saleStatus === 'sold').length,
        occupied: own.filter((p) => p.saleStatus === 'occupied').length,
        maintenance: own.filter((p) => p.saleStatus === 'maintenance').length,
      };
    });
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void loadAll();
  pushEvent();
  eventTimer = setInterval(pushEvent, 6000);
});

onBeforeUnmount(() => {
  if (eventTimer) {
    clearInterval(eventTimer);
    eventTimer = null;
  }
});

/** 平台上名牌的所属组（如 A区 · A-1） */
function parentLabel(section: CemeterySection) {
  const parent = sections.value.find((s) => s.id === section.parentId);
  return parent ? `${parent.name} · ${section.name}` : section.name;
}
</script>

<template>
  <Page title="数字沙盘" content-class="!p-0">
    <div class="sandbox-root">
      <!-- 指挥舱数据带 -->
      <div class="hud-band">
        <div class="hud-cards">
          <div class="hud-card">
            <div class="hud-num">{{ todayVisit.toLocaleString() }}</div>
            <div class="hud-label">今日祭扫人流</div>
          </div>
          <div class="hud-card hud-card--link" @click="goSales">
            <div class="hud-num">{{ saleCount }}</div>
            <div class="hud-label">业务单据</div>
          </div>
          <div class="hud-card">
            <div class="hud-num" style="color: #18a058">{{ builtRatio }}%</div>
            <div class="hud-label">建成率</div>
          </div>
          <div class="hud-card">
            <div class="hud-num" style="color: #2080f0">
              {{ soldRatioAll }}%
            </div>
            <div class="hud-label">销售率</div>
          </div>
          <div
            class="hud-card hud-card--link"
            @click="goPlotMapStatus('maintenance')"
          >
            <div
              class="hud-num"
              :style="{ color: alarmCount ? '#f08c00' : '#18a058' }"
            >
              {{ alarmCount }}
            </div>
            <div class="hud-label">维护告警</div>
          </div>
          <div class="hud-card hud-card--link" @click="goFees">
            <div
              class="hud-num"
              :style="{ color: dueSoonCount ? '#e8590c' : '#868e96' }"
            >
              {{ dueSoonCount }}
            </div>
            <div class="hud-label">待缴维护费</div>
          </div>
        </div>
        <div class="hud-layers">
          <span class="hud-layers-label">图层</span>
          <label class="layer-toggle">
            <NSwitch v-model:value="layerHeat" size="small" /> 热力
          </label>
          <label class="layer-toggle">
            <NSwitch v-model:value="layerCameras" size="small" /> AI 摄像头
          </label>
          <label class="layer-toggle">
            <NSwitch v-model:value="layerFlow" size="small" /> 人流模拟
          </label>
          <label class="layer-toggle">
            <NSwitch v-model:value="layerAlarm" size="small" /> 告警脉冲
          </label>
          <NButton size="small" type="primary" @click="goPlotMap()">
            工作模式（平面图）
          </NButton>
        </div>
      </div>

      <div class="sandbox-stage">
        <svg class="sandbox-svg" viewBox="0 0 1200 780">
          <defs>
            <linearGradient id="sb-grass" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stop-color="#eef3ea" />
              <stop offset="1" stop-color="#dde8d8" />
            </linearGradient>
            <radialGradient id="sb-heat">
              <stop offset="0" stop-color="#ff922b" stop-opacity="0.55" />
              <stop offset="1" stop-color="#ff922b" stop-opacity="0" />
            </radialGradient>
          </defs>

          <!-- 地面 -->
          <rect fill="url(#sb-grass)" height="780" width="1200" />

          <!-- 道路带 -->
          <polygon :points="roadBand" fill="#e4e7e1" />
          <line
            stroke="#ffffff"
            stroke-dasharray="14 10"
            stroke-width="2"
            :x1="isoPoint(-1.2, 6.4, 0.06).x"
            :y1="isoPoint(-1.2, 6.4, 0.06).y"
            :x2="isoPoint(14.8, 6.4, 0.06).x"
            :y2="isoPoint(14.8, 6.4, 0.06).y"
          />

          <!-- 水体 -->
          <polygon :points="poly(pondPoints())" fill="#a5d8ff" opacity="0.85" />
          <ellipse
            :cx="isoPoint(POND.cx, POND.cy, 0.02).x"
            :cy="isoPoint(POND.cx, POND.cy, 0.02).y"
            fill="none"
            :rx="POND.rx * ISO_S * 0.866"
            :ry="POND.rx * ISO_S * 0.5"
            stroke="#74c0fc"
            stroke-width="2"
          />

          <!-- 树木 -->
          <g
            v-for="(t, i) in TREES.map(([tx, ty]) => treeAt(tx, ty))"
            :key="`tree-${i}`"
          >
            <rect
              :height="t.base.y - t.mid.y"
              :width="4"
              :x="t.mid.x - 2"
              :y="t.mid.y"
              fill="#8f9c84"
            />
            <ellipse
              :cx="t.mid.x"
              :cy="t.mid.y"
              fill="#69db7c"
              opacity="0.92"
              rx="13"
              ry="9"
            />
            <ellipse :cx="t.top.x" :cy="t.top.y" fill="#51cf66" rx="9" ry="7" />
          </g>

          <!-- 热力图层 -->
          <g v-if="layerHeat">
            <ellipse
              v-for="p in platforms"
              :key="`heat-${p.section.id}`"
              :cx="isoPoint(p.cx, p.cy, 0.3).x"
              :cy="isoPoint(p.cx, p.cy, 0.3).y"
              fill="url(#sb-heat)"
              :opacity="Math.max(0.25, salesRatio(p) / 100)"
              :rx="((p.x1 - p.x0) / 2) * ISO_S * 1.4"
              :ry="((p.y1 - p.y0) / 2) * ISO_S * 0.8"
            />
          </g>

          <!-- 墓区平台（按 y+x 排序保证遮挡关系） -->
          <g
            v-for="p in [...platforms].sort(
              (a, b) => a.y0 - b.y0 || a.x0 - b.x0,
            )"
            :key="`pf-${p.section.id}`"
            class="platform"
            @click="goSection(p.section)"
          >
            <!-- 有机形状（生态区） -->
            <template v-if="isEco(p.section)">
              <polygon
                :points="
                  ecoPrism(p.cx, p.cy, (p.x1 - p.x0) / 2, (p.y1 - p.y0) / 2)
                    .front
                "
                fill="#b9c6b1"
              />
              <polygon
                :points="
                  ecoPrism(p.cx, p.cy, (p.x1 - p.x0) / 2, (p.y1 - p.y0) / 2).top
                "
                fill="#dfe8d8"
                stroke="#ffffff"
                stroke-width="1.5"
              />
            </template>
            <!-- 矩形棱柱 -->
            <template v-else>
              <ellipse
                :cx="shadowEllipse(p).cx"
                :cy="shadowEllipse(p).cy"
                fill="rgba(90, 110, 84, 0.18)"
                :rx="shadowEllipse(p).rx"
                :ry="shadowEllipse(p).ry"
              />
              <polygon
                :points="prismPoints(p.x0, p.y0, p.x1, p.y1, p.h).left"
                fill="#a3b29a"
              />
              <polygon
                :points="prismPoints(p.x0, p.y0, p.x1, p.y1, p.h).right"
                fill="#b7c4ad"
              />
              <polygon
                :points="prismPoints(p.x0, p.y0, p.x1, p.y1, p.h).top"
                fill="#e6ecdf"
                stroke="#ffffff"
                stroke-width="1.5"
              />
              <!-- 碑位区虚线内框 -->
              <polygon
                :points="innerTop(p.x0, p.y0, p.x1, p.y1)"
                fill="#f2f6ee"
                stroke="#b8c4b0"
                stroke-dasharray="6 5"
                stroke-width="1"
              />
              <!-- 状态分布灯带（前缘） -->
              <polygon
                v-for="(seg, si) in edgeSegments(
                  p.x0,
                  p.x1,
                  p.y1,
                  statusParts(p),
                )"
                :key="`seg-${p.section.id}-${si}`"
                :points="seg.points"
                :fill="seg.color"
                opacity="0.95"
              />
            </template>

            <!-- 告警脉冲 -->
            <g v-if="layerAlarm && p.maintenance > 0">
              <circle
                :cx="isoPoint(p.cx, p.cy, p.h + 0.1).x"
                :cy="isoPoint(p.cx, p.cy, p.h + 0.1).y"
                fill="none"
                r="16"
                stroke="#ff922b"
                stroke-width="2"
              >
                <animate
                  attributeName="r"
                  dur="1.6s"
                  repeatCount="indefinite"
                  values="14;26"
                />
                <animate
                  attributeName="opacity"
                  dur="1.6s"
                  repeatCount="indefinite"
                  values="0.9;0"
                />
              </circle>
            </g>

            <!-- 名牌 + 进度环 -->
            <g
              :transform="`translate(${isoPoint(p.cx, p.cy, p.h + 0.55).x - 86}, ${isoPoint(p.cx, p.cy, p.h + 0.55).y - 34})`"
            >
              <rect
                fill="rgba(255,255,255,0.92)"
                height="52"
                rx="8"
                stroke="rgba(0,0,0,0.08)"
                width="172"
              />
              <circle
                cx="26"
                cy="26"
                fill="none"
                r="17"
                stroke="#e9ecef"
                stroke-width="5"
              />
              <circle
                cx="26"
                cy="26"
                fill="none"
                r="17"
                stroke="#18a058"
                stroke-linecap="round"
                stroke-width="5"
                transform="rotate(-90 26 26)"
                :stroke-dasharray="ringDash(salesRatio(p), 17)"
              />
              <text
                fill="#495057"
                font-size="11"
                text-anchor="middle"
                x="26"
                y="30"
              >
                {{ salesRatio(p) }}%
              </text>
              <text
                fill="#212529"
                font-size="13"
                font-weight="600"
                x="52"
                y="21"
              >
                {{ parentLabel(p.section) }}
              </text>
              <text fill="#868e96" font-size="11" x="52" y="38">
                {{ p.section.code }} · {{ p.built }}/{{ p.total }} 位 · 维护
                {{ p.maintenance }}
              </text>
            </g>
          </g>

          <!-- AI 摄像头 -->
          <g v-if="layerCameras">
            <g v-for="(cam, i) in camViews" :key="`cam-${i}`">
              <polygon
                :points="cam.cone"
                fill="rgba(76, 110, 245, 0.12)"
                stroke="rgba(76, 110, 245, 0.4)"
                stroke-dasharray="4 3"
              />
              <line
                :x1="cam.x"
                :y1="cam.y"
                :x2="cam.tipX"
                :y2="cam.tipY"
                stroke="#4c6ef5"
                stroke-width="2.5"
              />
              <circle :cx="cam.tipX" :cy="cam.tipY" fill="#4c6ef5" r="4">
                <animate
                  v-if="cam.online"
                  attributeName="opacity"
                  dur="1.2s"
                  repeatCount="indefinite"
                  values="1;0.35;1"
                />
              </circle>
              <title>{{ cam.name }} · {{ cam.feature }}</title>
            </g>
          </g>

          <!-- 人流模拟 -->
          <g v-if="layerFlow">
            <circle fill="#fa5252" r="4">
              <animateMotion
                dur="9s"
                repeatCount="indefinite"
                :path="flowPaths[0]"
              />
            </circle>
            <circle fill="#fab005" r="4">
              <animateMotion
                dur="12s"
                repeatCount="indefinite"
                :path="flowPaths[0]"
              />
            </circle>
            <circle fill="#4dabf7" r="4">
              <animateMotion
                dur="14s"
                repeatCount="indefinite"
                :path="flowPaths[1]"
              />
            </circle>
          </g>
        </svg>

        <!-- AI 事件流面板 -->
        <div v-if="aiPanelOpen" class="ai-panel">
          <div class="ai-panel-head">
            <span class="ai-dot"></span>
            <span class="ai-title">AI 智能事件流</span>
            <button class="ai-collapse" @click="aiPanelOpen = false">
              收起
            </button>
          </div>
          <div class="ai-list">
            <div v-for="ev in aiEvents" :key="ev.id" class="ai-item">
              <NTag
                :bordered="false"
                size="tiny"
                :type="ev.level === 'warn' ? 'warning' : 'info'"
              >
                {{ ev.type }}
              </NTag>
              <span class="ai-text">{{ ev.text }}</span>
              <span class="ai-time">{{ ev.time }}</span>
            </div>
          </div>
        </div>
        <button v-else class="ai-open-btn" @click="aiPanelOpen = true">
          AI 事件
        </button>
      </div>
    </div>
  </Page>
</template>

<style scoped>
.sandbox-root {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* ---- 指挥舱数据带 ---- */
.hud-band {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.hud-cards {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.hud-card {
  min-width: 108px;
  padding: 10px 14px;
  background: rgb(255 255 255 / 90%);
  border: 1px solid rgb(0 0 0 / 7%);
  border-radius: 12px;
  box-shadow: 0 4px 14px rgb(9 42 20 / 6%);
}

.hud-card--link {
  cursor: pointer;
  transition:
    box-shadow 0.15s ease,
    transform 0.15s ease;
}

.hud-card--link:hover {
  box-shadow: 0 8px 20px rgb(9 42 20 / 14%);
  transform: translateY(-2px);
}

.hud-num {
  font-size: 22px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}

.hud-label {
  margin-top: 2px;
  font-size: 11px;
  color: #868e96;
}

.hud-layers {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}

.hud-layers-label {
  font-size: 12px;
  color: #868e96;
}

.layer-toggle {
  display: inline-flex;
  gap: 5px;
  align-items: center;
  font-size: 12px;
  color: #495057;
  user-select: none;
}

/* ---- 沙盘舞台 ---- */
.sandbox-stage {
  position: relative;
  overflow: hidden;
  border: 1px solid rgb(0 0 0 / 7%);
  border-radius: 14px;
  box-shadow: 0 10px 30px rgb(9 42 20 / 8%);
}

.sandbox-svg {
  display: block;
  width: 100%;
  height: auto;
}

.platform {
  cursor: pointer;
}

.platform:hover polygon {
  filter: brightness(1.05);
}

/* ---- AI 事件面板 ---- */
.ai-panel {
  position: absolute;
  top: 14px;
  right: 14px;
  display: flex;
  flex-direction: column;
  width: 264px;
  max-height: 380px;
  overflow: hidden;
  background: rgb(255 255 255 / 94%);
  border: 1px solid rgb(0 0 0 / 8%);
  border-radius: 12px;
  box-shadow: 0 10px 26px rgb(9 42 20 / 14%);
  backdrop-filter: blur(8px);
}

.ai-panel-head {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 10px 12px;
  border-bottom: 1px solid rgb(0 0 0 / 6%);
}

.ai-dot {
  flex-shrink: 0;
  width: 8px;
  height: 8px;
  background: #40c057;
  border-radius: 999px;
  animation: ai-blink 1.6s infinite;
}

.ai-title {
  font-size: 12px;
  font-weight: 600;
}

.ai-collapse {
  margin-left: auto;
  font-size: 11px;
  color: #868e96;
  cursor: pointer;
  background: none;
  border: 0;
}

.ai-list {
  padding: 6px 10px;
  overflow-y: auto;
}

.ai-item {
  display: flex;
  gap: 6px;
  align-items: center;
  padding: 6px 0;
}

.ai-item + .ai-item {
  border-top: 1px solid rgb(0 0 0 / 4%);
}

.ai-text {
  flex: 1;
  min-width: 0;
  font-size: 11px;
  color: #343a40;
}

.ai-time {
  flex-shrink: 0;
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  color: #adb5bd;
}

.ai-open-btn {
  position: absolute;
  top: 14px;
  right: 14px;
  padding: 6px 12px;
  font-size: 12px;
  color: #fff;
  cursor: pointer;
  background: #40c057;
  border: 0;
  border-radius: 999px;
  box-shadow: 0 6px 16px rgb(64 192 87 / 40%);
}

@keyframes ai-blink {
  0%,
  100% {
    opacity: 1;
  }

  50% {
    opacity: 0.25;
  }
}
</style>
