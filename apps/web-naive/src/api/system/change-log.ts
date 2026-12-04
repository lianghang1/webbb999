import type { ChangeLogVO, PageResult } from './types';

import { requestClient } from '#/api/request';

function get<T>(url: string, params?: Record<string, any>) {
  return requestClient.get<T>(url, { params });
}

/** 数据变更痕迹查询 */
export const changeLogApi = {
  /** 分页列表（通路②协议：EQ_/CN_/GE_/LE_ + sort/order + pageNum/pageSize） */
  list(params?: Record<string, any>) {
    return get<PageResult<ChangeLogVO>>('/change-log/list', params);
  },
  /** 单条详情（含字段级 diff） */
  get(id: string) {
    return get<ChangeLogVO>(`/change-log/${id}`);
  },
  /** 某条记录的全量痕迹（不分页，按时间+id 升序，供演变时间线与快照回溯） */
  history(params: { tableName: string; recordId: string }) {
    return get<ChangeLogVO[]>('/change-log/history', params);
  },
};
