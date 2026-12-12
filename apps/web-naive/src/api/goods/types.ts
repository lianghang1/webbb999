export type Id = number | string;

export interface PageResult<T> {
  list: T[];
  total: number;
  pageNo?: number;
  pageSize?: number;
}

export interface Goods {
  id: Id;
  goodsCode: string;
  goodsName: string;
  goodsType: 'GOODS' | 'SERVICE';
  categoryId?: Id;
  coverFileId?: Id;
  unit?: string;
  barcode?: string;
  spec?: string;
  price: number;
  costPrice?: number;
  status: number;
  sortNo: number;
  remark?: string;
  createTime?: string;
}

export interface GoodsSpec {
  id?: Id;
  goodsId?: Id;
  specName: string;
  specValues: string;
  sortNo?: number;
}

export interface GoodsAttr {
  id?: Id;
  goodsId?: Id;
  attrName: string;
  attrValue: string;
  sortNo?: number;
}

export interface Sku {
  id?: Id;
  goodsId?: Id;
  skuCode: string;
  specValues: string;
  price: number;
  picUrl?: string;
  status?: number;
}

export type BlockScene = 'DETAIL' | 'GALLERY';
export type BlockType = 'HTML' | 'IMAGE' | 'TEXT' | 'VIDEO';

export interface GoodsBlockContent {
  text?: string;
  html?: string;
  fileId?: Id;
  title?: string;
  alt?: string;
  coverFileId?: Id;
  url?: string;
  thumbUrl?: string;
  coverUrl?: string;
}

export interface GoodsBlock {
  id?: Id;
  goodsId?: Id;
  scene: BlockScene;
  type: BlockType;
  content: GoodsBlockContent;
  sortNo?: number;
}

/** 聚合保存请求：一次提交 SPU + 全部子表 */
export interface GoodsAggregateSave {
  id?: Id;
  goodsCode: string;
  goodsName: string;
  goodsType: 'GOODS' | 'SERVICE';
  categoryId?: Id;
  coverFileId?: Id;
  unit?: string;
  barcode?: string;
  spec?: string;
  price?: number;
  costPrice?: number;
  status?: number;
  sortNo?: number;
  remark?: string;
  specs?: GoodsSpec[];
  attrs?: GoodsAttr[];
  skus?: Sku[];
  blocks?: GoodsBlock[];
}

/** 聚合详情：一次返回 SPU + 全部子表 + 封面/内容块地址 */
export interface GoodsDetail {
  goods: Goods;
  coverUrl?: string;
  coverThumbUrl?: string;
  specs: GoodsSpec[];
  attrs: GoodsAttr[];
  skus: Sku[];
  blocks: GoodsBlock[];
}
