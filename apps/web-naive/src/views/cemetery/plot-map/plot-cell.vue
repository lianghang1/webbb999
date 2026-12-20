<script lang="ts" setup>
import type { CemeteryPlot } from '#/api/cemetery/types';

import { computed } from 'vue';

import { plotNumber } from '../shared/plot-numbering';
import { cellColor, priceWan } from './plot-status';

/**
 * 格位瓷片 v3：
 * 64px 圆角瓷片，底色 = 状态色低透明，墓碑图标满色，编号内嵌底部。
 * 三种视图：图标（碑+编号）/ 信息（编号+状态文案）/ 价格（价格+编号）。
 * 碑身填充色统一来自 plot-status（全站唯一色源）。
 */
const props = withDefaults(
  defineProps<{
    plot: CemeteryPlot;
    /** 选中态（档案抽屉正在查看） */
    selected?: boolean;
    /** 展示模式：图标（墓碑）/ 信息（状态文案）/ 价格 */
    viewMode?: 'icon' | 'info' | 'price';
  }>(),
  { selected: false, viewMode: 'icon' },
);

/** 瓷片上的完整编号（前编号 + 分隔符 + 后编号，如 1-1）；旧数据没有 no 时现算 */
const codeText = computed(() => plotNumber(props.plot));

const cellKey = computed(() => {
  if (props.plot.buildStatus === 'unbuilt') {
    return 'unbuilt';
  }
  if (props.plot.buildStatus === 'building') {
    return 'building';
  }
  return props.plot.saleStatus === 'none' ? 'idle' : props.plot.saleStatus;
});

const isUnbuilt = computed(() => cellKey.value === 'unbuilt');
const statusColor = computed(() => cellColor(props.plot));
const fill = computed(() => statusColor.value.fill);

/** 瓷片底 = 状态色低透明（未建保持透明虚线） */
const tileStyle = computed(() => {
  if (isUnbuilt.value) {
    return {};
  }
  return {
    background: `${fill.value}24`,
    borderColor: `${fill.value}55`,
  };
});

/** 刻字条数量 = 穴数（单穴 1 / 双穴 2 / 多穴 3） */
const barCount = computed(() => {
  const n = Number(props.plot.cryptCount ?? 1);
  if (n >= 4) return 3;
  if (n === 2) return 2;
  return 1;
});

/** 刻字条 y 坐标（1/2/3 条三种排布） */
const BAR_Y: Record<number, number[]> = {
  1: [16.5],
  2: [14.5, 18.5],
  3: [13, 16.5, 20],
};

const priceText = computed(() => priceWan(props.plot.price) ?? '未定价');
</script>

<template>
  <div
    class="tile"
    :class="{
      'tile--unbuilt': isUnbuilt,
      'tile--selected': selected,
    }"
    :style="tileStyle"
  >
    <!-- 未建：虚线空地，编号照样显示（刚规划完就要能在图上核对编号） -->
    <div v-if="isUnbuilt" class="tile-empty">
      <span>未建</span>
      <b>{{ codeText }}</b>
    </div>

    <!-- 图标模式：几何墓碑 + 编号 -->
    <template v-else-if="viewMode === 'icon'">
      <svg class="tile-tomb" viewBox="0 0 28 30">
        <rect
          fill="rgba(0,0,0,0.18)"
          height="3"
          rx="1"
          width="20"
          x="4"
          y="26.5"
        />
        <path
          :fill="fill"
          d="M 7 26.5 L 7 9.5 Q 7 4 14 4 Q 21 4 21 9.5 L 21 26.5 Z"
        />
        <circle cx="14" cy="9.5" fill="rgba(255,255,255,0.45)" r="1.9" />
        <rect
          v-for="(y, i) in BAR_Y[barCount]"
          :key="i"
          fill="rgba(255,255,255,0.55)"
          height="1.8"
          rx="0.9"
          width="10"
          x="9"
          :y="y"
        />
      </svg>
      <span class="tile-code">{{ codeText }}</span>
    </template>

    <!-- 信息模式：编号 + 状态 -->
    <template v-else-if="viewMode === 'info'">
      <span class="tile-big">{{ codeText }}</span>
      <span
        class="tile-sub"
        :style="{
          color: statusColor.text === '#fff' ? fill : statusColor.text,
        }"
      >
        {{ statusColor.label }}
      </span>
    </template>

    <!-- 价格模式：价格 + 编号 -->
    <template v-else>
      <span class="tile-big tile-price">{{ priceText }}</span>
      <span class="tile-sub">{{ codeText }}</span>
    </template>
  </div>
</template>

<style scoped>
.tile {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 58px;
  overflow: hidden;
  cursor: pointer;
  border: 1px solid transparent;
  border-radius: 8px;
  transition:
    box-shadow 0.15s ease,
    background 0.15s ease;
}

.tile:hover {
  background-color: rgb(0 0 0 / 5%) !important;
}

.tile--selected {
  box-shadow: 0 0 0 2px #2080f0;
}

.tile--unbuilt {
  cursor: default;
  background: transparent;
  border: 1.5px dashed #ced4da;
}

.tile-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  font-size: 10px;
  color: #adb5bd;
  user-select: none;
}

.tile-empty b {
  margin-top: 3px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  color: #868e96;
}

.tile-tomb {
  display: block;
  width: 30px;
  height: 32px;
}

.tile-code {
  margin-top: 1px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  color: #495057;
  user-select: none;
}

.tile-big {
  font-size: 12px;
  font-weight: 700;
  line-height: 1.2;
  color: #343a40;
  user-select: none;
}

.tile-price {
  font-variant-numeric: tabular-nums;
  color: #e8590c;
}

.tile-sub {
  margin-top: 2px;
  font-size: 10px;
  line-height: 1.1;
  color: #868e96;
  user-select: none;
}
</style>
