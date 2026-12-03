import type { NoticePublishRequest, NoticeVO, SysUserMessage } from './types';

import { requestClient } from '#/api/request';

function get<T>(url: string, params?: Record<string, any>) {
  return requestClient.get<T>(url, { params });
}

/** 通知公告管理 */
export const noticeApi = {
  /** 公告列表（含已读统计） */
  list() {
    return get<NoticeVO[]>('/notice/list');
  },
  /** 当前账号收到的公告（公告 Tab） */
  myList() {
    return get<SysUserMessage[]>('/notice/my-list');
  },
  /** 发布公告 */
  publish(data: NoticePublishRequest) {
    return requestClient.post<number>('/notice/publish', data);
  },
  withdraw(bizId: string) {
    return requestClient.post<number>('/notice/withdraw', { bizId });
  },
  top(bizId: string, top: boolean) {
    return requestClient.post<number>('/notice/top', { bizId, top });
  },
  delete(bizId: string) {
    return requestClient.post<number>('/notice/delete', { bizId });
  },
};
