<script lang="ts" setup>
import type { CemeteryPlot } from '#/api/cemetery/types';

import { computed } from 'vue';

import { NButton, NPopover, NTag } from 'naive-ui';

import { cryptCountLabel } from '#/api';

import PlotCell from './plot-cell.vue';
import { cellColor, mainActionOf, priceWan } from './plot-status';

/**
 * 格位标记 v3：瓷片 + hover 档案卡（264px 紧凑版）。
 * 卡片：碑形锚点 + 状态芯片 + 层级路径 + 属性标签 + 金额强调 + 轻动作。
 */
const props = withDefaults(
  defineProps<{
    applicant?: string;
    dimmed?: boolean;
    /** 定位闪烁高亮（全局搜索定位时） */
    flash?: boolean;
    /** 层级路径（园区 › 组 › 墓区），来自父级缓存 */
    sectionPath?: string;
    deceasedInfo?: string;
    plot: CemeteryPlot;
    plotTypeName?: string;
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
    applicant: '',
    deceasedInfo: '',
    dimmed: false,
    flash: false,
    plotTypeName: '',
    positionStyle: () => ({}),
    rotate: 0,
    sectionPath: '',
    selected: false,
    showPrice: false,
    viewMode: 'icon',
  },
);

const emit = defineEmits<{ action: []; click: [] }>();

const GLASS_STYLE = {
  background: 'rgba(255, 255, 255, 0.97)',
  padding: '12px 14px',
  backdropFilter: 'blur(10px)',
  border: '1px solid rgba(0, 0, 0, 0.08)',
  borderRadius: '12px',
  boxShadow: '0 10px 30px rgba(9, 42, 20, 0.16)',
};

const status = computed(() => cellColor(props.plot));
const action = computed(() => mainActionOf(props.plot));
const areaText = computed(() =>
  props.plot.area ? `${props.plot.area}㎡` : null,
);
const orientationText = computed(() =>
  props.plot.rotation ? `朝向${props.plot.rotation}°` : null,
);
const perCryptPrice = computed(() => {
  if (!props.plot.price) return null;
  const crypts = Math.max(Number(props.plot.cryptCount ?? 1), 1);
  return `${priceWan(Math.round(props.plot.price / crypts))}/穴`;
});
const priceText = computed(() =>
  props.plot.price ? `¥ ${props.plot.price.toLocaleString('zh-CN')}` : null,
);
</script>

<template>
  <NPopover :content-style="GLASS_STYLE" placement="top" trigger="hover">
    <template #trigger>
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

    <!-- hover 档案卡 v3 -->
    <div class="hc">
      <div class="hc-head">
        <svg class="hc-tomb" viewBox="0 0 28 30">
          <rect
            fill="rgba(0,0,0,0.18)"
            height="3"
            rx="1"
            width="20"
            x="4"
            y="26.5"
          />
          <path
            :fill="status.bg"
            d="M 7 26.5 L 7 9.5 Q 7 4 14 4 Q 21 4 21 9.5 L 21 26.5 Z"
          />
          <circle cx="14" cy="9.5" fill="rgba(255,255,255,0.45)" r="1.9" />
        </svg>
        <div class="hc-title">
          <div class="hc-code-row">
            <span class="hc-code">{{ plot.code }}</span>
            <NTag :bordered="false" size="tiny" round>
              {{ status.label }}
            </NTag>
          </div>
          <div class="hc-sub">
            {{ plotTypeName || '未指定墓型' }} ·
            {{ cryptCountLabel(plot.cryptCount) }}
          </div>
        </div>
      </div>

      <div v-if="sectionPath" class="hc-path">
        {{ sectionPath }} › {{ plot.row }}排{{ plot.col }}号
      </div>

      <div class="hc-tags">
        <span class="hc-tag">{{ cryptCountLabel(plot.cryptCount) }}</span>
        <span v-if="areaText" class="hc-tag">{{ areaText }}</span>
        <span v-if="orientationText" class="hc-tag">{{ orientationText }}</span>
        <span v-if="perCryptPrice" class="hc-tag">{{ perCryptPrice }}</span>
      </div>

      <div v-if="deceasedInfo" class="hc-line">
        <span class="hc-k">使用人</span>
        <span class="hc-v">{{ deceasedInfo }}</span>
      </div>

      <div v-if="applicant" class="hc-line">
        <span class="hc-k">申请人</span>
        <span class="hc-v">{{ applicant }}</span>
      </div>

      <div v-if="priceText" class="hc-price-row">
        <span class="hc-k">参考价</span>
        <b class="hc-amount">{{ priceText }}</b>
      </div>

      <div class="hc-actions">
        <NButton
          v-if="action"
          size="tiny"
          type="primary"
          @click.stop="emit('action')"
        >
          {{ action.label }}
        </NButton>
        <span class="hc-more" @click.stop="emit('click')">完整档案 ›</span>
      </div>
    </div>
  </NPopover>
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

/* ---- hover 档案卡 v3 ---- */
.hc {
  width: 264px;
}

.hc-head {
  display: flex;
  gap: 10px;
  align-items: center;
}

.hc-tomb {
  flex-shrink: 0;
  width: 40px;
  height: 43px;
}

.hc-title {
  flex: 1;
  min-width: 0;
}

.hc-code-row {
  display: flex;
  gap: 6px;
  align-items: center;
}

.hc-code {
  font-size: 15px;
  font-weight: 700;
}

.hc-sub {
  margin-top: 2px;
  font-size: 11px;
  color: #868e96;
}

.hc-path {
  margin-top: 8px;
  font-size: 11px;
  color: #adb5bd;
}

.hc-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 8px;
}

.hc-tag {
  padding: 2px 8px;
  font-size: 11px;
  color: #595959;
  user-select: none;
  background: rgb(0 0 0 / 4.5%);
  border-radius: 999px;
}

.hc-line {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-top: 8px;
  font-size: 12px;
}

.hc-k {
  flex-shrink: 0;
  color: #8c8c8c;
}

.hc-v {
  font-weight: 600;
  color: #343a40;
}

.hc-price-row {
  display: flex;
  gap: 8px;
  align-items: baseline;
  justify-content: space-between;
  padding-top: 8px;
  margin-top: 8px;
  font-size: 12px;
  border-top: 1px dashed rgb(0 0 0 / 8%);
}

.hc-amount {
  font-size: 15px;
  font-variant-numeric: tabular-nums;
  color: #e8590c;
}

.hc-actions {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  padding-top: 8px;
  margin-top: 10px;
  border-top: 1px dashed rgb(0 0 0 / 8%);
}

.hc-more {
  font-size: 11px;
  color: #868e96;
  cursor: pointer;
  user-select: none;
}

.hc-more:hover {
  color: #18a058;
}
</style>
