<script lang="ts" setup>
import type { CemeteryPlot } from '#/api/cemetery/types';

import { computed } from 'vue';

import { NButton, NTag } from 'naive-ui';

import { cryptCountLabel } from '#/api';

import { cellColor, mainActionOf, priceWan } from './plot-status';

/**
 * 全局单例 hover 档案卡：跟随悬停瓷片定位，全页仅一个实例。
 * 内容：碑形锚点（状态色）+ 状态芯片 + 层级路径 + 属性标签 + 金额强调 + 轻动作。
 */
const props = withDefaults(
  defineProps<{
    applicant?: string;
    /** 号（业务编号，调号后与物理列不同） */
    colNo?: number;
    deceasedInfo?: string;
    /** 是否翻转到瓷片下方（靠近视口顶部时） */
    flip?: boolean;
    plot: CemeteryPlot;
    plotTypeName?: string;
    /** 排号（业务编号，竖向排/反向编号时与物理行不同） */
    rowNo?: number;
    /** 视口坐标（fixed：x 为瓷片中心；y 未翻转时为瓷片顶部、翻转时为瓷片底部，由父级按 getBoundingClientRect 计算） */
    x: number;
    y: number;
    /** 层级路径（园区 › 组 › 墓区），来自父级缓存 */
    sectionPath?: string;
  }>(),
  {
    applicant: '',
    colNo: 0,
    deceasedInfo: '',
    flip: false,
    plotTypeName: '',
    rowNo: 0,
    sectionPath: '',
  },
);

const emit = defineEmits<{ action: []; open: [] }>();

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

/** 使用人信息拆两行：姓名 / 安葬时间（数据源为「姓名 · 时间 安葬」拼接串） */
const deceasedMain = computed(() => props.deceasedInfo.split(' · ')[0] ?? '');
const deceasedSub = computed(() => props.deceasedInfo.split(' · ')[1] ?? '');

const cardStyle = computed(() => ({
  left: `${props.x}px`,
  top: `${props.y}px`,
  transform: props.flip
    ? 'translate(-50%, 12px)'
    : 'translate(-50%, calc(-100% - 10px))',
}));
</script>

<template>
  <div class="phc" :style="cardStyle" @click.stop>
    <div class="phc-head">
      <svg class="phc-tomb" viewBox="0 0 28 30">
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
      <div class="phc-title">
        <div class="phc-code-row">
          <span class="phc-code">{{ plot.code }}</span>
          <NTag :bordered="false" size="tiny" round>
            {{ status.label }}
          </NTag>
        </div>
        <div class="phc-sub">
          {{ plotTypeName || '未指定墓型' }} ·
          {{ cryptCountLabel(plot.cryptCount) }}
        </div>
      </div>
    </div>

    <div v-if="sectionPath" class="phc-path">
      {{ sectionPath }} › {{ rowNo || plot.row }}排{{ colNo || plot.col }}号
    </div>

    <div class="phc-tags">
      <span class="phc-tag">{{ cryptCountLabel(plot.cryptCount) }}</span>
      <span v-if="areaText" class="phc-tag">{{ areaText }}</span>
      <span v-if="orientationText" class="phc-tag">{{ orientationText }}</span>
      <span v-if="perCryptPrice" class="phc-tag">{{ perCryptPrice }}</span>
    </div>

    <div v-if="deceasedInfo" class="phc-line">
      <span class="phc-k">使用人</span>
      <span class="phc-v">
        {{ deceasedMain }}
        <em v-if="deceasedSub" class="phc-dim">{{ deceasedSub }}</em>
      </span>
    </div>

    <div v-if="applicant" class="phc-line">
      <span class="phc-k">申请人</span>
      <span class="phc-v">{{ applicant }}</span>
    </div>

    <div v-if="priceText" class="phc-price-row">
      <span class="phc-k">参考价</span>
      <b class="phc-amount">{{ priceText }}</b>
    </div>

    <div class="phc-actions">
      <NButton
        v-if="action"
        size="tiny"
        type="primary"
        @click.stop="emit('action')"
      >
        {{ action.label }}
      </NButton>
      <span class="phc-more" @click.stop="emit('open')">完整档案 ›</span>
    </div>
  </div>
</template>

<style scoped>
.phc {
  position: fixed;
  z-index: 900;
  width: 264px;
  padding: 12px 14px;
  background: rgb(255 255 255 / 97%);
  border: 1px solid rgb(0 0 0 / 8%);
  border-radius: 12px;
  box-shadow: 0 10px 30px rgb(9 42 20 / 16%);
  backdrop-filter: blur(10px);
}

.phc-head {
  display: flex;
  gap: 10px;
  align-items: center;
}

.phc-tomb {
  flex-shrink: 0;
  width: 40px;
  height: 43px;
}

.phc-title {
  flex: 1;
  min-width: 0;
}

.phc-code-row {
  display: flex;
  gap: 6px;
  align-items: center;
}

.phc-code {
  font-size: 15px;
  font-weight: 700;
}

.phc-sub {
  margin-top: 2px;
  font-size: 11px;
  color: #868e96;
}

.phc-path {
  margin-top: 8px;
  font-size: 11px;
  color: #adb5bd;
}

.phc-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 8px;
}

.phc-tag {
  padding: 2px 8px;
  font-size: 11px;
  color: #595959;
  user-select: none;
  background: rgb(0 0 0 / 4.5%);
  border-radius: 999px;
}

.phc-line {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-top: 8px;
  font-size: 12px;
}

.phc-k {
  flex-shrink: 0;
  color: #8c8c8c;
}

.phc-v {
  font-weight: 600;
  color: #343a40;
}

.phc-dim {
  margin-left: 4px;
  font-size: 11px;
  font-style: normal;
  font-weight: 400;
  color: #868e96;
}

.phc-price-row {
  display: flex;
  gap: 8px;
  align-items: baseline;
  justify-content: space-between;
  padding-top: 8px;
  margin-top: 8px;
  font-size: 12px;
  border-top: 1px dashed rgb(0 0 0 / 8%);
}

.phc-amount {
  font-size: 15px;
  font-variant-numeric: tabular-nums;
  color: #e8590c;
}

.phc-actions {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  padding-top: 8px;
  margin-top: 10px;
  border-top: 1px dashed rgb(0 0 0 / 8%);
}

.phc-more {
  font-size: 11px;
  color: #868e96;
  cursor: pointer;
  user-select: none;
}

.phc-more:hover {
  color: #18a058;
}
</style>
