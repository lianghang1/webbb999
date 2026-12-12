/**
 * 商品服务内存数据层（mock）。
 *
 * 口径对齐后端聚合契约：
 * - Goods 为 SPU 主表，封面只存 coverFileId；
 * - specs / attrs 为展示型子表，SKU 以 id 增量维护；
 * - blocks 为内容块，scene 区分轮播/详情，type 区分正文形态，content 为类型化对象。
 */

export type BlockScene = 'DETAIL' | 'GALLERY';
export type BlockType = 'HTML' | 'IMAGE' | 'TEXT' | 'VIDEO';

export interface GoodsSpecMock {
  id: string;
  goodsId: string;
  specName: string;
  specValues: string;
  sortNo: number;
}

export interface GoodsAttrMock {
  id: string;
  goodsId: string;
  attrName: string;
  attrValue: string;
  sortNo: number;
}

export interface SkuMock {
  id: string;
  goodsId: string;
  skuCode: string;
  specValues: string;
  price: number;
  picUrl?: string;
  status: number;
}

export interface GoodsBlockMock {
  id: string;
  goodsId: string;
  scene: BlockScene;
  type: BlockType;
  content: Record<string, any>;
  sortNo: number;
}

export interface GoodsMock {
  id: string;
  tenantId: string;
  goodsCode: string;
  goodsName: string;
  goodsType: 'GOODS' | 'SERVICE';
  categoryId?: string;
  coverFileId?: string;
  unit?: string;
  barcode?: string;
  spec?: string;
  price: number;
  costPrice?: number;
  status: number;
  sortNo: number;
  remark?: string;
  createTime: string;
}

interface GoodsStore {
  goods: GoodsMock[];
  specs: GoodsSpecMock[];
  attrs: GoodsAttrMock[];
  skus: SkuMock[];
  blocks: GoodsBlockMock[];
  seq: number;
}

const globalStore = globalThis as unknown as { __goodsStore?: GoodsStore };

function seed(): GoodsStore {
  const store: GoodsStore = {
    goods: [],
    specs: [],
    attrs: [],
    skus: [],
    blocks: [],
    seq: 100,
  };
  const now = '2026-12-12 09:00:00';
  store.goods = [
    {
      id: '1',
      tenantId: 'PLATFORM',
      goodsCode: 'G-1001',
      goodsName: '星野露营折叠椅',
      goodsType: 'GOODS',
      categoryId: '2',
      coverFileId: '9001',
      unit: '把',
      spec: '铝合金/承重150kg',
      price: 299,
      costPrice: 168,
      status: 1,
      sortNo: 10,
      remark: '户外轻量化系列主推款',
      createTime: now,
    },
    {
      id: '2',
      tenantId: 'PLATFORM',
      goodsCode: 'S-2008',
      goodsName: '家庭保洁服务（单次）',
      goodsType: 'SERVICE',
      categoryId: '5',
      coverFileId: '9002',
      unit: '次',
      price: 128,
      costPrice: 80,
      status: 1,
      sortNo: 20,
      remark: '2 小时标准保洁',
      createTime: now,
    },
  ];
  store.specs = [
    {
      id: '11',
      goodsId: '1',
      specName: '颜色',
      specValues: '沙丘棕,森林绿',
      sortNo: 1,
    },
    {
      id: '12',
      goodsId: '1',
      specName: '规格',
      specValues: '标准版,加宽版',
      sortNo: 2,
    },
  ];
  store.attrs = [
    {
      id: '21',
      goodsId: '1',
      attrName: '材质',
      attrValue: '航空铝合金',
      sortNo: 1,
    },
    { id: '22', goodsId: '1', attrName: '承重', attrValue: '150kg', sortNo: 2 },
    {
      id: '23',
      goodsId: '1',
      attrName: '收纳尺寸',
      attrValue: '40×15×12cm',
      sortNo: 3,
    },
  ];
  store.skus = [
    {
      id: '31',
      goodsId: '1',
      skuCode: 'G-1001-BRN-STD',
      specValues: '沙丘棕,标准版',
      price: 299,
      status: 1,
    },
    {
      id: '32',
      goodsId: '1',
      skuCode: 'G-1001-BRN-XL',
      specValues: '沙丘棕,加宽版',
      price: 359,
      status: 1,
    },
    {
      id: '33',
      goodsId: '1',
      skuCode: 'G-1001-GRN-STD',
      specValues: '森林绿,标准版',
      price: 299,
      status: 1,
    },
  ];
  store.blocks = [
    {
      id: '41',
      goodsId: '1',
      scene: 'GALLERY',
      type: 'IMAGE',
      sortNo: 1,
      content: { fileId: '9001', title: '主图', alt: '折叠椅主图' },
    },
    {
      id: '42',
      goodsId: '1',
      scene: 'GALLERY',
      type: 'IMAGE',
      sortNo: 2,
      content: { fileId: '9003', title: '细节', alt: '椅面细节' },
    },
    {
      id: '43',
      goodsId: '1',
      scene: 'DETAIL',
      type: 'TEXT',
      sortNo: 1,
      content: { text: '轻至 1.2kg，一秒快收，露营、钓鱼、野餐都能轻松带走。' },
    },
    {
      id: '44',
      goodsId: '1',
      scene: 'DETAIL',
      type: 'IMAGE',
      sortNo: 2,
      content: { fileId: '9004', title: '场景图', alt: '户外使用场景' },
    },
    {
      id: '45',
      goodsId: '1',
      scene: 'DETAIL',
      type: 'VIDEO',
      sortNo: 3,
      content: { fileId: '9005', coverFileId: '9001', title: '开箱视频' },
    },
  ];
  return store;
}

