import type {
  Goods,
  GoodsAggregateSave,
  GoodsDetail,
  Id,
  PageResult,
} from './types';

import { requestClient } from '#/api/request';

function get<T>(url: string, params?: Record<string, any>) {
  return requestClient.get<T>(url, { params });
}

export namespace GoodsApi {
  export type SaveParams = GoodsAggregateSave;
}

/** 商品聚合接口（对齐后端 /goods/goods）。走 /mock 前缀由 vite 代理到 mock 服务。 */
export const goodsApi = {
  /** 列表：只返回卡片字段 */
  list(params?: Record<string, any>) {
    return get<PageResult<Goods>>('/mock/goods/goods/list', params);
  },
  /** 聚合详情：SPU + 封面地址 + 规格 + 属性 + SKU + 内容块 */
  detail(id: Id) {
    return get<GoodsDetail>('/mock/goods/goods/detail', { id });
  },
  /** 聚合保存：一个请求编排全部子表 */
  save(data: GoodsApi.SaveParams) {
    return requestClient.post<Goods>('/mock/goods/goods/save', data);
  },
  delete(id: Id) {
    return requestClient.post<null>('/mock/goods/goods/delete', { id });
  },
};

export interface GoodsCategory {
  id: Id;
  name: string;
  sortNo?: number;
}

export interface GoodsWarehouse {
  id: Id;
  name: string;
  code: string;
}

export const goodsCategoryApi = {
  list() {
    return get<PageResult<GoodsCategory>>('/mock/goods/category/list');
  },
};

export const goodsWarehouseApi = {
  list() {
    return get<PageResult<GoodsWarehouse>>('/mock/goods/warehouse/list');
  },
};
