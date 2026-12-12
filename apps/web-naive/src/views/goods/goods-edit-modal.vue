<script lang="ts" setup>
import type {
  GoodsAttr,
  GoodsBlock,
  GoodsDetail,
  GoodsSpec,
  Sku,
} from '#/api/goods/types';

import { computed, reactive, ref } from 'vue';

import { useVbenModal } from '@vben/common-ui';

import {
  NAlert,
  NButton,
  NCard,
  NInput,
  NInputNumber,
  NSelect,
  NSpace,
  NSwitch,
  NTabPane,
  NTabs,
  NTag,
} from 'naive-ui';

import { message } from '#/adapter/naive';
import { fileApi, goodsApi, goodsCategoryApi } from '#/api';

defineOptions({ name: 'GoodsEditModal' });

interface ModalData {
  detail?: GoodsDetail;
  onSuccess?: () => Promise<void> | void;
}

const TYPE_OPTIONS = [
  { label: '实物商品', value: 'GOODS' },
  { label: '服务', value: 'SERVICE' },
];
const BLOCK_TYPE_OPTIONS = [
  { label: '图片', value: 'IMAGE' },
  { label: '视频', value: 'VIDEO' },
  { label: '文字', value: 'TEXT' },
  { label: '富文本', value: 'HTML' },
];

const categories = ref<{ id: number | string; name: string }[]>([]);
const uploading = ref(false);

// 基础信息
const form = reactive({
  id: undefined as number | string | undefined,
  goodsCode: '',
  goodsName: '',
  goodsType: 'GOODS' as 'GOODS' | 'SERVICE',
  categoryId: undefined as number | string | undefined,
  coverFileId: undefined as number | string | undefined,
  coverUrl: '' as string,
  unit: '',
  barcode: '',
  spec: '',
  price: 0 as number,
  costPrice: undefined as number | undefined,
  status: 1,
  sortNo: 0,
  remark: '',
});

// 子表
const specs = ref<GoodsSpec[]>([]);
const attrs = ref<GoodsAttr[]>([]);
const skus = ref<Sku[]>([]);
const blocks = ref<GoodsBlock[]>([]);

const galleryBlocks = computed(() =>
  blocks.value.filter((b) => b.scene === 'GALLERY'),
);
const detailBlocks = computed(() =>
  blocks.value.filter((b) => b.scene === 'DETAIL'),
);

function resetAll() {
  Object.assign(form, {
    id: undefined,
    goodsCode: '',
    goodsName: '',
    goodsType: 'GOODS',
    categoryId: undefined,
    coverFileId: undefined,
    coverUrl: '',
    unit: '',
    barcode: '',
    spec: '',
    price: 0,
    costPrice: undefined,
    status: 1,
    sortNo: 0,
    remark: '',
  });
  specs.value = [];
  attrs.value = [];
  skus.value = [];
  blocks.value = [];
}

/** 聚合详情回填：SPU + 全部子表一次装载 */
function fillFromDetail(detail: GoodsDetail) {
  const g = detail.goods;
  Object.assign(form, {
    id: g.id,
    goodsCode: g.goodsCode,
    goodsName: g.goodsName,
    goodsType: g.goodsType,
    categoryId: g.categoryId,
    coverFileId: g.coverFileId,
    coverUrl: detail.coverUrl ?? '',
    unit: g.unit ?? '',
    barcode: g.barcode ?? '',
    spec: g.spec ?? '',
    price: Number(g.price ?? 0),
    costPrice:
      g.costPrice === undefined || g.costPrice === null
        ? undefined
        : Number(g.costPrice),
    status: g.status ?? 1,
    sortNo: g.sortNo ?? 0,
    remark: g.remark ?? '',
  });
  specs.value = (detail.specs ?? []).map((x) => ({ ...x }));
  attrs.value = (detail.attrs ?? []).map((x) => ({ ...x }));
  skus.value = (detail.skus ?? []).map((x) => ({ ...x }));
  blocks.value = (detail.blocks ?? []).map((b) => ({
    ...b,
    content: { ...b.content },
  }));
}