function store(): GoodsStore {
  if (!globalStore.__goodsStore) {
    globalStore.__goodsStore = seed();
  }
  return globalStore.__goodsStore;
}

export function nextId(prefix = ''): string {
  const s = store();
  s.seq += 1;
  return `${prefix}${s.seq}`;
}

/** 稳定占位图（内联 SVG data URI，离线可显示） */
function placeholder(label: string, hue: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320"><rect width="480" height="320" fill="hsl(${hue},45%,72%)"/><text x="240" y="170" font-size="28" text-anchor="middle" fill="#fff" font-family="sans-serif">${label}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

export function fileUrl(fileId?: string): { url?: string; thumbUrl?: string } {
  if (!fileId) return {};
  const map: Record<string, [string, number]> = {
    '9001': ['星野折叠椅', 210],
    '9002': ['家庭保洁', 150],
    '9003': ['椅面细节', 30],
    '9004': ['户外场景', 95],
    '9005': ['开箱视频封面', 265],
  };
  const [label, hue] = map[fileId] ?? [`文件 ${fileId}`, 200];
  const url = placeholder(label, hue);
  return { url, thumbUrl: url };
}

export function listGoods(params: Record<string, any> = {}) {
  const s = store();
  const pageNo = Number(params.pageNo ?? 1);
  const pageSize = Number(params.pageSize ?? 10);
  const keyword = String(params.goodsName_il ?? params.keyword ?? '');
  let rows = [...s.goods];
  if (keyword) {
    rows = rows.filter(
      (g) => g.goodsName.includes(keyword) || g.goodsCode.includes(keyword),
    );
  }
  rows = rows.toSorted((a, b) => a.sortNo - b.sortNo);
  const total = rows.length;
  const list = rows.slice((pageNo - 1) * pageSize, pageNo * pageSize);
  return { list, total, pageNo, pageSize };
}

export function getGoodsDetail(id: string) {
  const s = store();
  const goods = s.goods.find((g) => g.id === id);
  if (!goods) return null;
  const cover = fileUrl(goods.coverFileId);
  return {
    goods,
    coverUrl: cover.url,
    coverThumbUrl: cover.thumbUrl,
    specs: s.specs
      .filter((x) => x.goodsId === id)
      .toSorted((a, b) => a.sortNo - b.sortNo),
    attrs: s.attrs
      .filter((x) => x.goodsId === id)
      .toSorted((a, b) => a.sortNo - b.sortNo),
    skus: s.skus.filter((x) => x.goodsId === id),
    blocks: s.blocks
      .filter((x) => x.goodsId === id)
      .toSorted((a, b) => a.scene.localeCompare(b.scene) || a.sortNo - b.sortNo)
      .map((b) => {
        const content = { ...b.content };
        if (b.type === 'IMAGE' && content.fileId) {
          Object.assign(content, fileUrl(content.fileId));
        }
        if (b.type === 'VIDEO') {
          if (content.fileId)
            Object.assign(content, { url: fileUrl(content.fileId).url });
          if (content.coverFileId) {
            Object.assign(content, {
              coverUrl: fileUrl(content.coverFileId).url,
            });
          }
        }
        return { ...b, content };
      }),
  };
}

/** 聚合保存：全量替换展示型子表，SKU 按 id 增量。 */
export function saveGoodsAggregate(body: any) {
  const s = store();
  let id = String(body.id ?? '');
  let goods = s.goods.find((g) => g.id === id);
  if (!goods) {
    id = nextId('g');
    goods = {
      id,
      tenantId: 'PLATFORM',
      goodsCode: '',
      goodsName: '',
      goodsType: 'GOODS',
      price: 0,
      status: 1,
      sortNo: 0,
      createTime: '2026-12-12 09:00:00',
    };
    s.goods.push(goods);
  }
  Object.assign(goods, {
    goodsCode: String(body.goodsCode ?? goods.goodsCode),
    goodsName: String(body.goodsName ?? goods.goodsName),
    goodsType: body.goodsType ?? goods.goodsType,
    categoryId:
      body.categoryId === undefined || body.categoryId === null
        ? goods.categoryId
        : String(body.categoryId),
    coverFileId:
      body.coverFileId === undefined || body.coverFileId === null
        ? goods.coverFileId
        : String(body.coverFileId),
    unit: body.unit ?? goods.unit,
    barcode: body.barcode ?? goods.barcode,
    spec: body.spec ?? goods.spec,
    price: Number(body.price ?? goods.price),
    costPrice:
      body.costPrice === undefined || body.costPrice === null
        ? goods.costPrice
        : Number(body.costPrice),
    status:
      body.status === undefined || body.status === null
        ? goods.status
        : Number(body.status),
    sortNo:
      body.sortNo === undefined || body.sortNo === null
        ? goods.sortNo
        : Number(body.sortNo),
    remark: body.remark ?? goods.remark,
  });

  // 展示型子表全量替换
  s.specs = s.specs.filter((x) => x.goodsId !== id);
  (body.specs ?? []).forEach((x: any, i: number) => {
    s.specs.push({
      id: x.id ?? nextId('sp'),
      goodsId: id,
      specName: String(x.specName ?? ''),
      specValues: String(x.specValues ?? ''),
      sortNo: Number(x.sortNo ?? i + 1),
    });
  });
  s.attrs = s.attrs.filter((x) => x.goodsId !== id);
  (body.attrs ?? []).forEach((x: any, i: number) => {
    s.attrs.push({
      id: x.id ?? nextId('at'),
      goodsId: id,
      attrName: String(x.attrName ?? ''),
      attrValue: String(x.attrValue ?? ''),
      sortNo: Number(x.sortNo ?? i + 1),
    });
  });
  s.blocks = s.blocks.filter((x) => x.goodsId !== id);
  (body.blocks ?? []).forEach((x: any, i: number) => {
    const content = { ...x.content };
    delete content.url;
    delete content.thumbUrl;
    delete content.coverUrl;
    if (content.fileId !== undefined && content.fileId !== null) {
      content.fileId = String(content.fileId);
    }
    if (content.coverFileId !== undefined && content.coverFileId !== null) {
      content.coverFileId = String(content.coverFileId);
    }
    s.blocks.push({
      id: x.id ?? nextId('bl'),
      goodsId: id,
      scene: x.scene ?? 'DETAIL',
      type: x.type ?? 'TEXT',
      content,
      sortNo: Number(x.sortNo ?? i + 1),
    });
  });

  // SKU 按 id 增量：保留本次带的，删除未带的
  const keep = new Set<string>();
  (body.skus ?? []).forEach((x: any) => {
    const skuId = x.id ?? nextId('sku');
    keep.add(skuId);
    const existing = s.skus.find((k) => k.id === skuId);
    if (existing) {
      Object.assign(existing, {
        skuCode: String(x.skuCode ?? existing.skuCode),
        specValues: String(x.specValues ?? existing.specValues),
        price: Number(x.price ?? existing.price),
        picUrl: x.picUrl ?? existing.picUrl,
        status:
          x.status === undefined || x.status === null
            ? existing.status
            : Number(x.status),
      });
    } else {
      s.skus.push({
        id: skuId,
        goodsId: id,
        skuCode: String(x.skuCode ?? ''),
        specValues: String(x.specValues ?? ''),
        price: Number(x.price ?? 0),
        picUrl: x.picUrl,
        status:
          x.status === undefined || x.status === null ? 1 : Number(x.status),
      });
    }
  });
  s.skus = s.skus.filter((k) => k.goodsId !== id || keep.has(k.id));
  return goods;
}

export function deleteGoods(id: string) {
  const s = store();
  s.goods = s.goods.filter((g) => g.id !== id);
  s.specs = s.specs.filter((x) => x.goodsId !== id);
  s.attrs = s.attrs.filter((x) => x.goodsId !== id);
  s.skus = s.skus.filter((x) => x.goodsId !== id);
  s.blocks = s.blocks.filter((x) => x.goodsId !== id);
}

export const CATEGORIES = [
  { id: '1', name: '户外装备', sortNo: 1 },
  { id: '2', name: '露营家具', sortNo: 2 },
  { id: '3', name: '服饰鞋包', sortNo: 3 },
  { id: '4', name: '数码家电', sortNo: 4 },
  { id: '5', name: '生活服务', sortNo: 5 },
];

export const WAREHOUSES = [
  { id: '1', name: '华东中心仓', code: 'WH-HD' },
  { id: '2', name: '华南中心仓', code: 'WH-HN' },
];
