<script lang="ts" setup>
import type { CemeteryPlot } from '#/api/cemetery/types';

import PlotCell from './plot-cell.vue';
import { priceWan } from './plot-status';

/**
 * 格位标记 v4（性能版）：瓷片 + 碑下价格牌。
 * hover 档案卡改为全页单例（plot-hover-card.vue），由父级在
 * mouseenter/mouseleave 时驱动——格位自身不再携带浮层实例。
 */
withDefaults(
  defineProps<{
    dimmed?: boolean;
    /** 定位闪烁高亮（全局搜索定位时） */
    flash?: boolean;
    plot: CemeteryPlot;
    /** 坐标布局模式的附加定位样式 */
    positionStyle?: Record<string, string>;
    /** 选中态（档案抽屉正在查看） */
    selected?: boolean;
    /** 是否显示碑下价格牌（缩放过小时由父级自动隐藏） */
    showPrice?: boolean;
    /** 朝向旋转（度） */
    rotate?: number;
    /** 展示模式：图标 / 信息 / 价格 */
    viewMode?: 'icon' | 'info' | 'price';
  }>(),
  {
    dimmed: false,
    flash: false,
    positionStyle: () => ({}),
    rotate: 0,
    selected: false,
    showPrice: false,
    viewMode: 'icon',
  },
);

const emit = defineEmits<{ action: []; click: [] }>();
</script>

<template>
  <div
    class="plot-slot"
    :class="{ 'plot-slot--dimmed': dimmed, 'plot-slot--flash': flash }"
    :style="positionStyle"
    @click="emit('click')"
  >
    <div
      class="plot-marker-inner"
      :style="rotate ? { transform: `rotate(${rotate}deg)` } : undefined"
    >
      <PlotCell :plot="plot" :selected="selected" :view-mode="viewMode" />
    </div>
    <div
      v-if="viewMode === 'icon' && showPrice && plot.price"
      class="price-badge"
    >
      {{ priceWan(plot.price) }}
    </div>
  </div>
</template>

<style scoped>
.plot-slot {
  position: relative;
  z-index: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  cursor: pointer;
  border-radius: 8px;
  transition:
    transform 0.15s ease,
    box-shadow 0.15s ease;
}

.plot-slot:hover {
  z-index: 2;
  box-shadow: 0 6px 14px rgb(0 0 0 / 15%);
  transform: translateY(-2px) scale(1.06);
}

.plot-slot--dimmed {
  opacity: 0.18;
}

.plot-slot--flash {
  z-index: 3;
}

.plot-slot--flash::after {
  position: absolute;
  inset: -3px;
  pointer-events: none;
  content: '';
  border: 2.5px solid #18a058;
  border-radius: 10px;
  animation: slot-flash 1.1s ease-out 3;
}

@keyframes slot-flash {
  0% {
    box-shadow: 0 0 0 0 rgb(24 160 88 / 55%);
    opacity: 1;
  }

  100% {
    box-shadow: 0 0 0 10px rgb(24 160 88 / 0%);
    opacity: 0.65;
  }
}

.plot-marker-inner {
  display: block;
}

.price-badge {
  padding: 1px 5px;
  margin-top: 2px;
  font-size: 10px;
  line-height: 1.25;
  color: #e8590c;
  white-space: nowrap;
  background: rgb(255 244 230 / 92%);
  border: 1px solid rgb(232 89 12 / 28%);
  border-radius: 4px;
}
</style>