function addSpec() {
  specs.value.push({
    specName: '',
    specValues: '',
    sortNo: specs.value.length + 1,
  });
}
function addAttr() {
  attrs.value.push({
    attrName: '',
    attrValue: '',
    sortNo: attrs.value.length + 1,
  });
}
function addSku() {
  skus.value.push({ skuCode: '', specValues: '', price: 0, status: 1 });
}
function removeFrom<T extends { id?: number | string }>(arr: T[], idx: number) {
  arr.splice(idx, 1);
}

function addBlock(scene: 'DETAIL' | 'GALLERY') {
  const isGallery = scene === 'GALLERY';
  blocks.value.push({
    scene,
    type: isGallery ? 'IMAGE' : 'TEXT',
    content: isGallery ? {} : { text: '' },
    sortNo: blocks.value.filter((b) => b.scene === scene).length + 1,
  });
}

function onBlockTypeChange(block: GoodsBlock) {
  switch (block.type) {
    case 'TEXT': {
      block.content = { text: '' };
      break;
    }
    case 'HTML': {
      block.content = { html: '' };
      break;
    }
    case 'IMAGE': {
      block.content = { fileId: undefined, title: '', alt: '' };
      break;
    }
    case 'VIDEO': {
      block.content = { fileId: undefined, coverFileId: undefined, title: '' };
      break;
    }
  }
}

function blockThumb(block: GoodsBlock): string {
  if (block.type === 'IMAGE' && block.content.url) return block.content.url;
  if (block.type === 'VIDEO' && block.content.coverUrl)
    return block.content.coverUrl;
  return '';
}

/** 封面上传：只存文件服务 id，地址由详情装配时注入 */
async function onCoverUpload(e: any) {
  const file = e?.target?.files?.[0];
  if (!file) return;
  uploading.value = true;
  try {
    const dto = await fileApi.upload(file);
    form.coverFileId = dto.id;
    form.coverUrl = dto.url ?? '';
    message.success('封面上传成功');
  } catch {
    message.error('封面上传失败');
  } finally {
    uploading.value = false;
    if (e?.target) e.target.value = '';
  }
}

/** 内容块图片/视频上传，只回填 fileId */
async function onBlockFileUpload(
  block: GoodsBlock,
  e: any,
  field: 'coverFileId' | 'fileId',
) {
  const file = e?.target?.files?.[0];
  if (!file) return;
  try {
    const dto = await fileApi.upload(file);
    block.content[field] = dto.id;
    if (field === 'fileId') {
      block.content.url = dto.url;
      block.content.thumbUrl = dto.thumbUrl;
    } else {
      block.content.coverUrl = dto.url;
    }
    message.success('上传成功');
  } catch {
    message.error('上传失败');
  } finally {
    if (e?.target) e.target.value = '';
  }
}

const [Modal, modalApi] = useVbenModal<ModalData>({
  class: 'w-[1080px] max-w-[95vw]',
  onCancel() {
    modalApi.close();
  },
  onConfirm: async () => {
    if (!form.goodsCode || !form.goodsName) {
      message.error('商品编码与名称不能为空');
      return;
    }
    const payload = {
      id: form.id,
      goodsCode: form.goodsCode,
      goodsName: form.goodsName,
      goodsType: form.goodsType,
      categoryId: form.categoryId,
      coverFileId: form.coverFileId,
      unit: form.unit || undefined,
      barcode: form.barcode || undefined,
      spec: form.spec || undefined,
      price: form.price,
      costPrice: form.costPrice,
      status: form.status,
      sortNo: form.sortNo,
      remark: form.remark || undefined,
      specs: specs.value.map((s, i) => ({
        id: s.id,
        goodsId: s.id ? form.id : undefined,
        specName: s.specName,
        specValues: s.specValues,
        sortNo: i + 1,
      })),
      attrs: attrs.value.map((a, i) => ({
        id: a.id,
        goodsId: a.id ? form.id : undefined,
        attrName: a.attrName,
        attrValue: a.attrValue,
        sortNo: i + 1,
      })),
      skus: skus.value.map((s) => ({
        id: s.id,
        goodsId: s.id ? form.id : undefined,
        skuCode: s.skuCode,
        specValues: s.specValues,
        price: Number(s.price ?? 0),
        status: s.status ?? 1,
        picUrl: s.picUrl,
      })),
      // 只回传稳定字段；url/thumbUrl/coverUrl 由详情装配注入，不落库
      blocks: blocks.value.map((b, i) => ({
        id: b.id,
        goodsId: b.id ? form.id : undefined,
        scene: b.scene,
        type: b.type,
        content: {
          text: b.content.text,
          html: b.content.html,
          fileId: b.content.fileId,
          title: b.content.title,
          alt: b.content.alt,
          coverFileId: b.content.coverFileId,
        },
        sortNo: i + 1,
      })),
    };
    await goodsApi.save(payload as never);
    message.success('保存成功');
    const data = modalApi.getData();
    modalApi.close();
    await data?.onSuccess?.();
  },
  onOpenChange(isOpen) {
    if (!isOpen) return;
    const data = modalApi.getData();
    modalApi.setState({
      title: data?.detail?.goods?.id ? '编辑商品' : '新增商品',
    });
    if (data?.detail) {
      fillFromDetail(data.detail);
    } else {
      resetAll();
    }
  },
});

async function loadCategories() {
  if (categories.value.length > 0) return;
  const res = await goodsCategoryApi.list();
  categories.value = res.list ?? [];
}

// 弹窗组件在 onOpenChange 前已挂载，此处预载分类
loadCategories();
</script>

<template>
  <Modal>
    <NTabs type="line" animated>
      <!-- 基本信息和分类在同一 tab，避免与详情的 blocks 混淆 -->
      <NTabPane name="base" tab="基本信息">
        <NAlert type="info" class="mb-3">
          封面只保存文件服务
          ID，展示地址在商品详情装配时注入；新增/编辑均为一次提交。
        </NAlert>
        <div class="grid grid-cols-2 gap-x-4 gap-y-3">
          <label class="flex flex-col gap-1">
            <span>商品编码 <i class="text-red-500">*</i></span>
            <NInput v-model:value="form.goodsCode" placeholder="如 G-1002" />
          </label>
          <label class="flex flex-col gap-1">
            <span>商品名称 <i class="text-red-500">*</i></span>
            <NInput v-model:value="form.goodsName" placeholder="商品名称" />
          </label>
          <label class="flex flex-col gap-1">
            <span>商品类型</span>
            <NSelect v-model:value="form.goodsType" :options="TYPE_OPTIONS" />
          </label>
          <label class="flex flex-col gap-1">
            <span>分类</span>
            <NSelect
              v-model:value="form.categoryId"
              :options="categories.map((c) => ({ label: c.name, value: c.id }))"
              clearable
              placeholder="请选择分类"
            />
          </label>
          <label class="flex flex-col gap-1">
            <span>售价</span>
            <NInputNumber
              v-model:value="form.price"
              :min="0"
              :precision="2"
              class="w-full"
            />
          </label>
          <label class="flex flex-col gap-1">
            <span>成本价</span>
            <NInputNumber
              v-model:value="form.costPrice"
              :min="0"
              :precision="2"
              class="w-full"
            />
          </label>
          <label class="flex flex-col gap-1">
            <span>单位</span>
            <NInput v-model:value="form.unit" placeholder="件 / 把 / 次" />
          </label>
          <label class="flex flex-col gap-1">
            <span>条码</span>
            <NInput v-model:value="form.barcode" />
          </label>
          <label class="flex flex-col gap-1">
            <span>排序</span>
            <NInputNumber v-model:value="form.sortNo" :min="0" class="w-full" />
          </label>
          <label class="flex flex-col gap-1">
            <span>状态</span>
            <NSpace align="center">
              <NSwitch
                v-model:value="form.status"
                :checked-value="1"
                :unchecked-value="0"
              />
              <span>{{ form.status === 1 ? '上架' : '下架' }}</span>
            </NSpace>
          </label>
          <label class="col-span-2 flex flex-col gap-1">
            <span>封面图</span>
            <NSpace align="center">
              <img
                v-if="form.coverUrl"
                :src="form.coverUrl"
                alt="封面预览"
                class="h-16 w-20 rounded object-cover"
              />
              <input
                type="file"
                accept="image/*"
                :disabled="uploading"
                @change="onCoverUpload"
              />
              <NTag v-if="form.coverFileId" size="small" type="success">
                fileId={{ form.coverFileId }}
              </NTag>
            </NSpace>
          </label>
          <label class="col-span-2 flex flex-col gap-1">
            <span>备注</span>
            <NInput v-model:value="form.remark" type="textarea" :rows="2" />
          </label>
        </div>
      </NTabPane>

      <!-- 规格与属性 -->
      <NTabPane name="spec" tab="规格与属性">
        <NCard title="销售规格（用于生成 SKU）" size="small" class="mb-3">
          <div class="flex flex-col gap-2">
            <div
              v-for="(s, i) in specs"
              :key="s.id ?? `spec-${i}`"
              class="grid grid-cols-[1fr_2fr_auto] items-center gap-2"
            >
              <NInput
                v-model:value="s.specName"
                placeholder="规格名，如 颜色"
              />
              <NInput
                v-model:value="s.specValues"
                placeholder="规格值，逗号分隔，如 黑,白,灰"
              />
              <NButton
                size="tiny"
                quaternary
                type="error"
                @click="removeFrom(specs, i)"
              >
                删
              </NButton>
            </div>
            <div>
              <NButton size="tiny" @click="addSpec">+ 添加规格</NButton>
            </div>
          </div>
        </NCard>
        <NCard title="展示属性（不参与 SKU）" size="small">
          <div class="flex flex-col gap-2">
            <div
              v-for="(a, i) in attrs"
              :key="a.id ?? `attr-${i}`"
              class="grid grid-cols-[1fr_2fr_auto] items-center gap-2"
            >
              <NInput
                v-model:value="a.attrName"
                placeholder="属性名，如 材质"
              />
              <NInput v-model:value="a.attrValue" placeholder="属性值" />
              <NButton
                size="tiny"
                quaternary
                type="error"
                @click="removeFrom(attrs, i)"
              >
                删
              </NButton>
            </div>
            <div>
              <NButton size="tiny" @click="addAttr">+ 添加属性</NButton>
            </div>
          </div>
        </NCard>
      </NTabPane>

      <!-- SKU -->
      <NTabPane name="sku" tab="SKU 库存单元">
        <NAlert type="warning" class="mb-3">
          SKU 按 ID
          增量保存：本次提交中保留的行更新、新行新增，删除的行在提交后软删除（物理记录保留，不打断库存与订单追溯）。
        </NAlert>
        <div class="flex flex-col gap-2">
          <div
            v-for="(s, i) in skus"
            :key="s.id ?? `sku-${i}`"
            class="grid grid-cols-[1.2fr_1.6fr_0.8fr_auto] items-center gap-2"
          >
            <NInput v-model:value="s.skuCode" placeholder="SKU 编码" />
            <NInput
              v-model:value="s.specValues"
              placeholder="规格组合，如 黑色/ M"
            />
            <NInputNumber
              v-model:value="s.price"
              :min="0"
              :precision="2"
              class="w-full"
            />
            <NButton
              size="tiny"
              quaternary
              type="error"
              @click="removeFrom(skus, i)"
            >
              删
            </NButton>
          </div>
          <div><NButton size="tiny" @click="addSku">+ 添加 SKU</NButton></div>
        </div>
      </NTabPane>

      <!-- 图文详情 -->
      <NTabPane name="media" tab="轮播与详情">
        <NCard title="轮播图（scene = GALLERY）" size="small" class="mb-3">
          <div class="flex flex-col gap-2">
            <div
              v-for="(b, i) in galleryBlocks"
              :key="b.id ?? `gb-${i}`"
              class="flex items-center gap-2"
            >
              <div
                class="flex flex-wrap items-center gap-2 rounded border border-gray-100 p-2"
              >
                <img
                  v-if="blockThumb(b)"
                  :src="blockThumb(b)"
                  alt="预览"
                  class="h-12 w-16 shrink-0 rounded object-cover"
                />
                <NTag size="small" type="info" class="shrink-0">IMAGE</NTag>
                <NTag size="small" class="shrink-0 whitespace-nowrap">
                  fileId={{ b.content.fileId ?? '未上传' }}
                </NTag>
                <input
                  type="file"
                  accept="image/*"
                  class="max-w-[180px] text-xs"
                  @change="onBlockFileUpload(b, $event, 'fileId')"
                />
                <NButton
                  size="tiny"
                  quaternary
                  type="error"
                  class="shrink-0"
                  @click="removeFrom(blocks, blocks.indexOf(b))"
                >
                  删
                </NButton>
              </div>
            </div>
            <div>
              <NButton size="tiny" @click="addBlock('GALLERY')">
                + 添加轮播图
              </NButton>
            </div>
          </div>
        </NCard>

        <NCard
          title="信息介绍（scene = DETAIL，文字/富文本/图片/视频混排）"
          size="small"
        >
          <div class="flex flex-col gap-3">
            <div
              v-for="(b, i) in detailBlocks"
              :key="b.id ?? `db-${i}`"
              class="rounded border border-gray-200 p-3"
            >
              <div class="mb-2 flex items-center gap-2">
                <NSelect
                  :value="b.type"
                  :options="BLOCK_TYPE_OPTIONS"
                  size="small"
                  class="w-28"
                  @update:value="
                    (v: any) => {
                      b.type = v;
                      onBlockTypeChange(b);
                    }
                  "
                />
                <span class="text-xs text-gray-500">排序 {{ b.sortNo }}</span>
                <div class="flex-1"></div>
                <NButton
                  size="tiny"
                  quaternary
                  type="error"
                  @click="removeFrom(blocks, blocks.indexOf(b))"
                >
                  删除
                </NButton>
              </div>

              <NInput
                v-if="b.type === 'TEXT'"
                v-model:value="b.content.text"
                type="textarea"
                :rows="3"
                placeholder="输入文字介绍"
              />
              <NInput
                v-else-if="b.type === 'HTML'"
                v-model:value="b.content.html"
                type="textarea"
                :rows="4"
                placeholder="输入富文本 HTML"
              />
              <NSpace v-else-if="b.type === 'IMAGE'" align="center" vertical>
                <img
                  v-if="b.content.url"
                  :src="b.content.url"
                  alt="预览"
                  class="h-24 w-36 rounded object-cover"
                />
                <NSpace align="center" :wrap="true">
                  <NInput
                    v-model:value="b.content.title"
                    placeholder="标题"
                    size="small"
                    class="w-40"
                  />
                  <input
                    type="file"
                    accept="image/*"
                    class="max-w-[180px] text-xs"
                    @change="onBlockFileUpload(b, $event, 'fileId')"
                  />
                  <NTag
                    v-if="b.content.fileId"
                    size="small"
                    class="whitespace-nowrap"
                  >
                    fileId={{ b.content.fileId }}
                  </NTag>
                </NSpace>
              </NSpace>
              <NSpace v-else-if="b.type === 'VIDEO'" align="center" vertical>
                <img
                  v-if="b.content.coverUrl"
                  :src="b.content.coverUrl"
                  alt="视频封面"
                  class="h-24 w-36 rounded object-cover"
                />
                <NSpace align="center" :wrap="true">
                  <NInput
                    v-model:value="b.content.title"
                    placeholder="视频标题"
                    size="small"
                    class="w-40"
                  />
                  <span class="text-xs shrink-0">文件</span>
                  <input
                    type="file"
                    accept="video/*"
                    class="max-w-[160px] text-xs"
                    @change="onBlockFileUpload(b, $event, 'fileId')"
                  />
                  <span class="text-xs shrink-0">封面</span>
                  <input
                    type="file"
                    accept="image/*"
                    class="max-w-[160px] text-xs"
                    @change="onBlockFileUpload(b, $event, 'coverFileId')"
                  />
                  <NTag
                    v-if="b.content.fileId"
                    size="small"
                    class="whitespace-nowrap"
                  >
                    fileId={{ b.content.fileId }}
                  </NTag>
                </NSpace>
              </NSpace>
            </div>
            <div>
              <NButton size="tiny" @click="addBlock('DETAIL')">
                + 添加详情块
              </NButton>
            </div>
          </div>
        </NCard>
      </NTabPane>
    </NTabs>
  </Modal>
</template>
